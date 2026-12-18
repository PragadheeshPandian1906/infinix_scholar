import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { ScholarshipRecord } from '../types/domain.js';
import { computeApplicationRisk, createNotification } from './notificationService.js';
import { computeProfileCompletion } from './profileService.js';

export async function saveApplicationDraft(params: {
  userId: string;
  scholarshipId: string;
  statementOfPurpose?: string;
  answers?: Record<string, string>;
  documentIds?: string[];
}) {
  const supabase = getSupabaseAdmin();

  const { data: scholarship, error: schErr } = await supabase
    .from('scholarships')
    .select('*')
    .eq('id', params.scholarshipId)
    .single();

  if (schErr || !scholarship) throw new AppError(404, 'Scholarship not found');

  const { data: existing } = await supabase
    .from('applications')
    .select('*')
    .eq('user_id', params.userId)
    .eq('scholarship_id', params.scholarshipId)
    .maybeSingle();

  if (existing && !['draft', 'documents_required'].includes(existing.status)) {
    throw new AppError(
      409,
      `Application already exists with status '${existing.status}'. Duplicate applications are not allowed.`,
    );
  }

  const [{ data: profile }, { data: details }, { data: studentDocs }] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', params.userId).single(),
    supabase.from('student_details').select('*').eq('user_id', params.userId).maybeSingle(),
    supabase.from('student_documents').select('id, document_type').eq('user_id', params.userId),
  ]);

  const validDocIds = new Set((studentDocs ?? []).map((d) => d.id));
  const selectedIds = (params.documentIds ?? []).filter((id) => validDocIds.has(id));
  const attachedTypes = (studentDocs ?? [])
    .filter((d) => selectedIds.includes(d.id))
    .map((d) => d.document_type);

  const completion = computeProfileCompletion(profile?.full_name, profile?.phone, details);
  const risk = computeApplicationRisk({
    deadline: scholarship.deadline,
    requiredDocuments: scholarship.required_documents || [],
    attachedDocumentTypes: attachedTypes,
    profileCompletion: completion,
  });

  let application;
  if (existing) {
    const { data, error } = await supabase
      .from('applications')
      .update({
        statement_of_purpose: params.statementOfPurpose ?? existing.statement_of_purpose,
        answers: params.answers ?? existing.answers,
        risk_level: risk.riskLevel,
      })
      .eq('id', existing.id)
      .select('*')
      .single();
    if (error || !data) throw new AppError(400, error?.message || 'Failed to update draft');
    application = data;
  } else {
    const { data, error } = await supabase
      .from('applications')
      .insert({
        user_id: params.userId,
        scholarship_id: params.scholarshipId,
        status: 'draft',
        statement_of_purpose: params.statementOfPurpose ?? '',
        answers: params.answers ?? {},
        risk_level: risk.riskLevel,
      })
      .select('*')
      .single();
    if (error || !data) throw new AppError(400, error?.message || 'Failed to create draft');
    application = data;

    await supabase.from('application_status_history').insert({
      application_id: application.id,
      previous_status: null,
      new_status: 'draft',
      changed_by: params.userId,
      comment: 'Application draft created',
    });
  }

  if (params.documentIds !== undefined) {
    await supabase.from('application_documents').delete().eq('application_id', application.id);
    if (selectedIds.length > 0) {
      await supabase.from('application_documents').insert(
        selectedIds.map((docId) => ({
          application_id: application.id,
          document_id: docId,
        })),
      );
    }
  }

  return { application, risk };
}

export async function submitApplication(userId: string, applicationId: string) {
  const supabase = getSupabaseAdmin();

  const { data: app, error: appErr } = await supabase
    .from('applications')
    .select('*, scholarships(*)')
    .eq('id', applicationId)
    .eq('user_id', userId)
    .single();

  if (appErr || !app) throw new AppError(404, 'Application not found');
  if (!['draft', 'documents_required'].includes(app.status)) {
    throw new AppError(409, `Cannot submit application in '${app.status}' status`);
  }

  const scholarship = app.scholarships as ScholarshipRecord;
  if (!scholarship.is_active || new Date(scholarship.deadline) < new Date(new Date().toISOString().slice(0, 10))) {
    throw new AppError(400, 'Scholarship deadline has passed or scholarship is inactive');
  }

  const [{ data: profile }, { data: details }, { data: attachedRows }] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', userId).single(),
    supabase.from('student_details').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('application_documents')
      .select('document_id, student_documents(document_type)')
      .eq('application_id', applicationId),
  ]);

  if (!profile?.full_name || !details?.institution || !details?.degree) {
    throw new AppError(400, 'Complete basic personal and academic profile fields before submitting');
  }

  const attachedTypes = (attachedRows ?? [])
    .map((r: { student_documents?: { document_type?: string } | { document_type?: string }[] | null }) => {
      const sd = Array.isArray(r.student_documents) ? r.student_documents[0] : r.student_documents;
      return sd?.document_type ?? '';
    })
    .filter(Boolean);

  const attachedSet = new Set(attachedTypes);
  const missingDocs = (scholarship.required_documents || []).filter((doc) => !attachedSet.has(doc));
  if (missingDocs.length > 0) {
    throw new AppError(
      400,
      `Attach all required documents before submitting: ${missingDocs.map((d) => d.replace(/_/g, ' ')).join(', ')}`,
    );
  }

  if (!app.statement_of_purpose || String(app.statement_of_purpose).trim().length < 20) {
    throw new AppError(400, 'Please provide a Statement of Purpose (at least 20 characters) before submitting');
  }

  const completion = computeProfileCompletion(profile.full_name, profile.phone, details);
  const risk = computeApplicationRisk({
    deadline: scholarship.deadline,
    requiredDocuments: scholarship.required_documents || [],
    attachedDocumentTypes: attachedTypes,
    profileCompletion: completion,
  });

  const { data: updated, error: updErr } = await supabase
    .from('applications')
    .update({
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      risk_level: risk.riskLevel,
    })
    .eq('id', applicationId)
    .select('*')
    .single();

  if (updErr || !updated) throw new AppError(400, updErr?.message || 'Failed to submit application');

  await supabase.from('application_status_history').insert({
    application_id: applicationId,
    previous_status: app.status,
    new_status: 'submitted',
    changed_by: userId,
    comment: 'Application submitted by student',
  });

  await createNotification({
    userId,
    type: 'application_status',
    title: `Application Submitted: ${scholarship.name}`,
    message: 'Your scholarship application has been submitted and is awaiting review.',
    relatedScholarshipId: scholarship.id,
    relatedApplicationId: applicationId,
  });

  return updated;
}

export async function listStudentApplications(userId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('applications')
    .select(
      '*, scholarships(id, name, provider, category, award_amount, deadline, required_documents, is_demo), application_documents(document_id, student_documents(id, document_type, file_name, verification_status)), application_status_history(*)',
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) throw new AppError(400, error.message);
  return data ?? [];
}

export async function adminReviewApplication(params: {
  adminId: string;
  applicationId: string;
  status: 'under_review' | 'documents_required' | 'approved' | 'rejected';
  adminComments?: string;
}) {
  const supabase = getSupabaseAdmin();

  const { data: existing, error: findErr } = await supabase
    .from('applications')
    .select('*, scholarships(id, name)')
    .eq('id', params.applicationId)
    .single();

  if (findErr || !existing) throw new AppError(404, 'Application not found');

  const { data: updated, error: updErr } = await supabase
    .from('applications')
    .update({
      status: params.status,
      admin_comments: params.adminComments ?? existing.admin_comments,
      reviewed_by: params.adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', params.applicationId)
    .select('*')
    .single();

  if (updErr || !updated) throw new AppError(400, updErr?.message || 'Failed to update application');

  await supabase.from('application_status_history').insert({
    application_id: params.applicationId,
    previous_status: existing.status,
    new_status: params.status,
    changed_by: params.adminId,
    comment: params.adminComments || `Status changed to ${params.status}`,
  });

  const schName = (existing.scholarships as { name?: string } | null)?.name ?? 'Scholarship';
  await createNotification({
    userId: existing.user_id,
    type: params.status === 'documents_required' ? 'documents_required' : 'application_status',
    title: `Application ${params.status.replace(/_/g, ' ').toUpperCase()}: ${schName}`,
    message:
      params.adminComments ||
      `Your application status was updated to '${params.status.replace(/_/g, ' ')}'.`,
    relatedScholarshipId: existing.scholarship_id,
    relatedApplicationId: existing.id,
  });

  return updated;
}
