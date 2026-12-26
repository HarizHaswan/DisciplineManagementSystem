import { Router } from 'express';
import { getDashboardStats } from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Aggregate dashboard access is independent of account administration.
router.get('/dashboard', authenticate, (req, res, next) => req.user.canViewAnalytics ? next() : res.sendStatus(403), getDashboardStats);

export default router;
