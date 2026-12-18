import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  ollamaFetch: vi.fn(),
}));

vi.mock('../src/config/env.js', () => ({
  getEnv: () => ({
    OLLAMA_BASE_URL: 'http://127.0.0.1:11434',
    OLLAMA_MODEL: 'llama3.2:3b',
  }),
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

import {
  chatWithAssistant,
  generateApplicationDraft,
  generateOllamaResponse,
} from '../src/services/aiService.js';

function makeQuery(result: { data: unknown; error: null }, onEq?: (column: string, value: string) => void) {
  const query = {
    select: () => query,
    eq: (column: string, value: string) => {
      onEq?.(column, value);
      return query;
    },
    order: () => query,
    single: async () => result,
    maybeSingle: async () => result,
    then: (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return query;
}

describe('AI service privacy', () => {
  beforeEach(() => {
    mocks.ollamaFetch.mockReset().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: { content: 'Scholarship guidance.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', mocks.ollamaFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('answers a student CGPA question from their own profile without sending profile data to Ollama', async () => {
    const profileEq = vi.fn();
    const profileQuery = makeQuery({
      data: { cgpa: 8.75 },
      error: null,
    }, profileEq);
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'student_details') return profileQuery;
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    const response = await chatWithAssistant({
      userId: 'student-id',
      message: 'What is my CGPA?',
      language: 'en',
    });

    expect(profileEq).toHaveBeenCalledWith('user_id', 'student-id');
    expect(response.answer).toBe('Your CGPA is 8.75/10.');
    expect(response.sources).toEqual([]);
    expect(mocks.ollamaFetch).not.toHaveBeenCalled();
  });

  it('answers application history from only the authenticated user’s records without calling Ollama', async () => {
    const applicationEq = vi.fn();
    const applicationQuery = makeQuery({
      data: [
        {
          status: 'under_review',
          submitted_at: '2026-12-01T10:00:00Z',
          scholarships: { name: 'Student Applied Scholarship' },
        },
        {
          status: 'draft',
          submitted_at: null,
          scholarships: { name: 'Draft Scholarship' },
        },
      ],
      error: null,
    }, applicationEq);
    let savedMessages: Array<{ role: string; content: string; sources: unknown[] }> = [];
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'applications') return applicationQuery;
        if (table === 'chatbot_messages') {
          return {
            insert: async (messages: typeof savedMessages) => {
              savedMessages = messages;
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    const response = await chatWithAssistant({
      userId: 'student-id',
      message: 'What scholarships have I applied for?',
      language: 'en',
    });

    expect(applicationEq).toHaveBeenCalledWith('user_id', 'student-id');
    expect(response.answer).toContain('Student Applied Scholarship: under review');
    expect(response.answer).toContain('Drafts (not submitted):');
    expect(response.answer).toContain('Draft Scholarship: draft');
    expect(response.sources).toEqual([]);
    expect(savedMessages[1].content).toBe(response.answer);
    expect(mocks.ollamaFetch).not.toHaveBeenCalled();
  });

  it('uses only public scholarship context for general questions sent to Ollama', async () => {
    const scholarship = {
      id: 'scholarship-id',
      name: 'Example Scholarship',
      provider: 'Example Foundation',
      source: 'verified_official',
      data_source: 'verified_official',
      category: 'Education',
      award_amount: 10000,
      award_currency: 'INR',
      deadline: '2099-12-31',
      min_cgpa: 7,
      max_family_income: 100000,
      eligible_courses: [],
      eligible_states: [],
      eligible_academic_years: [],
      required_documents: [],
      eligibility_criteria: {},
      application_steps: 'Apply online.',
      official_url: 'https://example.org/scholarship',
      is_active: true,
    };
    const results: Record<string, { data: unknown; error: null }> = {
      profiles: { data: { full_name: 'Private Student Name', phone: '9876543210' }, error: null },
      student_details: {
        data: {
          degree: 'Private Degree',
          department: 'Private Department',
          state: 'Private State',
          current_year: 2,
          cgpa: 8.7,
          percentage: null,
          annual_family_income: 9876543,
        },
        error: null,
      },
      scholarships: { data: [scholarship], error: null },
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'chatbot_messages') {
          return { insert: async () => ({ error: null }) };
        }
        const result = results[table];
        if (!result) throw new Error(`Unexpected Supabase table access: ${table}`);
        return makeQuery(result);
      },
    });

    await chatWithAssistant({
      userId: 'student-id',
      message: 'What scholarships are available?',
      language: 'en',
    });

    expect(mocks.ollamaFetch).toHaveBeenCalledOnce();
    const [url, options] = mocks.ollamaFetch.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('http://127.0.0.1:11434/api/chat');
    const requestBody = JSON.parse(options.body) as {
      model: string;
      stream: boolean;
      messages: Array<{ role: string; content: string }>;
    };
    expect(requestBody.model).toBe('llama3.2:3b');
    expect(requestBody.stream).toBe(false);
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('Example Scholarship');
    expect(prompt).toContain('What scholarships are available?');
    expect(prompt).not.toContain('Private Student Name');
    expect(prompt).not.toContain('9876543210');
    expect(prompt).not.toContain('9876543');
    expect(prompt).not.toContain('Other Student Scholarship');
    expect(prompt).not.toContain('private reviewer comment');
  });

  it('uses placeholders instead of sending student facts to Ollama for writing', async () => {
    const results: Record<string, { data: unknown; error: null }> = {
      student_details: {
        data: { user_id: 'student-id' },
        error: null,
      },
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        const result = results[table];
        if (!result) throw new Error(`Unexpected Supabase table access: ${table}`);
        return makeQuery(result);
      },
    });

    await generateApplicationDraft({
      userId: 'student-id',
      taskType: 'statement_of_purpose',
      language: 'en',
    });

    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('bracketed placeholders');
    expect(prompt).not.toContain('Private Institution');
    expect(prompt).not.toContain('9876543');
  });

  it('surfaces Ollama model errors instead of returning the repeated fallback response', async () => {
    mocks.ollamaFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'model not found' }), { status: 404 }),
    );
    const results: Record<string, { data: unknown; error: null }> = {
      student_details: { data: null, error: null },
      scholarships: {
        data: [
          {
            id: 'scholarship-id',
            name: 'Example Scholarship',
            provider: 'Example Foundation',
            category: 'Education',
            award_amount: 10000,
            award_currency: 'INR',
            deadline: '2099-12-31',
            eligible_courses: [],
            eligible_states: [],
            required_documents: [],
            eligibility_criteria: {},
            is_active: true,
          },
        ],
        error: null,
      },
      applications: { data: [], error: null },
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'chatbot_messages') {
          return { insert: async () => ({ error: null }) };
        }
        const result = results[table];
        if (!result) throw new Error(`Unexpected Supabase table access: ${table}`);
        return makeQuery(result);
      },
    });

    await expect(
      chatWithAssistant({
        userId: 'student-id',
        message: 'Tell me something different.',
        language: 'en',
      }),
    ).rejects.toThrow('ollama pull llama3.2:3b');
  });

  it('returns Ollama-generated content instead of a deterministic fallback', async () => {
    mocks.ollamaFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: { content: 'The answer depends on the scholarship criteria you asked about.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      generateOllamaResponse(
        [{ role: 'user', content: 'A question with a specific answer' }],
        'chat',
      ),
    ).resolves.toBe('The answer depends on the scholarship criteria you asked about.');
  });
});
