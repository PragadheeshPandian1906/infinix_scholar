import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getStudentProfile, upsertStudentProfile } from '../services/profileService.js';
import { profileUpdateSchema } from '../validators/schemas.js';

const router = Router();

router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  const data = await getStudentProfile(req.user!.id);
  res.json({ success: true, data });
});

router.put('/', async (req, res) => {
  const parsed = profileUpdateSchema.parse(req.body);
  const data = await upsertStudentProfile(req.user!.id, parsed);
  res.json({ success: true, data });
});

export default router;
