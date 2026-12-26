import reports from './reports.js';
import { Router } from 'express';
import {
  getAllOffences,
  getOffenceById,
  updateOffence,
  deleteOffence,
} from '../controllers/offenceRecordController.js';
import { authenticate, restrictTo } from '../middleware/auth.js';

const router = Router();

// Protected routes (teachers can see and log)
router.get('/', authenticate, getAllOffences);
router.get('/:id(\\d+)', authenticate, getOffenceById);
router.use(reports);

// Admin-only routes
router.put('/:id(\\d+)', authenticate, restrictTo('ADMIN'), updateOffence);
router.delete('/:id(\\d+)', authenticate, restrictTo('ADMIN'), deleteOffence);

export default router;
