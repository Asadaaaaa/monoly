import { Copy, Check, Play, ArrowLeft, Users, UserX, Lock, Crown } from 'lucide-react';
import { GAME_MODES, RENT_MODES, SOCKET_EVENTS } from '@monopoly/shared';
import { useAuthStore } from '../store/useAuthStore.js';
import { useGameStore } from '../store/useGameStore.js';

export function LobbyPage() {
  const { user, cosmetics } = useAuthStore();
  const { room, players, sendAction, leaveWaitingLobby, kickPlayer, showToast } = useGameStore();

  if (!room) return null;

  const isHost = room.hostUserId === user?.id;
  const me = players.find((p) => p.userId === user?.id);
  const allTokens = cosmetics.filter((c) => c.type === 'TOKEN_3D');
  const takenTokens = new Set(
    players.filter((p) => p.userId !== user?.id).map((p) => p.tokenCode)
  );

  const canStart =
    isHost &&
    players.length >= 2 &&
    players.every((p) => p.userId === room.hostUserId || p.isReady);

  const copyInvite = async () => {
    const link = `${window.location.origin}/game?join=${room.code}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast(`Invite link copied (${room.code})!`, 'info');
    } catch {
      showToast(`Room Code: ${room.code}`, 'info');
    }
  };

  const updateSetting = (patch) => {
    sendAction(SOCKET_EVENTS.ROOM_UPDATE_SETTINGS, {
      settings: { ...room.settings, mode: room.mode, isPublic: false, ...patch },
    });
  };

  const primaryActionButton = isHost ? (
    <button
      type="button"
      disabled={!canStart}
      onClick={() => sendAction(SOCKET_EVENTS.ROOM_START)}
      className="cr-btn-gold flex w-full items-center justify-center gap-2 py-4 text-lg"
    >
      <Play className="h-5 w-5" />
      <span>Start Battle!</span>
    </button>
  ) : (
    <button
      type="button"
      onClick={() => sendAction(SOCKET_EVENTS.ROOM_READY, { isReady: !me?.isReady })}
      className={`flex w-full items-center justify-center gap-2 py-4 text-lg ${
        me?.isReady ? 'cr-btn-red' : 'cr-btn-green'
      }`}
    >
      <Check className="h-5 w-5" />
      <span>{me?.isReady ? 'Cancel Ready' : "I'm Ready!"}</span>
    </button>
  );

  return (
    <div className="game-surface min-h-[100dvh] w-full">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col justify-between px-4 py-5 md:px-6 lg:px-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={leaveWaitingLobby}
              className="cr-btn-red flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Leave</span>
            </button>
            <button
              type="button"
              onClick={copyInvite}
              className="cr-btn-purple flex items-center gap-2 px-4 py-2 font-mono text-xs tracking-widest"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{room.code}</span>
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-start lg:gap-6">
            {/* Left Column: Players Roster & Token Selection */}
            <div className="space-y-4 md:col-span-7">
              {/* Players Roster */}
              <div className="cr-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="font-game cr-stroke-sm flex items-center gap-2 text-sm text-white uppercase">
              <Users className="h-4 w-4 text-[#FFE259]" />
              <span>Players ({players.length}/6)</span>
            </div>
            <span className="rounded-lg border border-[#07132B] bg-[#0D2047] px-2.5 py-0.5 text-[10px] font-black text-[#BAE6FD] uppercase">
              Private • Min 2
            </span>
          </div>

          <div className="space-y-2">
            {players.map((p) => (
              <div
                key={p.userId}
                className="cr-well flex items-center justify-between px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <div className="font-game cr-stroke-sm flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#FFC82C] bg-gradient-to-b from-[#2785FF] to-[#135ED1] text-base text-[#FFE259] uppercase">
                    {p.name?.[0] || 'P'}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-black text-white uppercase">
                      <span>{p.name}</span>
                      {p.userId === room.hostUserId && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] px-1.5 py-0.5 text-[9px] font-black text-[#261200]">
                          <Crown className="h-2.5 w-2.5" />
                          HOST
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-[#93C5FD] uppercase">
                      Token: {p.tokenCode.replace(/_/g, ' ')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase ${
                      p.userId === room.hostUserId
                        ? 'border-[#261200] bg-[#FFE259] text-[#261200]'
                        : p.isReady
                          ? 'border-[#0B2605] bg-[#42C41F] text-white'
                          : 'border-[#07132B] bg-[#1D3566] text-[#93C5FD]'
                    }`}
                  >
                    {p.userId === room.hostUserId ? 'HOST' : p.isReady ? 'READY' : 'WAIT'}
                  </span>
                  {isHost && p.userId !== user?.id && (
                    <button
                      type="button"
                      onClick={() => kickPlayer(p.userId)}
                      title={`Kick ${p.name}`}
                      className="cr-btn-red flex h-8 w-8 items-center justify-center rounded-xl"
                    >
                      <UserX className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

              {/* 3D Token Armory */}
              <div className="cr-panel p-4">
                <div className="font-game cr-stroke-sm mb-2.5 text-sm text-[#FFE259] uppercase">
                  Select 3D Token
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {allTokens.map((tk) => {
                    const selected = me?.tokenCode === tk.code;
                    const taken = takenTokens.has(tk.code);
                    return (
                      <button
                        key={tk.code}
                        type="button"
                        disabled={taken}
                        onClick={() => sendAction(SOCKET_EVENTS.ROOM_SELECT_TOKEN, { tokenCode: tk.code })}
                        className={`px-2 py-2.5 text-[11px] ${
                          selected
                            ? 'cr-btn-gold'
                            : taken
                              ? 'cr-well cursor-not-allowed text-[#5B7CB3] line-through opacity-60'
                              : 'cr-btn-blue'
                        }`}
                      >
                        {tk.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Settings + Desktop/Tablet Start Action */}
            <div className="space-y-4 md:col-span-5">
              {/* Host Rules Settings */}
              <div className="cr-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-game cr-stroke-sm text-sm text-white uppercase">
              Private Room Settings
            </span>
            <span className="text-[10px] font-black text-[#93C5FD] uppercase">Invite code only</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="mb-1 block text-[10px] font-black text-[#93C5FD] uppercase">
                Mode
              </label>
              <select
                disabled={!isHost}
                value={room.mode}
                onChange={(e) => updateSetting({ mode: e.target.value })}
                className="cr-input w-full px-2.5 py-2 text-xs font-extrabold disabled:opacity-65"
              >
                <option value={GAME_MODES.STANDARD}>Standard (4 Houses)</option>
                <option value={GAME_MODES.SHORT}>Short Game (3 Houses)</option>
                <option value={GAME_MODES.TIME_LIMIT}>Time Limit (4 Houses)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-black text-[#93C5FD] uppercase">
                Rent Rule
              </label>
              <select
                disabled={!isHost}
                value={room.settings?.rentMode || RENT_MODES.AUTO}
                onChange={(e) => updateSetting({ rentMode: e.target.value })}
                className="cr-input w-full px-2.5 py-2 text-xs font-extrabold disabled:opacity-65"
              >
                <option value={RENT_MODES.AUTO}>Auto-Rent</option>
                <option value={RENT_MODES.MANUAL}>Manual Claim</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-black text-[#93C5FD] uppercase">
                Turn Timer
              </label>
              <select
                disabled={!isHost}
                value={room.settings?.turnTimerSeconds || 90}
                onChange={(e) => updateSetting({ turnTimerSeconds: Number(e.target.value) })}
                className="cr-input w-full px-2.5 py-2 text-xs font-extrabold disabled:opacity-65"
              >
                {[30, 45, 60, 90, 120].map((s) => (
                  <option key={s} value={s}>{s} Seconds</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-black text-[#93C5FD] uppercase">
                Tactical Misc Cards
              </label>
              <select
                disabled={!isHost}
                value={room.settings?.tacticalMiscCards === false ? 'OFF' : 'ON'}
                onChange={(e) => updateSetting({ tacticalMiscCards: e.target.value === 'ON' })}
                className="cr-input w-full px-2.5 py-2 text-xs font-extrabold disabled:opacity-65"
              >
                <option value="ON">ON (Deck + Free Parking)</option>
                <option value="OFF">OFF (Classic Only)</option>
              </select>
            </div>

            {room.mode === GAME_MODES.TIME_LIMIT && (
              <div>
                <label className="mb-1 block text-[10px] font-black text-[#93C5FD] uppercase">
                  Time Limit
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings?.timeLimitMinutes || 30}
                  onChange={(e) => updateSetting({ timeLimitMinutes: Number(e.target.value) })}
                  className="cr-input w-full px-2.5 py-2 text-xs font-extrabold disabled:opacity-65"
                >
                  {[15, 30, 45, 60].map((m) => (
                    <option key={m} value={m}>{m} Minutes</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
              <div className="hidden md:block">
                {primaryActionButton}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 md:hidden">
          {primaryActionButton}
        </div>
      </div>
    </div>
  );
}
