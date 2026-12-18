import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
}));

vi.mock('../src/config/supabase.js', () => ({
  DOCUMENTS_BUCKET: 'student-documents',
  getSupabaseAdmin: mocks.getSupabaseAdmin,
}));

import { createApp } from '../src/app.js';

const originalAllowedOrigins = process.env.ALLOWED_ORIGINS;

afterEach(() => {
  if (originalAllowedOrigins === undefined) {
    delete process.env.ALLOWED_ORIGINS;
  } else {
    process.env.ALLOWED_ORIGINS = originalAllowedOrigins;
  }
});

describe('CORS origin policy', () => {
  it('allows configured web origins', async () => {
    process.env.ALLOWED_ORIGINS = 'http://localhost:8081';

    const response = await request(createApp())
      .get('/not-found')
      .set('Origin', 'http://localhost:8081')
      .expect(404);

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8081');
  });

  it('allows the local web preview origin on port 8765', async () => {
    process.env.ALLOWED_ORIGINS =
      'http://localhost:8081,http://127.0.0.1:8081,http://localhost:8765,http://127.0.0.1:8765';

    const response = await request(createApp())
      .get('/not-found')
      .set('Origin', 'http://127.0.0.1:8765')
      .expect(404);

    expect(response.headers['access-control-allow-origin']).toBe('http://127.0.0.1:8765');
  });

  it('rejects unconfigured web origins', async () => {
    process.env.ALLOWED_ORIGINS = 'http://localhost:8081';

    const response = await request(createApp())
      .get('/not-found')
      .set('Origin', 'https://untrusted.example')
      .expect(403);

    expect(response.body.error).toBe('Origin not allowed by CORS');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows native requests without an Origin header', async () => {
    process.env.ALLOWED_ORIGINS = 'http://localhost:8081';

    await request(createApp()).get('/not-found').expect(404);
  });

  it('prevents admins from using student application endpoints', async () => {
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      single: async () => ({
        data: {
          id: 'admin-id',
          email: 'admin@example.com',
          full_name: 'Admin',
          role: 'admin',
          preferred_language: 'en',
        },
        error: null,
      }),
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      auth: {
        getUser: async () => ({ data: { user: { id: 'admin-id' } }, error: null }),
      },
      from: () => profileQuery,
    });

    const response = await request(createApp())
      .get('/api/applications')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(403);

    expect(response.body.error).toBe('Insufficient permissions for this resource');
  });

  it('returns a signed document URL to admins for document preview', async () => {
    const makeQuery = (result: { data: unknown; error: { message: string } | null }) => {
      const query = {
        select: () => query,
        eq: () => query,
        single: async () => result,
      };
      return query;
    };
    mocks.getSupabaseAdmin.mockReturnValue({
      auth: {
        getUser: async () => ({ data: { user: { id: 'admin-id' } }, error: null }),
      },
      from: (table: string) => {
        if (table === 'profiles') {
          return makeQuery({
              data: {
                id: 'admin-id',
                email: 'admin@example.com',
                full_name: 'Admin',
                role: 'admin',
                preferred_language: 'en',
              },
              error: null,
            });
        }
        return makeQuery({
          data: {
            id: 'document-id',
            user_id: 'student-id',
            storage_path: 'student-id/document.pdf',
            file_name: 'document.pdf',
          },
          error: null,
        });
      },
      storage: {
        from: (bucket: string) => {
          expect(bucket).toBe('student-documents');
          return {
            createSignedUrl: async (path: string, expiresIn: number) => {
              expect(path).toBe('student-id/document.pdf');
              expect(expiresIn).toBe(300);
              return {
                data: { signedUrl: 'https://storage.example/signed/document.pdf' },
                error: null,
              };
            },
          };
        },
      },
    });

    const response = await request(createApp())
      .get('/api/documents/document-id/signed-url')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(200);

    expect(response.body.data.signedUrl).toBe('https://storage.example/signed/document.pdf');
    expect(response.body.data.expiresInSeconds).toBe(300);
  });
});
