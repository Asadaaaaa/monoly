import { useEffect, useState } from 'react';
import { Volume2, VolumeX, Download, LogOut, Trophy, Coins, Swords, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore.js';
import { soundManager } from '../utils/soundManager.js';
import { APP_VERSION } from '../utils/versionCheck.js';

export function ProfilePage({ onBack }) {
  const { user, recentMatches, logout } = useAuthStore();
  const [muted, setMuted] = useState(() => soundManager.isMuted());
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const toggleAudio = () => {
    const next = !muted;
    soundManager.setMuted(next);
    setMuted(next);
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const stats = user?.stats || { matchesPlayed: 0, wins: 0, bestNetWorth: 0 };
  const level = (stats.wins || 0) + 1;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-4 pt-4 pb-8 md:px-6 md:pt-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="cr-btn-blue inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Lobby</span>
        </button>
      )}
      {/* Royal Player Crest */}
      <div className="cr-panel-lg flex items-center gap-4 p-4">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#FFC82C] bg-gradient-to-b from-[#2785FF] to-[#135ED1] shadow-[0_3px_0_#07132B]">
          <span className="font-game cr-stroke text-3xl text-[#FFE259] uppercase">
            {user?.name?.[0] || 'P'}
          </span>
          <span className="font-game cr-stroke-sm absolute -bottom-1.5 -left-1.5 rounded-lg border-2 border-[#07132B] bg-gradient-to-b from-[#5CB8FF] to-[#135ED1] px-1.5 py-0.5 text-[10px] text-white">
            LVL {level}
          </span>
        </div>
        <div>
          <h2 className="font-game cr-stroke-sm text-2xl leading-none text-white uppercase">
            {user?.name}
          </h2>
          <p className="mt-1 text-xs font-extrabold text-[#93C5FD]">@{user?.username}</p>
        </div>
      </div>

      {/* Stat Shields */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="cr-panel p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] font-black text-[#93C5FD] uppercase">
            <Swords className="h-3.5 w-3.5 text-[#5CB8FF]" />
            Played
          </div>
          <div className="font-game cr-stroke-sm mt-1 text-2xl text-white">
            {stats.matchesPlayed}
          </div>
        </div>
        <div className="cr-panel p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] font-black text-[#FFE259] uppercase">
            <Trophy className="h-3.5 w-3.5 text-[#FFE259]" />
            Wins
          </div>
          <div className="font-game cr-stroke-gold mt-1 text-2xl text-[#FFE259]">
            {stats.wins}
          </div>
        </div>
        <div className="cr-panel p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] font-black text-[#86EFAC] uppercase">
            <Coins className="h-3.5 w-3.5 text-[#7DF249]" />
            Best Worth
          </div>
          <div className="font-game cr-stroke-sm mt-1 text-xl text-[#7DF249]">
            ${stats.bestNetWorth}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        {/* Settings Controls */}
        <div className="cr-panel space-y-2.5 p-4">
        <button
          type="button"
          onClick={toggleAudio}
          className="cr-btn-blue flex w-full items-center justify-between px-4 py-3 text-xs"
        >
          <span className="flex items-center gap-2">
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span>Sound Effects (SFX)</span>
          </span>
          <span
            className={`rounded-lg border px-2 py-0.5 text-[10px] font-black ${
              muted
                ? 'border-[#2E0707] bg-[#EA3333] text-white'
                : 'border-[#0B2605] bg-[#42C41F] text-white'
            }`}
          >
            {muted ? 'OFF' : 'ON'}
          </span>
        </button>

        {installPrompt && (
          <button
            type="button"
            onClick={handleInstallPwa}
            className="cr-btn-gold flex w-full items-center justify-between px-4 py-3 text-xs"
          >
            <span className="flex items-center gap-2">
              <Download className="h-4 w-4" />
              <span>Install Monoly (PWA)</span>
            </span>
            <span>Install</span>
          </button>
        )}

        <button
          type="button"
          onClick={logout}
          className="cr-btn-red flex w-full items-center justify-between px-4 py-3 text-xs"
        >
          <span className="flex items-center gap-2">
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </span>
        </button>
      </div>

      {/* Match History */}
      <div className="cr-panel p-4">
        <div className="font-game cr-stroke-sm mb-3 flex items-center gap-2 text-sm text-[#FFE259] uppercase">
          <Trophy className="h-4 w-4 text-[#FFE259]" />
          <span>Match History</span>
        </div>
        {recentMatches.length === 0 ? (
          <div className="text-center text-xs font-extrabold text-[#93C5FD]">
            No completed matches yet.
          </div>
        ) : (
          <div className="space-y-2">
            {recentMatches.map((m) => (
              <div key={m.id} className="cr-well flex items-center justify-between px-3 py-2 text-xs">
                <div className="font-extrabold text-white">
                  <span
                    className={`font-game mr-1.5 rounded-md border px-1.5 py-0.5 text-[10px] ${
                      m.finalRank === 1
                        ? 'border-[#261200] bg-[#FFE259] text-[#261200]'
                        : 'border-[#07132B] bg-[#1E4484] text-white'
                    }`}
                  >
                    #{m.finalRank}
                  </span>
                  {m.mode} ({m.roomCode})
                </div>
                <div className="font-game text-sm text-[#FFE259]">
                  ${m.netWorth.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      <div className="text-center text-[11px] font-black tracking-wider text-[#93C5FD] uppercase">
        Monoly • v{APP_VERSION}
      </div>
    </div>
  );
}
