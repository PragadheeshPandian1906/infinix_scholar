import { EligibilityEvaluation, ScholarshipRecord, StudentDetailsRecord } from '../../types/domain.js';
import { evaluateEligibility } from '../../services/eligibilityService.js';

export const RULE_VERSION = '1.0.0';

export interface AdditionalInformation {
  active_backlogs?: number | null;
  historical_backlogs?: number | null;
  attendance_percentage?: number | null;
  family_members_count?: number | null;
  earning_members_count?: number | null;
  dependents_count?: number | null;
  siblings_studying_count?: number | null;
  monthly_household_expenses?: number | null;
}

export interface SemesterRecord {
  semester_number: number;
  cgpa: number;
}

export interface AchievementRecord {
  id?: string;
  title: string;
  achievement_level: string;
  verification_status: 'pending' | 'verified' | 'rejected';
}

export interface DocumentRecord {
  document_type: string;
  verification_status: string;
}

export interface ReadinessInput {
  student: Partial<StudentDetailsRecord> | null;
  additional: AdditionalInformation | null;
  semesters: SemesterRecord[];
  achievements: AchievementRecord[];
  scholarship: ScholarshipRecord;
  applicationDocuments: DocumentRecord[];
  studentName: string;
  applicationId: string;
}

export interface CategoryScore {
  score: number;
  maximum: number;
  details: string[];
}

export interface ReadinessResult {
  application_id: string;
  student_name: string;
  scholarship_name: string;
  readiness_score: number;
  maximum_score: 100;
  readiness_category: string;
  category_breakdown: Record<string, CategoryScore>;
  eligibility_status: EligibilityEvaluation['status'];
  eligibility: EligibilityEvaluation;
  strengths: string[];
  areas_to_improve: string[];
  missing_information: string[];
  assessment_status: 'Complete' | 'Incomplete Assessment';
  assessment_date: string;
  rule_version: string;
}

export function calculateAcademicScore(
  student: Partial<StudentDetailsRecord> | null,
  additional: AdditionalInformation | null,
  semesters: SemesterRecord[],
): { score: number; maximum: 30; details: string[]; missing: string[] } {
  const details: string[] = [];
  const missing: string[] = [];
  let score = 0;

  const cgpa = student?.cgpa != null ? Number(student.cgpa) : null;
  const percentage = student?.percentage != null ? Number(student.percentage) : null;
  if (cgpa != null) {
    score = cgpa >= 9 ? 30 : cgpa >= 8 ? 25 : cgpa >= 7 ? 20 : cgpa >= 6 ? 15 : cgpa >= 5 ? 10 : 5;
    details.push(`CGPA ${cgpa.toFixed(2)} contributes ${score}/30.`);
  } else if (percentage != null) {
    score = percentage >= 90 ? 30 : percentage >= 80 ? 25 : percentage >= 70 ? 20 : percentage >= 60 ? 15 : percentage >= 50 ? 10 : 5;
    details.push(`Percentage ${percentage.toFixed(2)}% contributes ${score}/30.`);
  } else if (semesters.length > 0) {
    const average = semesters.reduce((sum, row) => sum + Number(row.cgpa), 0) / semesters.length;
    score = average >= 9 ? 30 : average >= 8 ? 25 : average >= 7 ? 20 : average >= 6 ? 15 : average >= 5 ? 10 : 5;
    details.push(`Semester CGPA average ${average.toFixed(2)} contributes ${score}/30.`);
  } else {
    missing.push('CGPA or percentage');
  }

  const sorted = [...semesters].sort((a, b) => a.semester_number - b.semester_number);
  if (sorted.length >= 2 && sorted[sorted.length - 1].cgpa - sorted[0].cgpa >= 0.5) {
    score += 2;
    details.push('Improving semester CGPA adds 2 marks.');
  }

  const activeBacklogs = additional?.active_backlogs;
  if (activeBacklogs != null) {
    if (activeBacklogs > 0) {
      const deduction = 5 + Math.max(0, activeBacklogs - 1);
      score -= deduction;
      details.push(`${activeBacklogs} active backlog(s) deduct ${deduction} marks.`);
    }
  } else {
    missing.push('Active backlog count');
  }
  const historicalBacklogs = additional?.historical_backlogs;
  if (historicalBacklogs != null && historicalBacklogs > 0) {
    const deduction = Math.min(3, historicalBacklogs);
    score -= deduction;
    details.push(`${historicalBacklogs} historical backlog(s) deduct ${deduction} marks.`);
  }

  const attendance = additional?.attendance_percentage;
  if (attendance != null) {
    if (attendance < 60) {
      score -= 5;
      details.push(`Attendance ${attendance}% deducts 5 marks.`);
    } else if (attendance < 75) {
      score -= 2;
      details.push(`Attendance ${attendance}% deducts 2 marks.`);
    } else {
      details.push(`Attendance ${attendance}% meets the 75% benchmark.`);
    }
  } else {
    missing.push('Attendance percentage');
  }

  score = Math.max(0, Math.min(30, score));
  return { score, maximum: 30, details, missing };
}

export function calculateFinancialNeedScore(
  student: Partial<StudentDetailsRecord> | null,
  additional: AdditionalInformation | null,
): { score: number; maximum: 25; details: string[]; missing: string[] } {
  const details: string[] = [];
  const missing: string[] = [];
  const income = student?.annual_family_income != null ? Number(student.annual_family_income) : null;
  if (income == null) {
    missing.push('Annual family income');
    return { score: 0, maximum: 25, details: ['Annual family income is not available.'], missing };
  }

  let score =
    income < 100000 ? 25 :
    income <= 200000 ? 22 :
    income <= 300000 ? 18 :
    income <= 500000 ? 12 : 5;
  details.push(`Annual family income ₹${income.toLocaleString('en-IN')} contributes ${score}/25.`);

  const members = additional?.family_members_count;
  if (members != null && members > 0) {
    const perCapita = income / members;
    if (perCapita <= 25000) {
      score += 3;
      details.push(`Income per capita ₹${Math.round(perCapita).toLocaleString('en-IN')} adds 3 marks.`);
    } else if (perCapita > 100000) {
      score -= 3;
      details.push(`Income per capita ₹${Math.round(perCapita).toLocaleString('en-IN')} deducts 3 marks.`);
    }
  } else {
    missing.push('Family member count');
  }

  const dependents = additional?.dependents_count;
  const siblings = additional?.siblings_studying_count;
  if (dependents != null && dependents >= 3) {
    score += 1;
    details.push('Three or more dependents add 1 mark.');
  }
  if (siblings != null && siblings >= 2) {
    score += 1;
    details.push('Two or more studying siblings add 1 mark.');
  }

  score = Math.max(0, Math.min(25, score));
  return { score, maximum: 25, details, missing };
}

export function calculateAchievementScore(achievements: AchievementRecord[]): {
  score: number;
  maximum: 15;
  details: string[];
  missing: string[];
} {
  const details: string[] = [];
  const missing: string[] = [];
  if (achievements.length === 0) return { score: 0, maximum: 15, details: ['No achievements recorded.'], missing };

  const levelScores: Record<string, number> = {
    International: 15,
    National: 15,
    State: 12,
    District: 9,
    College: 6,
    'Certification / Grade': 3,
    Participation: 3,
  };
  const seen = new Set<string>();
  let score = 0;
  for (const achievement of achievements) {
    if (achievement.verification_status === 'rejected') continue;
    const key = `${achievement.title.trim().toLowerCase()}|${achievement.achievement_level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const base = levelScores[achievement.achievement_level] ?? 0;
    const credit = achievement.verification_status === 'verified' ? base : achievement.verification_status === 'pending' ? Math.min(3, base) : 0;
    score += credit;
  }
  score = Math.min(15, score);
  const pending = achievements.filter((item) => item.verification_status === 'pending').length;
  if (pending > 0) details.push(`${pending} achievement(s) remain pending verification.`);
  details.push(`Verified and pending achievements contribute ${score}/15 after deduplication.`);
  return { score, maximum: 15, details, missing };
}

export function calculateApplicationCompleteness(
  requiredDocuments: string[],
  applicationDocuments: DocumentRecord[],
): { score: number; maximum: 10; status: string; details: string[] } {
  if (requiredDocuments.length === 0) {
    return { score: 10, maximum: 10, status: 'Complete', details: ['No additional documents are required by the scholarship.'] };
  }
  const requiredSet = new Set(requiredDocuments);
  const attached = applicationDocuments.filter((doc) => requiredSet.has(doc.document_type));
  const attachedTypes = new Set(attached.map((doc) => doc.document_type));
  const missingCount = requiredDocuments.filter((type) => !attachedTypes.has(type)).length;
  if (missingCount === 0) {
    const allVerified = attached.every((doc) => doc.verification_status === 'verified');
    if (allVerified) return { score: 10, maximum: 10, status: 'Complete', details: ['All required documents are verified.'] };
    return { score: 7, maximum: 10, status: 'Pending verification', details: ['All required documents are uploaded; verification is pending.'] };
  }
  if (missingCount < requiredDocuments.length) {
    return { score: 4, maximum: 10, status: 'Incomplete', details: [`${missingCount} required document(s) are missing.`] };
  }
  return { score: 0, maximum: 10, status: 'Major documents missing', details: ['Major required documents are missing.'] };
}

export function calculateApplicationReadiness(input: ReadinessInput): ReadinessResult {
  const academic = calculateAcademicScore(input.student, input.additional, input.semesters);
  const financial = calculateFinancialNeedScore(input.student, input.additional);
  const achievements = calculateAchievementScore(input.achievements);
  const completeness = calculateApplicationCompleteness(input.scholarship.required_documents ?? [], input.applicationDocuments);
  const eligibility = evaluateEligibility(input.student, input.scholarship);
  const eligibilityScore = eligibility.status === 'eligible' ? 20 : 0;

  const readinessScore =
    academic.score +
    financial.score +
    eligibilityScore +
    achievements.score +
    completeness.score;

  const readinessCategory =
    readinessScore >= 85 ? 'Strong Application Readiness' :
    readinessScore >= 70 ? 'Good Application Readiness' :
    readinessScore >= 50 ? 'Moderate Application Readiness' :
    'Needs Improvement';

  const missingInformation = Array.from(new Set([...academic.missing, ...financial.missing, ...eligibility.missingProfileFields]));
  const strengths: string[] = [];
  const areasToImprove: string[] = [];
  if (academic.score >= 20) strengths.push('Strong academic performance');
  else areasToImprove.push('Improve CGPA or percentage');
  if (financial.score >= 18) strengths.push('Financial need is well established');
  if (eligibility.status === 'eligible') strengths.push('All mandatory scholarship criteria are satisfied');
  else if (eligibility.status === 'not_eligible') areasToImprove.push(...eligibility.failedReasons);
  if (achievements.score >= 9) strengths.push('Strong achievement profile');
  else areasToImprove.push('Add and verify achievements');
  if (completeness.score >= 7) strengths.push('Application documents are substantially complete');
  else areasToImprove.push(completeness.details[0]);
  if (missingInformation.length > 0) areasToImprove.push(`Provide missing information: ${missingInformation.join(', ')}`);

  return {
    application_id: input.applicationId,
    student_name: input.studentName,
    scholarship_name: input.scholarship.name,
    readiness_score: readinessScore,
    maximum_score: 100,
    readiness_category: readinessCategory,
    category_breakdown: {
      academic_performance: academic,
      financial_need: financial,
      scholarship_eligibility: { score: eligibilityScore, maximum: 20, details: [eligibility.summary] },
      achievements,
      application_completeness: { score: completeness.score, maximum: 10, details: completeness.details },
    },
    eligibility_status: eligibility.status,
    eligibility,
    strengths: Array.from(new Set(strengths)),
    areas_to_improve: Array.from(new Set(areasToImprove)),
    missing_information: missingInformation,
    assessment_status: missingInformation.length > 0 || eligibility.status === 'incomplete' ? 'Incomplete Assessment' : 'Complete',
    assessment_date: new Date().toISOString(),
    rule_version: RULE_VERSION,
  };
}

export interface SegmentationStudent {
  student_id: string;
  student_name: string;
  student: Partial<StudentDetailsRecord> | null;
  additional: AdditionalInformation | null;
  semesters: SemesterRecord[];
  achievements: AchievementRecord[];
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

export function assignStudentSegments(input: SegmentationStudent): SegmentResult {
  const matches: string[] = [];
  const reasoning: Record<string, string> = {};
  const cgpa = input.student?.cgpa != null ? Number(input.student.cgpa) : null;
  const percentage = input.student?.percentage != null ? Number(input.student.percentage) : null;
  const income = input.student?.annual_family_income != null ? Number(input.student.annual_family_income) : null;
  const attendance = input.additional?.attendance_percentage;
  const activeBacklogs = input.additional?.active_backlogs;

  if ((cgpa != null && cgpa >= 9) || (percentage != null && percentage >= 90)) {
    if ((activeBacklogs == null || activeBacklogs === 0) && (attendance == null || attendance >= 75)) {
      matches.push('High Academic Performers');
      reasoning['High Academic Performers'] =
        `${cgpa != null ? `CGPA ${cgpa}` : `Percentage ${percentage}%`} meets the academic threshold, with no active backlogs${attendance != null ? ` and attendance ${attendance}%` : ''}.`;
    }
  }

  const members = input.additional?.family_members_count;
  if (income != null && income <= 250000) {
    const perCapita = members != null && members > 0 ? income / members : null;
    if (perCapita == null || perCapita <= 50000) {
      matches.push('Financially Needy Students');
      reasoning['Financially Needy Students'] =
        `Annual family income ₹${income.toLocaleString('en-IN')}${perCapita != null ? ` and income per capita ₹${Math.round(perCapita).toLocaleString('en-IN')}` : ''} meet the segment thresholds.`;
    }
  }

  const documented = input.achievements.length;
  const verifiedHigh = input.achievements.filter(
    (item) => item.verification_status === 'verified' && ['State', 'National', 'International'].includes(item.achievement_level),
  ).length;
  if (documented >= 2 || verifiedHigh >= 1) {
    matches.push('Achievement-Oriented Students');
    reasoning['Achievement-Oriented Students'] =
      documented >= 2
        ? `${documented} achievements are documented${verifiedHigh > 0 ? ', including a verified state-level or higher achievement' : ''}.`
        : `One or more verified state-level or higher achievements are documented.`;
  }

  const sorted = [...input.semesters].sort((a, b) => a.semester_number - b.semester_number);
  if (sorted.length >= 2 && sorted[sorted.length - 1].cgpa - sorted[0].cgpa >= 0.5) {
    matches.push('Academically Improving Students');
    reasoning['Academically Improving Students'] =
      `Semester CGPA increased from ${sorted[0].cgpa} to ${sorted[sorted.length - 1].cgpa}, an improvement of at least 0.5.`;
  }

  if (
    cgpa != null &&
    cgpa >= 7 &&
    income != null &&
    income <= 500000 &&
    input.achievements.length >= 1
  ) {
    matches.push('Balanced Students');
    reasoning['Balanced Students'] =
      `CGPA ${cgpa}, annual family income ₹${income.toLocaleString('en-IN')}, and at least one achievement record meet the balanced-student thresholds.`;
  }

  const priority = [
    'High Academic Performers',
    'Academically Improving Students',
    'Achievement-Oriented Students',
    'Financially Needy Students',
    'Balanced Students',
  ];
  const primary = priority.find((segment) => matches.includes(segment)) ?? 'Unclassified';
  if (matches.length === 0) reasoning['Unclassified'] = 'No configured deterministic rule matched this student.';

  return {
    student_id: input.student_id,
    student_name: input.student_name,
    primary_segment: primary,
    matching_segments: matches,
    reasoning,
    assessment_timestamp: new Date().toISOString(),
    rule_version: RULE_VERSION,
  };
}
