import { Router } from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { userController } from '../controllers/userController.js';

const router = Router();
router.get('/', requireAuth, userController.getMe);

export default router;
