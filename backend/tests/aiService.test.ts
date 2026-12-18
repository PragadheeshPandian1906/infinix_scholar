import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  ollamaFetch: vi.fn(),
  ollamaBaseUrl: 'http://127.0.0.1:11434',
}));

vi.mock('../src/config/env.js', () => ({
  getEnv: () => ({
    OLLAMA_BASE_URL: mocks.ollamaBaseUrl,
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
    mocks.ollamaBaseUrl = 'http://127.0.0.1:11434';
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

  it('includes the signed-in student’s profile and application summary in each chat prompt', async () => {
    const profileEq = vi.fn();
    const detailsEq = vi.fn();
    const applicationEq = vi.fn();
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') {
          return makeQuery({
            data: { full_name: 'Student Name', email: 'student@example.com', phone: '5551234' },
            error: null,
          }, profileEq);
        }
        if (table === 'student_details') {
          return makeQuery({ data: { cgpa: 8.75, annual_family_income: 120000 }, error: null }, detailsEq);
        }
        if (table === 'applications') {
          return makeQuery({
            data: [
              {
                status: 'under_review',
                submitted_at: '2026-12-01T10:00:00Z',
                scholarships: { name: 'Student Scholarship' },
              },
            ],
            error: null,
          }, applicationEq);
        }
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    const response = await chatWithAssistant({
      userId: 'student-id',
      message: 'What is my CGPA?',
      language: 'en',
    });

    expect(profileEq).toHaveBeenCalledWith('id', 'student-id');
    expect(detailsEq).toHaveBeenCalledWith('user_id', 'student-id');
    expect(applicationEq).toHaveBeenCalledWith('user_id', 'student-id');
    expect(response.answer).toBe('Scholarship guidance.');
    expect(response.sources).toEqual([]);
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('"full_name": "Student Name"');
    expect(prompt).toContain('"cgpa": 8.75');
    expect(prompt).toContain('"annual_family_income": 120000');
    expect(prompt).toContain('Student Scholarship');
    expect(prompt).toContain('"status": "under_review"');
  });

  it('sends the authenticated student’s application summary without answer/comment fields', async () => {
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
        if (table === 'profiles') return makeQuery({ data: { full_name: 'Student Name' }, error: null });
        if (table === 'student_details') return makeQuery({ data: { cgpa: 8.75 }, error: null });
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
    expect(response.answer).toBe('Scholarship guidance.');
    expect(response.sources).toEqual([]);
    expect(savedMessages[1].content).toBe(response.answer);
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('Student Applied Scholarship');
    expect(prompt).toContain('Draft Scholarship');
    expect(prompt).not.toContain('admin_comments');
    expect(prompt).not.toContain('statement_of_purpose');
    expect(prompt).not.toContain('"answers"');
  });

  it('retrieves a Tamil profile question and instructs Ollama to answer in Tamil', async () => {
    const profileEq = vi.fn();
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') return makeQuery({ data: { full_name: 'Tamil Student' }, error: null });
        if (table === 'student_details') {
          return makeQuery({ data: { cgpa: 8.75 }, error: null }, profileEq);
        }
        if (table === 'applications') return makeQuery({ data: [], error: null });
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    await chatWithAssistant({
      userId: 'student-id',
      message: 'என் CGPA என்ன?',
      language: 'ta',
    });

    expect(profileEq).toHaveBeenCalledWith('user_id', 'student-id');
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('"cgpa": 8.75');
    expect(prompt).toContain('Respond clearly in Tamil (தமிழ்)');
    expect(prompt).toContain('என் CGPA என்ன?');
  });

  it('retrieves the student name and CGPA from a colloquial Tamil question', async () => {
    const profileEq = vi.fn();
    const fullNameEq = vi.fn();
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'student_details') {
          return makeQuery({ data: { cgpa: 8.75 }, error: null }, profileEq);
        }
        if (table === 'profiles') {
          return makeQuery({ data: { full_name: 'Tamil Student' }, error: null }, fullNameEq);
        }
        if (table === 'applications') return makeQuery({ data: [], error: null });
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    const response = await chatWithAssistant({
      userId: 'student-id',
      message: 'என் பேர் மற்றும் என் சிஜிபிஏ என்ன?',
      language: 'ta',
    });

    expect(profileEq).toHaveBeenCalledWith('user_id', 'student-id');
    expect(fullNameEq).toHaveBeenCalledWith('id', 'student-id');
    expect(response.sources).toEqual([]);
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('"full_name": "Tamil Student"');
    expect(prompt).toContain('"cgpa": 8.75');
    expect(prompt).toContain('என் பேர் மற்றும் என் சிஜிபிஏ என்ன?');
  });

  it('retrieves only the signed-in student’s application summary for Tamil status questions', async () => {
    const applicationEq = vi.fn();
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') return makeQuery({ data: { full_name: 'Tamil Student' }, error: null });
        if (table === 'student_details') return makeQuery({ data: { cgpa: 8.75 }, error: null });
        if (table === 'applications') {
          return makeQuery({
            data: [
              {
                status: 'under_review',
                submitted_at: '2026-12-01T10:00:00Z',
                scholarships: { name: 'Student Application' },
              },
            ],
            error: null,
          }, applicationEq);
        }
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    await chatWithAssistant({
      userId: 'student-id',
      message: 'எனது விண்ணப்பத்தின் நிலை என்ன?',
      language: 'ta',
    });

    expect(applicationEq).toHaveBeenCalledWith('user_id', 'student-id');
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('Student Application');
    expect(prompt).toContain('Respond clearly in Tamil (தமிழ்)');
    expect(prompt).not.toContain('application answers');
  });

  it('handles “who am I” using only the signed-in student’s profile fields', async () => {
    const profileEq = vi.fn();
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') return makeQuery({ data: { full_name: 'Student Name' }, error: null });
        if (table === 'student_details') {
          return makeQuery({ data: { cgpa: 8.75 }, error: null }, profileEq);
        }
        if (table === 'applications') return makeQuery({ data: [], error: null });
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    await chatWithAssistant({
      userId: 'student-id',
      message: 'Who am I?',
      language: 'en',
    });

    expect(profileEq).toHaveBeenCalledWith('user_id', 'student-id');
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('Student Name');
    expect(prompt).toContain('"cgpa": 8.75');
  });

  it('answers “say about me” with all profile and application context and no unrelated scholarships', async () => {
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') {
          return makeQuery({ data: { full_name: 'Student Name', phone: '5551234' }, error: null });
        }
        if (table === 'student_details') {
          return makeQuery({
            data: {
              date_of_birth: '2005-04-03',
              address: 'Student Address',
              cgpa: 8.75,
              annual_family_income: 120000,
            },
            error: null,
          });
        }
        if (table === 'applications') {
          return makeQuery({
            data: [
              {
                status: 'under_review',
                submitted_at: '2026-12-01T10:00:00Z',
                scholarships: { name: 'Student Scholarship' },
              },
            ],
            error: null,
          });
        }
        if (table === 'chatbot_messages') return { insert: async () => ({ error: null }) };
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    const response = await chatWithAssistant({
      userId: 'student-id',
      message: 'Say about me',
      language: 'en',
    });

    expect(response.sources).toEqual([]);
    const requestBody = JSON.parse(mocks.ollamaFetch.mock.calls[0][1].body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const prompt = requestBody.messages.map((message) => message.content).join('\n');
    expect(prompt).toContain('"full_name": "Student Name"');
    expect(prompt).toContain('"date_of_birth": "2005-04-03"');
    expect(prompt).toContain('"address": "Student Address"');
    expect(prompt).toContain('Student Scholarship');
    expect(prompt).toContain('RETRIEVED PUBLIC SCHOLARSHIPS:\n[]');
  });

  it('does not send private student context to a non-local Ollama URL', async () => {
    mocks.ollamaBaseUrl = 'https://ollama.example.com';
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') return makeQuery({ data: { full_name: 'Student Name' }, error: null });
        if (table === 'student_details') {
          return makeQuery({ data: { cgpa: 8.75 }, error: null });
        }
        if (table === 'applications') return makeQuery({ data: [], error: null });
        throw new Error(`Unexpected Supabase table access: ${table}`);
      },
    });

    await expect(
      chatWithAssistant({
        userId: 'student-id',
        message: 'What is my CGPA?',
        language: 'en',
      }),
    ).rejects.toThrow('Private student context can only be sent to a local Ollama service');

    expect(mocks.ollamaFetch).not.toHaveBeenCalled();
  });

  it('sends the current user’s context alongside public scholarships without other users’ private data', async () => {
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
      applications: {
        data: [
          {
            status: 'under_review',
            submitted_at: '2026-12-01T10:00:00Z',
            scholarships: { name: 'My Application Scholarship' },
            statement_of_purpose: 'Private essay content',
            admin_comments: 'private reviewer comment',
          },
        ],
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
    expect(prompt).toContain('Private Student Name');
    expect(prompt).toContain('9876543210');
    expect(prompt).toContain('9876543');
    expect(prompt).toContain('My Application Scholarship');
    expect(prompt).not.toContain('Other Student Scholarship');
    expect(prompt).not.toContain('Private essay content');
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
      profiles: { data: { full_name: 'Student Name' }, error: null },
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
