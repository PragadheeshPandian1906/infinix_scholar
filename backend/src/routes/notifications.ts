import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { listNotifications, markNotificationRead } from '../services/notificationService.js';

const router = Router();
router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  const items = await listNotifications(req.user!.id);
  res.json({ success: true, data: items });
});

router.patch('/:id/read', async (req, res) => {
  const updated = await markNotificationRead(req.user!.id, String(req.params.id));
  res.json({ success: true, data: updated });
});

export default router;
