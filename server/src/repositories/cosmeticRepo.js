import { getDb } from '../config/db.js';
import { userRepo } from './userRepo.js';

export const cosmeticRepo = {
  findById(id) {
    return getDb().prepare('SELECT * FROM cosmetics WHERE id = ?').get(id) || null;
  },

  findByCode(code) {
    return getDb().prepare('SELECT * FROM cosmetics WHERE code = ?').get(code) || null;
  },

  listForUser(userId) {
    const db = getDb();
    const user = userRepo.findById(userId);
    const rows = db
      .prepare(`
        SELECT
          c.*,
          CASE WHEN uc.user_id IS NOT NULL THEN 1 ELSE 0 END AS unlocked,
          uc.unlocked_at
        FROM cosmetics c
        LEFT JOIN user_cosmetics uc
          ON uc.cosmetic_id = c.id AND uc.user_id = ?
        ORDER BY c.type ASC, c.price_coins ASC, c.id ASC
      `)
      .all(userId);

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      code: row.code,
      name: row.name,
      priceCoins: row.price_coins,
      unlockRule: row.unlock_rule,
      assetUrl: row.asset_url,
      unlocked: Boolean(row.unlocked),
      unlockedAt: row.unlocked_at,
      equipped:
        user?.equipped_avatar_id === row.id || user?.equipped_token_id === row.id,
    }));
  },

  unlockCosmetic(userId, cosmeticId) {
    const info = getDb()
      .prepare('INSERT OR IGNORE INTO user_cosmetics (user_id, cosmetic_id) VALUES (?, ?)')
      .run(userId, cosmeticId);
    return info.changes > 0;
  },

  unlockCosmeticByCode(userId, code) {
    const item = this.findByCode(code);
    if (!item) return null;
    const newlyUnlocked = this.unlockCosmetic(userId, item.id);
    return newlyUnlocked ? item : null;
  },

  hasCosmetic(userId, cosmeticId) {
    const row = getDb()
      .prepare('SELECT 1 FROM user_cosmetics WHERE user_id = ? AND cosmetic_id = ?')
      .get(userId, cosmeticId);
    return Boolean(row);
  },

  unlockDefaultCosmeticsForUser(userId) {
    const db = getDb();
    const freeItems = db
      .prepare('SELECT * FROM cosmetics WHERE price_coins = 0 AND unlock_rule IS NULL')
      .all();

    const tx = db.transaction(() => {
      for (const item of freeItems) {
        db.prepare('INSERT OR IGNORE INTO user_cosmetics (user_id, cosmetic_id) VALUES (?, ?)').run(
          userId,
          item.id
        );
      }
      const defaultAvatar = freeItems.find((c) => c.code === 'classic_banker') || freeItems.find((c) => c.type === 'AVATAR_2D');
      const defaultToken = freeItems.find((c) => c.code === 'top_hat') || freeItems.find((c) => c.type === 'TOKEN_3D');
      if (defaultAvatar) {
        userRepo.equipCosmetic(userId, 'AVATAR_2D', defaultAvatar.id);
      }
      if (defaultToken) {
        userRepo.equipCosmetic(userId, 'TOKEN_3D', defaultToken.id);
      }
    });

    tx();
  },

  buyCosmetic(userId, cosmeticId) {
    const db = getDb();
    const tx = db.transaction(() => {
      const user = db.prepare('SELECT id, coins FROM users WHERE id = ?').get(userId);
      const item = db.prepare('SELECT * FROM cosmetics WHERE id = ?').get(cosmeticId);
      if (!user || !item) {
        const err = new Error('Kosmetik tidak ditemukan.');
        err.status = 404;
        throw err;
      }
      const alreadyOwned = db
        .prepare('SELECT 1 FROM user_cosmetics WHERE user_id = ? AND cosmetic_id = ?')
        .get(userId, cosmeticId);
      if (alreadyOwned) {
        const err = new Error('Anda sudah memiliki kosmetik ini.');
        err.status = 409;
        throw err;
      }
      if (user.coins < item.price_coins) {
        const err = new Error('Koin tidak mencukupi untuk membeli kosmetik ini.');
        err.status = 400;
        throw err;
      }
      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(item.price_coins, userId);
      db.prepare('INSERT INTO user_cosmetics (user_id, cosmetic_id) VALUES (?, ?)').run(
        userId,
        cosmeticId
      );
      return {
        item,
        coins: user.coins - item.price_coins,
      };
    });

    return tx();
  },
};
