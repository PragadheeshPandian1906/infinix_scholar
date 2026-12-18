import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  createUser: vi.fn(),
  upsertProfile: vi.fn(),
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: () => ({
    auth: {
      admin: {
        createUser: supabaseMocks.createUser,
      },
    },
    from: () => ({
      upsert: supabaseMocks.upsertProfile,
    }),
  }),
}));

import { createApp } from '../src/app.js';

describe('Student registration', () => {
  beforeEach(() => {
    supabaseMocks.createUser.mockReset().mockResolvedValue({
      data: { user: { id: 'student-id', email: 'student@example.com' } },
      error: null,
    });
    supabaseMocks.upsertProfile.mockReset().mockResolvedValue({ error: null });
  });

  it('creates an immediately confirmed student account without requiring email verification', async () => {
    const response = await request(createApp())
      .post('/api/auth/register')
      .send({
        email: 'student@example.com',
        password: 'secure-password',
        full_name: 'Example Student',
        phone: '+911234567890',
      });

    expect(response.status).toBe(201);
    expect(response.body.data.message).toBe('Account created. You can sign in now.');
    expect(supabaseMocks.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email_confirm: true,
        user_metadata: {
          full_name: 'Example Student',
          phone: '+911234567890',
        },
      }),
    );
    expect(supabaseMocks.upsertProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'student-id',
        role: 'student',
        phone: '+911234567890',
      }),
    );
  });
});
