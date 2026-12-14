import { getDb } from '../config/db.js';

export const matchRepo = {
  recordMatchResults(roomId, results) {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO match_history (room_id, user_id, final_rank, net_worth, coins_earned, xp_earned)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const tx = db.transaction((items) => {
      for (const item of items) {
        stmt.run(
          roomId,
          item.userId,
          item.finalRank,
          item.netWorth,
          item.coinsEarned,
          item.xpEarned
        );
      }
    });
    tx(results);
  },

  getRecentMatches(userId, limit = 15) {
    return getDb()
      .prepare(`
        SELECT
          mh.id, mh.room_id, r.code AS room_code, r.mode,
          mh.final_rank, mh.net_worth, mh.coins_earned, mh.xp_earned, mh.finished_at
        FROM match_history mh
        JOIN rooms r ON r.id = mh.room_id
        WHERE mh.user_id = ?
        ORDER BY mh.id DESC
        LIMIT ?
      `)
      .all(userId, limit)
      .map((row) => ({
        id: row.id,
        roomId: row.room_id,
        roomCode: row.room_code,
        mode: row.mode,
        finalRank: row.final_rank,
        netWorth: row.net_worth,
        coinsEarned: row.coins_earned,
        xpEarned: row.xp_earned,
        finishedAt: row.finished_at,
      }));
  },
};
