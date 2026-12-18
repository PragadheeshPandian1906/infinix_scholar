import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { ScholarshipRecord } from '../types/domain.js';
import { evaluateEligibility } from './eligibilityService.js';
import { computeProfileCompletion } from './profileService.js';

export type RiskLevel = 'low' | 'medium' | 'high';

/**
 * Transparent rule-based application risk indicator.
 * Never claims predictive ML accuracy.
 */
export function computeApplicationRisk(params: {
  deadline: string;
  requiredDocuments: string[];
  attachedDocumentTypes: string[];
  profileCompletion: number;
  now?: Date;
}): { riskLevel: RiskLevel; reasons: string[] } {
  const now = params.now ?? new Date();
  const dl = new Date(params.deadline);
  const daysLeft = Math.ceil((dl.getTime() - now.getTime()) / 86400000);

  const attachedSet = new Set(params.attachedDocumentTypes);
  const missingDocs = params.requiredDocuments.filter((d) => !attachedSet.has(d));
  const reasons: string[] = [];

  if (missingDocs.length > 0) {
    reasons.push(`Missing required documents: ${missingDocs.map((d) => d.replace(/_/g, ' ')).join(', ')}`);
  }
  if (params.profileCompletion < 70) {
    reasons.push(`Profile completion is ${params.profileCompletion}% (recommended >= 70%)`);
  }
  if (daysLeft <= 7) {
    reasons.push(`Deadline is in ${Math.max(0, daysLeft)} day(s)`);
  }

  if ((missingDocs.length > 0 || params.profileCompletion < 60) && daysLeft <= 10) {
    return { riskLevel: 'high', reasons };
  }
  if (missingDocs.length > 0 || params.profileCompletion < 75) {
    return { riskLevel: 'medium', reasons };
  }
  return {
    riskLevel: 'low',
    reasons: reasons.length ? reasons : ['All required documents attached and profile is well-completed.'],
  };
}

export async function createNotification(input: {
  userId: string;
  type: string;
  title: string;
  message: string;
  relatedScholarshipId?: string;
  relatedApplicationId?: string;
}) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('notifications').insert({
    user_id: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    related_scholarship_id: input.relatedScholarshipId ?? null,
    related_application_id: input.relatedApplicationId ?? null,
  });
  if (error) {
    throw new AppError(500, error.message);
  }
}

export async function syncStudentSmartAlerts(userId: string) {
  const supabase = getSupabaseAdmin();

  const [
    profileResult,
    detailsResult,
    docsResult,
    scholarshipsResult,
    applicationsResult,
    notificationsResult,
  ] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', userId).single(),
    supabase.from('student_details').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('student_documents').select('document_type').eq('user_id', userId),
    supabase.from('scholarships').select('*').eq('is_active', true),
    supabase.from('applications').select('id, scholarship_id, status').eq('user_id', userId),
    supabase
      .from('notifications')
      .select('type, related_scholarship_id, created_at')
      .eq('user_id', userId)
      .gte('created_at', new Date(Date.now() - 3 * 86400000).toISOString()),
  ]);
  const queryError = [
    profileResult.error,
    detailsResult.error,
    docsResult.error,
    scholarshipsResult.error,
    applicationsResult.error,
    notificationsResult.error,
  ].find((error) => error);
  if (queryError) throw new AppError(500, queryError.message);

  const profile = profileResult.data;
  const details = detailsResult.data;
  const docs = docsResult.data;
  const scholarships = scholarshipsResult.data;
  const apps = applicationsResult.data;
  const existingNotifs = notificationsResult.data;

  const recentKeys = new Set(
    (existingNotifs ?? []).map((n) => `${n.type}:${n.related_scholarship_id ?? 'none'}`),
  );
  const uploadedTypes = new Set((docs ?? []).map((d) => d.document_type));
  const appliedSchIds = new Set((apps ?? []).map((a) => a.scholarship_id));
  const completion = computeProfileCompletion(profile?.full_name, profile?.phone, details);

  const alertsToInsert: Array<Record<string, unknown>> = [];

  if (completion < 70 && !recentKeys.has('incomplete_profile:none')) {
    alertsToInsert.push({
      user_id: userId,
      type: 'incomplete_profile',
      title: 'Complete your profile for accurate matches',
      message: `Your profile is ${completion}% complete. Fill in academic and family income details to unlock full eligibility checks.`,
    });
  }

  const now = new Date();
  for (const sch of (scholarships ?? []) as ScholarshipRecord[]) {
    const daysLeft = Math.ceil((new Date(sch.deadline).getTime() - now.getTime()) / 86400000);
    const evalRes = evaluateEligibility(details, sch, now);

    if (
      evalRes.status === 'eligible' &&
      !appliedSchIds.has(sch.id) &&
      !recentKeys.has(`matching_scholarship:${sch.id}`)
    ) {
      alertsToInsert.push({
        user_id: userId,
        type: 'matching_scholarship',
        title: `New eligible match: ${sch.name}`,
        message: `You meet the eligibility criteria for ${sch.name} (Deadline: ${sch.deadline}).`,
        related_scholarship_id: sch.id,
      });
    }

    if (daysLeft >= 0 && daysLeft <= 14 && !appliedSchIds.has(sch.id)) {
      const missingDocs = (sch.required_documents || []).filter((d) => !uploadedTypes.has(d));
      if (missingDocs.length > 0 && !recentKeys.has(`deadline_missing_docs:${sch.id}`)) {
        alertsToInsert.push({
          user_id: userId,
          type: 'deadline_missing_docs',
          title: `Urgent deadline (${daysLeft}d left): ${sch.name}`,
          message: `Missing documents: ${missingDocs.map((d) => d.replace(/_/g, ' ')).join(', ')}.`,
          related_scholarship_id: sch.id,
        });
      }
    }
  }

  if (alertsToInsert.length > 0) {
    const { error } = await supabase.from('notifications').insert(alertsToInsert);
    if (error) throw new AppError(500, error.message);
  }
}

export async function listNotifications(userId: string) {
  await syncStudentSmartAlerts(userId);
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw new AppError(400, error.message);
  return data ?? [];
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) throw new AppError(404, 'Notification not found');
  return data;
}
