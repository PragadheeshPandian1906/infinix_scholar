import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { StudentDetailsRecord } from '../types/domain.js';

const COMPLETION_FIELDS: Array<keyof StudentDetailsRecord> = [
  'date_of_birth',
  'address',
  'state',
  'district',
  'institution',
  'university',
  'degree',
  'department',
  'current_year',
  'current_semester',
  'cgpa',
  'percentage',
  'annual_family_income',
  'parent_occupation',
  'financial_category',
  'extracurricular_activities',
];

export function computeProfileCompletion(
  fullName: string | undefined,
  phone: string | undefined | null,
  details: Partial<StudentDetailsRecord> | null | undefined,
): number {
  let filled = 0;
  const total = COMPLETION_FIELDS.length + 2; // full_name + phone + detail fields
  if (fullName && fullName.trim().length > 0) filled += 1;
  if (phone && phone.trim().length > 0) filled += 1;

  if (details) {
    for (const key of COMPLETION_FIELDS) {
      const value = details[key];
      if (value !== null && value !== undefined && String(value).trim() !== '') {
        filled += 1;
      }
    }
  }
  return Math.round((filled / total) * 100);
}

export async function getStudentProfile(userId: string) {
  const supabase = getSupabaseAdmin();

  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, role, preferred_language, created_at, updated_at')
    .eq('id', userId)
    .single();

  if (profileErr || !profile) {
    throw new AppError(404, 'Profile not found');
  }

  const { data: details } = await supabase
    .from('student_details')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  const completion = computeProfileCompletion(profile.full_name, profile.phone, details);

  return {
    profile,
    details: details ?? null,
    profile_completion: completion,
  };
}

export async function upsertStudentProfile(userId: string, payload: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();

  const profileUpdates: Record<string, unknown> = {};
  if (payload.full_name !== undefined) profileUpdates.full_name = payload.full_name;
  if (payload.phone !== undefined) profileUpdates.phone = payload.phone;
  if (payload.preferred_language !== undefined) {
    profileUpdates.preferred_language = payload.preferred_language;
  }

  if (Object.keys(profileUpdates).length > 0) {
    const { error: profErr } = await supabase
      .from('profiles')
      .update(profileUpdates)
      .eq('id', userId);
    if (profErr) {
      throw new AppError(400, `Failed to update profile: ${profErr.message}`);
    }
  }

  const detailFields: Array<keyof StudentDetailsRecord> = [
    'date_of_birth',
    'address',
    'state',
    'district',
    'institution',
    'university',
    'degree',
    'department',
    'current_year',
    'current_semester',
    'cgpa',
    'percentage',
    'previous_academic_performance',
    'annual_family_income',
    'parent_occupation',
    'financial_category',
    'sports_achievements',
    'extracurricular_activities',
    'awards',
    'certifications',
    'special_achievements',
  ];

  const detailUpdates: Record<string, unknown> = { user_id: userId };
  for (const field of detailFields) {
    if (payload[field] !== undefined) {
      detailUpdates[field] = payload[field] === '' ? null : payload[field];
    }
  }

  // Fetch current profile + details to compute accurate completion score
  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('full_name, phone')
    .eq('id', userId)
    .single();

  const { data: existingDetails } = await supabase
    .from('student_details')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  const mergedDetails = { ...(existingDetails ?? {}), ...detailUpdates };
  const completion = computeProfileCompletion(
    currentProfile?.full_name,
    currentProfile?.phone,
    mergedDetails,
  );

  detailUpdates.profile_completion = completion;

  const { error: detailErr } = await supabase
    .from('student_details')
    .upsert(detailUpdates, { onConflict: 'user_id' });

  if (detailErr) {
    throw new AppError(400, `Failed to save student details: ${detailErr.message}`);
  }

  return getStudentProfile(userId);
}
