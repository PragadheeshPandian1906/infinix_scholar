import { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { AuthenticatedUser, UserRole } from '../types/domain.js';
import { AppError } from './errorHandler.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError(401, 'Missing or invalid authorization token'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError(401, 'Missing authorization token'));
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) {
    next(new AppError(401, 'Invalid or expired session token'));
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, preferred_language')
    .eq('id', userData.user.id)
    .single();

  if (profileError || !profile) {
    next(new AppError(403, 'User profile not found'));
    return;
  }

  req.user = {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name || '',
    role: profile.role === 'admin' ? 'admin' : 'student',
    preferredLanguage: profile.preferred_language === 'ta' ? 'ta' : 'en',
  };
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'Insufficient permissions for this resource'));
      return;
    }
    next();
  };
}
