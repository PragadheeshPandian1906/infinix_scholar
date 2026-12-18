export type UserRole = 'student' | 'admin';
export type SupportedLanguage = 'en' | 'ta';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  preferredLanguage: SupportedLanguage;
}

export interface StudentDetailsRecord {
  id?: string;
  user_id: string;
  date_of_birth?: string | null;
  address?: string | null;
  state?: string | null;
  district?: string | null;
  institution?: string | null;
  university?: string | null;
  degree?: string | null;
  department?: string | null;
  current_year?: number | null;
  current_semester?: number | null;
  cgpa?: number | null;
  percentage?: number | null;
  previous_academic_performance?: string | null;
  annual_family_income?: number | null;
  parent_occupation?: string | null;
  financial_category?: string | null;
  sports_achievements?: string | null;
  extracurricular_activities?: string | null;
  awards?: string | null;
  certifications?: string | null;
  special_achievements?: string | null;
  profile_completion?: number;
}

export interface ScholarshipRecord {
  id: string;
  name: string;
  provider: string;
  description: string;
  category: string;
  award_amount: number;
  award_currency: string;
  eligibility_criteria: Record<string, unknown>;
  min_cgpa: number | null;
  min_percentage: number | null;
  max_family_income: number | null;
  eligible_courses: string[];
  eligible_states: string[];
  eligible_academic_years: number[];
  required_documents: string[];
  opening_date: string | null;
  deadline: string;
  official_url: string | null;
  application_steps: string | null;
  is_active: boolean;
  is_demo: boolean;
  data_source: 'demo_sample' | 'verified_official';
  created_at?: string;
  updated_at?: string;
}

export type EligibilityStatus = 'eligible' | 'not_eligible' | 'incomplete';
export type CriterionStatus = 'passed' | 'failed' | 'missing';

export interface CriterionEvaluation {
  criterion: string;
  required: string;
  studentValue: string;
  status: CriterionStatus;
  explanation: string;
}

export interface EligibilityEvaluation {
  scholarshipId: string;
  scholarshipName: string;
  status: EligibilityStatus;
  criteria: CriterionEvaluation[];
  missingProfileFields: string[];
  failedReasons: string[];
  summary: string;
}

export interface GapAnalysisResult {
  scholarshipId: string;
  scholarshipName: string;
  eligibilityStatus: EligibilityStatus;
  unmetCriteria: CriterionEvaluation[];
  missingProfileFields: string[];
  requiredDocuments: string[];
  uploadedDocuments: string[];
  missingDocuments: string[];
  nextSteps: string[];
}

export interface RecommendationResult {
  scholarship_id: string;
  scholarship_name: string;
  match_score: number;
  eligibility_status: EligibilityStatus;
  reasons: string[];
  missing_requirements: string[];
  deadline: string;
  score_breakdown: Record<string, number>;
}
