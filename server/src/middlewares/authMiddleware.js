import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { userRepo } from '../repositories/userRepo.js';

export function signToken(user) {
  return jwt.sign(
    { userId: user.id, username: user.username },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Token autentikasi diperlukan.' });
  }
  try {
    const payload = verifyToken(token);
    const user = userRepo.findById(payload.userId);
    if (!user) {
      return res.status(401).json({ error: 'Akun tidak ditemukan.' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Token tidak valid atau kedaluwarsa.' });
  }
}

export function socketAuthMiddleware(socket, next) {
  const token =
    socket.handshake.auth?.token ||
    (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) {
    return next(new Error('Autentikasi diperlukan.'));
  }
  try {
    const payload = verifyToken(token);
    const user = userRepo.findById(payload.userId);
    if (!user) {
      return next(new Error('Akun tidak ditemukan.'));
    }
    socket.user = { id: user.id, name: user.name, username: user.username };
    return next();
  } catch {
    return next(new Error('Token tidak valid.'));
  }
}
