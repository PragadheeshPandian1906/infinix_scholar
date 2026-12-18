import crypto from 'node:crypto';
import { getEnv } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { ScholarshipRecord, SupportedLanguage } from '../types/domain.js';

type OllamaMessage = {
  role: 'system' | 'user';
  content: string;
};

export async function generateOllamaResponse(messages: OllamaMessage[], task: 'chat' | 'writing') {
  const { OLLAMA_BASE_URL, OLLAMA_MODEL } = getEnv();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  let response: Response;
  try {
    response = await fetch(`${OLLAMA_BASE_URL.replace(/\/+$/, '')}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages,
        stream: false,
        options: {
          temperature: 0.3,
          num_predict: 1200,
        },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AppError(504, 'The local Ollama model did not respond within 120 seconds. Please try again.');
    }
    console.error(`[Ollama ${task} Error]`, error instanceof Error ? error.message : 'Network request failed');
    throw new AppError(
      503,
      `Could not connect to Ollama at ${OLLAMA_BASE_URL}. Start Ollama and verify the local service is running.`,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errorMessage =
      response.status === 404
        ? `Ollama model "${OLLAMA_MODEL}" was not found. Run "ollama pull ${OLLAMA_MODEL}" and restart the backend.`
        : `Ollama request failed with HTTP ${response.status}. Check that the local Ollama service is running.`;
    console.error(`[Ollama ${task} Error] HTTP ${response.status}`);
    throw new AppError(502, errorMessage);
  }

  let payload: {
    message?: { content?: string | null };
    error?: string;
  };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new AppError(502, 'Ollama returned an invalid response. Please try again.');
  }

  if (payload.error) {
    throw new AppError(502, `Ollama error: ${payload.error}`);
  }
  const content = payload.message?.content?.trim();
  if (!content) throw new AppError(502, 'Ollama returned an empty response. Please try again.');
  return content;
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

const PERSONAL_PROFILE_FIELDS = [
  { key: 'full_name', label: 'Name', tamilLabel: 'பெயர்', pattern: /\b(name|full name)\b|பெயர்|பேர்/i },
  {
    key: 'cgpa',
    label: 'CGPA',
    tamilLabel: 'CGPA',
    pattern: /\b(cgpa|gpa|grade point)\b|மதிப்பெண்|(?:சி\s*\.?\s*)?ஜி\s*\.?\s*பி\s*\.?\s*ஏ/iu,
  },
  { key: 'percentage', label: 'Percentage', tamilLabel: 'சதவீதம்', pattern: /\b(percent(?:age)?|marks)\b|சதவீதம்/i },
  {
    key: 'annual_family_income',
    label: 'Annual family income',
    tamilLabel: 'ஆண்டு குடும்ப வருமானம்',
    pattern: /\b(income|family income|annual income)\b|வருமானம்/i,
    format: (value: unknown) => `₹${value}`,
  },
  { key: 'institution', label: 'Institution', tamilLabel: 'கல்வி நிறுவனம்', pattern: /\b(institution|college)\b|கல்லூரி|நிறுவனம்/i },
  { key: 'university', label: 'University', tamilLabel: 'பல்கலைக்கழகம்', pattern: /\buniversity\b|பல்கலைக்கழகம்/i },
  { key: 'degree', label: 'Degree', tamilLabel: 'பட்டப்படிப்பு', pattern: /\b(degree|course)\b|பட்டப்படிப்பு|படிப்பு/i },
  { key: 'department', label: 'Department', tamilLabel: 'துறை', pattern: /\bdepartment\b|துறை/i },
  { key: 'current_year', label: 'Current year', tamilLabel: 'தற்போதைய ஆண்டு', pattern: /\b(current\s+)?year\b|ஆண்டு/i },
  { key: 'current_semester', label: 'Current semester', tamilLabel: 'தற்போதைய பருவம்', pattern: /\bsemester\b|பருவம்|செமஸ்டர்/i },
  { key: 'state', label: 'State', tamilLabel: 'மாநிலம்', pattern: /\bstate\b|மாநிலம்/i },
  { key: 'district', label: 'District', tamilLabel: 'மாவட்டம்', pattern: /\bdistrict\b|மாவட்டம்/i },
  {
    key: 'financial_category',
    label: 'Financial category',
    tamilLabel: 'நிதிப் பிரிவு',
    pattern: /\b(financial category|category)\b|நிதிப் பிரிவு/i,
  },
  { key: 'sports_achievements', label: 'Sports achievements', tamilLabel: 'விளையாட்டு சாதனைகள்', pattern: /\bsports?\b|விளையாட்டு/i },
  {
    key: 'extracurricular_activities',
    label: 'Extracurricular activities',
    tamilLabel: 'பாடத்திட்டத்திற்கு அப்பாற்பட்ட செயல்பாடுகள்',
    pattern: /\b(extracurricular|activities)\b|செயல்பாடுகள்/i,
  },
  { key: 'awards', label: 'Awards', tamilLabel: 'விருதுகள்', pattern: /\bawards?\b|விருதுகள்/i },
  { key: 'certifications', label: 'Certifications', tamilLabel: 'சான்றிதழ்கள்', pattern: /\bcertifications?\b|சான்றிதழ்கள்/i },
  {
    key: 'special_achievements',
    label: 'Special achievements',
    tamilLabel: 'சிறப்பு சாதனைகள்',
    pattern: /\bachievements?\b|சாதனைகள்/i,
  },
] as const;

function hasTamilSelfReference(message: string): boolean {
  return /(?:^|\s)(?:என்|எனது|என்னுடைய|நான்|எனக்கு|என்னை|என்னிடம்)(?=$|\s|[,.!?;:])/u.test(message);
}

function isAboutMeQuestion(message: string): boolean {
  return (
    /\b(?:tell|say|describe)\s+(?:me\s+)?about\s+(?:me|myself)\b|\babout\s+myself\b|\bwhat\s+do\s+you\s+know\s+about\s+me\b/i.test(
      message,
    ) ||
    /என்னைப்?\s*பற்றி|எனது\s+சுயவிவரம்/u.test(message)
  );
}

function getPersonalProfileFields(message: string) {
  const asksAboutSelf =
    /\b(my|mine|me)\b/i.test(message) ||
    hasTamilSelfReference(message) ||
    isAboutMeQuestion(message) ||
    /\bwho\s+am\s+i\b/i.test(message) ||
    /நான்\s+யார்/u.test(message);
  if (!asksAboutSelf) return [];

  if (
    /\b(profile|personal (?:information|details|info))\b/i.test(message) ||
    isAboutMeQuestion(message) ||
    /\bwho\s+am\s+i\b/i.test(message) ||
    /சுயவிவரம்|தனிப்பட்ட\s+விவரங்கள்|நான்\s+யார்/u.test(message)
  ) {
    return PERSONAL_PROFILE_FIELDS;
  }
  return PERSONAL_PROFILE_FIELDS.filter((field) => field.pattern.test(message));
}

function isApplicationHistoryQuestion(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    /\b(?:what|which)\s+(?:scholarships?|applications?)\s+(?:(?:have|did)\s+(?:i|you)\s+)?appl(?:y|ied)\b/.test(
      normalized,
    ) ||
    /\b(?:my\s+)?application\s+history\b/.test(normalized) ||
    /\b(?:what\s+is\s+)?(?:my\s+)?application\s+status\b/.test(normalized) ||
    /\bstatus\s+of\s+my\s+applications?\b/.test(normalized) ||
    /\b(?:have|did)\s+(?:i|you)\s+appl(?:y|ied)\b/.test(normalized) ||
    (hasTamilSelfReference(message) && /விண்ணப்ப(?:ம்|ங்கள்|ித்த)?/u.test(message)) ||
    /விண்ணப்ப(?:ங்களின்|த்தின்)?\s*(?:நிலை|வரலாறு)/u.test(message)
  );
}

function isPersonalizedScholarshipQuestion(message: string): boolean {
  return (
    /\b(?:for me|based on my|match(?:es)? me|my profile)\b/i.test(message) ||
    /எனக்கு.{0,30}(?:உதவித்தொகை|பொருத்தமான)|என்\s+சுயவிவரத்தின்\s+அடிப்படையில்/u.test(message)
  );
}

function asksAboutScholarships(message: string): boolean {
  return (
    /\b(scholarships?|grants?|fellowships?|financial aid)\b/i.test(message) ||
    /உதவித்தொகை|கல்வி\s+உதவி/u.test(message)
  );
}

function isLoopbackOllamaUrl(baseUrl: string): boolean {
  const hostname = new URL(baseUrl).hostname.toLowerCase();
  return hostname === 'localhost' || hostname === '::1' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

/**
 * Grounded RAG chatbot. Private context contains only the authenticated
 * student's profile and application summaries.
 */
export async function chatWithAssistant(params: {
  userId: string;
  message: string;
  language: SupportedLanguage;
  sessionId?: string;
}) {
  const supabase = getSupabaseAdmin();
  const sessionId = params.sessionId || crypto.randomUUID();

  const personalProfileFields = getPersonalProfileFields(params.message);
  const isPersonalProfileQuestion =
    personalProfileFields.length > 0 ||
    isAboutMeQuestion(params.message) ||
    isPersonalizedScholarshipQuestion(params.message);
  const isApplicationQuestion = isApplicationHistoryQuestion(params.message);
  const studentContext: Record<string, unknown> = {};

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name, email, phone, preferred_language')
    .eq('id', params.userId)
    .maybeSingle();
  if (profileError) throw new AppError(500, profileError.message);

  const { data: details, error: detailsError } = await supabase
    .from('student_details')
    .select(
      'date_of_birth, address, state, district, institution, university, degree, department, current_year, current_semester, cgpa, percentage, previous_academic_performance, annual_family_income, parent_occupation, financial_category, sports_achievements, extracurricular_activities, awards, certifications, special_achievements, profile_completion',
    )
    .eq('user_id', params.userId)
    .maybeSingle();
  if (detailsError) throw new AppError(500, detailsError.message);

  studentContext.profile = {
    ...(profile ?? {}),
    ...(details ?? {}),
  };

  const { data: applications, error: applicationsError } = await supabase
    .from('applications')
    .select('status, submitted_at, created_at, updated_at, scholarships(name)')
    .eq('user_id', params.userId)
    .order('updated_at', { ascending: false });
  if (applicationsError) throw new AppError(500, applicationsError.message);

  studentContext.applications = (applications ?? []).map((application) => {
    const scholarship = Array.isArray(application.scholarships)
      ? application.scholarships[0]
      : application.scholarships;
    return {
      scholarship: scholarship?.name ?? 'Unknown scholarship',
      status: application.status,
      submitted_at: application.submitted_at,
      created_at: application.created_at,
      updated_at: application.updated_at,
    };
  });

  if (Object.keys(studentContext).length > 0 && !isLoopbackOllamaUrl(getEnv().OLLAMA_BASE_URL)) {
    throw new AppError(
      400,
      'Private student context can only be sent to a local Ollama service. Set OLLAMA_BASE_URL to a loopback address such as http://127.0.0.1:11434.',
    );
  }

  const needsScholarshipContext =
    !isApplicationQuestion &&
    (!isPersonalProfileQuestion || asksAboutScholarships(params.message));
  let allScholarships: ScholarshipRecord[] = [];
  if (needsScholarshipContext) {
    const { data: scholarships, error: scholarshipsError } = await supabase
      .from('scholarships')
      .select('*')
      .eq('is_active', true)
      .order('deadline', { ascending: true });
    if (scholarshipsError) throw new AppError(500, scholarshipsError.message);
    allScholarships = (scholarships ?? []) as ScholarshipRecord[];
  }

  const relevantScholarships = rankRelevantScholarships(params.message, allScholarships);

  const scholarshipContexts = relevantScholarships.map((sch) => {
    return {
      id: sch.id,
      name: sch.name,
      provider: sch.provider,
      source: sch.data_source,
      category: sch.category,
      description: sch.description,
      award_amount: `${sch.award_currency} ${sch.award_amount}`,
      opening_date: sch.opening_date,
      deadline: sch.deadline,
      min_cgpa: sch.min_cgpa,
      min_percentage: sch.min_percentage,
      max_family_income: sch.max_family_income,
      eligible_courses: sch.eligible_courses,
      eligible_states: sch.eligible_states,
      eligible_academic_years: sch.eligible_academic_years,
      eligibility_criteria: sch.eligibility_criteria,
      required_documents: sch.required_documents,
      application_steps: sch.application_steps,
      official_url: sch.official_url,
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
    description: scholarship.description,
    award_amount: scholarship.award_amount,
    opening_date: scholarship.opening_date,
    deadline: scholarship.deadline,
    min_cgpa: scholarship.min_cgpa,
    min_percentage: scholarship.min_percentage,
    max_family_income: scholarship.max_family_income,
    eligible_courses: scholarship.eligible_courses,
    eligible_states: scholarship.eligible_states,
    eligible_academic_years: scholarship.eligible_academic_years,
    eligibility_criteria: scholarship.eligibility_criteria,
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
    '1. Answer the user’s specific question using the contexts provided below.',
    '2. NEVER invent scholarship names, deadlines, amounts, URLs, or eligibility rules.',
    '3. Treat private student context as belonging only to the currently authenticated student. Use it only to answer that student’s question, and do not infer missing facts.',
    '4. Never disclose private student context unless it directly answers the student’s question. Do not make a final eligibility decision; direct students to the in-app eligibility screen.',
    '5. When asked to describe the student or answer profile questions, use the exact profile and application values in the private context. Do not define terms instead of answering.',
    '6. When citing scholarship information, include its name and whether the record is demo_sample or verified_official.',
    '7. If the requested information is not in the provided context, explicitly state that it is unavailable.',
  ].join('\n');

  const privateContextPrompt =
    Object.keys(studentContext).length > 0
      ? `\n\nAUTHORIZED PRIVATE CONTEXT FOR THIS STUDENT:\n${JSON.stringify(studentContext, null, 2)}`
      : '';
  const userPrompt = `RETRIEVED PUBLIC SCHOLARSHIPS:\n${JSON.stringify(publicScholarshipContexts, null, 2)}${privateContextPrompt}\n\nSTUDENT QUESTION:\n${params.message}`;
  const answerText = await generateOllamaResponse(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    'chat',
  );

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

  const { data: details, error: detailsError } = await supabase
    .from('student_details')
    .select('user_id')
    .eq('user_id', params.userId)
    .maybeSingle();

  if (detailsError) throw new AppError(500, detailsError.message);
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
  const systemPrompt = [
    `You are helping a student draft an editable '${params.taskType.replace(/_/g, ' ')}'.`,
    langRule,
    'STRICT INTEGRITY RULES:',
    '1. Do not assume or invent personal facts about the student.',
    '2. Use clear bracketed placeholders for personal details, achievements, marks, income, and goals.',
    '3. Keep the draft editable and remind the student to replace placeholders with accurate information.',
  ]
    .join('\n\n');
  const userPrompt = [
    scholarship
      ? `TARGET SCHOLARSHIP:\nName: ${scholarship.name}\nProvider: ${scholarship.provider}\nDescription: ${scholarship.description}`
      : 'TARGET SCHOLARSHIP: General scholarship application',
    params.promptQuestion ? `SPECIFIC QUESTION:\n${params.promptQuestion}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  const draftText = await generateOllamaResponse(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    'writing',
  );

  return {
    task_type: params.taskType,
    draft_text: draftText,
    requires_student_review: true,
    notice: 'Review and edit this draft carefully to ensure every statement accurately reflects your true profile before submitting.',
  };
}
