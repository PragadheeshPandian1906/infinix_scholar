export type UserRole = 'student' | 'admin';
export type SupportedLanguage = 'en' | 'ta';
export type EligibilityStatus = 'eligible' | 'not_eligible' | 'incomplete';
export type RiskLevel = 'low' | 'medium' | 'high';
export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'documents_required'
  | 'resubmitted'
  | 'approved'
  | 'rejected';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  preferred_language: SupportedLanguage;
}

export interface StudentDetails {
  user_id?: string;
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

export interface Scholarship {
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
  is_saved?: boolean;
  eligibility_status?: EligibilityStatus;
  eligibility_summary?: string;
  eligibility?: EligibilityEvaluation;
}

export interface CriterionEvaluation {
  criterion: string;
  required: string;
  studentValue: string;
  status: 'passed' | 'failed' | 'missing';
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

export interface GapAnalysis {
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

export interface RecommendationItem {
  scholarship_id: string;
  scholarship_name: string;
  match_score: number;
  eligibility_status: EligibilityStatus;
  reasons: string[];
  missing_requirements: string[];
  deadline: string;
  score_breakdown: Record<string, number>;
}

export interface DocumentVerification {
  id?: string;
  created_at?: string;
  reviewed_at?: string | null;
  extracted_data: Record<string, unknown>;
  raw_text_preview?: string;
  verification_result: 'match' | 'mismatch' | 'incomplete' | 'error';
  confidence_score: number;
  detected_inconsistencies: string[];
  flag_reason?: string | null;
  is_expired?: boolean;
  reviewer_notes?: string | null;
}

export interface StudentDocument {
  id: string;
  user_id: string;
  document_type: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  upload_status: string;
  verification_status: 'pending' | 'verified' | 'flagged' | 'needs_review' | 'rejected';
  created_at: string;
  document_verification_results?: DocumentVerification | DocumentVerification[] | null;
}

export interface ApplicationStatusHistoryItem {
  id: string;
  previous_status: string | null;
  new_status: string;
  comment: string | null;
  created_at: string;
}

export interface ApplicationSubmissionSnapshot {
  id: string;
  version: number;
  submission_status: 'submitted' | 'resubmitted';
  submitted_by: string;
  created_at: string;
  snapshot: {
    application?: {
      statement_of_purpose?: string | null;
      answers?: Record<string, string>;
    };
    student_profile?: {
      full_name?: string | null;
      phone?: string | null;
    };
    student_details?: Partial<StudentDetails> | null;
    scholarship?: {
      name?: string;
      provider?: string;
      award_amount?: number;
      award_currency?: string;
      deadline?: string;
    };
    documents?: Array<{
      id: string;
      document_type: string;
      file_name: string;
      verification_status: string;
    }>;
  };
}

export interface ScholarshipApplication {
  id: string;
  user_id: string;
  scholarship_id: string;
  status: ApplicationStatus;
  statement_of_purpose?: string | null;
  answers?: Record<string, string>;
  admin_comments?: string | null;
  requested_documents?: string[];
  risk_level: RiskLevel;
  submitted_at?: string | null;
  created_at: string;
  updated_at: string;
  scholarships?: Scholarship;
  profiles?: { id: string; full_name: string; email: string; phone?: string | null };
  application_documents?: Array<{
    document_id: string;
    student_documents?: StudentDocument & {
      document_verification_results?: DocumentVerification | DocumentVerification[] | null;
    };
  }>;
  application_status_history?: ApplicationStatusHistoryItem[];
  application_submission_snapshots?: ApplicationSubmissionSnapshot[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  related_scholarship_id?: string | null;
  related_application_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ChatMessageItem {
  id?: string;
  session_id?: string;
  role: 'user' | 'assistant';
  language: SupportedLanguage;
  content: string;
  sources?: Array<{
    scholarship_id: string;
    name: string;
    source: string;
    deadline: string;
    official_url?: string | null;
  }>;
  created_at?: string;
}

export interface StudentAdditionalInformation {
  id?: string;
  user_id?: string;
  active_backlogs?: number | null;
  historical_backlogs?: number | null;
  attendance_percentage?: number | null;
  family_members_count?: number | null;
  earning_members_count?: number | null;
  dependents_count?: number | null;
  siblings_studying_count?: number | null;
  monthly_household_expenses?: number | null;
  career_goals?: string | null;
  leadership_experience?: string | null;
  volunteer_experience?: string | null;
  special_circumstances?: string | null;
}

export interface SemesterPerformance {
  id: string;
  user_id: string;
  semester_number: number;
  cgpa: number;
  academic_year?: string | null;
  created_at?: string;
}

export interface StudentAchievement {
  id: string;
  user_id: string;
  title: string;
  category: string;
  achievement_level: string;
  achievement_year: number;
  description?: string | null;
  certificate_path?: string | null;
  verification_status: 'pending' | 'verified' | 'rejected';
  created_at?: string;
}

export interface ReadinessResult {
  application_id: string;
  student_name: string;
  scholarship_name: string;
  readiness_score: number;
  maximum_score: number;
  readiness_category: string;
  category_breakdown: Record<string, { score: number; maximum: number; details: string[] }>;
  eligibility_status: EligibilityStatus;
  eligibility: EligibilityEvaluation;
  strengths: string[];
  areas_to_improve: string[];
  missing_information: string[];
  assessment_status: 'Complete' | 'Incomplete Assessment';
  assessment_date: string;
  rule_version: string;
}

export interface SegmentResult {
  student_id: string;
  student_name: string;
  primary_segment: string;
  matching_segments: string[];
  reasoning: Record<string, string>;
  assessment_timestamp: string;
  rule_version: string;
}
