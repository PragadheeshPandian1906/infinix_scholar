import { Router } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getScholarshipRecommendations } from '../services/recommendationService.js';
import { ScholarshipRecord } from '../types/domain.js';

const router = Router();
router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const [{ data: details }, { data: scholarships, error }, { data: docs }] = await Promise.all([
    supabase.from('student_details').select('*').eq('user_id', req.user!.id).maybeSingle(),
    supabase.from('scholarships').select('*').eq('is_active', true).order('deadline', { ascending: true }),
    supabase.from('student_documents').select('document_type').eq('user_id', req.user!.id),
  ]);

  if (error) throw new AppError(400, error.message);

  const recResponse = await getScholarshipRecommendations(
    req.user!.fullName,
    details,
    (scholarships ?? []) as ScholarshipRecord[],
    (docs ?? []).map((d) => d.document_type),
  );

  res.json({ success: true, data: recResponse });
});

export default router;
