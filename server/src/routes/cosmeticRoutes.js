import { Router } from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { cosmeticController } from '../controllers/cosmeticController.js';

const router = Router();
router.get('/', requireAuth, cosmeticController.list);
router.post('/buy', requireAuth, cosmeticController.buy);
router.patch('/equip', requireAuth, cosmeticController.equip);

export default router;
