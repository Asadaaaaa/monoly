import { Router } from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { roomController } from '../controllers/roomController.js';

const router = Router();
router.post('/', requireAuth, roomController.create);
router.get('/my/active', requireAuth, roomController.listMyActive);
router.get('/:code', requireAuth, roomController.getByCode);
router.delete('/:code', requireAuth, roomController.deleteMyRoom);

export default router;
