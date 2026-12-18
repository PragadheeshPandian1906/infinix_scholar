import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { getEnv } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { ScholarshipRecord, SupportedLanguage } from '../types/domain.js';
import { evaluateEligibility } from './eligibilityService.js';
import { computeProfileCompletion } from './profileService.js';

function getGeminiClient(): GoogleGenAI | null {
  try {
    const { GEMINI_API_KEY } = getEnv();
    if (!GEMINI_API_KEY || GEMINI_API_KEY.includes('your-gemini')) return null;
    return new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  } catch {
    return null;
  }
}

function rankRelevantScholarships(query: string, scholarships: ScholarshipRecord[]): ScholarshipRecord[] {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0B80-\u0BFF]+/)
    .filter((t) => t.length > 2);

  if (tokens.length === 0) return scholarships.slice(0, 6);

  const scored = scholarships.map((sch) => {
    const hay = `${sch.name} ${sch.provider} ${sch.category} ${sch.description} ${sch.eligible_courses.join(' ')} ${sch.eligible_states.join(' ')}`.toLowerCase();
    let hits = 0;
    for (const t of tokens) {
      if (hay.includes(t)) hits += 1;
    }
    return { sch, hits };
  });

  scored.sort((a, b) => b.hits - a.hits);
  return scored.slice(0, 6).map((x) => x.sch);
}

/**
 * Grounded RAG Scholarship Chatbot (supports English 'en' and Tamil 'ta').
 * Never sends sensitive PII (phone, address, Aadhaar, bank details) to Gemini.
 */
export async function chatWithAssistant(params: {
  userId: string;
  message: string;
  language: SupportedLanguage;
  sessionId?: string;
}) {
  const supabase = getSupabaseAdmin();
  const sessionId = params.sessionId || crypto.randomUUID();

  // 1 & 2. Retrieve authorized student context (sanitized) + scholarships + applications
  const [{ data: profile }, { data: details }, { data: docs }, { data: apps }, { data: scholarships }] =
    await Promise.all([
      supabase.from('profiles').select('full_name, phone').eq('id', params.userId).single(),
      supabase
        .from('student_details')
        .select('state, degree, department, current_year, cgpa, percentage, annual_family_income, sports_achievements, awards')
        .eq('user_id', params.userId)
        .maybeSingle(),
      supabase.from('student_documents').select('document_type, verification_status').eq('user_id', params.userId),
      supabase
        .from('applications')
        .select('scholarship_id, status, scholarships(name)')
        .eq('user_id', params.userId),
      supabase.from('scholarships').select('*').eq('is_active', true).order('deadline', { ascending: true }),
    ]);

  const allScholarships = (scholarships ?? []) as ScholarshipRecord[];
  const relevantScholarships = rankRelevantScholarships(params.message, allScholarships);
  const completion = computeProfileCompletion(profile?.full_name, profile?.phone, details);

  // Compute deterministic eligibility summaries for relevant scholarships so Gemini never guesses eligibility
  const scholarshipContexts = relevantScholarships.map((sch) => {
    const elig = evaluateEligibility(details, sch);
    return {
      id: sch.id,
      name: sch.name,
      provider: sch.provider,
      source: sch.data_source,
      category: sch.category,
      award_amount: `${sch.award_currency} ${sch.award_amount}`,
      deadline: sch.deadline,
      min_cgpa: sch.min_cgpa,
      max_family_income: sch.max_family_income,
      eligible_courses: sch.eligible_courses,
      eligible_states: sch.eligible_states,
      required_documents: sch.required_documents,
      application_steps: sch.application_steps,
      deterministic_eligibility_status: elig.status,
      deterministic_eligibility_summary: elig.summary,
    };
  });

  // Sanitized student summary — strictly excludes phone, DOB, street address, and ID/bank numbers
  const sanitizedStudentContext = {
    profile_completion_percent: completion,
    state: details?.state ?? 'Not provided',
    degree: details?.degree ?? 'Not provided',
    department: details?.department ?? 'Not provided',
    current_year: details?.current_year ?? 'Not provided',
    cgpa: details?.cgpa ?? 'Not provided',
    percentage: details?.percentage ?? 'Not provided',
    income_bracket_note:
      details?.annual_family_income !== null && details?.annual_family_income !== undefined
        ? `Provided (₹${Number(details.annual_family_income).toLocaleString('en-IN')})`
        : 'Not provided',
    uploaded_document_types: (docs ?? []).map((d) => `${d.document_type} (${d.verification_status})`),
    applications: (apps ?? []).map((a: { status: string; scholarships?: { name?: string } | { name?: string }[] | null }) => {
      const s = Array.isArray(a.scholarships) ? a.scholarships[0] : a.scholarships;
      return { scholarship: s?.name ?? 'Scholarship', status: a.status };
    }),
  };

  const sources = scholarshipContexts.map((s) => ({
    scholarship_id: s.id,
    name: s.name,
    source: s.source,
    deadline: s.deadline,
  }));

  const languageInstruction =
    params.language === 'ta'
      ? 'Respond clearly in Tamil (தமிழ்). Keep scholarship names and technical terms clear.'
      : 'Respond clearly in English.';

  const systemPrompt = [
    'You are ScholarAI Assistant, a grounded scholarship guidance chatbot.',
    languageInstruction,
    'STRICT RULES:',
    '1. Answer ONLY using the retrieved scholarship database context and student context below.',
    '2. NEVER invent scholarship names, deadlines, amounts, URLs, or eligibility rules.',
    '3. Use the provided deterministic_eligibility_status; never override or guess eligibility.',
    '4. Always cite the relevant scholarship name(s) and whether the record is demo_sample or verified_official.',
    '5. If the requested information is not in the provided context, explicitly state that it is unavailable.',
  ].join('\n');

  const userPrompt = `STUDENT CONTEXT:\n${JSON.stringify(sanitizedStudentContext, null, 2)}\n\nRETRIEVED SCHOLARSHIPS:\n${JSON.stringify(scholarshipContexts, null, 2)}\n\nSTUDENT QUESTION:\n${params.message}`;

  let answerText = '';
  const ai = getGeminiClient();

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `${systemPrompt}\n\n${userPrompt}`,
      });
      answerText = response.text?.trim() || '';
    } catch (err) {
      console.error('[Gemini Chat Error]', err instanceof Error ? err.message : 'unknown');
    }
  }

  if (!answerText) {
    // Grounded deterministic fallback when Gemini API key is not configured or unreachable
    const topMatches = scholarshipContexts
      .slice(0, 3)
      .map(
        (s) =>
          `- ${s.name} [${s.source}] (Deadline: ${s.deadline}, Status: ${s.deterministic_eligibility_status})`,
      )
      .join('\n');

    answerText =
      params.language === 'ta'
        ? `உங்கள் சுயவிவர நிறைவு: ${completion}%.\nதொடர்புடைய உதவித்தொகைகள்:\n${topMatches || 'பொருத்தமான உதவித்தொகைகள் எதுவும் கிடைக்கவில்லை.'}\n(குறிப்பு: முழுமையான AI பதிலுக்கு Gemini API அமைப்பு தேவை.)`
        : `Your profile is ${completion}% complete. Based on our database records:\n${topMatches || 'No matching scholarships were found.'}\n(Note: Configure GEMINI_API_KEY on the backend for full conversational responses.)`;
  }

  await supabase.from('chatbot_messages').insert([
    {
      user_id: params.userId,
      session_id: sessionId,
      role: 'user',
      language: params.language,
      content: params.message,
      sources: [],
    },
    {
      user_id: params.userId,
      session_id: sessionId,
      role: 'assistant',
      language: params.language,
      content: answerText,
      sources,
    },
  ]);

  return {
    session_id: sessionId,
    language: params.language,
    answer: answerText,
    sources,
  };
}

export async function generateApplicationDraft(params: {
  userId: string;
  scholarshipId?: string;
  taskType: string;
  promptQuestion?: string;
  language: SupportedLanguage;
}) {
  const supabase = getSupabaseAdmin();

  const [{ data: profile }, { data: details }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', params.userId).single(),
    supabase.from('student_details').select('*').eq('user_id', params.userId).maybeSingle(),
  ]);

  if (!details) {
    throw new AppError(400, 'Please complete your student profile before generating application drafts');
  }

  let scholarship: ScholarshipRecord | null = null;
  if (params.scholarshipId) {
    const { data } = await supabase
      .from('scholarships')
      .select('*')
      .eq('id', params.scholarshipId)
      .single();
    scholarship = data as ScholarshipRecord | null;
  }

  const factSheet = {
    full_name: profile?.full_name || 'Student',
    degree: details.degree,
    department: details.department,
    institution: details.institution,
    university: details.university,
    current_year: details.current_year,
    cgpa: details.cgpa,
    percentage: details.percentage,
    previous_academic_performance: details.previous_academic_performance,
    parent_occupation: details.parent_occupation,
    annual_family_income: details.annual_family_income,
    financial_category: details.financial_category,
    sports_achievements: details.sports_achievements,
    extracurricular_activities: details.extracurricular_activities,
    awards: details.awards,
    certifications: details.certifications,
    special_achievements: details.special_achievements,
  };

  const langRule = params.language === 'ta' ? 'Write the draft in Tamil.' : 'Write the draft in English.';
  const prompt = [
    `You are helping a student draft an editable '${params.taskType.replace(/_/g, ' ')}'.`,
    langRule,
    'STRICT INTEGRITY RULES:',
    '1. Use ONLY the verified facts in STUDENT FACTS below.',
    '2. NEVER invent achievements, awards, marks, income figures, or personal hardships.',
    '3. If a relevant detail is missing, leave a clear bracketed placeholder like [Add specific project detail here] for the student to fill in.',
    `STUDENT FACTS:\n${JSON.stringify(factSheet, null, 2)}`,
    scholarship
      ? `TARGET SCHOLARSHIP:\nName: ${scholarship.name}\nProvider: ${scholarship.provider}\nDescription: ${scholarship.description}`
      : 'TARGET SCHOLARSHIP: General scholarship application',
    params.promptQuestion ? `SPECIFIC QUESTION:\n${params.promptQuestion}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  let draftText = '';
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });
      draftText = response.text?.trim() || '';
    } catch (err) {
      console.error('[Gemini Writing Assistant Error]', err instanceof Error ? err.message : 'unknown');
    }
  }

  if (!draftText) {
    const degreePart = [details.degree, details.department].filter(Boolean).join(' in ');
    const acadPart = details.cgpa
      ? `maintaining a CGPA of ${details.cgpa}`
      : details.percentage
        ? `with an academic score of ${details.percentage}%`
        : '[add your current academic score]';
    draftText = `My name is ${profile?.full_name || '[Your Name]'}, currently pursuing ${degreePart || '[Your Degree]'} at ${details.institution || '[Your Institution]'}, ${acadPart}. ${details.awards ? `My recognized achievements include ${details.awards}. ` : ''}${details.extracurricular_activities ? `Outside coursework, I have participated in ${details.extracurricular_activities}. ` : ''}${scholarship ? `Receiving the ${scholarship.name} will directly support my academic progression and career goals.` : '[Add your educational and career goals here.]'}`;
  }

  return {
    task_type: params.taskType,
    draft_text: draftText,
    requires_student_review: true,
    notice: 'Review and edit this draft carefully to ensure every statement accurately reflects your true profile before submitting.',
  };
}
