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
  rpc: vi.fn(),
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

vi.mock('../src/services/notificationService.js', () => ({
  computeApplicationRisk: () => ({ riskLevel: 'low' }),
}));

import {
  adminReviewApplication,
  assertApplicationStatusTransition,
  getMissingRequestedDocuments,
  submitApplication,
} from '../src/services/applicationService.js';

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
    mocks.rpc.mockReset().mockResolvedValue({ data: null, error: null });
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
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      rpc: mocks.rpc,
      from: (table: string) => {
        const query = queries[table]?.shift();
        if (!query) throw new Error(`Unexpected Supabase table access: ${table}`);
        return query;
      },
    });

    const result = await submitApplication('student-id', 'application-id');

    expect(result.status).toBe('submitted');
    expect(mocks.rpc).toHaveBeenCalledWith(
      'transition_application_status',
      expect.objectContaining({
        p_expected_status: 'draft',
        p_new_status: 'submitted',
        p_actor_id: 'student-id',
        p_submission_snapshot: expect.objectContaining({
          application: expect.objectContaining({ id: 'application-id' }),
          student_profile: expect.objectContaining({ full_name: 'Example Student' }),
        }),
      }),
    );
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });
});

describe('Admin application review', () => {
  beforeEach(() => {
    mocks.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  });

  it('records a document request with the selected document types', async () => {
    const application = {
      id: 'application-id',
      user_id: 'student-id',
      scholarship_id: 'scholarship-id',
      status: 'under_review',
      scholarships: { id: 'scholarship-id', name: 'Example Scholarship' },
    };
    const updatedApplication = { ...application, status: 'documents_required' };
    const queries = [
      makeQuery({ data: application, error: null }),
      makeQuery({ data: updatedApplication, error: null }),
    ];
    mocks.getSupabaseAdmin.mockReturnValue({
      rpc: mocks.rpc,
      from: (table: string) => {
        if (table !== 'applications') throw new Error(`Unexpected Supabase table access: ${table}`);
        const query = queries.shift();
        if (!query) throw new Error('Unexpected additional applications query');
        return query;
      },
    });

    await adminReviewApplication({
      adminId: 'admin-id',
      applicationId: 'application-id',
      status: 'documents_required',
      adminComments: 'Please provide current income proof.',
      requestedDocuments: ['income_certificate'],
    });

    expect(mocks.rpc).toHaveBeenCalledWith(
      'transition_application_status',
      expect.objectContaining({
        p_expected_status: 'under_review',
        p_new_status: 'documents_required',
        p_requested_documents: ['income_certificate'],
      }),
    );
  });

  it('rejects a document request without selected document types', async () => {
    const application = {
      id: 'application-id',
      status: 'under_review',
      scholarships: { id: 'scholarship-id', name: 'Example Scholarship' },
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      rpc: mocks.rpc,
      from: () => makeQuery({ data: application, error: null }),
    });

    await expect(
      adminReviewApplication({
        adminId: 'admin-id',
        applicationId: 'application-id',
        status: 'documents_required',
        adminComments: 'Please provide more documents.',
      }),
    ).rejects.toThrow('Select at least one document to request');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe('Application status transitions', () => {
  it('identifies requested documents that are not attached', () => {
    expect(
      getMissingRequestedDocuments(
        ['marksheet', 'income_certificate'],
        ['marksheet', 'identity_proof'],
      ),
    ).toEqual(['income_certificate']);
  });

  it('allows a student to resubmit after an admin document request', () => {
    expect(() =>
      assertApplicationStatusTransition('documents_required', 'resubmitted', 'student'),
    ).not.toThrow();
  });

  it('requires review before an admin can approve an application', () => {
    expect(() =>
      assertApplicationStatusTransition('submitted', 'approved', 'admin'),
    ).toThrow(/Cannot change application status/);
  });

  it('allows an admin to resume review of a resubmitted application', () => {
    expect(() =>
      assertApplicationStatusTransition('resubmitted', 'under_review', 'admin'),
    ).not.toThrow();
  });
});
