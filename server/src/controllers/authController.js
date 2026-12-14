import bcrypt from 'bcryptjs';
import { userRepo } from '../repositories/userRepo.js';
import { cosmeticRepo } from '../repositories/cosmeticRepo.js';
import { signToken } from '../middlewares/authMiddleware.js';

export const authController = {
  async register(req, res) {
    const name = String(req.body?.name || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2 || name.length > 60) {
      return res.status(400).json({ error: 'Nama harus antara 2 hingga 60 karakter.' });
    }
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      return res.status(400).json({
        error: 'Username harus 3–30 karakter (huruf kecil, angka, atau underscore).',
      });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password minimal 6 karakter.' });
    }

    const existing = userRepo.findByUsername(username);
    if (existing) {
      return res.status(409).json({ error: 'Username sudah terdaftar.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const userId = userRepo.createUser({ name, username, passwordHash });
    cosmeticRepo.unlockDefaultCosmeticsForUser(userId);

    const profile = userRepo.getUserProfile(userId);
    const token = signToken(profile);
    return res.status(201).json({ token, user: profile });
  },

  async login(req, res) {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    const userRow = userRepo.findByUsername(username);
    if (!userRow) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const profile = userRepo.getUserProfile(userRow.id);
    const token = signToken(profile);
    return res.json({ token, user: profile });
  },
};
