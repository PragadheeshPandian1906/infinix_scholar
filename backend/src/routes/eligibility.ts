import { Router } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { analyzeScholarshipGap, evaluateEligibility } from '../services/eligibilityService.js';
import { ScholarshipRecord } from '../types/domain.js';

const router = Router();
router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const [{ data: details }, { data: scholarships, error }] = await Promise.all([
    supabase.from('student_details').select('*').eq('user_id', req.user!.id).maybeSingle(),
    supabase.from('scholarships').select('*').eq('is_active', true).order('deadline', { ascending: true }),
  ]);

  if (error) throw new AppError(400, error.message);

  const evaluations = ((scholarships ?? []) as ScholarshipRecord[]).map((sch) =>
    evaluateEligibility(details, sch),
  );
  res.json({ success: true, data: evaluations });
});

router.get('/:scholarshipId', async (req, res) => {
  const scholarshipId = String(req.params.scholarshipId);
  const supabase = getSupabaseAdmin();

  const [{ data: details }, { data: sch, error }] = await Promise.all([
    supabase.from('student_details').select('*').eq('user_id', req.user!.id).maybeSingle(),
    supabase.from('scholarships').select('*').eq('id', scholarshipId).single(),
  ]);

  if (error || !sch) throw new AppError(404, 'Scholarship not found');
  res.json({ success: true, data: evaluateEligibility(details, sch as ScholarshipRecord) });
});

router.get('/:scholarshipId/gap-analysis', async (req, res) => {
  const scholarshipId = String(req.params.scholarshipId);
  const supabase = getSupabaseAdmin();

  const [{ data: details }, { data: sch, error }, { data: docs }] = await Promise.all([
    supabase.from('student_details').select('*').eq('user_id', req.user!.id).maybeSingle(),
    supabase.from('scholarships').select('*').eq('id', scholarshipId).single(),
    supabase.from('student_documents').select('document_type').eq('user_id', req.user!.id),
  ]);

  if (error || !sch) throw new AppError(404, 'Scholarship not found');
  const docTypes = (docs ?? []).map((d) => d.document_type);
  const gap = analyzeScholarshipGap(details, sch as ScholarshipRecord, docTypes);
  res.json({ success: true, data: gap });
});

export default router;
