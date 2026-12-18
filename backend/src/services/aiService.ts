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
  const [profileResult, detailsResult, scholarshipsResult] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', params.userId).single(),
    supabase
      .from('student_details')
      .select('state, degree, department, current_year, cgpa, percentage, annual_family_income, sports_achievements, awards')
      .eq('user_id', params.userId)
      .maybeSingle(),
    supabase.from('scholarships').select('*').eq('is_active', true).order('deadline', { ascending: true }),
  ]);
  const queryError = [profileResult.error, detailsResult.error, scholarshipsResult.error].find((error) => error);
  if (queryError) throw new AppError(500, queryError.message);

  const profile = profileResult.data;
  const details = detailsResult.data;
  const scholarships = scholarshipsResult.data;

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
      official_url: sch.official_url,
      deterministic_eligibility_status: elig.status,
      deterministic_eligibility_summary: elig.summary,
    };
  });

  const sources = scholarshipContexts.map((s) => ({
    scholarship_id: s.id,
    name: s.name,
    source: s.source,
    deadline: s.deadline,
    official_url: s.official_url,
  }));
  const publicScholarshipContexts = scholarshipContexts.map((scholarship) => ({
    id: scholarship.id,
    name: scholarship.name,
    provider: scholarship.provider,
    source: scholarship.source,
    category: scholarship.category,
    award_amount: scholarship.award_amount,
    deadline: scholarship.deadline,
    min_cgpa: scholarship.min_cgpa,
    max_family_income: scholarship.max_family_income,
    eligible_courses: scholarship.eligible_courses,
    eligible_states: scholarship.eligible_states,
    required_documents: scholarship.required_documents,
    application_steps: scholarship.application_steps,
    official_url: scholarship.official_url,
  }));

  const languageInstruction =
    params.language === 'ta'
      ? 'Respond clearly in Tamil (தமிழ்). Keep scholarship names and technical terms clear.'
      : 'Respond clearly in English.';

  const systemPrompt = [
    'You are ScholarAI Assistant, a grounded scholarship guidance chatbot.',
    languageInstruction,
    'STRICT RULES:',
    '1. Answer ONLY using the public scholarship database context below.',
    '2. NEVER invent scholarship names, deadlines, amounts, URLs, or eligibility rules.',
    '3. Do not make a personalized eligibility decision; direct students to the in-app eligibility results.',
    '4. Always cite the relevant scholarship name(s) and whether the record is demo_sample or verified_official.',
    '5. If the requested information is not in the provided context, explicitly state that it is unavailable.',
  ].join('\n');

  const userPrompt = `RETRIEVED PUBLIC SCHOLARSHIPS:\n${JSON.stringify(publicScholarshipContexts, null, 2)}\n\nSTUDENT QUESTION:\n${params.message}`;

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

  const { error: historyError } = await supabase.from('chatbot_messages').insert([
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
  if (historyError) throw new AppError(500, historyError.message);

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

  const langRule = params.language === 'ta' ? 'Write the draft in Tamil.' : 'Write the draft in English.';
  const prompt = [
    `You are helping a student draft an editable '${params.taskType.replace(/_/g, ' ')}'.`,
    langRule,
    'STRICT INTEGRITY RULES:',
    '1. Do not assume or invent personal facts about the student.',
    '2. Use clear bracketed placeholders for personal details, achievements, marks, income, and goals.',
    '3. Keep the draft editable and remind the student to replace placeholders with accurate information.',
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
