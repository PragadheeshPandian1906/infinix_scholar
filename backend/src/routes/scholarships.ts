import { Router } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { evaluateEligibility } from '../services/eligibilityService.js';
import { ScholarshipRecord } from '../types/domain.js';

const router = Router();
router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { search, category, minAmount, maxAmount, deadlineBefore, eligibleOnly, dataSource } = req.query;

  let query = supabase
    .from('scholarships')
    .select('*')
    .eq('is_active', true)
    .order('deadline', { ascending: true });

  if (typeof category === 'string' && category.trim() && category !== 'All') {
    query = query.eq('category', category.trim());
  }
  if (typeof dataSource === 'string' && ['demo_sample', 'verified_official'].includes(dataSource)) {
    query = query.eq('data_source', dataSource);
  }
  if (typeof minAmount === 'string' && !Number.isNaN(Number(minAmount))) {
    query = query.gte('award_amount', Number(minAmount));
  }
  if (typeof maxAmount === 'string' && !Number.isNaN(Number(maxAmount))) {
    query = query.lte('award_amount', Number(maxAmount));
  }
  if (typeof deadlineBefore === 'string' && deadlineBefore.trim()) {
    query = query.lte('deadline', deadlineBefore.trim());
  }

  const [{ data: rows, error }, { data: details }, { data: savedRows }] = await Promise.all([
    query,
    supabase.from('student_details').select('*').eq('user_id', req.user!.id).maybeSingle(),
    supabase.from('saved_scholarships').select('scholarship_id').eq('user_id', req.user!.id),
  ]);

  if (error) throw new AppError(400, error.message);

  const savedSet = new Set((savedRows ?? []).map((r) => r.scholarship_id));
  let results = ((rows ?? []) as ScholarshipRecord[]).map((sch) => {
    const eligibility = evaluateEligibility(details, sch);
    return {
      ...sch,
      is_saved: savedSet.has(sch.id),
      eligibility_status: eligibility.status,
      eligibility_summary: eligibility.summary,
    };
  });

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    results = results.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.provider.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q),
    );
  }

  if (eligibleOnly === 'true') {
    results = results.filter((s) => s.eligibility_status === 'eligible');
  }

  res.json({ success: true, data: results });
});

router.get('/saved', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('saved_scholarships')
    .select('scholarship_id, created_at, scholarships(*)')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(400, error.message);
  res.json({ success: true, data: data ?? [] });
});

router.post('/:id/save', async (req, res) => {
  const scholarshipId = String(req.params.id);
  const supabase = getSupabaseAdmin();

  const { error } = await supabase.from('saved_scholarships').upsert(
    { user_id: req.user!.id, scholarship_id: scholarshipId },
    { onConflict: 'user_id,scholarship_id' },
  );
  if (error) throw new AppError(400, error.message);
  res.json({ success: true, data: { saved: true, scholarship_id: scholarshipId } });
});

router.delete('/:id/save', async (req, res) => {
  const scholarshipId = String(req.params.id);
  const supabase = getSupabaseAdmin();

  const { error } = await supabase
    .from('saved_scholarships')
    .delete()
    .eq('user_id', req.user!.id)
    .eq('scholarship_id', scholarshipId);
  if (error) throw new AppError(400, error.message);
  res.json({ success: true, data: { saved: false, scholarship_id: scholarshipId } });
});

router.get('/:id', async (req, res) => {
  const scholarshipId = String(req.params.id);
  const supabase = getSupabaseAdmin();

  const [{ data: sch, error }, { data: details }, { data: saved }] = await Promise.all([
    supabase.from('scholarships').select('*').eq('id', scholarshipId).single(),
    supabase.from('student_details').select('*').eq('user_id', req.user!.id).maybeSingle(),
    supabase
      .from('saved_scholarships')
      .select('id')
      .eq('user_id', req.user!.id)
      .eq('scholarship_id', scholarshipId)
      .maybeSingle(),
  ]);

  if (error || !sch) throw new AppError(404, 'Scholarship not found');

  const eligibility = evaluateEligibility(details, sch as ScholarshipRecord);
  res.json({
    success: true,
    data: {
      ...sch,
      is_saved: Boolean(saved),
      eligibility,
    },
  });
});

export default router;
