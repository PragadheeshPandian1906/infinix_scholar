import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { registerSchema } from '../validators/schemas.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/register', authLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: input.full_name,
      phone: input.phone ?? null,
    },
  });

  if (error || !data.user) {
    throw new AppError(400, error?.message || 'Registration failed');
  }

  const { error: profileError } = await supabase.from('profiles').upsert({
    id: data.user.id,
    email: input.email,
    full_name: input.full_name,
    phone: input.phone ?? null,
    role: 'student',
  });

  if (profileError) {
    throw new AppError(500, 'Account was created, but its profile could not be saved.');
  }

  res.status(201).json({
    success: true,
    data: {
      id: data.user.id,
      email: data.user.email,
      role: 'student',
      message: 'Account created. You can sign in now.',
    },
  });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({
    success: true,
    data: req.user,
  });
});

export default router;
