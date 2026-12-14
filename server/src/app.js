import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env.js';
import { getDb } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import cosmeticRoutes from './routes/cosmeticRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import { attachSocketHandlers } from './sockets/index.js';
import { roomRepo } from './repositories/roomRepo.js';
import { roomManager } from './sockets/roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');
const ROOT_PKG_PATH = path.resolve(__dirname, '../../package.json');

export function getAppVersionInfo() {
  const versionJsonPath = path.join(CLIENT_DIST_DIR, 'version.json');
  try {
    if (fs.existsSync(versionJsonPath)) {
      return JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
    }
  } catch {
    // fallback below
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(ROOT_PKG_PATH, 'utf8'));
    return { version: pkg.version || '1.0.0', buildId: pkg.version || '1.0.0', builtAt: null };
  } catch {
    return { version: '1.0.0', buildId: '1.0.0', builtAt: null };
  }
}

export function createServerApp(options = {}) {
  // Ensure SQLite database is initialized
  getDb();

  const app = express();
  app.set('trust proxy', 1);

  const rawOrigin = options.corsOrigin || env.CLIENT_ORIGIN || '*';
  const corsOrigin =
    typeof rawOrigin === 'string' && rawOrigin.includes(',')
      ? rawOrigin.split(',').map((s) => s.trim()).filter(Boolean)
      : rawOrigin;

  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    const info = getAppVersionInfo();
    res.json({ ok: true, status: 'healthy', ...info, timestamp: Date.now() });
  });

  app.get('/api/version', (_req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(getAppVersionInfo());
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/me', userRoutes);
  app.use('/api/cosmetics', cosmeticRoutes);
  app.use('/api/rooms', roomRoutes);

  if (fs.existsSync(CLIENT_DIST_DIR)) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) {
        return next();
      }
      return res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST', 'PATCH'],
      credentials: true,
    },
  });

  attachSocketHandlers(io);

  // Periodically remove abandoned WAITING lobbies
  const cleanupTimer = setInterval(() => {
    try {
      const deletedCodes = roomRepo.cleanupStaleWaitingRooms(10);
      for (const code of deletedCodes) roomManager.evictRoom(code);
    } catch {
      // ignore if DB already closed during test teardown
    }
  }, 5 * 60 * 1000);
  cleanupTimer.unref();

  return { app, httpServer, io };
}
