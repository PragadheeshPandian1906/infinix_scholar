import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  calculateReadinessForApplication,
  calculateSegmentationForStudent,
  getReadinessList,
  getSegmentationList,
} from '../modules/rule-engine/intelligenceService.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

router.get('/readiness', async (_req, res) => {
  res.json({ success: true, data: await getReadinessList() });
});
router.get('/readiness/:applicationId', async (req, res) => {
  res.json({ success: true, data: await calculateReadinessForApplication(String(req.params.applicationId)) });
});
router.post('/readiness/:applicationId/recalculate', async (req, res) => {
  res.json({ success: true, data: await calculateReadinessForApplication(String(req.params.applicationId)) });
});
router.get('/segmentation', async (_req, res) => {
  res.json({ success: true, data: await getSegmentationList() });
});
router.get('/segmentation/:studentId', async (req, res) => {
  res.json({ success: true, data: await calculateSegmentationForStudent(String(req.params.studentId)) });
});
router.post('/segmentation/:studentId/recalculate', async (req, res) => {
  res.json({ success: true, data: await calculateSegmentationForStudent(String(req.params.studentId)) });
});

export default router;
