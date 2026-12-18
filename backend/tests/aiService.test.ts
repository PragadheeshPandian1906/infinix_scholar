import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  generateContent: vi.fn(),
}));

vi.mock('../src/config/env.js', () => ({
  getEnv: () => ({ GEMINI_API_KEY: 'test-key' }),
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: mocks.generateContent };
  },
}));

import { chatWithAssistant, generateApplicationDraft } from '../src/services/aiService.js';

function makeQuery(result: { data: unknown; error: null }) {
  const query = {
    select: () => query,
    eq: () => query,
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
    mocks.generateContent.mockReset().mockResolvedValue({ text: 'Scholarship guidance.' });
  });

  it('does not send student profile or application context to Gemini for chat', async () => {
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
          sports_achievements: null,
          awards: 'Private Award',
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

    const prompt = mocks.generateContent.mock.calls[0][0].contents as string;
    expect(prompt).toContain('Example Scholarship');
    expect(prompt).not.toContain('Private Student Name');
    expect(prompt).not.toContain('9876543210');
    expect(prompt).not.toContain('9876543');
    expect(prompt).not.toContain('Private Award');
  });

  it('uses placeholders instead of sending student facts to Gemini for writing', async () => {
    const results: Record<string, { data: unknown; error: null }> = {
      profiles: { data: { full_name: 'Private Student Name' }, error: null },
      student_details: {
        data: {
          degree: 'Private Degree',
          department: 'Private Department',
          institution: 'Private Institution',
          university: 'Private University',
          current_year: 2,
          cgpa: 8.7,
          percentage: null,
          previous_academic_performance: 'Private Academic Record',
          parent_occupation: 'Private Occupation',
          annual_family_income: 9876543,
          financial_category: 'Private Category',
          sports_achievements: 'Private Sports Record',
          extracurricular_activities: 'Private Activity',
          awards: 'Private Award',
          certifications: 'Private Certification',
          special_achievements: 'Private Achievement',
        },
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

    const prompt = mocks.generateContent.mock.calls[0][0].contents as string;
    expect(prompt).toContain('bracketed placeholders');
    expect(prompt).not.toContain('Private Student Name');
    expect(prompt).not.toContain('Private Institution');
    expect(prompt).not.toContain('9876543');
    expect(prompt).not.toContain('Private Award');
  });
});
