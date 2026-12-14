import { ACHIEVEMENTS } from '@monopoly/shared';
import { cosmeticRepo } from '../repositories/cosmeticRepo.js';
import { userRepo } from '../repositories/userRepo.js';

export const cosmeticController = {
  list(req, res) {
    const cosmetics = cosmeticRepo.listForUser(req.user.id);
    return res.json({
      cosmetics,
      achievements: Object.values(ACHIEVEMENTS),
    });
  },

  buy(req, res) {
    const cosmeticId = Number(req.body?.cosmeticId);
    if (!Number.isInteger(cosmeticId)) {
      return res.status(400).json({ error: 'cosmeticId tidak valid.' });
    }
    try {
      const result = cosmeticRepo.buyCosmetic(req.user.id, cosmeticId);
      const cosmetics = cosmeticRepo.listForUser(req.user.id);
      const user = userRepo.getUserProfile(req.user.id);
      return res.json({
        purchased: result.item,
        coins: result.coins,
        user,
        cosmetics,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  },

  equip(req, res) {
    const cosmeticId = Number(req.body?.cosmeticId);
    if (!Number.isInteger(cosmeticId)) {
      return res.status(400).json({ error: 'cosmeticId tidak valid.' });
    }
    const item = cosmeticRepo.findById(cosmeticId);
    if (!item) {
      return res.status(404).json({ error: 'Kosmetik tidak ditemukan.' });
    }
    cosmeticRepo.unlockCosmetic(req.user.id, cosmeticId);
    userRepo.equipCosmetic(req.user.id, item.type, item.id);
    const user = userRepo.getUserProfile(req.user.id);
    const cosmetics = cosmeticRepo.listForUser(req.user.id);
    return res.json({ user, cosmetics });
  },
};
