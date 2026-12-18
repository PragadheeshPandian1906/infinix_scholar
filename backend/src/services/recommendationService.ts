import { getEnv } from '../config/env.js';
import {
  EligibilityStatus,
  RecommendationResult,
  ScholarshipRecord,
  StudentDetailsRecord,
} from '../types/domain.js';
import { evaluateEligibility } from './eligibilityService.js';

interface RecommendationEngineResponse {
  algorithm: string;
  source: 'ml_service' | 'backend_fallback';
  model_note: string;
  recommendations: RecommendationResult[];
}

function fallbackRankScholarships(
  student: Partial<StudentDetailsRecord> | null,
  scholarships: ScholarshipRecord[],
  statuses: Record<string, EligibilityStatus>,
  missingBySch: Record<string, string[]>,
): RecommendationEngineResponse {
  const s = student ?? {};
  const today = new Date();

  const items: RecommendationResult[] = scholarships.map((sch) => {
    const elig = statuses[sch.id] ?? 'incomplete';
    const missing = missingBySch[sch.id] ?? [];
    const reasons: string[] = [];

    let academicPts = 15;
    if (sch.min_cgpa && s.cgpa !== null && s.cgpa !== undefined) {
      academicPts = s.cgpa >= sch.min_cgpa ? 24 : 8;
      if (s.cgpa >= sch.min_cgpa) reasons.push(`CGPA ${s.cgpa} meets minimum ${sch.min_cgpa}`);
    }

    let financialPts = 12;
    if (sch.max_family_income && s.annual_family_income !== null && s.annual_family_income !== undefined) {
      financialPts = s.annual_family_income <= sch.max_family_income ? 20 : 0;
      if (s.annual_family_income <= sch.max_family_income) {
        reasons.push('Family income within eligible bracket');
      }
    }

    let coursePts = 12;
    const courses = (sch.eligible_courses || []).map((c) => c.toLowerCase());
    if (courses.includes('all courses') || courses.length === 0) {
      coursePts = 16;
    } else if (s.degree || s.department) {
      const token = `${s.degree ?? ''} ${s.department ?? ''}`.toLowerCase();
      if (courses.some((c) => token.includes(c) || c.includes(token))) {
        coursePts = 20;
        reasons.push('Matches your academic course/department');
      } else {
        coursePts = 4;
      }
    }

    let locPts = 8;
    const states = (sch.eligible_states || []).map((st) => st.toLowerCase());
    if (states.includes('all india') || states.length === 0) {
      locPts = 8;
    } else if (s.state && states.includes(s.state.toLowerCase())) {
      locPts = 10;
      reasons.push(`Available in ${s.state}`);
    } else if (s.state) {
      locPts = 0;
    }

    const daysLeft = Math.ceil((new Date(sch.deadline).getTime() - today.getTime()) / 86400000);
    const deadlinePts = daysLeft < 0 ? 0 : daysLeft <= 14 ? 10 : daysLeft <= 45 ? 8 : 6;
    if (daysLeft >= 0 && daysLeft <= 21) reasons.push(`Deadline in ${daysLeft} days`);

    const achPts = sch.eligibility_criteria?.sports_required
      ? s.sports_achievements?.trim()
        ? 10
        : 0
      : 6;
    const eligBonus = elig === 'eligible' ? 5 : elig === 'incomplete' ? 2 : 0;
    if (elig === 'eligible') reasons.unshift('All checked eligibility criteria satisfied');

    let score = academicPts + financialPts + coursePts + locPts + deadlinePts + achPts + eligBonus;
    if (elig === 'not_eligible') score = Math.min(score * 0.55, 49);

    return {
      scholarship_id: sch.id,
      scholarship_name: sch.name,
      match_score: Math.round(Math.min(100, Math.max(0, score)) * 10) / 10,
      eligibility_status: elig,
      reasons: reasons.slice(0, 5),
      missing_requirements: missing,
      deadline: sch.deadline,
      score_breakdown: {
        academic: academicPts,
        financial: financialPts,
        course_department: coursePts,
        location: locPts,
        achievements_sports: achPts,
        deadline_urgency: deadlinePts,
        eligibility_bonus: eligBonus,
      },
    };
  });

  const order: Record<EligibilityStatus, number> = { eligible: 0, incomplete: 1, not_eligible: 2 };
  items.sort((a, b) => order[a.eligibility_status] - order[b.eligibility_status] || b.match_score - a.match_score);

  return {
    algorithm: 'backend_weighted_fallback_v1',
    source: 'backend_fallback',
    model_note: 'ML service unreachable; using transparent backend weighted fallback recommender.',
    recommendations: items,
  };
}

export async function getScholarshipRecommendations(
  studentFullName: string,
  student: Partial<StudentDetailsRecord> | null,
  scholarships: ScholarshipRecord[],
  uploadedDocumentTypes: string[],
): Promise<RecommendationEngineResponse> {
  const statuses: Record<string, EligibilityStatus> = {};
  const missingBySch: Record<string, string[]> = {};
  const uploadedSet = new Set(uploadedDocumentTypes);

  for (const sch of scholarships) {
    const evalResult = evaluateEligibility(student, sch);
    statuses[sch.id] = evalResult.status;

    const missingItems = [
      ...evalResult.missingProfileFields.map((f) => `Profile: ${f.replace(/_/g, ' ')}`),
      ...evalResult.failedReasons,
      ...(sch.required_documents || [])
        .filter((d) => !uploadedSet.has(d))
        .map((d) => `Document: ${d.replace(/_/g, ' ')}`),
    ];
    missingBySch[sch.id] = missingItems;
  }

  let mlUrl = 'http://127.0.0.1:8000';
  try {
    mlUrl = getEnv().ML_SERVICE_URL;
  } catch {
    // Allow fallback in unit test environments where ML_SERVICE_URL env isn't initialized
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${mlUrl}/ml/recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        student: {
          full_name: studentFullName,
          state: student?.state ?? null,
          degree: student?.degree ?? null,
          department: student?.department ?? null,
          current_year: student?.current_year ?? null,
          cgpa: student?.cgpa ?? null,
          percentage: student?.percentage ?? null,
          annual_family_income: student?.annual_family_income ?? null,
          financial_category: student?.financial_category ?? null,
          sports_achievements: student?.sports_achievements ?? null,
          extracurricular_activities: student?.extracurricular_activities ?? null,
          awards: student?.awards ?? null,
          certifications: student?.certifications ?? null,
          special_achievements: student?.special_achievements ?? null,
        },
        scholarships: scholarships.map((sch) => ({
          id: sch.id,
          name: sch.name,
          provider: sch.provider,
          description: sch.description,
          category: sch.category,
          award_amount: Number(sch.award_amount),
          min_cgpa: sch.min_cgpa,
          min_percentage: sch.min_percentage,
          max_family_income: sch.max_family_income,
          eligible_courses: sch.eligible_courses || [],
          eligible_states: sch.eligible_states || [],
          eligible_academic_years: sch.eligible_academic_years || [],
          required_documents: sch.required_documents || [],
          eligibility_criteria: sch.eligibility_criteria || {},
          deadline: sch.deadline,
        })),
        eligibility_statuses: statuses,
        missing_requirements: missingBySch,
      }),
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as {
        algorithm: string;
        model_note: string;
        recommendations: RecommendationResult[];
      };
      return {
        algorithm: data.algorithm,
        source: 'ml_service',
        model_note: data.model_note,
        recommendations: data.recommendations,
      };
    }
  } catch {
    // Fallback cleanly if ML service is unavailable
  }

  return fallbackRankScholarships(student, scholarships, statuses, missingBySch);
}
