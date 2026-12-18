import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { adminReviewApplication } from '../services/applicationService.js';
import { createNotification } from '../services/notificationService.js';
import { applicationReviewSchema, scholarshipInputSchema } from '../validators/schemas.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

// Admin Dashboard Overview & Analytics
router.get('/overview', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const range = typeof req.query.range === 'string' ? req.query.range : 'all';
  const startQuery = typeof req.query.start === 'string' ? req.query.start : '';
  const endQuery = typeof req.query.end === 'string' ? req.query.end : '';
  const now = new Date();

  let start: Date | null = null;
  if (range === '7d') start = new Date(now.getTime() - 7 * 86400000);
  if (range === '30d') start = new Date(now.getTime() - 30 * 86400000);
  if (range === '90d') start = new Date(now.getTime() - 90 * 86400000);
  if (range === 'year') start = new Date(now.getFullYear(), 0, 1);
  if (range === 'custom' && startQuery) {
    const parsed = new Date(`${startQuery}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) start = parsed;
  }

  let end: Date | null = null;
  if (range === 'custom' && endQuery) {
    const parsed = new Date(`${endQuery}T23:59:59.999`);
    if (!Number.isNaN(parsed.getTime())) end = parsed;
  }

  const [
    { count: totalStudents },
    { data: studentProfiles },
    { data: studentDetails },
    { data: scholarships },
    { data: applications },
  ] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'student'),
    supabase.from('profiles').select('id').eq('role', 'student'),
    supabase.from('student_details').select('user_id, profile_completion'),
    supabase.from('scholarships').select('id, name, is_active, deadline'),
    supabase
      .from('applications')
      .select('id, user_id, status, scholarship_id, created_at')
      .order('created_at', { ascending: true }),
  ]);

  const allApps = applications ?? [];
  const inRange = allApps.filter((app) => {
    const created = new Date(app.created_at);
    if (start && created < start) return false;
    if (end && created > end) return false;
    return true;
  });

  const statusDistribution: Record<string, number> = {
    draft: 0,
    submitted: 0,
    under_review: 0,
    documents_required: 0,
    resubmitted: 0,
    approved: 0,
    rejected: 0,
  };
  const byScholarshipCount: Record<string, number> = {};
  const byScholarshipStatus: Record<string, Record<string, number>> = {};
  const trendByDate: Record<string, number> = {};

  for (const app of inRange) {
    statusDistribution[app.status] = (statusDistribution[app.status] || 0) + 1;
    byScholarshipCount[app.scholarship_id] = (byScholarshipCount[app.scholarship_id] || 0) + 1;
    byScholarshipStatus[app.scholarship_id] ??= {};
    byScholarshipStatus[app.scholarship_id][app.status] =
      (byScholarshipStatus[app.scholarship_id][app.status] || 0) + 1;
    const day = String(app.created_at).slice(0, 10);
    trendByDate[day] = (trendByDate[day] || 0) + 1;
  }

  const schRows = scholarships ?? [];
  const schNameById = new Map(schRows.map((s) => [s.id, s.name]));
  const applicationsByScholarship = Object.entries(byScholarshipCount)
    .map(([scholarshipId, count]) => ({
      scholarship_id: scholarshipId,
      scholarship_name: schNameById.get(scholarshipId) || 'Unknown Scholarship',
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const scholarshipPerformance = applicationsByScholarship.map((item) => {
    const status = byScholarshipStatus[item.scholarship_id] || {};
    const pending =
      (status.submitted || 0) +
      (status.under_review || 0) +
      (status.documents_required || 0) +
      (status.resubmitted || 0) +
      (status.draft || 0);
    return {
      ...item,
      approved: status.approved || 0,
      rejected: status.rejected || 0,
      pending,
    };
  });

  const pendingApplications =
    (statusDistribution.submitted || 0) +
    (statusDistribution.under_review || 0) +
    (statusDistribution.documents_required || 0) +
    (statusDistribution.resubmitted || 0);
  const approvedApplications = statusDistribution.approved || 0;
  const rejectedApplications = statusDistribution.rejected || 0;
  const decidedApplications = approvedApplications + rejectedApplications;
  const approvalRate = decidedApplications > 0
    ? Math.round((approvedApplications / decidedApplications) * 100)
    : 0;

  const studentRows = studentProfiles ?? [];
  const detailRows = studentDetails ?? [];
  const completeUserIds = new Set(
    detailRows
      .filter((detail) => Number(detail.profile_completion ?? 0) >= 100)
      .map((detail) => detail.user_id),
  );
  const studentsWhoApplied = new Set(inRange.map((app) => app.user_id)).size;
  const completedProfiles = studentRows.filter((student) => completeUserIds.has(student.id)).length;
  const expiredScholarships = schRows.filter(
    (scholarship) =>
      !scholarship.is_active ||
      (scholarship.deadline && new Date(scholarship.deadline) < new Date(new Date().toISOString().slice(0, 10))),
  ).length;

  res.json({
    success: true,
    data: {
      summary: {
        total_students: totalStudents ?? studentRows.length,
        completed_profiles: completedProfiles,
        incomplete_profiles: Math.max(0, (totalStudents ?? studentRows.length) - completedProfiles),
        students_who_applied: studentsWhoApplied,
        total_scholarships: schRows.length,
        active_scholarships: schRows.filter((scholarship) => scholarship.is_active).length,
        expired_scholarships: expiredScholarships,
        scholarships_receiving_applications: applicationsByScholarship.length,
        total_applications: inRange.length,
        submitted_applications: statusDistribution.submitted || 0,
        under_review_applications: statusDistribution.under_review || 0,
        approved_applications: approvedApplications,
        rejected_applications: rejectedApplications,
        pending_applications: pendingApplications,
        documents_required_applications: statusDistribution.documents_required || 0,
        draft_applications: statusDistribution.draft || 0,
        resubmitted_applications: statusDistribution.resubmitted || 0,
        approval_rate: approvalRate,
      },
      analytics: {
        status_distribution: statusDistribution,
        applications_by_scholarship: applicationsByScholarship,
        most_popular_scholarships: applicationsByScholarship.slice(0, 10),
        scholarship_performance: scholarshipPerformance,
        application_trends: Object.entries(trendByDate)
          .map(([date, count]) => ({ date, count }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      },
    },
  });
});

// Student Management
router.get('/students', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const { data: students, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, created_at, student_details(*)')
    .eq('role', 'student')
    .order('created_at', { ascending: false });

  if (error) throw new AppError(400, error.message);

  let rows = students ?? [];
  if (search) {
    rows = rows.filter(
      (s) =>
        (s.full_name || '').toLowerCase().includes(search) ||
        (s.email || '').toLowerCase().includes(search),
    );
  }
  res.json({ success: true, data: rows });
});

router.get('/students/:id', async (req, res) => {
  const studentId = String(req.params.id);
  const supabase = getSupabaseAdmin();

  const [{ data: profile, error }, { data: details }, { data: documents }, { data: applications }] =
    await Promise.all([
      supabase.from('profiles').select('id, email, full_name, phone, created_at').eq('id', studentId).single(),
      supabase.from('student_details').select('*').eq('user_id', studentId).maybeSingle(),
      supabase
        .from('student_documents')
        .select('*, document_verification_results(*)')
        .eq('user_id', studentId),
      supabase
        .from('applications')
        .select('*, scholarships(name, category, deadline)')
        .eq('user_id', studentId)
        .order('created_at', { ascending: false }),
    ]);

  if (error || !profile) throw new AppError(404, 'Student not found');
  res.json({
    success: true,
    data: {
      profile,
      details,
      documents: documents ?? [],
      applications: applications ?? [],
    },
  });
});

// Scholarship Management (Admin CRUD)
router.get('/scholarships', async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('scholarships')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new AppError(400, error.message);
  res.json({ success: true, data: data ?? [] });
});

router.post('/scholarships', async (req, res) => {
  const parsed = scholarshipInputSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('scholarships')
    .insert({
      ...parsed,
      official_url: parsed.official_url || null,
      created_by: req.user!.id,
    })
    .select('*')
    .single();

  if (error) throw new AppError(400, error.message);
  res.status(201).json({ success: true, data });
});

router.put('/scholarships/:id', async (req, res) => {
  const parsed = scholarshipInputSchema.partial().parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('scholarships')
    .update({
      ...parsed,
      official_url: parsed.official_url === '' ? null : parsed.official_url,
    })
    .eq('id', String(req.params.id))
    .select('*')
    .single();

  if (error || !data) throw new AppError(404, error?.message || 'Scholarship not found');
  res.json({ success: true, data });
});

router.delete('/scholarships/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const hardDelete = req.query.hard === 'true';
  const id = String(req.params.id);

  if (hardDelete) {
    const { error } = await supabase.from('scholarships').delete().eq('id', id);
    if (error) throw new AppError(400, error.message);
    res.json({ success: true, data: { deleted: true, id } });
    return;
  }

  const { data, error } = await supabase
    .from('scholarships')
    .update({ is_active: false })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) throw new AppError(404, 'Scholarship not found');
  res.json({ success: true, data });
});

// Application Review
router.get('/applications', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const status = typeof req.query.status === 'string' ? req.query.status : '';

  let query = supabase
    .from('applications')
    .select(
      '*, profiles!applications_user_id_fkey(id, full_name, email), scholarships(id, name, category, award_amount, deadline)',
    )
    .order('updated_at', { ascending: false });

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) throw new AppError(400, error.message);
  res.json({ success: true, data: data ?? [] });
});

router.get('/applications/:id', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const id = String(req.params.id);

  const { data: app, error } = await supabase
    .from('applications')
    .select(
      '*, profiles!applications_user_id_fkey(id, full_name, email, phone), scholarships(*), application_documents(document_id, student_documents(*, document_verification_results(*))), application_status_history(*), application_submission_snapshots(*)',
    )
    .eq('id', id)
    .single();

  if (error || !app) throw new AppError(404, 'Application not found');

  const { data: studentDetails } = await supabase
    .from('student_details')
    .select('*')
    .eq('user_id', app.user_id)
    .maybeSingle();

  res.json({ success: true, data: { ...app, student_details: studentDetails } });
});

router.patch('/applications/:id/review', async (req, res) => {
  const parsed = applicationReviewSchema.parse(req.body);
  const updated = await adminReviewApplication({
    adminId: req.user!.id,
    applicationId: String(req.params.id),
    status: parsed.status,
    adminComments: parsed.admin_comments,
    requestedDocuments: parsed.requested_documents,
  });
  res.json({ success: true, data: updated });
});

// Manual Document Verification Review
const documentAdminVerifySchema = z.object({
  verification_status: z.enum(['verified', 'flagged', 'needs_review', 'rejected']),
  reviewer_notes: z.string().max(1000).optional(),
});

router.patch('/documents/:id/verify', async (req, res) => {
  const parsed = documentAdminVerifySchema.parse(req.body);
  const docId = String(req.params.id);
  const supabase = getSupabaseAdmin();

  const { data: doc, error: docErr } = await supabase
    .from('student_documents')
    .update({ verification_status: parsed.verification_status })
    .eq('id', docId)
    .select('*')
    .single();

  if (docErr || !doc) throw new AppError(404, 'Document not found');

  await supabase
    .from('document_verification_results')
    .update({
      reviewed_by: req.user!.id,
      reviewer_notes: parsed.reviewer_notes ?? null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('document_id', docId);

  await createNotification({
    userId: doc.user_id,
    type: 'document_review',
    title: `Document ${parsed.verification_status.replace(/_/g, ' ')}: ${doc.file_name}`,
    message:
      parsed.reviewer_notes ||
      `Admin marked your ${doc.document_type.replace(/_/g, ' ')} as '${parsed.verification_status}'.`,
  });

  res.json({ success: true, data: doc });
});

export default router;
