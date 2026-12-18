import { getSupabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../middleware/errorHandler.js';

function isMissingMigrationError(error: { code?: string; message?: string } | null): boolean {
  return Boolean(
    error &&
    (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      error.message?.includes('Could not find the table') ||
      error.message?.includes('does not exist')
    ),
  );
}

function missingMigrationError(tableName: string): AppError {
  return new AppError(
    503,
    `Database setup is incomplete: table '${tableName}' is missing. Run supabase/migrations/007_rule_based_student_intelligence.sql in the same Supabase project configured by backend/.env.`,
  );
}

export async function getAdditionalInformation(userId: string) {
  const supabase = getSupabaseAdmin();
  const [{ data: additional, error: additionalError }, { data: semesters, error: semesterError }, { data: achievements, error: achievementError }] = await Promise.all([
    supabase.from('student_additional_information').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('student_semester_performance').select('*').eq('user_id', userId).order('semester_number', { ascending: true }),
    supabase.from('student_achievements').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);
  if (additionalError && isMissingMigrationError(additionalError)) {
    return { additional: null, semesters: [], achievements: [], migration_required: true };
  }
  if (semesterError && isMissingMigrationError(semesterError)) {
    return { additional: additional ?? null, semesters: [], achievements: achievements ?? [], migration_required: true };
  }
  if (achievementError && isMissingMigrationError(achievementError)) {
    return { additional: additional ?? null, semesters: semesters ?? [], achievements: [], migration_required: true };
  }
  if (additionalError) throw new AppError(400, additionalError.message);
  if (semesterError) throw new AppError(400, semesterError.message);
  if (achievementError) throw new AppError(400, achievementError.message);
  return {
    additional: additional ?? null,
    semesters: semesters ?? [],
    achievements: achievements ?? [],
    migration_required: false,
  };
}

export async function putAdditionalInformation(userId: string, payload: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();
  const row = { user_id: userId, ...payload };
  const { data, error } = await supabase
    .from('student_additional_information')
    .upsert(row, { onConflict: 'user_id' })
    .select('*')
    .single();
  if (error && isMissingMigrationError(error)) throw missingMigrationError('student_additional_information');
  if (error || !data) throw new AppError(400, error?.message || 'Failed to save additional information');
  return data;
}

export async function listSemesters(userId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('student_semester_performance')
    .select('*')
    .eq('user_id', userId)
    .order('semester_number', { ascending: true });
  if (error) throw new AppError(400, error.message);
  return data ?? [];
}

export async function createSemester(userId: string, payload: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('student_semester_performance')
    .insert({ user_id: userId, ...payload })
    .select('*')
    .single();
  if (error && isMissingMigrationError(error)) throw missingMigrationError('student_semester_performance');
  if (error) throw new AppError(error.code === '23505' ? 409 : 400, error.message);
  return data;
}

export async function updateSemester(userId: string, id: string, payload: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('student_semester_performance')
    .update(payload)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new AppError(400, error.message);
  if (!data) throw new AppError(404, 'Semester record not found');
  return data;
}

export async function deleteSemester(userId: string, id: string) {
  const supabase = getSupabaseAdmin();
  const { error, count } = await supabase
    .from('student_semester_performance')
    .delete({ count: 'exact' })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new AppError(400, error.message);
  if (!count) throw new AppError(404, 'Semester record not found');
  return { id, deleted: true };
}

export async function listAchievements(userId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('student_achievements')
    .select('*')
    .eq('user_id', userId)
    .order('achievement_year', { ascending: false });
  if (error) throw new AppError(400, error.message);
  return data ?? [];
}

export async function createAchievement(userId: string, payload: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('student_achievements')
    .insert({ user_id: userId, ...payload, verification_status: 'pending' })
    .select('*')
    .single();
  if (error && isMissingMigrationError(error)) throw missingMigrationError('student_achievements');
  if (error) throw new AppError(400, error.message);
  return data;
}

export async function updateAchievement(userId: string, id: string, payload: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();
  const update = { ...payload };
  delete update.verification_status;
  const { data, error } = await supabase
    .from('student_achievements')
    .update(update)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new AppError(400, error.message);
  if (!data) throw new AppError(404, 'Achievement record not found');
  return data;
}

export async function deleteAchievement(userId: string, id: string) {
  const supabase = getSupabaseAdmin();
  const { error, count } = await supabase
    .from('student_achievements')
    .delete({ count: 'exact' })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new AppError(400, error.message);
  if (!count) throw new AppError(404, 'Achievement record not found');
  return { id, deleted: true };
}

export async function setAchievementCertificate(
  userId: string,
  achievementId: string,
  certificatePath: string,
  certificateDocumentId: string,
) {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('student_documents')
    .update({ verification_status: 'pending' })
    .eq('id', certificateDocumentId)
    .eq('user_id', userId);
  const { data, error } = await supabase
    .from('student_achievements')
    .update({ certificate_path: certificatePath, verification_status: 'pending' })
    .eq('id', achievementId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) throw new AppError(400, error.message);
  if (!data) throw new AppError(404, 'Achievement record not found');
  return data;
}
