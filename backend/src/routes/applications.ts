import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getStudentApplication,
  listStudentApplications,
  saveApplicationDraft,
  submitApplication,
} from '../services/applicationService.js';
import { applicationDraftSchema } from '../validators/schemas.js';

const router = Router();
router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  const apps = await listStudentApplications(req.user!.id);
  res.json({ success: true, data: apps });
});

router.get('/:id', async (req, res) => {
  const application = await getStudentApplication(req.user!.id, String(req.params.id));
  res.json({ success: true, data: application });
});

router.post('/draft', async (req, res) => {
  const parsed = applicationDraftSchema.parse(req.body);
  const result = await saveApplicationDraft({
    userId: req.user!.id,
    scholarshipId: parsed.scholarship_id,
    statementOfPurpose: parsed.statement_of_purpose,
    answers: parsed.answers,
    documentIds: parsed.document_ids,
  });
  res.json({ success: true, data: result });
});

router.post('/:id/submit', async (req, res) => {
  const updated = await submitApplication(req.user!.id, String(req.params.id));
  res.json({ success: true, data: updated });
});

export default router;
