import { Router } from 'express';
import {
  createResume,
  deleteResume,
  downloadResume,
  getResumes,
  updateResume,
} from '../controllers/resumeController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadResumeFile } from '../middleware/upload.js';

const router = Router();

router.use(requireAuth);

router.get('/', getResumes);
router.post('/', uploadResumeFile, createResume);
router.get('/:id/download', downloadResume);
router.put('/:id', uploadResumeFile, updateResume);
router.delete('/:id', deleteResume);

export default router;
