import { useEffect, useState } from 'react';
import {
  PlusCircle,
  LogIn,
  Play,
  PauseCircle,
  RefreshCw,
  Lock,
  X,
  Loader2,
  Info,
  Trash2,
  LogOut,
} from 'lucide-react';
import { DEFAULT_ROOM_SETTINGS, GAME_MODES } from '@monopoly/shared';
import { apiRequest } from '../api/httpClient.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useGameStore } from '../store/useGameStore.js';
import { BoardScene } from '../components/three/BoardScene.jsx';

const STATIC_CAMERA_SIGNAL = { type: null, seq: 0 };
const noopInspect = () => {};

const LOBBY_PREVIEW_DICE = { dice: [5, 6], seq: 1 };
const LOBBY_PREVIEW_STATE = {
  currentTurnUserId: 1,
  players: {
    1: { userId: 1, position: 3, inJail: false, tokenCode: 'top_hat', colourHex: '#2563EB' },
    2: { userId: 2, position: 16, inJail: false, tokenCode: 'car', colourHex: '#EA580C' },
    3: { userId: 3, position: 29, inJail: false, tokenCode: 'gold_crown', colourHex: '#16A34A' },
  },
  properties: {
    1: { ownerId: 1, houses: 2, hasHotel: false, isMortgaged: false },
    3: { ownerId: 1, houses: 2, hasHotel: false, isMortgaged: false },
    39: { ownerId: 3, houses: 0, hasHotel: true, isMortgaged: false },
  },
};

export function HomePage({ onOpenProfile }) {
  const { user, activeRooms, refreshRooms, logout } = useAuthStore();
  const {
    matchmaking,
    joinMatchmaking,
    cancelMatchmaking,
    createRoom,
    joinRoom,
    resumeRoom,
    showToast,
  } = useGameStore();

  const [joinCode, setJoinCode] = useState('');
  const [showPrivateModal, setShowPrivateModal] = useState(false);
  const [detailRoom, setDetailRoom] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refreshRooms();
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('join');
    if (inviteCode) {
      setJoinCode(inviteCode.toUpperCase());
      setShowPrivateModal(true);
    }
  }, [refreshRooms]);

  const handlePlayMatchmaking = async () => {
    setBusy(true);
    try {
      await joinMatchmaking(GAME_MODES.STANDARD);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelMatchmaking = async () => {
    setBusy(true);
    try {
      await cancelMatchmaking();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePrivate = async () => {
    setBusy(true);
    try {
      await createRoom({ ...DEFAULT_ROOM_SETTINGS, mode: GAME_MODES.STANDARD, isPublic: false });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy(true);
    try {
      await joinRoom(joinCode.trim().toUpperCase());
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async (code) => {
    setBusy(true);
    try {
      await resumeRoom(code);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoom = async (code) => {
    setBusy(true);
    try {
      await apiRequest(`/api/rooms/${code}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await refreshRooms();
      showToast('Room deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const wins = user?.stats?.wins || 0;
  const matchesPlayed = user?.stats?.matchesPlayed || 0;
  const level = wins + 1;
  const xpStep = matchesPlayed % 5;
  const xpPct = Math.max(12, Math.round((xpStep / 5) * 100));
  const hasActiveRoom = activeRooms.some((r) => r.status === 'PLAYING' && !r.isPaused);

  const matchmakingPanel = (
    <div className="cr-panel space-y-3 p-4 text-center">
      <div className="font-game cr-stroke-sm flex items-center justify-center gap-2 text-base text-[#FFE259] uppercase">
        <Loader2 className="h-5 w-5 animate-spin text-[#FFE259]" />
        {matchmaking.countdownSec != null
          ? matchmaking.queueSize >= 2
            ? `Match Found! Starting in ${matchmaking.countdownSec}s...`
            : `Finding Opponent (Bot in ${matchmaking.countdownSec}s)...`
          : 'Searching for Opponents...'}
      </div>

      <div className="flex items-center justify-center gap-1.5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <span
            key={idx}
            className={`h-3 w-7 rounded-full border-2 border-[#07132B] ${
              idx < (matchmaking.queueSize || 1)
                ? 'bg-[#7DF249] shadow-[0_0_8px_rgba(125,242,73,0.6)]'
                : 'bg-[#0D2047]'
            }`}
          />
        ))}
      </div>

      <div className="text-xs font-extrabold text-[#93C5FD] uppercase">
        {matchmaking.mode} • {matchmaking.queueSize}/6 Players in Queue
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={handleCancelMatchmaking}
        className="cr-btn-red flex w-full items-center justify-center gap-1.5 py-2.5 text-sm"
      >
        <X className="h-4 w-4" />
        <span>Cancel Search</span>
      </button>
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3.5 px-3.5 pt-3 pb-6 md:h-[100dvh] md:gap-4 md:overflow-hidden md:px-6 md:py-4 lg:px-8">
      {/* Clash Royale Top Player Header */}
      <div className="cr-ribbon flex shrink-0 items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 md:px-5 md:py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenProfile}
            className="min-w-0 text-left"
          >
            <div className="font-game cr-stroke-sm max-w-[140px] truncate text-base leading-tight text-white uppercase md:max-w-[260px] md:text-lg">
              {user?.name}
            </div>
            <div className="mt-0.5 text-[11px] font-extrabold text-[#93C5FD]">@{user?.username}</div>
          </button>
          <button
            type="button"
            onClick={logout}
            className="cr-btn-red flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[10px]"
            title="Log Out"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>

        {/* Level & Progress Bar on Right */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-[110px] shrink-0 flex-col items-end gap-1"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-black tracking-wider text-[#93C5FD] uppercase">
              {xpStep}/5 XP
            </span>
            <span className="font-game cr-stroke-sm rounded-md border-2 border-[#07132B] bg-gradient-to-b from-[#5CB8FF] to-[#135ED1] px-2 py-0.5 text-[10px] leading-tight text-white">
              LVL {level}
            </span>
          </div>
          <div className="h-2.5 w-28 overflow-hidden rounded-full border-2 border-[#07132B] bg-[#081530] shadow-inner">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#FFE259] transition-all"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-12 md:gap-5 lg:gap-6">
        {/* Left Column: Compact 3D Arena (+ Mobile Action Buttons) */}
        <div className="flex min-h-0 flex-col gap-3.5 md:col-span-6 lg:col-span-7">
          <div className="flex min-h-0 flex-1 flex-col justify-center rounded-3xl md:border-[3px] md:border-[#08152E] md:bg-gradient-to-b md:from-[#1E4484]/85 md:to-[#102652]/90 md:p-4 md:shadow-[0_10px_28px_rgba(4,10,26,0.5)]">
            <div className="relative h-[24dvh] min-h-[175px] max-h-[215px] w-full md:h-full md:max-h-[320px] lg:max-h-[380px]">
              <div className="cr-arena-glow pointer-events-none absolute inset-0" />
              <BoardScene
                showcase
                gameState={LOBBY_PREVIEW_STATE}
                lastDiceRoll={LOBBY_PREVIEW_DICE}
                inspectedTileId={null}
                onInspectTile={noopInspect}
                cameraSignal={STATIC_CAMERA_SIGNAL}
                autoFollow={false}
              />
            </div>
          </div>

          {/* Mobile Action Buttons (< md) */}
          <div className="md:hidden">
            {matchmaking.queued ? (
              matchmakingPanel
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={busy || hasActiveRoom}
                  onClick={handlePlayMatchmaking}
                  className="cr-btn-gold cr-btn-round mx-auto flex h-24 w-24 flex-col items-center justify-center gap-0.5 text-xl"
                >
                  <Play className="h-7 w-7 fill-current" />
                  <span>Play</span>
                </button>

                <div className="flex items-center justify-center gap-6">
                  <button
                    type="button"
                    disabled={busy || hasActiveRoom}
                    onClick={handleCreatePrivate}
                    className="cr-btn-blue cr-btn-round flex h-20 w-20 flex-col items-center justify-center gap-1 px-2 text-center text-[10px] leading-tight"
                  >
                    <PlusCircle className="h-5 w-5" />
                    <span>Create Room</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || hasActiveRoom}
                    onClick={() => setShowPrivateModal((v) => !v)}
                    className="cr-btn-purple cr-btn-round flex h-20 w-20 flex-col items-center justify-center gap-1 px-2 text-center text-[10px] leading-tight"
                  >
                    <LogIn className="h-5 w-5" />
                    <span>Join Room</span>
                  </button>
                </div>

                {hasActiveRoom && (
                  <p className="text-center text-[11px] font-bold text-[#FFE259]">
                    1 active room limit — resume or delete your Active Room below to start a new game.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Tablet/Desktop Rectangular Action Dock + Scrollable Active Room */}
        <div className="flex min-h-0 flex-col gap-3.5 md:col-span-6 lg:col-span-5">
          {/* Tablet & Desktop Action Dock (>= md, non-round rectangular buttons) */}
          <div className="hidden shrink-0 md:block">
            {matchmaking.queued ? (
              matchmakingPanel
            ) : (
              <div className="cr-panel space-y-2.5 p-3.5">
                <button
                  type="button"
                  disabled={busy || hasActiveRoom}
                  onClick={handlePlayMatchmaking}
                  className="cr-btn-gold flex w-full items-center justify-center gap-2 py-3 text-base"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Play</span>
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy || hasActiveRoom}
                    onClick={handleCreatePrivate}
                    className="cr-btn-blue flex items-center justify-center gap-1.5 py-2.5 text-xs"
                  >
                    <PlusCircle className="h-4 w-4" />
                    <span>Create Room</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || hasActiveRoom}
                    onClick={() => setShowPrivateModal((v) => !v)}
                    className="cr-btn-purple flex items-center justify-center gap-1.5 py-2.5 text-xs"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Join Room</span>
                  </button>
                </div>
                {hasActiveRoom && (
                  <p className="text-center text-[11px] font-bold text-[#FFE259]">
                    1 active room limit — resume or delete your Active Room below to start a new game.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Expandable Private Room Code Box */}
          {showPrivateModal && !matchmaking.queued && (
            <form onSubmit={handleJoin} className="cr-panel flex shrink-0 gap-2 p-3">
              <div className="relative flex-1">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7CA8E8]" />
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ENTER 6-CHAR CODE"
                  className="cr-input w-full py-2.5 pr-3 pl-8 text-center font-mono text-xs font-black tracking-widest uppercase placeholder:text-[#5B7CB3]"
                />
              </div>
              <button
                type="submit"
                disabled={busy || hasActiveRoom || joinCode.trim().length < 4}
                className="cr-btn-green px-5 py-2.5 text-xs"
              >
                Join
              </button>
            </form>
          )}

          {/* Active Room Section (scrollable list inside panel on Tablet/Desktop) */}
          <div className={`cr-panel flex min-h-0 flex-1 flex-col gap-2.5 p-3.5 ${activeRooms.length === 0 ? 'hidden md:flex' : ''}`}>
            <div className="flex shrink-0 items-center justify-between">
              <div>
                <h3 className="font-game cr-stroke-sm text-sm text-[#FFE259] uppercase">
                  Active Room
                </h3>
                <p className="text-[11px] font-bold text-[#93C5FD]">
                  Resume ongoing or paused room anytime
                </p>
              </div>
              <button
                type="button"
                onClick={refreshRooms}
                className="cr-btn-blue p-2"
                title="Refresh"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            {activeRooms.length === 0 ? (
              <div className="cr-well flex flex-1 items-center justify-center p-4 text-center text-xs font-bold text-[#93C5FD]">
                No active room yet. Hit Play or Create Room to start!
              </div>
            ) : (
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                {activeRooms.map((rm) => (
                  <div
                    key={rm.id}
                    className="cr-well flex flex-col gap-2.5 overflow-hidden p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-game text-sm tracking-wider text-white">{rm.code}</span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${
                              rm.status === 'PAUSED'
                                ? 'bg-[#FFC82C]/25 text-[#FFE259]'
                                : 'bg-[#42C41F]/25 text-[#86EFAC]'
                            }`}
                          >
                            {rm.status === 'PAUSED' && <PauseCircle className="h-3 w-3" />}
                            {rm.status === 'PAUSED' ? 'PAUSED' : 'LIVE'}
                          </span>
                        </div>
                        <span className="text-[10px] font-black text-[#7CA8E8] uppercase">
                          Turn {rm.turnNumber || 1}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[11px] font-bold text-[#93C5FD]">
                        {rm.mode} • {rm.playerCount} Players • Host: {rm.hostName}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResume(rm.code)}
                        className="cr-btn-green flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Resume</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDetailRoom(rm)}
                        className="cr-btn-blue flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
                        title="Room Details"
                      >
                        <Info className="h-3.5 w-3.5" />
                        <span>Detail</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleteTarget(rm)}
                        className="cr-btn-red flex shrink-0 items-center justify-center px-3 py-2 text-xs"
                        title="Delete Room"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Room Detail Modal */}
      {detailRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/80 p-4"
          onClick={() => setDetailRoom(null)}
        >
          <div
            className="cr-panel-lg w-full max-w-sm space-y-3 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-game cr-stroke-sm text-lg text-[#FFE259] uppercase">
                  Room {detailRoom.code}
                </h3>
                <p className="text-[11px] font-bold text-[#93C5FD]">
                  {detailRoom.mode} • {detailRoom.status === 'PAUSED' ? 'PAUSED' : 'LIVE'} • Turn{' '}
                  {detailRoom.turnNumber || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRoom(null)}
                className="cr-btn-red p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="cr-well grid grid-cols-3 gap-2 p-2.5 text-center text-[11px] font-bold text-[#CBE1FF]">
              <div>
                <div className="text-[9px] text-[#7CA8E8] uppercase">Turn Timer</div>
                <div className="font-game text-xs text-white">
                  {detailRoom.settings?.turnTimerSeconds || 90}s
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#7CA8E8] uppercase">Rent</div>
                <div className="font-game text-xs text-white">
                  {detailRoom.settings?.rentMode || 'STANDARD'}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#7CA8E8] uppercase">Host</div>
                <div className="truncate font-game text-xs text-white">{detailRoom.hostName}</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-black tracking-wider text-[#93C5FD] uppercase">
                Players ({detailRoom.players?.length || detailRoom.playerCount})
              </div>
              {(detailRoom.players || []).map((p) => (
                <div
                  key={p.userId}
                  className="cr-well flex items-center justify-between px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#07132B]"
                      style={{ backgroundColor: p.colourHex || '#2785FF' }}
                    />
                    <span className="font-bold text-white">{p.name}</span>
                    {p.isBot && (
                      <span className="rounded bg-[#7421CC] px-1 text-[8px] font-black text-white">
                        BOT
                      </span>
                    )}
                  </div>
                  <span className="font-game text-xs text-[#FFE259]">
                    {p.bankrupt ? 'BANKRUPT' : `$${Number(p.cash || 0).toLocaleString()}`}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const code = detailRoom.code;
                  setDetailRoom(null);
                  handleResume(code);
                }}
                className="cr-btn-green flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Resume Room</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailRoom(null)}
                className="cr-btn-blue px-4 py-2.5 text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Room Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/80 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="cr-panel-lg w-full max-w-xs space-y-3 p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-game cr-stroke-sm text-lg text-[#FFE259] uppercase">
              Delete Room?
            </h3>
            <p className="text-xs font-bold text-[#CBE1FF]">
              Remove room <span className="text-white">{deleteTarget.code}</span> permanently? This
              cannot be undone.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
                className="cr-btn-blue flex-1 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDeleteRoom(deleteTarget.code)}
                className="cr-btn-red flex-1 py-2 text-xs"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
