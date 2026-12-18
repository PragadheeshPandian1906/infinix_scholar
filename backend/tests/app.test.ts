import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  getSupabaseAdmin: vi.fn(),
}));

vi.mock('../src/config/supabase.js', () => ({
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

  it('allows admins to request a signed URL for application document review', async () => {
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
      from: (table: string) =>
        table === 'profiles'
          ? makeQuery({
              data: {
                id: 'admin-id',
                email: 'admin@example.com',
                full_name: 'Admin',
                role: 'admin',
                preferred_language: 'en',
              },
              error: null,
            })
          : makeQuery({ data: null, error: { message: 'not found' } }),
    });

    const response = await request(createApp())
      .get('/api/documents/document-id/signed-url')
      .set('Authorization', 'Bearer valid-admin-token')
      .expect(404);

    expect(response.body.error).toBe('Document not found');
  });
});
