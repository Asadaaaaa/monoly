import { socketAuthMiddleware } from '../middlewares/authMiddleware.js';
import { getAppVersionInfo } from '../app.js';
import { registerLobbyHandlers } from './lobbyHandler.js';
import { registerGameHandlers } from './gameHandler.js';
import { registerMatchmakingHandlers } from './matchmakingHandler.js';

export function attachSocketHandlers(io) {
  io.use(socketAuthMiddleware);

  io.on('connection', (socket) => {
    socket.emit('APP_VERSION', getAppVersionInfo());
    registerLobbyHandlers(io, socket);
    registerGameHandlers(io, socket);
    registerMatchmakingHandlers(io, socket);
  });
}
