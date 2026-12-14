import { create } from 'zustand';
import { apiRequest, getStoredToken, setStoredToken } from '../api/httpClient.js';
import { connectSocket, disconnectSocket } from '../socket/socketClient.js';

export const useAuthStore = create((set, get) => ({
  token: getStoredToken(),
  user: null,
  recentMatches: [],
  cosmetics: [],
  activeRooms: [],
  loading: false,
  hydrated: false,
  error: null,

  async hydrate() {
    const token = getStoredToken();
    if (!token) {
      set({ token: null, user: null, hydrated: false });
      return;
    }
    set({ loading: true, error: null });
    try {
      const [meData, cosData, activeData] = await Promise.all([
        apiRequest('/api/me'),
        apiRequest('/api/cosmetics'),
        apiRequest('/api/rooms/my/active'),
      ]);
      set({
        token,
        user: meData.user,
        recentMatches: meData.recentMatches || [],
        cosmetics: cosData.cosmetics || [],
        activeRooms: activeData.rooms || [],
        loading: false,
        hydrated: true,
      });
      connectSocket();
    } catch (err) {
      setStoredToken(null);
      set({ token: null, user: null, loading: false, hydrated: false, error: err.message });
    }
  },

  async login(username, password) {
    set({ loading: true, error: null });
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setStoredToken(data.token);
      set({ token: data.token, user: data.user, loading: false });
      await get().hydrate();
      return true;
    } catch (err) {
      set({ loading: false, error: err.message });
      return false;
    }
  },

  async register(name, username, password) {
    set({ loading: true, error: null });
    try {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, username, password }),
      });
      setStoredToken(data.token);
      set({ token: data.token, user: data.user, loading: false });
      await get().hydrate();
      return true;
    } catch (err) {
      set({ loading: false, error: err.message });
      return false;
    }
  },

  async refreshRooms() {
    if (!get().token) return;
    try {
      const activeData = await apiRequest('/api/rooms/my/active');
      set({ activeRooms: activeData.rooms || [] });
    } catch {
      // ignore transient refresh failure
    }
  },

  async equipCosmetic(cosmeticId) {
    const data = await apiRequest('/api/cosmetics/equip', {
      method: 'PATCH',
      body: JSON.stringify({ cosmeticId }),
    });
    set({ user: data.user, cosmetics: data.cosmetics });
    return data;
  },

  logout() {
    setStoredToken(null);
    disconnectSocket();
    set({
      token: null,
      user: null,
      recentMatches: [],
      cosmetics: [],
      activeRooms: [],
      hydrated: false,
      error: null,
    });
  },
}));
