import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { chatWithAssistant, generateApplicationDraft } from '../services/aiService.js';
import { chatRequestSchema, writingAssistantSchema } from '../validators/schemas.js';

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(requireAuth, requireRole('student'));

router.get('/history', async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('chatbot_messages')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) throw new AppError(400, error.message);
  res.json({ success: true, data: data ?? [] });
});

router.post('/', aiLimiter, async (req, res) => {
  const parsed = chatRequestSchema.parse(req.body);
  const result = await chatWithAssistant({
    userId: req.user!.id,
    message: parsed.message,
    language: parsed.language,
    sessionId: parsed.session_id,
  });
  res.json({ success: true, data: result });
});

router.post('/writing-assistant', aiLimiter, async (req, res) => {
  const parsed = writingAssistantSchema.parse(req.body);
  const result = await generateApplicationDraft({
    userId: req.user!.id,
    scholarshipId: parsed.scholarship_id,
    taskType: parsed.task_type,
    promptQuestion: parsed.prompt_question,
    language: parsed.language,
  });
  res.json({ success: true, data: result });
});

export default router;
