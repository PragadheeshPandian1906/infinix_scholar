import { getSupabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ScholarshipRecord, StudentDetailsRecord } from '../../types/domain.js';
import { assignStudentSegments, calculateApplicationReadiness, ReadinessResult, SegmentResult } from './rules.js';

export async function getReadinessList() {
  const supabase = getSupabaseAdmin();
  const { data: applications, error } = await supabase
    .from('applications')
    .select('id, user_id, scholarship_id, profiles!applications_user_id_fkey(full_name), scholarships(*)')
    .order('updated_at', { ascending: false });
  if (error) throw new AppError(400, error.message);

  const results = await Promise.all((applications ?? []).map(async (app) => {
    const result = await calculateReadinessForApplication(app.id);
    return result;
  }));
  return results;
}

export async function calculateReadinessForApplication(applicationId: string): Promise<ReadinessResult> {
  const supabase = getSupabaseAdmin();
  const { data: app, error } = await supabase
    .from('applications')
    .select('id, user_id, scholarships(*), profiles!applications_user_id_fkey(full_name), application_documents(document_id, student_documents(document_type, verification_status))')
    .eq('id', applicationId)
    .single();
  if (error || !app) throw new AppError(404, 'Application not found');
  const appRow: any = app;

  const [{ data: details }, { data: additional }, { data: semesters }, { data: achievements }] = await Promise.all([
    supabase.from('student_details').select('*').eq('user_id', appRow.user_id).maybeSingle(),
    supabase.from('student_additional_information').select('*').eq('user_id', appRow.user_id).maybeSingle(),
    supabase.from('student_semester_performance').select('*').eq('user_id', appRow.user_id).order('semester_number', { ascending: true }),
    supabase.from('student_achievements').select('*').eq('user_id', appRow.user_id),
  ]);

  const profile = details as Partial<StudentDetailsRecord> | null;
  const profileName = Array.isArray(appRow.profiles) ? appRow.profiles[0]?.full_name : appRow.profiles?.full_name;
  const applicationDocuments = (appRow.application_documents ?? []).map((row: any) => {
    const doc = Array.isArray(row.student_documents) ? row.student_documents[0] : row.student_documents;
    return { document_type: doc?.document_type ?? '', verification_status: doc?.verification_status ?? 'pending' };
  });
  const result = calculateApplicationReadiness({
    applicationId: appRow.id,
    studentName: profileName || 'Unnamed Student',
    student: profile,
    additional: additional ?? null,
    semesters: (semesters ?? []).map((row) => ({ semester_number: Number(row.semester_number), cgpa: Number(row.cgpa) })),
    achievements: (achievements ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      achievement_level: row.achievement_level,
      verification_status: row.verification_status,
    })),
    scholarship: appRow.scholarships as unknown as ScholarshipRecord,
    applicationDocuments,
  });

  await supabase.from('rule_assessment_results').upsert({
    student_id: appRow.user_id,
    application_id: appRow.id,
    assessment_type: 'readiness',
    result,
    rule_version: result.rule_version,
  }, { onConflict: 'application_id,assessment_type,rule_version' });
  return result;
}

export async function getSegmentationList(): Promise<SegmentResult[]> {
  const supabase = getSupabaseAdmin();
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .eq('role', 'student')
    .order('full_name', { ascending: true });
  if (error) throw new AppError(400, error.message);
  return Promise.all((profiles ?? []).map((profile) => calculateSegmentationForStudent(profile.id, profile.full_name)));
}

export async function calculateSegmentationForStudent(studentId: string, knownName?: string): Promise<SegmentResult> {
  const supabase = getSupabaseAdmin();
  const [{ data: profile }, { data: details }, { data: additional }, { data: semesters }, { data: achievements }] =
    await Promise.all([
      supabase.from('profiles').select('full_name').eq('id', studentId).maybeSingle(),
      supabase.from('student_details').select('*').eq('user_id', studentId).maybeSingle(),
      supabase.from('student_additional_information').select('*').eq('user_id', studentId).maybeSingle(),
      supabase.from('student_semester_performance').select('*').eq('user_id', studentId).order('semester_number', { ascending: true }),
      supabase.from('student_achievements').select('*').eq('user_id', studentId),
    ]);
  if (!profile && !knownName) throw new AppError(404, 'Student not found');

  const result = assignStudentSegments({
    student_id: studentId,
    student_name: knownName || profile?.full_name || 'Unnamed Student',
    student: (details as Partial<StudentDetailsRecord>) ?? null,
    additional: additional ?? null,
    semesters: (semesters ?? []).map((row) => ({ semester_number: Number(row.semester_number), cgpa: Number(row.cgpa) })),
    achievements: (achievements ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      achievement_level: row.achievement_level,
      verification_status: row.verification_status,
    })),
  });
  await supabase.from('rule_assessment_results').insert({
    student_id: studentId,
    application_id: null,
    assessment_type: 'segmentation',
    result,
    rule_version: result.rule_version,
  });
  return result;
}
