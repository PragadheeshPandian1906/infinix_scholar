import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  deleteStudentDocument,
  getSignedDocumentUrl,
  listStudentDocuments,
  uploadOrReplaceDocument,
} from '../services/documentService.js';
import { documentTypeEnum } from '../validators/schemas.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(requireAuth);

router.get('/', requireRole('student'), async (req, res) => {
  const docs = await listStudentDocuments(req.user!.id);
  res.json({ success: true, data: docs });
});

router.post('/upload', requireRole('student'), upload.single('file'), async (req, res) => {
  if (!req.file) throw new AppError(400, 'No file uploaded');
  const documentType = documentTypeEnum.parse(req.body.document_type);
  const result = await uploadOrReplaceDocument({
    userId: req.user!.id,
    documentType,
    file: req.file,
  });
  res.status(201).json({ success: true, data: result });
});

router.put('/:id/replace', requireRole('student'), upload.single('file'), async (req, res) => {
  if (!req.file) throw new AppError(400, 'No file uploaded');
  const documentType = documentTypeEnum.parse(req.body.document_type);
  const result = await uploadOrReplaceDocument({
    userId: req.user!.id,
    documentType,
    file: req.file,
    replaceDocumentId: String(req.params.id),
  });
  res.json({ success: true, data: result });
});

router.get('/:id/signed-url', async (req, res) => {
  const result = await getSignedDocumentUrl(
    String(req.params.id),
    req.user!.id,
    req.user!.role,
  );
  res.json({ success: true, data: result });
});

router.delete('/:id', requireRole('student'), async (req, res) => {
  const result = await deleteStudentDocument(String(req.params.id), req.user!.id);
  res.json({ success: true, data: result });
});

export default router;
