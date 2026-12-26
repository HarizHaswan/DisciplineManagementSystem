import { Router } from 'express';
import { login, register, getMe, changePassword, listUsers, updateAccess, issueTemporary } from '../controllers/authController.js';
import { authenticate, restrictTo } from '../middleware/auth.js';

const router = Router();

// Public routes
router.post('/login', login);

// Protected routes (requires login)
const allowTemporary = (req, res, next) => {
  req.allowTemporary = true;
  next();
};
router.get('/me', allowTemporary, authenticate, getMe);
router.post('/password', allowTemporary, authenticate, changePassword);
router.get('/users', authenticate, restrictTo('ADMIN'), listUsers);
router.put('/users/:id', authenticate, restrictTo('ADMIN'), updateAccess);

router.post('/users/:id/temporary-password', authenticate, restrictTo('ADMIN'), issueTemporary);
router.post('/register', authenticate, restrictTo('ADMIN'), register);

export default router;
