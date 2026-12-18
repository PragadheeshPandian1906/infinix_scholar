import multer from 'multer';
import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  achievementSchema,
  additionalInformationSchema,
  semesterPerformanceSchema,
} from '../validators/schemas.js';
import {
  createAchievement,
  createSemester,
  deleteAchievement,
  deleteSemester,
  getAdditionalInformation,
  listAchievements,
  listSemesters,
  putAdditionalInformation,
  setAchievementCertificate,
  updateAchievement,
  updateSemester,
} from '../modules/additional-information/additionalInformationService.js';
import { uploadOrReplaceDocument } from '../services/documentService.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
router.use(requireAuth, requireRole('student'));

router.get('/', async (req, res) => {
  res.json({ success: true, data: await getAdditionalInformation(req.user!.id) });
});

router.put('/', async (req, res) => {
  const parsed = additionalInformationSchema.parse(req.body);
  res.json({ success: true, data: await putAdditionalInformation(req.user!.id, parsed) });
});

router.get('/semesters', async (req, res) => {
  res.json({ success: true, data: await listSemesters(req.user!.id) });
});
router.post('/semesters', async (req, res) => {
  const parsed = semesterPerformanceSchema.parse(req.body);
  res.status(201).json({ success: true, data: await createSemester(req.user!.id, parsed) });
});
router.put('/semesters/:id', async (req, res) => {
  const parsed = semesterPerformanceSchema.parse(req.body);
  res.json({ success: true, data: await updateSemester(req.user!.id, String(req.params.id), parsed) });
});
router.delete('/semesters/:id', async (req, res) => {
  res.json({ success: true, data: await deleteSemester(req.user!.id, String(req.params.id)) });
});

router.get('/achievements', async (req, res) => {
  res.json({ success: true, data: await listAchievements(req.user!.id) });
});
router.post('/achievements', async (req, res) => {
  const parsed = achievementSchema.parse(req.body);
  res.status(201).json({ success: true, data: await createAchievement(req.user!.id, parsed) });
});
router.put('/achievements/:id', async (req, res) => {
  const parsed = achievementSchema.parse(req.body);
  res.json({ success: true, data: await updateAchievement(req.user!.id, String(req.params.id), parsed) });
});
router.delete('/achievements/:id', async (req, res) => {
  res.json({ success: true, data: await deleteAchievement(req.user!.id, String(req.params.id)) });
});

router.post('/achievements/:id/certificate', upload.single('file'), async (req, res) => {
  if (!req.file) throw new AppError(400, 'No certificate uploaded');
  const uploaded = await uploadOrReplaceDocument({
    userId: req.user!.id,
    documentType: 'achievement_certificate',
    file: req.file,
  });
  const achievement = await setAchievementCertificate(
    req.user!.id,
    String(req.params.id),
    uploaded.document.storage_path,
    uploaded.document.id,
  );
  res.status(201).json({ success: true, data: { achievement, document: uploaded.document, verification: uploaded.verification } });
});

export default router;
