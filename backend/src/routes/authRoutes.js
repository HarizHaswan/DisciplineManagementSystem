import { Router } from 'express';
import { login, register, getMe, changePassword, listUsers, updateAccess, resetTeacherPassword } from '../controllers/authController.js';
import { authenticate, restrictTo } from '../middleware/auth.js';

const router = Router();

// Public routes
router.post('/login', login);

// Protected routes (requires login)
router.get('/me', authenticate, getMe);
router.post('/password', authenticate, changePassword);
router.get('/users', authenticate, restrictTo('ADMIN'), listUsers);
router.put('/users/:id', authenticate, restrictTo('ADMIN'), updateAccess);

router.post('/users/:id/reset-password', authenticate, restrictTo('ADMIN'), resetTeacherPassword);
router.post('/register', authenticate, restrictTo('ADMIN'), register);

export default router;
