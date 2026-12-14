import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BOARD_SIZE,
  BOARD_TILES,
  getTileWorldRect,
  isOwnableTile,
} from '@monopoly/shared';
import { createDeckCardTexture, createMonopolyBoardTexture } from './boardTextureGenerator.js';

function createDoubleBadgeTexture({ selected = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const bg = selected ? '#CA8A04' : '#1D4ED8';
  const border = selected ? '#FEF08A' : '#93C5FD';
  const text = '#FFFFFF';

  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = text;
  ctx.font = '900 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DOUBLE', canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function GoTileGoldenAura({ goTilePulseRef }) {
  const groupRef = useRef(null);
  const fillMatRef = useRef(null);
  const ringRef = useRef(null);
  const ringMatRef = useRef(null);
  const pillarRef = useRef(null);
  const pillarMatRef = useRef(null);
  const goRect = useMemo(() => getTileWorldRect(0), []);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const pulse = goTilePulseRef?.current;
    if (!pulse?.startedAt) {
      g.visible = false;
      return;
    }

    const duration = 1.35;
    const age = (performance.now() - pulse.startedAt) / 1000;
    if (age < 0 || age >= duration) {
      g.visible = false;
      return;
    }

    g.visible = true;
    const t = age / duration;
    const fadeIn = Math.min(1, t / 0.14);
    const fadeOut = Math.pow(1 - t, 1.5);
    const shimmer = 0.85 + 0.15 * Math.sin(age * 18);

    if (fillMatRef.current) {
      fillMatRef.current.opacity = 0.56 * fadeIn * fadeOut * shimmer;
    }

    if (ringRef.current && ringMatRef.current) {
      const ringEase = 1 - Math.pow(1 - t, 2.2);
      ringRef.current.scale.setScalar(0.35 + ringEase * 1.25);
      ringMatRef.current.opacity = 0.88 * fadeIn * Math.pow(1 - t, 1.3);
    }

    if (pillarRef.current && pillarMatRef.current) {
      const pillarEase = 1 - Math.pow(1 - t, 2);
      const scaleXZ = 0.85 + pillarEase * 0.28;
      const scaleY = 0.25 + Math.sin(t * Math.PI) * 0.95;
      pillarRef.current.scale.set(scaleXZ, scaleY, scaleXZ);
      pillarRef.current.position.y = 0.04 + scaleY * 0.42;
      pillarMatRef.current.opacity = 0.44 * fadeIn * fadeOut * shimmer;
    }
  });

  const radius = Math.min(goRect.width, goRect.depth) * 0.46;

  return (
    <group ref={groupRef} position={[goRect.x, 0.025, goRect.z]} visible={false}>
      {/* Golden-yellow floor flash on GO tile */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[goRect.width * 0.94, goRect.depth * 0.94]} />
        <meshBasicMaterial
          ref={fillMatRef}
          color="#FACC15"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      {/* Expanding golden shockwave ring */}
      <mesh ref={ringRef} position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.72, radius * 0.98, 36]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#FEF08A"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Rising golden aura halo cylinder */}
      <mesh ref={pillarRef} position={[0, 0.45, 0]}>
        <cylinderGeometry args={[radius * 0.96, radius * 0.82, 0.85, 32, 1, true]} />
        <meshBasicMaterial
          ref={pillarMatRef}
          color="#FDE047"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

export function MonopolyBoard({
  gameState,
  inspectedTileId,
  auctionFocusTileId = null,
  onInspectTile,
  godAura = null,
  goTilePulseRef = null,
  showcase = false,
}) {
  const texture = useMemo(() => createMonopolyBoardTexture(), []);
  const chestTex = useMemo(() => createDeckCardTexture('communityChest'), []);
  const chanceTex = useMemo(() => createDeckCardTexture('chance'), []);
  const doubleBadgeTex = useMemo(() => createDoubleBadgeTexture({ selected: false }), []);
  const doubleSelectedTex = useMemo(() => createDoubleBadgeTexture({ selected: true }), []);

  useEffect(() => {
    return () => {
      texture.dispose();
      chestTex.dispose();
      chanceTex.dispose();
      doubleBadgeTex.dispose();
      doubleSelectedTex.dispose();
    };
  }, [texture, chestTex, chanceTex, doubleBadgeTex, doubleSelectedTex]);

  const properties = gameState?.properties || {};
  const players = gameState?.players || {};

  return (
    <group>
      {/* Royal navy chunky board chassis */}
      <mesh position={[0, -0.22, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_SIZE + 0.72, 0.42, BOARD_SIZE + 0.72]} />
        <meshStandardMaterial color="#1B315C" roughness={0.45} metalness={0.25} />
      </mesh>

      {/* Chunky royal gold trim inlay surrounding perimeter */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SIZE + 0.24, 0.05, BOARD_SIZE + 0.24]} />
        <meshStandardMaterial color="#F4B41A" roughness={0.3} metalness={0.55} />
      </mesh>

      {/* Floating royal island pedestal when in showcase mode */}
      {showcase && (
        <group position={[0, -0.58, 0]}>
          <mesh receiveShadow castShadow>
            <boxGeometry args={[BOARD_SIZE * 0.86, 0.3, BOARD_SIZE * 0.86]} />
            <meshStandardMaterial color="#112244" roughness={0.65} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.16, 0]}>
            <boxGeometry args={[BOARD_SIZE * 0.9, 0.06, BOARD_SIZE * 0.9]} />
            <meshStandardMaterial color="#D99B16" roughness={0.35} metalness={0.55} />
          </mesh>
          <mesh position={[0, -0.22, 0]} castShadow>
            <boxGeometry args={[BOARD_SIZE * 0.68, 0.2, BOARD_SIZE * 0.68]} />
            <meshStandardMaterial color="#0A1733" roughness={0.75} metalness={0.15} />
          </mesh>
        </group>
      )}

      {/* Classic Monopoly board plane */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        <meshStandardMaterial map={texture} roughness={0.72} metalness={0.04} />
      </mesh>

      {/* 3D Physical Card Decks sitting on center slots with illustrated card tops */}
      <group position={[-1.65, 0.08, -1.65]} rotation={[0, Math.PI / 4, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.55, 0.14, 1.0]} />
          <meshStandardMaterial color="#EFF6FF" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.48, 0.94]} />
          <meshStandardMaterial map={chestTex} roughness={0.45} />
        </mesh>
      </group>

      <group position={[1.65, 0.08, 1.65]} rotation={[0, Math.PI / 4, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.55, 0.14, 1.0]} />
          <meshStandardMaterial color="#FFF7ED" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.48, 0.94]} />
          <meshStandardMaterial map={chanceTex} roughness={0.45} />
        </mesh>
      </group>

      {/* Interactive tile hitboxes + ownership bars */}
      {BOARD_TILES.map((tile) => {
        const rect = getTileWorldRect(tile.id);
        const prop = properties[tile.id];
        const owner = prop?.ownerId ? players[prop.ownerId] : null;
        const isInspected = inspectedTileId === tile.id || auctionFocusTileId === tile.id;
        const ownable = isOwnableTile(tile);
        const auraSteps = godAura?.validTiles?.get(tile.id);
        const isAuraTile = auraSteps != null;
        const isAuraSelected = isAuraTile && godAura?.selectedTileId === tile.id;
        const auraColor = isAuraSelected ? '#FFE259' : '#60A5FA';

        return (
          <group key={tile.id} position={[rect.x, 0.02, rect.z]} rotation={[0, rect.rotY, 0]}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                if (isAuraTile && godAura?.onSelectTile) {
                  godAura.onSelectTile(tile.id, auraSteps);
                  return;
                }
                onInspectTile(tile.id);
              }}
            >
              <boxGeometry args={[rect.width * 0.96, 0.02, rect.depth * 0.96]} />
              <meshBasicMaterial
                transparent
                opacity={isInspected ? 0.3 : 0}
                color="#FFC82C"
                colorWrite={isInspected}
                depthWrite={false}
              />
            </mesh>

            {isAuraTile && (
              <group>
                <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[rect.width * 0.9, rect.depth * 0.9]} />
                  <meshBasicMaterial
                    color={isAuraSelected ? '#FACC15' : '#3B82F6'}
                    transparent
                    opacity={isAuraSelected ? 0.44 : 0.28}
                    depthWrite={false}
                  />
                </mesh>
                <mesh position={[0, 0.036, rect.depth * 0.44]}>
                  <boxGeometry args={[rect.width * 0.92, 0.02, 0.05]} />
                  <meshBasicMaterial color={auraColor} transparent opacity={0.92} />
                </mesh>
                <mesh position={[0, 0.036, -rect.depth * 0.44]}>
                  <boxGeometry args={[rect.width * 0.92, 0.02, 0.05]} />
                  <meshBasicMaterial color={auraColor} transparent opacity={0.92} />
                </mesh>
                <mesh position={[rect.width * 0.44, 0.036, 0]}>
                  <boxGeometry args={[0.05, 0.02, rect.depth * 0.92]} />
                  <meshBasicMaterial color={auraColor} transparent opacity={0.92} />
                </mesh>
                <mesh position={[-rect.width * 0.44, 0.036, 0]}>
                  <boxGeometry args={[0.05, 0.02, rect.depth * 0.92]} />
                  <meshBasicMaterial color={auraColor} transparent opacity={0.92} />
                </mesh>
                {auraSteps % 2 === 0 && (
                  <mesh
                    position={[0, 0.048, rect.depth * 0.62]}
                    rotation={[-Math.PI / 2, 0, 0]}
                  >
                    <planeGeometry args={[Math.min(rect.width * 0.92, 0.96), 0.34]} />
                    <meshBasicMaterial
                      map={isAuraSelected ? doubleSelectedTex : doubleBadgeTex}
                      transparent
                      depthWrite={false}
                    />
                  </mesh>
                )}
              </group>
            )}

            {/* Flat raised player colour bar along outer edge */}
            {ownable && owner && (
              <mesh position={[0, 0.022, rect.depth * 0.46]} castShadow>
                <boxGeometry args={[rect.width * 0.86, 0.045, 0.12]} />
                <meshStandardMaterial color={owner.colourHex || '#FFFFFF'} roughness={0.4} />
              </mesh>
            )}

            {/* Mortgaged dark overlay slab */}
            {ownable && prop?.isMortgaged && (
              <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[rect.width * 0.84, rect.depth * 0.72]} />
                <meshBasicMaterial color="#09152E" transparent opacity={0.62} />
              </mesh>
            )}

            {/* Property Freeze icy cyan overlay */}
            {ownable && prop?.frozenByUserId != null && (
              <mesh position={[0, 0.019, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[rect.width * 0.88, rect.depth * 0.86]} />
                <meshBasicMaterial color="#38BDF8" transparent opacity={0.44} depthWrite={false} />
              </mesh>
            )}

            {/* Rent Surge 2x fiery amber border glow */}
            {ownable &&
              prop?.rentSurgeOwnerId != null &&
              prop.rentSurgeOwnerId === prop.ownerId && (
                <group>
                  <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[rect.width * 0.86, rect.depth * 0.82]} />
                    <meshBasicMaterial color="#F97316" transparent opacity={0.28} depthWrite={false} />
                  </mesh>
                  <mesh position={[0, 0.032, rect.depth * 0.42]}>
                    <boxGeometry args={[rect.width * 0.9, 0.025, 0.06]} />
                    <meshBasicMaterial color="#FFE259" transparent opacity={0.95} />
                  </mesh>
                  <mesh position={[0, 0.032, -rect.depth * 0.42]}>
                    <boxGeometry args={[rect.width * 0.9, 0.025, 0.06]} />
                    <meshBasicMaterial color="#F97316" transparent opacity={0.95} />
                  </mesh>
                </group>
              )}
          </group>
        );
      })}
      {!showcase && <GoTileGoldenAura goTilePulseRef={goTilePulseRef} />}
    </group>
  );
}
