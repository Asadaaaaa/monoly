import { useEffect, useState } from 'react';
import {
  PauseCircle,
  Play,
  Home,
  X,
  Check,
  AlertTriangle,
  Flag,
  Crown,
  Hand,
  Eye,
  BatteryCharging,
} from 'lucide-react';
import { SOCKET_EVENTS } from '@monopoly/shared';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useGameStore } from '../../store/useGameStore.js';

export function PauseModal({
  currentUserId,
  menuOpen = false,
  onCloseMenu,
  onSaveAndExit,
  onSurrendered,
}) {
  const {
    room,
    players,
    gameState,
    actionPending,
    sendAction,
    surrenderAndLeave,
    batterySaver,
    setBatterySaver,
    godModeEnabled,
    setGodModeEnabled,
  } = useGameStore();
  const username = useAuthStore((s) => s.user?.username);
  const isGodUser = String(username || '').trim().toLowerCase() === 'asada';
  const [confirmMode, setConfirmMode] = useState(null); // null | 'surrender' | 'force_resume'
  const [busy, setBusy] = useState(false);

  const isPaused = Boolean(gameState?.paused?.isPaused);
  const visible = Boolean(gameState) && (menuOpen || isPaused);

  useEffect(() => {
    setConfirmMode(null);
  }, [visible, isPaused]);

  if (!visible) return null;

  const isHost = currentUserId === room?.hostUserId;
  const pausedBy = gameState?.players?.[gameState?.paused?.pausedByUserId];
  const myGamePlayer = gameState?.players?.[currentUserId];
  const amIBankrupt = Boolean(myGamePlayer?.bankrupt);
  const readySet = new Set(gameState?.paused?.readyUserIds || []);
  const amIReady = readySet.has(currentUserId);

  const roster = (gameState?.turnOrder || []).map((uid) => {
    const gp = gameState?.players?.[uid];
    const rp = players.find((p) => p.userId === uid);
    return { uid, gp, rp };
  });

  const unreadyHumans = roster.filter(
    ({ uid, gp, rp }) =>
      gp &&
      !gp.bankrupt &&
      !gp.isBot &&
      uid !== room?.hostUserId &&
      (!rp?.isConnected || !readySet.has(uid))
  );

  const remainingMin = gameState?.paused?.remainingGameMs
    ? Math.ceil(gameState.paused.remainingGameMs / 60000)
    : null;

  const closeMenu = () => {
    setConfirmMode(null);
    onCloseMenu?.();
  };

  const handleConfirmSurrender = async () => {
    setBusy(true);
    try {
      await surrenderAndLeave();
      closeMenu();
      await onSurrendered?.();
    } finally {
      setBusy(false);
    }
  };

  const handleHostResumeClick = async () => {
    if (unreadyHumans.length > 0) {
      setConfirmMode('force_resume');
      return;
    }
    setBusy(true);
    try {
      await sendAction(SOCKET_EVENTS.GAME_RESUME, { force: false });
      closeMenu();
    } finally {
      setBusy(false);
    }
  };

  const handleForceResumeConfirm = async () => {
    setBusy(true);
    try {
      await sendAction(SOCKET_EVENTS.GAME_RESUME, { force: true });
      setConfirmMode(null);
      closeMenu();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050D21]/82 p-4"
      onClick={!isPaused && !confirmMode ? closeMenu : undefined}
    >
      <div
        className="cr-panel-lg relative w-full max-w-sm p-5 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        {!isPaused && !confirmMode && (
          <button
            type="button"
            onClick={closeMenu}
            className="cr-btn-red cr-btn-round absolute top-3 right-3 flex h-8 w-8 items-center justify-center"
            aria-label="Close Menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {confirmMode === 'surrender' ? (
          <div className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#2E0707] bg-gradient-to-b from-[#FF7070] to-[#C41919] text-white shadow-[0_4px_0_#7D0F0F]">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h2 className="font-game cr-stroke text-2xl text-[#FF7070] uppercase">
              Leave &amp; Surrender?
            </h2>
            <p className="text-xs font-extrabold leading-relaxed text-[#DBEAFE]">
              If you leave this match now, you will be declared{' '}
              <span className="text-[#FF7070]">BANKRUPT</span> and all of your properties will be
              removed.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmMode(null)}
                className="cr-btn-blue py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmSurrender}
                className="cr-btn-red py-2.5 text-xs"
              >
                {busy ? 'Leaving...' : 'Confirm Surrender'}
              </button>
            </div>
          </div>
        ) : confirmMode === 'force_resume' ? (
          <div className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#2E0707] bg-gradient-to-b from-[#FF7070] to-[#C41919] text-white shadow-[0_4px_0_#7D0F0F]">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h2 className="font-game cr-stroke text-xl text-[#FFE259] uppercase">
              Players Not Ready
            </h2>
            <div className="cr-well p-2.5 text-xs font-black text-[#FF8A8A]">
              {unreadyHumans.map((u) => u.gp.name).join(', ')}
            </div>
            <p className="text-xs font-extrabold leading-relaxed text-[#DBEAFE]">
              These players are not online &amp; ready yet. Resuming now will declare them{' '}
              <span className="text-[#FF7070]">BANKRUPT</span> and remove all of their properties.
              Continue?
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmMode(null)}
                className="cr-btn-blue py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleForceResumeConfirm}
                className="cr-btn-red py-2.5 text-xs"
              >
                {busy ? 'Resuming...' : 'Bankrupt & Resume'}
              </button>
            </div>
          </div>
        ) : !isPaused ? (
          /* Live Pause Menu (clicking top-right Pause button does NOT auto-pause) */
          <div className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_4px_0_#9E4B00]">
              <PauseCircle className="h-8 w-8" />
            </div>
            <div>
              <h2 className="font-game cr-stroke text-2xl text-white uppercase">Game Menu</h2>
              <p className="mt-1 text-xs font-extrabold text-[#DBEAFE]">
                {isHost
                  ? 'Host can pause the match anytime or leave to surrender.'
                  : 'Request the Host to pause the match, or leave to surrender.'}
              </p>
            </div>

            {isHost && gameState?.pauseRequest && (
              <div className="cr-well flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="font-black text-[#FFE259]">
                  {gameState.pauseRequest.playerName} requested a pause
                </span>
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={() => sendAction(SOCKET_EVENTS.GAME_PAUSE_DISMISS_REQUEST)}
                  className="text-[10px] font-black text-[#93C5FD] underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <div className="cr-well flex items-center justify-between px-3.5 py-2.5 text-left">
                <div className="flex items-center gap-2">
                  <BatteryCharging
                    className={`h-4 w-4 ${batterySaver ? 'text-[#4ADE80]' : 'text-[#93C5FD]'}`}
                  />
                  <div>
                    <div className="text-xs font-black tracking-wide text-white uppercase">
                      Battery Saver
                    </div>
                    <div className="text-[10px] font-bold text-[#93C5FD]">
                      Lowers heat &amp; GPU load
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={batterySaver}
                  onClick={() => setBatterySaver(!batterySaver)}
                  className={`relative h-6 w-11 shrink-0 rounded-full border-2 border-[#07132B] transition-colors ${
                    batterySaver ? 'bg-[#42C41F]' : 'bg-[#1E3A73]'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      batterySaver ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {isGodUser && (
                <div className="cr-well flex items-center justify-between px-3.5 py-2.5 text-left">
                  <div className="flex items-center gap-2">
                    <Eye
                      className={`h-4 w-4 ${godModeEnabled ? 'text-[#4ADE80]' : 'text-[#93C5FD]'}`}
                    />
                    <span className="text-xs font-black tracking-wide text-white uppercase">
                      God Mode
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={godModeEnabled}
                    onClick={() => setGodModeEnabled(!godModeEnabled)}
                    className={`relative h-6 w-11 rounded-full border-2 border-[#07132B] transition-colors ${
                      godModeEnabled ? 'bg-[#42C41F]' : 'bg-[#1E3A73]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        godModeEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              )}

              {isHost ? (
                <button
                  type="button"
                  disabled={actionPending || busy}
                  onClick={() => sendAction(SOCKET_EVENTS.GAME_PAUSE)}
                  className="cr-btn-gold flex w-full items-center justify-center gap-2 py-3 text-sm"
                >
                  <PauseCircle className="h-4 w-4" />
                  <span>Pause Game</span>
                </button>
              ) : !amIBankrupt ? (
                <button
                  type="button"
                  disabled={
                    actionPending || busy || gameState?.pauseRequest?.userId === currentUserId
                  }
                  onClick={() => sendAction(SOCKET_EVENTS.GAME_PAUSE_REQUEST)}
                  className="cr-btn-gold flex w-full items-center justify-center gap-2 py-3 text-sm"
                >
                  <Hand className="h-4 w-4" />
                  <span>
                    {gameState?.pauseRequest?.userId === currentUserId
                      ? 'Pause Requested...'
                      : 'Request Pause'}
                  </span>
                </button>
              ) : null}

              {!amIBankrupt && (
                <button
                  type="button"
                  disabled={actionPending || busy}
                  onClick={() => setConfirmMode('surrender')}
                  className="cr-btn-red flex w-full items-center justify-center gap-2 py-2.5 text-xs"
                >
                  <Flag className="h-4 w-4" />
                  <span>Leave Match (Surrender)</span>
                </button>
              )}

              <button
                type="button"
                onClick={closeMenu}
                className="cr-btn-blue flex w-full items-center justify-center gap-2 py-2.5 text-xs"
              >
                <Play className="h-4 w-4" />
                <span>Back to Match</span>
              </button>
            </div>
          </div>
        ) : (
          /* Paused State Ready Lobby */
          <div className="space-y-3.5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_4px_0_#9E4B00]">
              <PauseCircle className="h-8 w-8" />
            </div>
            <div>
              <h2 className="font-game cr-stroke text-2xl text-white uppercase">Game Paused</h2>
              <p className="mt-1 text-xs font-extrabold text-[#DBEAFE]">
                Paused by <span className="text-[#FFE259]">{pausedBy?.name || 'Host'}</span>.
                {isHost
                  ? ' All active players must be online & ready to resume cleanly.'
                  : ' Mark Ready when you are back in the arena.'}
              </p>
            </div>

            {remainingMin != null && (
              <div className="cr-well font-game py-1.5 text-xs text-[#FFE259] uppercase">
                Time Remaining: {remainingMin} Min
              </div>
            )}

            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-left">
              {roster.map(({ uid, gp, rp }) => {
                if (!gp) return null;
                const isHostPlayer = uid === room?.hostUserId;
                const isOnline = Boolean(gp.isBot || rp?.isConnected);
                const isReady = Boolean(gp.isBot || isHostPlayer || (isOnline && readySet.has(uid)));

                return (
                  <div
                    key={uid}
                    className="cr-well flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#07132B]"
                        style={{ backgroundColor: gp.colourHex || '#2785FF' }}
                      />
                      <span className="truncate font-black text-white uppercase">{gp.name}</span>
                      {isHostPlayer && (
                        <Crown className="h-3.5 w-3.5 shrink-0 text-[#FFE259]" title="Host" />
                      )}
                      {gp.isBot && (
                        <span className="rounded bg-[#7421CC] px-1 text-[8px] font-black text-white">
                          BOT
                        </span>
                      )}
                    </div>

                    {gp.bankrupt ? (
                      <span className="rounded-lg border border-[#2E0707] bg-[#EA3333] px-2 py-0.5 text-[10px] font-black text-white uppercase">
                        Bankrupt
                      </span>
                    ) : gp.isBot ? (
                      <span className="rounded-lg border border-[#0B2605] bg-[#42C41F] px-2 py-0.5 text-[10px] font-black text-white uppercase">
                        Ready
                      </span>
                    ) : isHostPlayer ? (
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-black uppercase ${
                          isOnline
                            ? 'border-[#0B2605] bg-[#42C41F] text-white'
                            : 'border-[#07132B] bg-[#1D3566] text-[#93C5FD]'
                        }`}
                      >
                        {isOnline ? 'Host Online' : 'Host Offline'}
                      </span>
                    ) : (
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-black uppercase ${
                          isReady
                            ? 'border-[#0B2605] bg-[#42C41F] text-white'
                            : isOnline
                              ? 'border-[#261200] bg-[#FFC82C] text-[#261200]'
                              : 'border-[#07132B] bg-[#1D3566] text-[#93C5FD]'
                        }`}
                      >
                        {!isOnline ? 'Offline' : isReady ? 'Ready' : 'Not Ready'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 pt-1">
              {!isHost && !amIBankrupt && (
                <button
                  type="button"
                  disabled={actionPending || busy}
                  onClick={() => sendAction(SOCKET_EVENTS.GAME_PAUSE_READY, { isReady: !amIReady })}
                  className={`flex w-full items-center justify-center gap-2 py-3 text-sm ${
                    amIReady ? 'cr-btn-gold' : 'cr-btn-green'
                  }`}
                >
                  <Check className="h-4 w-4" />
                  <span>{amIReady ? 'Ready (Tap to Cancel)' : 'Ready to Resume'}</span>
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  disabled={actionPending || busy}
                  onClick={handleHostResumeClick}
                  className={`flex w-full items-center justify-center gap-2 py-3 text-sm ${
                    unreadyHumans.length > 0 ? 'cr-btn-gold' : 'cr-btn-green'
                  }`}
                >
                  <Play className="h-4 w-4" />
                  <span>
                    {unreadyHumans.length > 0
                      ? `Resume Match (${unreadyHumans.length} Not Ready)`
                      : 'Resume Match'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  closeMenu();
                  onSaveAndExit?.();
                }}
                className="cr-btn-blue flex w-full items-center justify-center gap-2 py-2.5 text-xs"
              >
                <Home className="h-4 w-4" />
                <span>Save &amp; Back to Lobby</span>
              </button>

              {!amIBankrupt && (
                <button
                  type="button"
                  disabled={actionPending || busy}
                  onClick={() => setConfirmMode('surrender')}
                  className="cr-btn-red flex w-full items-center justify-center gap-2 py-2.5 text-xs"
                >
                  <Flag className="h-4 w-4" />
                  <span>Leave Match (Surrender)</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
