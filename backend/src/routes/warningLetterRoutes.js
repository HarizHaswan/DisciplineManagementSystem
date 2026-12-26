import { Router } from 'express';
import {
  getAllWarningLetters,
  getWarningLetterPDF,
} from '../controllers/warningLetterController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Protected routes (available to both ADMIN and TEACHER)
// Note: Teachers are restricted to view only ISSUED status inside the controller itself
router.get('/', authenticate, getAllWarningLetters);
router.get('/:id(\\d+)/pdf', authenticate, getWarningLetterPDF);

// Historical letters are read-only. New decisions use the SSDM follow-up register.
export default router;
