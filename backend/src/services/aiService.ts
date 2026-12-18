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
  { key: 'full_name', label: 'Name', tamilLabel: 'பெயர்', pattern: /\b(name|full name)\b/i },
  { key: 'cgpa', label: 'CGPA', tamilLabel: 'CGPA', pattern: /\b(cgpa|gpa|grade point)\b/i },
  { key: 'percentage', label: 'Percentage', tamilLabel: 'சதவீதம்', pattern: /\b(percent(?:age)?|marks)\b/i },
  {
    key: 'annual_family_income',
    label: 'Annual family income',
    tamilLabel: 'ஆண்டு குடும்ப வருமானம்',
    pattern: /\b(income|family income|annual income)\b/i,
    format: (value: unknown) => `₹${value}`,
  },
  { key: 'institution', label: 'Institution', tamilLabel: 'கல்வி நிறுவனம்', pattern: /\b(institution|college)\b/i },
  { key: 'university', label: 'University', tamilLabel: 'பல்கலைக்கழகம்', pattern: /\buniversity\b/i },
  { key: 'degree', label: 'Degree', tamilLabel: 'பட்டப்படிப்பு', pattern: /\b(degree|course)\b/i },
  { key: 'department', label: 'Department', tamilLabel: 'துறை', pattern: /\bdepartment\b/i },
  { key: 'current_year', label: 'Current year', tamilLabel: 'தற்போதைய ஆண்டு', pattern: /\b(current\s+)?year\b/i },
  { key: 'current_semester', label: 'Current semester', tamilLabel: 'தற்போதைய பருவம்', pattern: /\bsemester\b/i },
  { key: 'state', label: 'State', tamilLabel: 'மாநிலம்', pattern: /\bstate\b/i },
  { key: 'district', label: 'District', tamilLabel: 'மாவட்டம்', pattern: /\bdistrict\b/i },
  {
    key: 'financial_category',
    label: 'Financial category',
    tamilLabel: 'நிதிப் பிரிவு',
    pattern: /\b(financial category|category)\b/i,
  },
  { key: 'sports_achievements', label: 'Sports achievements', tamilLabel: 'விளையாட்டு சாதனைகள்', pattern: /\bsports?\b/i },
  {
    key: 'extracurricular_activities',
    label: 'Extracurricular activities',
    tamilLabel: 'பாடத்திட்டத்திற்கு அப்பாற்பட்ட செயல்பாடுகள்',
    pattern: /\b(extracurricular|activities)\b/i,
  },
  { key: 'awards', label: 'Awards', tamilLabel: 'விருதுகள்', pattern: /\bawards?\b/i },
  { key: 'certifications', label: 'Certifications', tamilLabel: 'சான்றிதழ்கள்', pattern: /\bcertifications?\b/i },
  {
    key: 'special_achievements',
    label: 'Special achievements',
    tamilLabel: 'சிறப்பு சாதனைகள்',
    pattern: /\bachievements?\b/i,
  },
] as const;

function getPersonalProfileFields(message: string) {
  if (!/\b(my|mine|me)\b/i.test(message)) return [];

  if (/\b(profile|personal (?:information|details|info))\b/i.test(message)) {
    return PERSONAL_PROFILE_FIELDS;
  }
  return PERSONAL_PROFILE_FIELDS.filter((field) => field.pattern.test(message));
}

function formatPersonalProfile(
  details: Record<string, unknown> | null,
  fields: readonly (typeof PERSONAL_PROFILE_FIELDS)[number][],
  language: SupportedLanguage,
  fullName?: string | null,
): string {
  const isTamil = language === 'ta';
  const lines = fields.map((field) => {
    const value = field.key === 'full_name' ? fullName : details?.[field.key];
    const label = isTamil ? field.tamilLabel : field.label;
    if (value === null || value === undefined || value === '') {
      return isTamil
        ? `- ${label}: உங்கள் சுயவிவரத்தில் இன்னும் சேர்க்கப்படவில்லை`
        : `- ${label}: not provided in your profile`;
    }
    const formattedValue =
      'format' in field && field.format ? field.format(value) : String(value);
    if (field.key === 'cgpa') {
      return isTamil
        ? `- ${label}: ${formattedValue}/10`
        : `- ${label}: ${formattedValue}/10`;
    }
    if (field.key === 'percentage') return `- ${label}: ${formattedValue}%`;
    return `- ${label}: ${formattedValue}`;
  });

  if (fields.length === 1) {
    const value = details?.[fields[0].key];
    const label = isTamil ? fields[0].tamilLabel : fields[0].label;
    if (value === null || value === undefined || value === '') {
      return isTamil
        ? `உங்கள் ${label} உங்கள் சுயவிவரத்தில் இன்னும் சேர்க்கப்படவில்லை.`
        : `I don't see your ${label.toLowerCase()} in your profile yet.`;
    }
    return isTamil
      ? `உங்கள் ${label}: ${lines[0].split(': ').slice(1).join(': ')}`
      : `Your ${label} is ${lines[0].split(': ').slice(1).join(': ')}.`;
  }

  return isTamil
    ? `உங்கள் சுயவிவரத்தில் சேமிக்கப்பட்ட விவரங்கள்:\n${lines.join('\n')}`
    : `Your saved profile details:\n${lines.join('\n')}`;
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
    /\b(?:have|did)\s+(?:i|you)\s+appl(?:y|ied)\b/.test(normalized)
  );
}

function formatApplicationHistory(applications: Array<{
  status: string;
  submitted_at: string | null;
  scholarships: { name: string } | Array<{ name: string }> | null;
}>): string {
  const submittedApplications = applications.filter((application) => application.status !== 'draft');
  const drafts = applications.filter((application) => application.status === 'draft');

  if (submittedApplications.length === 0 && drafts.length === 0) {
    return 'I do not see any scholarship applications on your account yet.';
  }

  const formatApplication = (application: (typeof applications)[number]) => {
    const scholarship = Array.isArray(application.scholarships)
      ? application.scholarships[0]
      : application.scholarships;
    const name = scholarship?.name ?? 'Unknown scholarship';
    const status = application.status.replace(/_/g, ' ');
    const submittedDate = application.submitted_at
      ? `, submitted ${new Date(application.submitted_at).toLocaleDateString()}`
      : '';
    return `- ${name}: ${status}${submittedDate}`;
  };

  const sections: string[] = [];
  if (submittedApplications.length > 0) {
    sections.push(
      `You have applied for:\n${submittedApplications.map(formatApplication).join('\n')}`,
    );
  } else {
    sections.push('You have not submitted any scholarship applications yet.');
  }
  if (drafts.length > 0) {
    sections.push(`Drafts (not submitted):\n${drafts.map(formatApplication).join('\n')}`);
  }
  return sections.join('\n\n');
}

/**
 * Grounded RAG Scholarship Chatbot (supports English 'en' and Tamil 'ta').
 * Answers personal application-history questions from user-scoped records without sending them to Ollama.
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
  if (personalProfileFields.length > 0) {
    const { data: details, error: detailsError } = await supabase
      .from('student_details')
      .select(
        'cgpa, percentage, annual_family_income, institution, university, degree, department, current_year, current_semester, state, district, financial_category, sports_achievements, extracurricular_activities, awards, certifications, special_achievements',
      )
      .eq('user_id', params.userId)
      .maybeSingle();
    if (detailsError) throw new AppError(500, detailsError.message);

    let fullName: string | null = null;
    if (personalProfileFields.some((field) => field.key === 'full_name')) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', params.userId)
        .maybeSingle();
      if (profileError) throw new AppError(500, profileError.message);
      fullName = profile?.full_name ?? null;
    }

    const answerText = formatPersonalProfile(details, personalProfileFields, params.language, fullName);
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
        sources: [],
      },
    ]);
    if (historyError) throw new AppError(500, historyError.message);

    return {
      session_id: sessionId,
      language: params.language,
      answer: answerText,
      sources: [],
    };
  }

  if (isApplicationHistoryQuestion(params.message)) {
    const { data: applications, error: applicationsError } = await supabase
      .from('applications')
      .select('status, submitted_at, scholarships(name)')
      .eq('user_id', params.userId)
      .order('updated_at', { ascending: false });
    if (applicationsError) throw new AppError(500, applicationsError.message);

    const answerText = formatApplicationHistory(applications ?? []);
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
        sources: [],
      },
    ]);
    if (historyError) throw new AppError(500, historyError.message);

    return {
      session_id: sessionId,
      language: params.language,
      answer: answerText,
      sources: [],
    };
  }

  const { data: scholarships, error: scholarshipsError } = await supabase
    .from('scholarships')
    .select('*')
    .eq('is_active', true)
    .order('deadline', { ascending: true });
  if (scholarshipsError) throw new AppError(500, scholarshipsError.message);

  const allScholarships = (scholarships ?? []) as ScholarshipRecord[];
  const relevantScholarships = rankRelevantScholarships(params.message, allScholarships);

  const scholarshipContexts = relevantScholarships.map((sch) => {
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
    '1. Answer the user’s specific question using the contexts provided below.',
    '2. NEVER invent scholarship names, deadlines, amounts, URLs, or eligibility rules.',
    '3. Do not claim to know the student’s personal application history or make a personalized eligibility decision; direct students to the in-app application and eligibility screens for those details.',
    '4. Always cite the relevant scholarship name(s) and whether the record is demo_sample or verified_official.',
    '5. If the requested information is not in the provided context, explicitly state that it is unavailable.',
  ].join('\n');

  const userPrompt = `RETRIEVED PUBLIC SCHOLARSHIPS:\n${JSON.stringify(publicScholarshipContexts, null, 2)}\n\nSTUDENT QUESTION:\n${params.message}`;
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
