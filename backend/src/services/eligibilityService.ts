import {
  CriterionEvaluation,
  EligibilityEvaluation,
  EligibilityStatus,
  GapAnalysisResult,
  ScholarshipRecord,
  StudentDetailsRecord,
} from '../types/domain.js';

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

/**
 * Deterministic eligibility engine.
 * Never delegates decisions to an LLM.
 * Returns 'incomplete' whenever a required profile field is missing instead of assuming eligibility.
 */
export function evaluateEligibility(
  student: Partial<StudentDetailsRecord> | null | undefined,
  scholarship: ScholarshipRecord,
  today: Date = new Date(),
): EligibilityEvaluation {
  const s = student ?? {};
  const criteria: CriterionEvaluation[] = [];
  const missingProfileFields: string[] = [];
  const failedReasons: string[] = [];

  // 0. Opening date check
  if (scholarship.opening_date) {
    const openingDate = new Date(scholarship.opening_date);
    const todayMidnight = new Date(today.toISOString().slice(0, 10));
    if (!Number.isNaN(openingDate.getTime())) {
      const opened = openingDate <= todayMidnight;
      criteria.push({
        criterion: 'Scholarship Opening Date',
        required: `Applications open on ${scholarship.opening_date}`,
        studentValue: opened ? 'Open' : 'Not open yet',
        status: opened ? 'passed' : 'failed',
        explanation: opened
          ? `Scholarship application period has opened.`
          : `Scholarship application period opens on ${scholarship.opening_date}.`,
      });
      if (!opened) failedReasons.push(`Scholarship application period has not opened yet (${scholarship.opening_date}).`);
    }
  }

  // 1. Deadline check
  const deadlineDate = new Date(scholarship.deadline);
  const todayMidnight = new Date(today.toISOString().slice(0, 10));
  if (!Number.isNaN(deadlineDate.getTime())) {
    const passed = deadlineDate >= todayMidnight && scholarship.is_active;
    criteria.push({
      criterion: 'Application Deadline & Status',
      required: `Active until ${scholarship.deadline}`,
      studentValue: passed ? 'Open' : 'Closed / Inactive',
      status: passed ? 'passed' : 'failed',
      explanation: passed
        ? `Scholarship is active and accepting applications until ${scholarship.deadline}.`
        : `Deadline (${scholarship.deadline}) has passed or scholarship is inactive.`,
    });
    if (!passed) failedReasons.push(`Application window closed (${scholarship.deadline}).`);
  }

  // 2. Academic requirement (CGPA or Percentage)
  if (scholarship.min_cgpa !== null && scholarship.min_cgpa !== undefined) {
    const hasCgpa = s.cgpa !== null && s.cgpa !== undefined;
    const hasPct = s.percentage !== null && s.percentage !== undefined;
    if (!hasCgpa && !hasPct) {
      missingProfileFields.push('cgpa');
      criteria.push({
        criterion: 'Minimum CGPA',
        required: `${scholarship.min_cgpa} CGPA`,
        studentValue: 'Not provided',
        status: 'missing',
        explanation: `Missing CGPA in student profile (requires ${scholarship.min_cgpa} CGPA).`,
      });
    } else {
      const effectiveCgpa = hasCgpa ? Number(s.cgpa) : Number(s.percentage) / 10;
      const passed = effectiveCgpa >= Number(scholarship.min_cgpa);
      criteria.push({
        criterion: 'Minimum CGPA',
        required: `${scholarship.min_cgpa} CGPA`,
        studentValue: hasCgpa ? `${s.cgpa} CGPA` : `${s.percentage}% (~${effectiveCgpa.toFixed(2)} CGPA)`,
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? `Student CGPA (${effectiveCgpa.toFixed(2)}) meets minimum requirement (${scholarship.min_cgpa}).`
          : `Student CGPA (${effectiveCgpa.toFixed(2)}) is below minimum ${scholarship.min_cgpa}.`,
      });
      if (!passed) failedReasons.push(`CGPA below required ${scholarship.min_cgpa}.`);
    }
  } else if (scholarship.min_percentage !== null && scholarship.min_percentage !== undefined) {
    if (s.percentage === null || s.percentage === undefined) {
      missingProfileFields.push('percentage');
      criteria.push({
        criterion: 'Minimum Percentage',
        required: `${scholarship.min_percentage}%`,
        studentValue: 'Not provided',
        status: 'missing',
        explanation: `Missing percentage in student profile (requires ${scholarship.min_percentage}%).`,
      });
    } else {
      const passed = Number(s.percentage) >= Number(scholarship.min_percentage);
      criteria.push({
        criterion: 'Minimum Percentage',
        required: `${scholarship.min_percentage}%`,
        studentValue: `${s.percentage}%`,
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? `Student percentage (${s.percentage}%) meets minimum ${scholarship.min_percentage}%.`
          : `Student percentage (${s.percentage}%) is below ${scholarship.min_percentage}%.`,
      });
      if (!passed) failedReasons.push(`Percentage below required ${scholarship.min_percentage}%.`);
    }
  }

  // 3. Family income limit
  if (scholarship.max_family_income !== null && scholarship.max_family_income !== undefined) {
    if (s.annual_family_income === null || s.annual_family_income === undefined) {
      missingProfileFields.push('annual_family_income');
      criteria.push({
        criterion: 'Maximum Annual Family Income',
        required: `Below ${formatCurrency(Number(scholarship.max_family_income))}`,
        studentValue: 'Not provided',
        status: 'missing',
        explanation: `Missing annual family income in student profile.`,
      });
    } else {
      const income = Number(s.annual_family_income);
      const cap = Number(scholarship.max_family_income);
      const passed = income <= cap;
      criteria.push({
        criterion: 'Maximum Annual Family Income',
        required: `Up to ${formatCurrency(cap)}`,
        studentValue: formatCurrency(income),
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? `Family income (${formatCurrency(income)}) is within limit (${formatCurrency(cap)}).`
          : `Family income (${formatCurrency(income)}) exceeds maximum limit (${formatCurrency(cap)}).`,
      });
      if (!passed) failedReasons.push(`Family income exceeds ${formatCurrency(cap)}.`);
    }
  }

  // 4. Eligible courses / degree / department
  const courses = (scholarship.eligible_courses || []).map((c) => c.trim()).filter(Boolean);
  const openToAllCourses =
    courses.length === 0 || courses.some((c) => c.toLowerCase() === 'all courses');
  if (!openToAllCourses) {
    const studentCourse = [s.degree, s.department].filter(Boolean).join(' ').trim();
    if (!studentCourse) {
      missingProfileFields.push('degree', 'department');
      criteria.push({
        criterion: 'Eligible Course / Department',
        required: courses.join(', '),
        studentValue: 'Not provided',
        status: 'missing',
        explanation: 'Missing degree or department in student profile.',
      });
    } else {
      const lowered = studentCourse.toLowerCase();
      const passed = courses.some(
        (c) => lowered.includes(c.toLowerCase()) || c.toLowerCase().includes(lowered),
      );
      criteria.push({
        criterion: 'Eligible Course / Department',
        required: courses.join(', '),
        studentValue: studentCourse,
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? `Course (${studentCourse}) matches eligible courses.`
          : `Course (${studentCourse}) is not in eligible list (${courses.join(', ')}).`,
      });
      if (!passed) failedReasons.push(`Course '${studentCourse}' is outside eligible courses.`);
    }
  }

  // 5. Eligible states
  const states = (scholarship.eligible_states || []).map((st) => st.trim()).filter(Boolean);
  const openToAllStates =
    states.length === 0 || states.some((st) => st.toLowerCase() === 'all india');
  if (!openToAllStates) {
    if (!s.state || !s.state.trim()) {
      missingProfileFields.push('state');
      criteria.push({
        criterion: 'Eligible State',
        required: states.join(', '),
        studentValue: 'Not provided',
        status: 'missing',
        explanation: 'Missing state of residence in student profile.',
      });
    } else {
      const passed = states.some((st) => st.toLowerCase() === s.state!.trim().toLowerCase());
      criteria.push({
        criterion: 'Eligible State',
        required: states.join(', '),
        studentValue: s.state,
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? `State (${s.state}) matches eligible states.`
          : `State (${s.state}) is not among eligible states (${states.join(', ')}).`,
      });
      if (!passed) failedReasons.push(`Only available for residents of ${states.join(', ')}.`);
    }
  }

  // 6. Eligible academic years
  const years = scholarship.eligible_academic_years || [];
  if (years.length > 0) {
    if (s.current_year === null || s.current_year === undefined) {
      missingProfileFields.push('current_year');
      criteria.push({
        criterion: 'Academic Year',
        required: `Year ${years.join(', ')}`,
        studentValue: 'Not provided',
        status: 'missing',
        explanation: 'Missing current year of study in student profile.',
      });
    } else {
      const passed = years.includes(Number(s.current_year));
      criteria.push({
        criterion: 'Academic Year',
        required: `Year ${years.join(', ')}`,
        studentValue: `Year ${s.current_year}`,
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? `Current year (${s.current_year}) is eligible.`
          : `Current year (${s.current_year}) is not in eligible years (${years.join(', ')}).`,
      });
      if (!passed) failedReasons.push(`Restricted to academic year(s) ${years.join(', ')}.`);
    }
  }

  // 7. Sports requirement (if specified in JSONB eligibility_criteria)
  const sportsRequired = Boolean(scholarship.eligibility_criteria?.sports_required);
  if (sportsRequired) {
    if (s.sports_achievements === null || s.sports_achievements === undefined) {
      missingProfileFields.push('sports_achievements');
      criteria.push({
        criterion: 'Sports Achievement',
        required: 'Documented sports participation / achievement',
        studentValue: 'Not provided',
        status: 'missing',
        explanation: 'Missing sports achievements field in student profile.',
      });
    } else {
      const passed = s.sports_achievements.trim().length > 0;
      criteria.push({
        criterion: 'Sports Achievement',
        required: 'Documented sports participation / achievement',
        studentValue: passed ? s.sports_achievements : 'None listed',
        status: passed ? 'passed' : 'failed',
        explanation: passed
          ? 'Student profile includes sports achievements.'
          : 'No sports achievements recorded in profile.',
      });
      if (!passed) failedReasons.push('Requires documented sports achievements.');
    }
  }

  const hasFailed = criteria.some((c) => c.status === 'failed');
  const hasMissing = criteria.some((c) => c.status === 'missing');

  let status: EligibilityStatus = 'eligible';
  let summary = 'Eligible — all checked criteria passed.';
  if (hasFailed) {
    status = 'not_eligible';
    summary = `Not eligible — ${failedReasons.join(' ')}`;
  } else if (hasMissing) {
    status = 'incomplete';
    summary = `Incomplete information — please complete missing profile fields (${Array.from(new Set(missingProfileFields)).join(', ')}) to verify eligibility.`;
  }

  return {
    scholarshipId: scholarship.id,
    scholarshipName: scholarship.name,
    status,
    criteria,
    missingProfileFields: Array.from(new Set(missingProfileFields)),
    failedReasons,
    summary,
  };
}

/**
 * Scholarship Gap Analyzer:
 * Explains exact unmet criteria, missing profile fields, missing documents, and safe next steps.
 */
export function analyzeScholarshipGap(
  student: Partial<StudentDetailsRecord> | null | undefined,
  scholarship: ScholarshipRecord,
  uploadedDocumentTypes: string[],
): GapAnalysisResult {
  const evaluation = evaluateEligibility(student, scholarship);
  const unmetCriteria = evaluation.criteria.filter((c) => c.status !== 'passed');

  const requiredDocs = scholarship.required_documents || [];
  const uploadedSet = new Set(uploadedDocumentTypes);
  const uploadedDocuments = requiredDocs.filter((doc) => uploadedSet.has(doc));
  const missingDocuments = requiredDocs.filter((doc) => !uploadedSet.has(doc));

  const nextSteps: string[] = [];

  if (evaluation.missingProfileFields.length > 0) {
    nextSteps.push(
      `Update your student profile fields: ${evaluation.missingProfileFields.map((f) => f.replace(/_/g, ' ')).join(', ')}.`,
    );
  }

  if (missingDocuments.length > 0) {
    nextSteps.push(
      `Consider uploading these supporting documents when available: ${missingDocuments.map((d) => d.replace(/_/g, ' ')).join(', ')}. You can submit the application without them for now.`,
    );
  }

  for (const failed of evaluation.criteria.filter((c) => c.status === 'failed')) {
    if (failed.criterion.includes('CGPA') || failed.criterion.includes('Percentage')) {
      nextSteps.push(
        'Your current academic score does not meet this scholarship cutoff. Explore scholarships with lower cutoffs or improve scores in upcoming semesters.',
      );
    } else if (failed.criterion.includes('Income')) {
      nextSteps.push(
        'This scholarship targets households below its stated income cap. Check merit-only or higher-cap scholarships instead.',
      );
    } else if (failed.criterion.includes('Deadline')) {
      nextSteps.push('This scholarship is closed; bookmark or check upcoming cycles and similar active scholarships.');
    } else {
      nextSteps.push(`Unmet criterion (${failed.criterion}): explore matching scholarships tailored to your profile.`);
    }
  }

  if (nextSteps.length === 0) {
    nextSteps.push('You satisfy all criteria. Proceed to apply before the deadline; supporting documents can be provided later if requested.');
  }

  return {
    scholarshipId: scholarship.id,
    scholarshipName: scholarship.name,
    eligibilityStatus: evaluation.status,
    unmetCriteria,
    missingProfileFields: evaluation.missingProfileFields,
    requiredDocuments: requiredDocs,
    uploadedDocuments,
    missingDocuments,
    nextSteps: Array.from(new Set(nextSteps)),
  };
}
