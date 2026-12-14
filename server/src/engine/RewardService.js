import { ACHIEVEMENTS } from '@monopoly/shared';
import { userRepo } from '../repositories/userRepo.js';
import { cosmeticRepo } from '../repositories/cosmeticRepo.js';
import { matchRepo } from '../repositories/matchRepo.js';

const COIN_REWARDS_BY_RANK = {
  1: 200,
  2: 120,
  3: 80,
};

const XP_REWARDS_BY_RANK = {
  1: 150,
  2: 100,
  3: 70,
};

export class RewardService {
  static distributeMatchRewards(roomId, gameState) {
    if (!gameState?.rankings?.length) return null;

    const rewardsByUser = [];
    const matchHistoryRows = [];

    for (const entry of gameState.rankings) {
      const coinsEarned = COIN_REWARDS_BY_RANK[entry.rank] || 50;
      const xpEarned = XP_REWARDS_BY_RANK[entry.rank] || 40;
      const stats = gameState.matchStats?.[entry.userId] || {};

      userRepo.addRewards(entry.userId, coinsEarned, xpEarned);

      const unlockedAchievements = [];
      const newlyUnlockedCosmetics = [];

      const checkUnlock = (achievementKey) => {
        const ach = ACHIEVEMENTS[achievementKey];
        if (!ach) return;
        unlockedAchievements.push({
          code: ach.code,
          name: ach.name,
          description: ach.description,
        });
        const unlockedItem = cosmeticRepo.unlockCosmeticByCode(entry.userId, ach.unlocksCode);
        if (unlockedItem) {
          newlyUnlockedCosmetics.push({
            id: unlockedItem.id,
            code: unlockedItem.code,
            name: unlockedItem.name,
            type: unlockedItem.type,
            assetUrl: unlockedItem.asset_url,
          });
        }
      };

      if (entry.rank === 1) {
        checkUnlock('FIRST_VICTORY');
      }
      if (stats.escapedJailByDouble) {
        checkUnlock('LUCKY_ESCAPE');
      }
      if ((stats.bankruptciesCaused || 0) >= 1) {
        checkUnlock('RUTHLESS');
      }
      if ((stats.hotelsBuilt || 0) >= 3) {
        checkUnlock('REAL_ESTATE_MOGUL');
      }
      if ((stats.auctionsWon || 0) >= 2) {
        checkUnlock('AUCTION_SHARK');
      }

      matchHistoryRows.push({
        userId: entry.userId,
        finalRank: entry.rank,
        netWorth: entry.netWorth,
        coinsEarned,
        xpEarned,
      });

      rewardsByUser.push({
        userId: entry.userId,
        name: entry.name,
        rank: entry.rank,
        netWorth: entry.netWorth,
        coinsEarned,
        xpEarned,
        unlockedAchievements,
        newlyUnlockedCosmetics,
      });
    }

    matchRepo.recordMatchResults(roomId, matchHistoryRows);

    return {
      winnerId: gameState.winnerId,
      endReason: gameState.endReason,
      rankings: gameState.rankings,
      rewardsByUser,
    };
  }
}
