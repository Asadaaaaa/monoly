import { env } from './config/env.js';
import { closeDb } from './config/db.js';
import { createServerApp } from './app.js';
import { roomManager } from './sockets/roomManager.js';
import { matchmakingManager } from './sockets/matchmakingHandler.js';

const { httpServer, io } = createServerApp();

httpServer.listen(env.PORT, () => {
  console.log(`Monopoly 3D Server listening on http://localhost:${env.PORT}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down server gracefully...`);
  matchmakingManager.clearAll();
  roomManager.clearAll();
  io.close();
  httpServer.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
