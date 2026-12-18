import { beforeEach, describe, expect, it, vi } from 'vitest';

type QueryResult = {
  data: unknown;
  error: { message?: string } | null;
};

interface QueryBuilder extends PromiseLike<QueryResult> {
  select(...args: unknown[]): QueryBuilder;
  eq(...args: unknown[]): QueryBuilder;
  single(): Promise<QueryResult>;
  maybeSingle(): Promise<QueryResult>;
  update(...args: unknown[]): QueryBuilder;
  insert(...args: unknown[]): Promise<QueryResult>;
}

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
  createNotification: vi.fn(),
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock('../src/services/notificationService.js', () => ({
  computeApplicationRisk: () => ({ riskLevel: 'low' }),
  createNotification: mocks.createNotification,
}));

import { submitApplication } from '../src/services/applicationService.js';

function makeQuery(result: QueryResult): QueryBuilder {
  let query: QueryBuilder;
  query = {
    select: () => query,
    eq: () => query,
    single: async () => result,
    maybeSingle: async () => result,
    update: () => query,
    insert: async () => ({ data: null, error: null }),
    then: (onfulfilled, onrejected) => Promise.resolve(result).then(onfulfilled, onrejected),
  };
  return query;
}

describe('Application document requirements', () => {
  beforeEach(() => {
    mocks.createNotification.mockReset().mockResolvedValue(undefined);
  });

  it('allows initial submission without scholarship-listed documents', async () => {
    const scholarship = {
      id: 'scholarship-id',
      name: 'Example Scholarship',
      deadline: '2099-12-31',
      is_active: true,
      required_documents: ['income_certificate'],
    };
    const application = {
      id: 'application-id',
      user_id: 'student-id',
      scholarship_id: scholarship.id,
      status: 'draft',
      statement_of_purpose: 'My goals and plans for continuing my education.',
      answers: {},
      scholarships: scholarship,
    };
    const updatedApplication = { ...application, status: 'submitted' };
    const queries: Record<string, QueryBuilder[]> = {
      applications: [
        makeQuery({ data: application, error: null }),
        makeQuery({ data: updatedApplication, error: null }),
      ],
      profiles: [makeQuery({ data: { full_name: 'Example Student', phone: null }, error: null })],
      student_details: [
        makeQuery({ data: { institution: 'Example University', degree: 'BSc' }, error: null }),
      ],
      application_documents: [makeQuery({ data: [], error: null })],
      application_status_history: [makeQuery({ data: null, error: null })],
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      from: (table: string) => {
        const query = queries[table]?.shift();
        if (!query) throw new Error(`Unexpected Supabase table access: ${table}`);
        return query;
      },
    });

    const result = await submitApplication('student-id', 'application-id');

    expect(result.status).toBe('submitted');
    expect(mocks.createNotification).toHaveBeenCalledOnce();
  });
});
