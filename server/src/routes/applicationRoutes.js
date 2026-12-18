import { Router } from 'express';
import {
  createApplication,
  deleteApplication,
  getApplicationAnalytics,
  getApplicationById,
  getApplicationStats,
  getApplications,
  updateApplication,
  updateApplicationFollowUp,
  updateApplicationStatus,
  updateInterviewPrep,
} from '../controllers/applicationController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/stats', getApplicationStats);
router.get('/analytics', getApplicationAnalytics);
router.get('/', getApplications);
router.post('/', createApplication);
router.get('/:id', getApplicationById);
router.put('/:id', updateApplication);
router.patch('/:id/status', updateApplicationStatus);
router.patch('/:id/follow-up', updateApplicationFollowUp);
router.put('/:id/interview-prep', updateInterviewPrep);
router.delete('/:id', deleteApplication);

export default router;
