import { Component, useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { MonopolyBoard } from './MonopolyBoard.jsx';
import { CameraRig } from './CameraRig.jsx';
import { PlayerTokens } from './PlayerToken.jsx';
import { Buildings } from './Buildings.jsx';
import { Dice3D } from './Dice3D.jsx';
import { CardDraw3D } from './CardDraw3D.jsx';
import { MoneyTransfer3D } from './MoneyTransfer3D.jsx';
import { diceAnalogState } from '../../utils/diceAnalogState.js';

function DemandFrameDriver({ enabled, active, cashAnimBusyRef, goTilePulseRef, triggerDeps }) {
  const { invalidate } = useThree();

  // Trigger an immediate frame whenever scene state changes
  useEffect(() => {
    if (!enabled) return;
    invalidate();
  }, [enabled, invalidate, triggerDeps]);

  // While animating or dragging analog dice in Battery Saver mode, drive ~30fps
  useEffect(() => {
    if (!enabled) return;
    let lastTick = 0;
    const id = setInterval(() => {
      const analogBusy = diceAnalogState.phase !== 'idle';
      const cashBusy = Boolean(cashAnimBusyRef?.current);
      const goAuraBusy = Boolean(
        goTilePulseRef?.current?.startedAt &&
          performance.now() - goTilePulseRef.current.startedAt < 1450
      );
      if (active || analogBusy || cashBusy || goAuraBusy) {
        invalidate();
        lastTick = Date.now();
      } else if (Date.now() - lastTick < 900) {
        // Brief settling tail after animation ends so camera lerp finishes cleanly
        invalidate();
      }
    }, 33);
    return () => clearInterval(id);
  }, [enabled, active, cashAnimBusyRef, goTilePulseRef, invalidate]);

  return null;
}

class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center rounded-2xl bg-[#102652] p-6 text-center text-sm font-extrabold text-white">
          WebGL 3D is unavailable on this device. You can still control all game actions below.
        </div>
      );
    }
    return this.props.children;
  }
}

export function BoardScene({
  gameState,
  lastDiceRoll,
  cardDrawTrigger,
  cashEvents = [],
  tokenAnimating = false,
  animPhase = 'IDLE',
  activeMoveCommand = null,
  activeFocusUserId = null,
  onMoveLegComplete,
  onCameraResetComplete,
  inspectedTileId,
  auctionFocusTileId = null,
  onInspectTile,
  godAura = null,
  cameraSignal,
  cameraFocus,
  batterySaver = false,
  showcase = false,
}) {
  const activeTokenPosRef = useRef({ x: 0, z: 0 });
  const tokenPositionsRef = useRef(new Map());
  const tokenCashPulseRef = useRef(new Map());
  const cashAnimBusyRef = useRef(false);
  const goTilePulseRef = useRef(null);
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const targetDpr = batterySaver ? 1 : isMobile ? [1, 1.5] : [1, 2];
  const shadowMapSize = isMobile ? 512 : 1024;
  const cashIds = (cashEvents || []).map((e) => e.id).join(',');
  const triggerDeps = `${lastDiceRoll?.seq || 0}_${cardDrawTrigger?.seq || 0}_${inspectedTileId ?? ''}_${auctionFocusTileId ?? ''}_${cameraSignal?.seq || 0}_${cameraFocus?.seq || 0}_${godAura?.selectedTileId ?? ''}_${gameState?.phase || ''}_${gameState?.currentTurnUserId || ''}_${cashIds}`;

  return (
    <CanvasErrorBoundary>
      <Canvas
        frameloop={batterySaver ? 'demand' : 'always'}
        shadows={!batterySaver}
        dpr={targetDpr}
        gl={{
          alpha: showcase,
          antialias: !batterySaver,
          powerPreference: batterySaver ? 'low-power' : 'default',
        }}
        camera={
          showcase
            ? { position: [0, 12.2, 12.4], fov: 35, near: 0.5, far: 70 }
            : { position: [0, 21.5, 18.5], fov: 45, near: 0.5, far: 95 }
        }
        className="h-full w-full touch-none"
      >
        <DemandFrameDriver
          enabled={batterySaver}
          cashAnimBusyRef={cashAnimBusyRef}
          goTilePulseRef={goTilePulseRef}
          active={
            tokenAnimating ||
            animPhase !== 'IDLE' ||
            inspectedTileId != null ||
            auctionFocusTileId != null ||
            cashEvents.length > 0 ||
            showcase
          }
          triggerDeps={triggerDeps}
        />
        {!showcase && <color attach="background" args={['#0B1E44']} />}
        <hemisphereLight args={['#FFFDF7', '#1E3A8A', 1.05]} />
        <directionalLight
          position={[9, 18, 11]}
          intensity={1.45}
          color="#FFF8E7"
          castShadow={!batterySaver}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
          shadow-camera-left={-9}
          shadow-camera-right={9}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
        />
        <directionalLight position={[-9, 10, -9]} intensity={0.55} color="#7DD3FC" />

        {/* Rich royal navy tabletop felt surface underneath live game board */}
        {!showcase && (
          <mesh position={[0, -0.46, 0]} receiveShadow>
            <boxGeometry args={[36, 0.1, 36]} />
            <meshStandardMaterial color="#102854" roughness={0.88} metalness={0.05} />
          </mesh>
        )}

        <MonopolyBoard
          gameState={gameState}
          inspectedTileId={inspectedTileId}
          auctionFocusTileId={showcase ? null : auctionFocusTileId}
          onInspectTile={onInspectTile}
          godAura={showcase ? null : godAura}
          goTilePulseRef={showcase ? null : goTilePulseRef}
          showcase={showcase}
        />
        <Buildings gameState={gameState} />
        <PlayerTokens
          gameState={gameState}
          tokenAnimating={showcase ? false : tokenAnimating}
          activeMoveCommand={showcase ? null : activeMoveCommand}
          activeFocusUserId={showcase ? null : activeFocusUserId}
          onMoveLegComplete={showcase ? undefined : onMoveLegComplete}
          activeTokenPosRef={activeTokenPosRef}
          tokenPositionsRef={tokenPositionsRef}
          tokenCashPulseRef={tokenCashPulseRef}
          goTilePulseRef={showcase ? null : goTilePulseRef}
        />
        <Dice3D lastDiceRoll={lastDiceRoll} />
        {!showcase && <CardDraw3D cardDrawTrigger={cardDrawTrigger} />}
        {!showcase && (
          <MoneyTransfer3D
            cashEvents={cashEvents}
            gameState={gameState}
            tokenPositionsRef={tokenPositionsRef}
            tokenCashPulseRef={tokenCashPulseRef}
            cashAnimBusyRef={cashAnimBusyRef}
            batterySaver={batterySaver}
          />
        )}
        <CameraRig
          cameraSignal={cameraSignal}
          cameraFocus={cameraFocus}
          inspectedTileId={showcase ? null : inspectedTileId}
          auctionFocusTileId={showcase ? null : auctionFocusTileId}
          animPhase={showcase ? 'IDLE' : animPhase}
          activeTokenPosRef={activeTokenPosRef}
          onCameraResetComplete={showcase ? undefined : onCameraResetComplete}
          showcase={showcase}
          autoRotate={showcase}
        />
      </Canvas>
    </CanvasErrorBoundary>
  );
}
