import { useCallback, useEffect, useRef, useState } from 'react';
import { ROOM_STATUS } from '@monopoly/shared';
import { useAuthStore } from './store/useAuthStore.js';
import { useGameStore } from './store/useGameStore.js';
import { startAutoUpdateWatcher } from './utils/versionCheck.js';
import { SplashScreen } from './components/SplashScreen.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { LobbyPage } from './pages/LobbyPage.jsx';
import { GamePage } from './pages/GamePage.jsx';

function normalizePath(p) {
  return p && p.startsWith('/game') ? '/game' : '/';
}

export function App() {
  const { token, user, activeRooms, hydrated, hydrate } = useAuthStore();
  const { room, gameState, toast, leaveLocalRoom, resumeRoom, bindSocketListeners, showToast } =
    useGameStore();
  const autoRejoinCheckedRef = useRef(false);
  const [navTab, setNavTab] = useState('play');
  const [authScreen, setAuthScreen] = useState('login'); // 'login' | 'register'
  const [splashState, setSplashState] = useState('visible'); // 'visible' | 'fading' | 'done'
  const [path, setPath] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('join') && !window.location.pathname.startsWith('/game')) {
      window.history.replaceState(null, '', `/game${window.location.search}`);
      return '/game';
    }
    return normalizePath(window.location.pathname);
  });

  const navigate = useCallback((to) => {
    const target = normalizePath(to);
    if (window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
    setPath(target);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    const minSplash = new Promise((r) => setTimeout(r, 1250));
    Promise.all([hydrate(), minSplash]).finally(() => {
      if (!active) return;
      setSplashState('fading');
      setTimeout(() => {
        if (active) setSplashState('done');
      }, 300);
    });
    return () => {
      active = false;
    };
  }, [hydrate]);

  useEffect(() => {
    return startAutoUpdateWatcher((remote) => {
      showToast(`New update v${remote.version}! Refreshing...`, 'info');
    });
  }, [showToast]);

  useEffect(() => {
    if (token && user) {
      bindSocketListeners();
    } else {
      autoRejoinCheckedRef.current = false;
    }
  }, [token, user, bindSocketListeners]);

  useEffect(() => {
    if (!token || !user || !hydrated || splashState === 'visible' || room || autoRejoinCheckedRef.current) {
      return;
    }
    autoRejoinCheckedRef.current = true;
    const running = (activeRooms || []).find((r) => r.status === ROOM_STATUS.PLAYING);
    if (running) {
      resumeRoom(running.code).catch(() => {});
    }
  }, [token, user, hydrated, splashState, room, activeRooms, resumeRoom]);

  useEffect(() => {
    if (token && user && path === '/') {
      window.history.replaceState(null, '', `/game${window.location.search}`);
      setPath('/game');
    }
  }, [token, user, path]);

  const ToastBanner = toast ? (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex justify-center px-4">
      <div
        className={`rounded-2xl px-5 py-2 font-game text-xs tracking-wide shadow-xl ${
          toast.tone === 'error' ? 'cr-btn-red' : 'cr-btn-gold'
        }`}
      >
        {toast.message}
      </div>
    </div>
  ) : null;

  const splashNode =
    splashState !== 'done' ? <SplashScreen fading={splashState === 'fading'} /> : null;

  // Path "/" -> Landing Page
  if (path === '/') {
    return (
      <>
        {splashNode}
        {ToastBanner}
        <LandingPage
          isLoggedIn={Boolean(token && user)}
          onEnterGame={() => navigate('/game')}
          onPlayNow={() => {
            setAuthScreen('register');
            navigate('/game');
          }}
          onLogIn={() => {
            setAuthScreen('login');
            navigate('/game');
          }}
        />
      </>
    );
  }

  // Path "/game" -> Auth (if logged out) or Game Hub / Lobby / Live 3D Game
  if (!token || !user) {
    return (
      <>
        {splashNode}
        {ToastBanner}
        <AuthPage initialMode={authScreen} onBack={() => navigate('/')} />
      </>
    );
  }

  if (room) {
    if (
      gameState ||
      room.status === ROOM_STATUS.PLAYING ||
      room.status === ROOM_STATUS.PAUSED ||
      room.status === ROOM_STATUS.FINISHED
    ) {
      return (
        <>
          {splashNode}
          {ToastBanner}
          <GamePage onExitHome={() => leaveLocalRoom()} />
        </>
      );
    }
    return (
      <>
        {splashNode}
        {ToastBanner}
        <LobbyPage />
      </>
    );
  }

  return (
    <div className="game-surface relative min-h-[100dvh] w-full">
      {splashNode}
      {ToastBanner}
      {navTab === 'play' && <HomePage onOpenProfile={() => setNavTab('profile')} />}
      {navTab === 'profile' && <ProfilePage onBack={() => setNavTab('play')} />}
    </div>
  );
}

export default App;
