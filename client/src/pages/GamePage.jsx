import { useEffect, useMemo, useState } from 'react';
import { GAME_PHASES, SOCKET_EVENTS, TILE_TYPES, getTileById } from '@monopoly/shared';
import { useAuthStore } from '../store/useAuthStore.js';
import { useGameStore } from '../store/useGameStore.js';
import { BoardScene } from '../components/three/BoardScene.jsx';
import { TopPlayersBar } from '../components/hud/TopPlayersBar.jsx';
import { MoneyTransferOverlay } from '../components/hud/MoneyTransferOverlay.jsx';
import { DiceResultOverlay } from '../components/hud/DiceResultOverlay.jsx';
import { JailAlertOverlay } from '../components/hud/JailAlertOverlay.jsx';
import { TurnShuffleOverlay } from '../components/hud/TurnShuffleOverlay.jsx';
import { TurnTimerFloating } from '../components/hud/TurnTimerFloating.jsx';
import { ActionControls } from '../components/hud/ActionControls.jsx';
import { BottomSheetDrawer } from '../components/hud/BottomSheetDrawer.jsx';
import { TitleDeedModal } from '../components/modals/TitleDeedModal.jsx';
import { PropertyOfferModal } from '../components/modals/PropertyOfferModal.jsx';
import { MiscReactionModal } from '../components/modals/MiscReactionModal.jsx';
import { MiscCardActionModal } from '../components/modals/MiscCardActionModal.jsx';
import { CardModal } from '../components/modals/CardModal.jsx';
import { AuctionModal } from '../components/modals/AuctionModal.jsx';
import { JailModal } from '../components/modals/JailModal.jsx';
import { DebtModal } from '../components/modals/DebtModal.jsx';
import { MortgageTransferModal } from '../components/modals/MortgageTransferModal.jsx';
import { PauseModal } from '../components/modals/PauseModal.jsx';
import { GodCardPickerModal } from '../components/modals/GodCardPickerModal.jsx';
import { PlayerDetailModal } from '../components/modals/PlayerDetailModal.jsx';
import { GameOverModal } from '../components/modals/GameOverModal.jsx';

export function GamePage({ onExitHome }) {
  const { user, hydrate } = useAuthStore();
  const {
    room,
    gameState,
    lastDiceRoll,
    cardDrawTrigger,
    cashEvents,
    tokenAnimating,
    animPhase,
    activeMoveCommand,
    activeFocusUserId,
    resolveMoveLeg,
    resolveCameraReset,
    inspectedTileId,
    setInspectedTileId,
    cameraSignal,
    cameraFocus,
    sendAction,
    godModeEnabled,
    godTargetUserId,
    godPlans,
    setGodTargetUserId,
    setGodPlan,
    clearGodPlan,
    openGodCardModal,
    emitActivityStatus,
    batterySaver,
  } = useGameStore();

  const [jailOpen, setJailOpen] = useState(false);
  const [debtOpen, setDebtOpen] = useState(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [miscUseCard, setMiscUseCard] = useState(null);
  const [sheetTab, setSheetTab] = useState('properties');
  const [sheetExpanded, setSheetExpanded] = useState(false);

  const isMyTurn = Boolean(gameState && user?.id && gameState.currentTurnUserId === user.id);

  useEffect(() => {
    if (!isMyTurn || !gameState || gameState.paused?.isPaused || tokenAnimating) return;
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
    let nextStatus = 'THINKING';
    if (inspectedTileId != null) {
      nextStatus = 'MANAGING_PROPERTY';
    } else if (sheetTab === 'trade' && (sheetExpanded || isDesktop)) {
      nextStatus = 'TRADING';
    }
    emitActivityStatus(nextStatus);
  }, [
    isMyTurn,
    gameState?.phase,
    gameState?.paused?.isPaused,
    tokenAnimating,
    inspectedTileId,
    sheetTab,
    sheetExpanded,
    emitActivityStatus,
  ]);

  const isGodUser = String(user?.username || '').trim().toLowerCase() === 'asada';

  const godAura = useMemo(() => {
    if (!isGodUser || !godModeEnabled || !gameState || gameState?.paused?.isPaused) {
      return null;
    }

    let targetUid = null;
    if (
      godTargetUserId != null &&
      gameState.players?.[godTargetUserId] &&
      !gameState.players[godTargetUserId].bankrupt
    ) {
      targetUid = godTargetUserId;
    } else if (
      gameState.currentTurnUserId === user?.id &&
      gameState.phase === GAME_PHASES.WAITING_ROLL &&
      !gameState.players?.[user?.id]?.inJail &&
      !tokenAnimating
    ) {
      targetUid = user?.id;
    }

    if (targetUid == null) return null;

    const targetPlayer = gameState.players[targetUid];
    const startPos = targetPlayer?.position ?? 0;
    const validTiles = new Map();
    for (let s = 2; s <= 12; s += 1) {
      validTiles.set((startPos + s) % 40, s);
    }

    const selectedTileId = godPlans?.[targetUid]?.tileId ?? null;

    return {
      targetUserId: targetUid,
      validTiles,
      selectedTileId,
      onSelectTile: (tileId, steps) => {
        if (selectedTileId === tileId) {
          clearGodPlan(targetUid);
          return;
        }
        const tile = getTileById(tileId);
        const isChance = tile?.type === TILE_TYPES.CHANCE;
        const isChest = tile?.type === TILE_TYPES.COMMUNITY_CHEST;
        const deck = isChance ? 'chance' : isChest ? 'communityChest' : null;
        setGodPlan(targetUid, {
          steps,
          tileId,
          cardDeck: null,
          cardId: null,
          forceDouble: null,
        });
        if (deck || steps % 2 === 0) {
          openGodCardModal({ targetUserId: targetUid, steps, tileId, deck });
        }
      },
    };
  }, [
    isGodUser,
    godModeEnabled,
    gameState,
    godTargetUserId,
    user?.id,
    tokenAnimating,
    godPlans,
    clearGodPlan,
    setGodPlan,
    openGodCardModal,
  ]);

  const handleReturnHome = async () => {
    await hydrate();
    onExitHome();
  };

  const auctionFocusTileId =
    gameState?.phase === GAME_PHASES.AUCTION && gameState?.activeAuction?.tileId != null
      ? gameState.activeAuction.tileId
      : null;

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#0B1E44]">
      {/* 3D Board Stage & Stage-Anchored HUD */}
      <div className="relative h-full min-w-0 flex-1 overflow-hidden">
        <BoardScene
          gameState={gameState}
          lastDiceRoll={lastDiceRoll}
          cardDrawTrigger={cardDrawTrigger}
          cashEvents={cashEvents}
          tokenAnimating={tokenAnimating}
          animPhase={animPhase}
          activeMoveCommand={activeMoveCommand}
          activeFocusUserId={activeFocusUserId}
          onMoveLegComplete={resolveMoveLeg}
          onCameraResetComplete={resolveCameraReset}
          inspectedTileId={inspectedTileId}
          auctionFocusTileId={auctionFocusTileId}
          onInspectTile={(id) => setInspectedTileId(id)}
          godAura={godAura}
          cameraSignal={cameraSignal}
          cameraFocus={cameraFocus}
          batterySaver={batterySaver}
        />

        {/* Floating HUD Overlays anchored to 3D Stage */}
        <TopPlayersBar
          currentUserId={user?.id}
          onOpenPauseMenu={() => setPauseMenuOpen(true)}
          onSelectPlayer={(uid) => setSelectedPlayerId(uid)}
        />

        {gameState?.pauseRequest &&
          !gameState?.paused?.isPaused &&
          room?.hostUserId === user?.id && (
            <div className="cr-panel pointer-events-auto absolute top-[82px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 px-3.5 py-2 text-xs shadow-2xl">
              <span className="font-extrabold text-[#FFE259]">
                {gameState.pauseRequest.playerName} requested pause
              </span>
              <button
                type="button"
                onClick={() => sendAction(SOCKET_EVENTS.GAME_PAUSE)}
                className="cr-btn-gold px-2.5 py-1 text-[10px]"
              >
                Pause Now
              </button>
              <button
                type="button"
                onClick={() => sendAction(SOCKET_EVENTS.GAME_PAUSE_DISMISS_REQUEST)}
                className="cr-btn-red px-2 py-1 text-[10px]"
              >
                Dismiss
              </button>
            </div>
          )}

        <MoneyTransferOverlay />
        <DiceResultOverlay />
        <JailAlertOverlay />
        <TurnShuffleOverlay />
        <TurnTimerFloating currentUserId={user?.id} />

        {isGodUser && godModeEnabled && godTargetUserId != null && (
          <div className="cr-panel pointer-events-auto absolute top-[82px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 px-3 py-1.5 text-[11px] shadow-xl">
            <span className="font-black text-[#4ADE80]">
              Set Next Move: {gameState?.players?.[godTargetUserId]?.name || 'Player'}
            </span>
            <button
              type="button"
              onClick={() => setGodTargetUserId(null)}
              className="cr-btn-blue px-2 py-0.5 text-[10px]"
            >
              Done
            </button>
          </div>
        )}

        {/* Mobile Floating Roll Dice / End Turn + Tablet & Desktop Command Dock */}
        <ActionControls
          currentUserId={user?.id}
          onOpenJail={() => setJailOpen(true)}
          onOpenDebt={() => setDebtOpen(true)}
        />

        {/* Centered Property Buy / Bid / Skip Popup, Reaction Modal, Lock-View Deed Controls & Bottom Auction Panel over Stage */}
        <PropertyOfferModal currentUserId={user?.id} />
        <MiscReactionModal currentUserId={user?.id} />
        <TitleDeedModal currentUserId={user?.id} />
        <AuctionModal currentUserId={user?.id} />
      </div>

      {/* Responsive Deeds / Trade / Bank: Mobile Bottom Sheet & Tablet/Desktop Unclosable Sidebar */}
      <BottomSheetDrawer
        currentUserId={user?.id}
        activeTab={sheetTab}
        setActiveTab={setSheetTab}
        expanded={sheetExpanded}
        setExpanded={setSheetExpanded}
        onUseMiscCard={(card) => setMiscUseCard(card)}
      />

      {/* Global Viewport Modals */}
      <MiscCardActionModal
        card={miscUseCard}
        currentUserId={user?.id}
        onClose={() => setMiscUseCard(null)}
      />
      <CardModal />
      <JailModal open={jailOpen} onClose={() => setJailOpen(false)} currentUserId={user?.id} />
      <DebtModal
        open={debtOpen}
        onClose={() => setDebtOpen(false)}
        currentUserId={user?.id}
        onOpenProperties={() => {
          setSheetTab('properties');
          setSheetExpanded(true);
        }}
      />
      <MortgageTransferModal currentUserId={user?.id} />
      <PauseModal
        currentUserId={user?.id}
        menuOpen={pauseMenuOpen}
        onCloseMenu={() => setPauseMenuOpen(false)}
        onSaveAndExit={handleReturnHome}
        onSurrendered={handleReturnHome}
      />
      <GodCardPickerModal />
      <PlayerDetailModal
        playerId={selectedPlayerId}
        currentUserId={user?.id}
        onClose={() => setSelectedPlayerId(null)}
        onInspectTile={(id) => setInspectedTileId(id)}
      />
      <GameOverModal currentUserId={user?.id} onReturnHome={handleReturnHome} />
    </div>
  );
}
