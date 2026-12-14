import { getDb } from '../config/db.js';

export const userRepo = {
  createUser({ name, username, passwordHash }) {
    const db = getDb();
    const info = db
      .prepare('INSERT INTO users (name, username, password_hash) VALUES (?, ?, ?)')
      .run(name, username, passwordHash);
    return Number(info.lastInsertRowid);
  },

  findByUsername(username) {
    return getDb().prepare('SELECT * FROM users WHERE username = ?').get(username) || null;
  },

  findById(userId) {
    return getDb().prepare('SELECT * FROM users WHERE id = ?').get(userId) || null;
  },

  getOrCreateBotUser({ username = 'bot_duke', name = 'Duke Bot' } = {}) {
    const existing = this.findByUsername(username);
    if (existing) return existing;
    const id = this.createUser({
      name,
      username,
      passwordHash: '!BOT_ACCOUNT!',
    });
    return this.findById(id);
  },

  getUserProfile(userId) {
    const db = getDb();
    const user = db
      .prepare(`
        SELECT
          u.id, u.name, u.username, u.coins, u.xp,
          u.equipped_avatar_id, u.equipped_token_id, u.created_at,
          av.code AS avatar_code, av.name AS avatar_name, av.asset_url AS avatar_url,
          tk.code AS token_code, tk.name AS token_name, tk.asset_url AS token_url
        FROM users u
        LEFT JOIN cosmetics av ON av.id = u.equipped_avatar_id
        LEFT JOIN cosmetics tk ON tk.id = u.equipped_token_id
        WHERE u.id = ?
      `)
      .get(userId);
    if (!user) return null;

    const stats = db
      .prepare(`
        SELECT
          COUNT(*) AS matches_played,
          SUM(CASE WHEN final_rank = 1 THEN 1 ELSE 0 END) AS wins,
          COALESCE(MAX(net_worth), 0) AS best_net_worth
        FROM match_history
        WHERE user_id = ?
      `)
      .get(userId);

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      coins: user.coins,
      xp: user.xp,
      equippedAvatarId: user.equipped_avatar_id,
      equippedTokenId: user.equipped_token_id,
      avatar: user.avatar_code
        ? { id: user.equipped_avatar_id, code: user.avatar_code, name: user.avatar_name, assetUrl: user.avatar_url }
        : null,
      token: user.token_code
        ? { id: user.equipped_token_id, code: user.token_code, name: user.token_name, assetUrl: user.token_url }
        : null,
      stats: {
        matchesPlayed: stats.matches_played || 0,
        wins: stats.wins || 0,
        bestNetWorth: stats.best_net_worth || 0,
      },
      createdAt: user.created_at,
    };
  },

  addRewards(userId, coinsEarned, xpEarned) {
    getDb()
      .prepare('UPDATE users SET coins = coins + ?, xp = xp + ? WHERE id = ?')
      .run(coinsEarned, xpEarned, userId);
  },

  equipCosmetic(userId, type, cosmeticId) {
    const column = type === 'AVATAR_2D' ? 'equipped_avatar_id' : 'equipped_token_id';
    getDb()
      .prepare(`UPDATE users SET ${column} = ? WHERE id = ?`)
      .run(cosmeticId, userId);
  },
};
