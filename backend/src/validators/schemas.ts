import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  full_name: z.string().min(2).max(120),
  phone: z.string().max(20).optional(),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().min(2).max(120).optional(),
  phone: z.string().max(20).nullable().optional(),
  preferred_language: z.enum(['en', 'ta']).optional(),
  date_of_birth: z.string().nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  state: z.string().max(100).nullable().optional(),
  district: z.string().max(100).nullable().optional(),
  institution: z.string().max(200).nullable().optional(),
  university: z.string().max(200).nullable().optional(),
  degree: z.string().max(120).nullable().optional(),
  department: z.string().max(120).nullable().optional(),
  current_year: z.coerce.number().int().min(1).max(8).nullable().optional(),
  current_semester: z.coerce.number().int().min(1).max(16).nullable().optional(),
  cgpa: z.coerce.number().min(0).max(10).nullable().optional(),
  percentage: z.coerce.number().min(0).max(100).nullable().optional(),
  previous_academic_performance: z.string().max(1000).nullable().optional(),
  annual_family_income: z.coerce.number().min(0).nullable().optional(),
  parent_occupation: z.string().max(120).nullable().optional(),
  financial_category: z.string().max(60).nullable().optional(),
  sports_achievements: z.string().max(1000).nullable().optional(),
  extracurricular_activities: z.string().max(1000).nullable().optional(),
  awards: z.string().max(1000).nullable().optional(),
  certifications: z.string().max(1000).nullable().optional(),
  special_achievements: z.string().max(1000).nullable().optional(),
});

export const scholarshipInputSchema = z.object({
  name: z.string().min(3).max(200),
  provider: z.string().min(2).max(200),
  description: z.string().min(10).max(4000),
  category: z.string().min(2).max(80),
  award_amount: z.coerce.number().min(0),
  award_currency: z.string().max(10).default('INR'),
  eligibility_criteria: z.record(z.string(), z.unknown()).default({}),
  min_cgpa: z.coerce.number().min(0).max(10).nullable().optional(),
  min_percentage: z.coerce.number().min(0).max(100).nullable().optional(),
  max_family_income: z.coerce.number().min(0).nullable().optional(),
  eligible_courses: z.array(z.string()).default([]),
  eligible_states: z.array(z.string()).default([]),
  eligible_academic_years: z.array(z.coerce.number().int()).default([]),
  required_documents: z.array(z.string()).default([]),
  opening_date: z.string().nullable().optional(),
  deadline: z.string().min(8),
  official_url: z.string().url().nullable().optional().or(z.literal('')),
  application_steps: z.string().max(3000).nullable().optional(),
  is_active: z.boolean().default(true),
  is_demo: z.boolean().default(false),
  data_source: z.enum(['demo_sample', 'verified_official']).default('verified_official'),
});

export const documentTypeEnum = z.enum([
  'identity_proof',
  'marksheet',
  'income_certificate',
]);

export const applicationDraftSchema = z.object({
  scholarship_id: z.string().uuid(),
  statement_of_purpose: z.string().max(6000).optional(),
  answers: z.record(z.string(), z.string()).optional(),
  document_ids: z.array(z.string().uuid()).optional(),
});

export const applicationReviewSchema = z.object({
  status: z.enum(['under_review', 'documents_required', 'approved', 'rejected']),
  admin_comments: z.string().max(2000).optional(),
  requested_documents: z
    .array(documentTypeEnum)
    .max(3)
    .refine((documents) => new Set(documents).size === documents.length, 'Documents must be unique')
    .optional(),
});

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  language: z.enum(['en', 'ta']).default('en'),
  session_id: z.string().uuid().optional(),
});

export const writingAssistantSchema = z.object({
  scholarship_id: z.string().uuid().optional(),
  task_type: z.enum([
    'statement_of_purpose',
    'application_answer',
    'achievement_description',
    'personal_introduction',
    'financial_hardship_explanation',
  ]),
  prompt_question: z.string().max(1000).optional(),
  language: z.enum(['en', 'ta']).default('en'),
});

export const additionalInformationSchema = z.object({
  active_backlogs: z.coerce.number().int().min(0).max(100).nullable().optional(),
  historical_backlogs: z.coerce.number().int().min(0).max(100).nullable().optional(),
  attendance_percentage: z.coerce.number().min(0).max(100).nullable().optional(),
  family_members_count: z.coerce.number().int().min(1).max(100).nullable().optional(),
  earning_members_count: z.coerce.number().int().min(0).max(100).optional(),
  dependents_count: z.coerce.number().int().min(0).max(100).optional(),
  siblings_studying_count: z.coerce.number().int().min(0).max(100).optional(),
  monthly_household_expenses: z.coerce.number().min(0).nullable().optional(),
  career_goals: z.string().max(2000).nullable().optional(),
  leadership_experience: z.string().max(2000).nullable().optional(),
  volunteer_experience: z.string().max(2000).nullable().optional(),
  special_circumstances: z.string().max(2000).nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.family_members_count != null) {
    if (value.earning_members_count != null && value.earning_members_count > value.family_members_count) {
      ctx.addIssue({ code: 'custom', path: ['earning_members_count'], message: 'Earning members cannot exceed family members' });
    }
    if (value.dependents_count != null && value.dependents_count > value.family_members_count) {
      ctx.addIssue({ code: 'custom', path: ['dependents_count'], message: 'Dependents cannot exceed family members' });
    }
  }
});

export const semesterPerformanceSchema = z.object({
  semester_number: z.coerce.number().int().min(1).max(16),
  cgpa: z.coerce.number().min(0).max(10),
  academic_year: z.string().max(20).nullable().optional(),
});

export const achievementSchema = z.object({
  title: z.string().min(1).max(200),
  category: z.enum(['Academic','Sports','Cultural','Technical','Leadership','Social Service','Other']),
  achievement_level: z.enum(['College','District','State','National','International','Certification / Grade']),
  achievement_year: z.coerce.number().int().min(1900).max(2100),
  description: z.string().max(2000).nullable().optional(),
  certificate_path: z.string().max(1000).nullable().optional(),
  verification_status: z.enum(['pending','verified','rejected']).optional(),
});
