import { userRepo } from '../repositories/userRepo.js';
import { matchRepo } from '../repositories/matchRepo.js';

export const userController = {
  getMe(req, res) {
    const profile = userRepo.getUserProfile(req.user.id);
    const recentMatches = matchRepo.getRecentMatches(req.user.id, 15);
    return res.json({
      user: profile,
      recentMatches,
    });
  },
};
