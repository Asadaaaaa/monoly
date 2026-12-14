import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@monopoly/shared';
import { getStoredToken } from '../api/httpClient.js';

let socketInstance = null;
let activeRoomCode = null;

export function setActiveSocketRoom(code) {
  activeRoomCode = code ? String(code).toUpperCase() : null;
}

export function getSocket() {
  return socketInstance;
}

export function connectSocket() {
  const token = getStoredToken();
  if (!token) return null;

  if (socketInstance && socketInstance.connected) {
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.auth = { token };
    socketInstance.connect();
    return socketInstance;
  }

  socketInstance = io('/', {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 20,
  });

  socketInstance.on('connect', () => {
    if (activeRoomCode) {
      socketInstance.emit(SOCKET_EVENTS.ROOM_RECONNECT, { roomCode: activeRoomCode });
    }
  });

  return socketInstance;
}

export function disconnectSocket() {
  activeRoomCode = null;
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function emitWithAck(event, payload = {}) {
  return new Promise((resolve, reject) => {
    const sock = connectSocket();
    if (!sock) {
      return reject(new Error('Socket connection is not ready.'));
    }
    sock.emit(event, payload, (res) => {
      if (res && res.ok === false) {
        return reject(new Error(res.error || 'Server error occurred.'));
      }
      return resolve(res || { ok: true });
    });
  });
}
