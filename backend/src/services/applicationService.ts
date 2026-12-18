import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { ScholarshipRecord } from '../types/domain.js';
import { computeApplicationRisk } from './notificationService.js';
import { computeProfileCompletion } from './profileService.js';

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'documents_required'
  | 'resubmitted'
  | 'approved'
  | 'rejected';

type ApplicationActorRole = 'student' | 'admin';

const APPLICATION_TRANSITIONS: Record<
  ApplicationActorRole,
  Partial<Record<ApplicationStatus, ApplicationStatus[]>>
> = {
  student: {
    draft: ['submitted'],
    documents_required: ['resubmitted'],
  },
  admin: {
    submitted: ['under_review', 'documents_required'],
    under_review: ['documents_required', 'approved', 'rejected'],
    resubmitted: ['under_review'],
  },
};

export function assertApplicationStatusTransition(
  currentStatus: ApplicationStatus,
  nextStatus: ApplicationStatus,
  actorRole: ApplicationActorRole,
) {
  const allowedStatuses = APPLICATION_TRANSITIONS[actorRole][currentStatus] ?? [];
  if (!allowedStatuses.includes(nextStatus)) {
    throw new AppError(
      409,
      `Cannot change application status from '${currentStatus}' to '${nextStatus}' as ${actorRole}`,
    );
  }
}

export function getMissingRequestedDocuments(
  requestedDocuments: string[],
  attachedDocumentTypes: string[],
) {
  const attached = new Set(attachedDocumentTypes);
  return requestedDocuments.filter((documentType) => !attached.has(documentType));
}

async function transitionApplicationStatus(params: {
  applicationId: string;
  expectedStatus: ApplicationStatus;
  newStatus: ApplicationStatus;
  actorId: string;
  comment: string;
  adminComments?: string;
  requestedDocuments?: string[];
  riskLevel?: 'low' | 'medium' | 'high';
  submissionSnapshot?: Record<string, unknown>;
}) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.rpc('transition_application_status', {
    p_application_id: params.applicationId,
    p_expected_status: params.expectedStatus,
    p_new_status: params.newStatus,
    p_actor_id: params.actorId,
    p_comment: params.comment,
    p_admin_comments: params.adminComments ?? null,
    p_risk_level: params.riskLevel ?? null,
    p_requested_documents: params.requestedDocuments ?? [],
    p_submission_snapshot: params.submissionSnapshot ?? null,
  });

  if (error) {
    if (error.code === '40001') throw new AppError(409, error.message);
    if (error.code === '42501') throw new AppError(403, error.message);
    throw new AppError(500, error.message || 'Failed to record application status change');
  }

  const { data, error: readError } = await supabase
    .from('applications')
    .select('*')
    .eq('id', params.applicationId)
    .single();
  if (readError || !data) {
    throw new AppError(500, readError?.message || 'Status changed, but application could not be reloaded');
  }
  return data;
}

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
  }

  if (params.documentIds !== undefined) {
    const { error: deleteError } = await supabase
      .from('application_documents')
      .delete()
      .eq('application_id', application.id);
    if (deleteError) throw new AppError(500, deleteError.message);
    if (selectedIds.length > 0) {
      const { error: insertError } = await supabase.from('application_documents').insert(
        selectedIds.map((docId) => ({
          application_id: application.id,
          document_id: docId,
        })),
      );
      if (insertError) throw new AppError(500, insertError.message);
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
  const currentStatus = app.status as ApplicationStatus;
  const nextStatus: ApplicationStatus = currentStatus === 'documents_required' ? 'resubmitted' : 'submitted';
  assertApplicationStatusTransition(currentStatus, nextStatus, 'student');

  const scholarship = app.scholarships as ScholarshipRecord;
  if (!scholarship.is_active || new Date(scholarship.deadline) < new Date(new Date().toISOString().slice(0, 10))) {
    throw new AppError(400, 'Scholarship deadline has passed or scholarship is inactive');
  }

  const [profileResult, detailsResult, documentsResult] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', userId).single(),
    supabase.from('student_details').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('application_documents')
      .select(
        'document_id, student_documents(id, document_type, file_name, mime_type, file_size, verification_status, document_verification_results(extracted_data, verification_result, confidence_score, created_at))',
      )
      .eq('application_id', applicationId),
  ]);

  if (profileResult.error || detailsResult.error || documentsResult.error) {
    throw new AppError(
      500,
      profileResult.error?.message ||
        detailsResult.error?.message ||
        documentsResult.error?.message ||
        'Could not load application submission details',
    );
  }
  const profile = profileResult.data;
  const details = detailsResult.data;
  const attachedRows = documentsResult.data;

  if (!profile?.full_name || !details?.institution || !details?.degree) {
    throw new AppError(400, 'Complete basic personal and academic profile fields before submitting');
  }

  const attachedTypes = (attachedRows ?? [])
    .map((r: { student_documents?: { document_type?: string } | { document_type?: string }[] | null }) => {
      const sd = Array.isArray(r.student_documents) ? r.student_documents[0] : r.student_documents;
      return sd?.document_type ?? '';
    })
    .filter(Boolean);

  if (currentStatus === 'documents_required') {
    const missingRequestedDocuments = getMissingRequestedDocuments(
      app.requested_documents ?? [],
      attachedTypes,
    );
    if (missingRequestedDocuments.length > 0) {
      throw new AppError(
        400,
        `Attach the requested documents before resubmitting: ${missingRequestedDocuments.map((type) => type.replace(/_/g, ' ')).join(', ')}`,
      );
    }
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
  const documentSnapshots = (attachedRows ?? []).map(
    (row: {
      document_id: string;
      student_documents?:
        | {
            id?: string;
            document_type?: string;
            file_name?: string;
            mime_type?: string;
            file_size?: number;
            verification_status?: string;
            document_verification_results?: Array<Record<string, unknown>> | Record<string, unknown> | null;
          }
        | Array<{
            id?: string;
            document_type?: string;
            file_name?: string;
            mime_type?: string;
            file_size?: number;
            verification_status?: string;
            document_verification_results?: Array<Record<string, unknown>> | Record<string, unknown> | null;
          }>
        | null;
    }) => {
      const document = Array.isArray(row.student_documents)
        ? row.student_documents[0]
        : row.student_documents;
      const verification = document?.document_verification_results;
      return {
        id: document?.id ?? row.document_id,
        document_type: document?.document_type ?? 'other',
        file_name: document?.file_name ?? '',
        mime_type: document?.mime_type ?? '',
        file_size: document?.file_size ?? 0,
        verification_status: document?.verification_status ?? 'pending',
        ocr: Array.isArray(verification) ? verification[0] ?? null : verification ?? null,
      };
    },
  );
  const submissionSnapshot = {
    application: {
      id: app.id,
      statement_of_purpose: app.statement_of_purpose,
      answers: app.answers,
      risk_level: risk.riskLevel,
      requested_documents: app.requested_documents ?? [],
    },
    student_profile: profile,
    student_details: details,
    scholarship: {
      id: scholarship.id,
      name: scholarship.name,
      provider: scholarship.provider,
      award_amount: scholarship.award_amount,
      award_currency: scholarship.award_currency,
      eligibility_criteria: scholarship.eligibility_criteria,
      required_documents: scholarship.required_documents,
      deadline: scholarship.deadline,
    },
    documents: documentSnapshots,
  };

  const updated = await transitionApplicationStatus({
    applicationId,
    expectedStatus: currentStatus,
    newStatus: nextStatus,
    actorId: userId,
    comment: nextStatus === 'resubmitted' ? 'Application resubmitted by student' : 'Application submitted by student',
    riskLevel: risk.riskLevel,
    submissionSnapshot,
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

export async function getStudentApplication(userId: string, applicationId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('applications')
    .select(
      '*, scholarships(id, name, provider, award_amount, award_currency, deadline, required_documents), application_documents(document_id, student_documents(id, document_type, file_name, mime_type, file_size, verification_status, created_at, document_verification_results(*))), application_status_history(*)',
    )
    .eq('user_id', userId)
    .eq('id', applicationId)
    .single();

  if (error || !data) throw new AppError(404, 'Application not found');
  return data;
}

export async function adminReviewApplication(params: {
  adminId: string;
  applicationId: string;
  status: 'under_review' | 'documents_required' | 'approved' | 'rejected';
  adminComments?: string;
  requestedDocuments?: string[];
}) {
  const supabase = getSupabaseAdmin();

  const { data: existing, error: findErr } = await supabase
    .from('applications')
    .select('*, scholarships(id, name)')
    .eq('id', params.applicationId)
    .single();

  if (findErr || !existing) throw new AppError(404, 'Application not found');

  const currentStatus = existing.status as ApplicationStatus;
  assertApplicationStatusTransition(currentStatus, params.status, 'admin');
  if (['documents_required', 'rejected'].includes(params.status) && !params.adminComments?.trim()) {
    throw new AppError(
      400,
      params.status === 'rejected'
        ? 'A rejection reason is required'
        : 'Explain which additional documents are required',
    );
  }
  if (params.status === 'documents_required' && !params.requestedDocuments?.length) {
    throw new AppError(400, 'Select at least one document to request');
  }

  const reviewComment =
    params.adminComments?.trim() || `Status changed to ${params.status.replace(/_/g, ' ')}`;
  const historyComment =
    params.status === 'documents_required'
      ? `${reviewComment} Requested documents: ${params.requestedDocuments?.map((type) => type.replace(/_/g, ' ')).join(', ')}.`
      : reviewComment;

  const updated = await transitionApplicationStatus({
    applicationId: params.applicationId,
    expectedStatus: currentStatus,
    newStatus: params.status,
    actorId: params.adminId,
    comment: historyComment,
    adminComments: params.adminComments?.trim(),
    requestedDocuments: params.requestedDocuments,
  });

  return updated;
}
