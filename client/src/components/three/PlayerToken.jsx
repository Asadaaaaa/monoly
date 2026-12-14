import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTileWorldRect } from '@monopoly/shared';
import { soundManager } from '../../utils/soundManager.js';

const lathe = (pts, seg = 32) => pts.map(([x, y]) => new THREE.Vector2(x, y));

function Lathe({ pts, seg = 32, children, ...p }) {
  const points = useMemo(() => lathe(pts), [pts]);
  return (
    <mesh castShadow {...p}>
      <latheGeometry args={[points, seg]} />
      {children}
    </mesh>
  );
}

const THIMBLE_PTS = [
  [0, 0], [0.12, 0], [0.14, 0.04], [0.135, 0.2], [0.12, 0.3], [0.08, 0.36], [0.03, 0.38], [0, 0.385],
];
const PORK_CROWN_PTS = [[0, 0.075], [0.145, 0.03], [0.15, 0.2], [0.14, 0.205], [0.1, 0.19], [0.06, 0.17], [0, 0.17]];
const PORK_BRIM_PTS = [[0, 0.02], [0.17, 0.02], [0.27, 0.035], [0.275, 0.06], [0.26, 0.06], [0.17, 0.045], [0, 0.045]];
const HAT_PTS = [[0, 0.1], [0.12, 0.1], [0.125, 0.3], [0.1, 0.34], [0, 0.34]];
const BRIM_PTS = [[0, 0], [0.24, 0], [0.25, 0.015], [0.24, 0.03], [0, 0.03]];
const ROCKET_PTS = [
  [0, 0], [0.09, 0.02], [0.11, 0.1], [0.11, 0.26], [0.09, 0.34], [0.05, 0.42], [0, 0.48],
];
const WHEEL_ROT = [Math.PI / 2, 0, 0];

function extrudeProfile(build, width, bevel = 0.012) {
  const sh = new THREE.Shape();
  build(sh);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: width,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 16,
  });
  g.translate(0, 0, -width / 2);
  g.computeVertexNormals();
  return g;
}

function GTRCar({ colourHex }) {
  const body = useMemo(
    () =>
      extrudeProfile((s) => {
        s.moveTo(-0.3, 0.05);
        s.lineTo(-0.3, 0.115);
        s.quadraticCurveTo(-0.3, 0.14, -0.26, 0.145);
        s.quadraticCurveTo(-0.2, 0.15, -0.15, 0.185);
        s.quadraticCurveTo(-0.08, 0.225, 0.0, 0.222);
        s.quadraticCurveTo(0.06, 0.218, 0.11, 0.155);
        s.quadraticCurveTo(0.2, 0.135, 0.28, 0.115);
        s.quadraticCurveTo(0.315, 0.1, 0.31, 0.07);
        s.lineTo(0.3, 0.05);
        s.lineTo(-0.3, 0.05);
      }, 0.17),
    []
  );
  const glass = useMemo(
    () =>
      extrudeProfile((s) => {
        s.moveTo(-0.17, 0.16);
        s.quadraticCurveTo(-0.1, 0.208, -0.02, 0.212);
        s.quadraticCurveTo(0.04, 0.21, 0.085, 0.16);
        s.lineTo(-0.17, 0.16);
      }, 0.17, 0.004),
    []
  );
  const paint = {
    color: colourHex || '#C0392B',
    metalness: 0.65,
    roughness: 0.18,
  };
  const black = { color: '#0d0d10', metalness: 0.5, roughness: 0.4 };
  const wheels = [
    [0.19, 0.105],
    [0.19, -0.105],
    [-0.19, 0.105],
    [-0.19, -0.105],
  ];

  return (
    <group>
      <mesh geometry={body} castShadow>
        <meshPhysicalMaterial {...paint} clearcoat={1} clearcoatRoughness={0.05} />
      </mesh>
      <mesh geometry={glass} position={[0, 0.002, 0]} scale={[1, 1, 1.002]}>
        <meshStandardMaterial color="#0b1a26" metalness={0.95} roughness={0.05} />
      </mesh>
      {/* lower skirt / splitter */}
      <mesh position={[0.3, 0.052, 0]} castShadow>
        <boxGeometry args={[0.04, 0.015, 0.2]} />
        <meshStandardMaterial {...black} />
      </mesh>
      <mesh position={[-0.005, 0.048, 0]}>
        <boxGeometry args={[0.6, 0.01, 0.2]} />
        <meshStandardMaterial {...black} />
      </mesh>
      {/* hood vent */}
      <mesh position={[0.17, 0.152, 0]}>
        <boxGeometry args={[0.06, 0.004, 0.07]} />
        <meshStandardMaterial {...black} />
      </mesh>
      {/* grille */}
      <mesh position={[0.318, 0.085, 0]}>
        <boxGeometry args={[0.006, 0.03, 0.12]} />
        <meshStandardMaterial {...black} />
      </mesh>
      {/* headlights */}
      {[0.065, -0.065].map((z) => (
        <mesh key={z} position={[0.296, 0.108, z * 1.15]} rotation={[0, 0, -0.35]}>
          <boxGeometry args={[0.05, 0.015, 0.045]} />
          <meshStandardMaterial color="#fffbe0" emissive="#fff4b0" emissiveIntensity={0.9} />
        </mesh>
      ))}
      {/* GT-R round tail lights */}
      {[0.055, -0.055].flatMap((z) =>
        [0.045, -0.045].map((o) => (
          <mesh key={`${z}${o}`} position={[-0.309, 0.108, z + o * 0.0 + (z > 0 ? o * 0.5 : o * 0.5)]} rotation={[0, -Math.PI / 2, 0]}>
            <circleGeometry args={[0.014, 16]} />
            <meshStandardMaterial color="#ff1a1a" emissive="#ff0000" emissiveIntensity={1} />
          </mesh>
        ))
      )}
      {/* rear spoiler */}
      {[0.06, -0.06].map((z) => (
        <mesh key={z} position={[-0.27, 0.16, z]}>
          <boxGeometry args={[0.02, 0.03, 0.01]} />
          <meshStandardMaterial {...black} />
        </mesh>
      ))}
      <mesh position={[-0.285, 0.178, 0]} castShadow>
        <boxGeometry args={[0.07, 0.008, 0.19]} />
        <meshStandardMaterial {...black} />
      </mesh>
      {/* quad exhaust */}
      {[0.04, -0.04].map((z) => (
        <mesh key={z} position={[-0.31, 0.062, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.011, 0.011, 0.02, 12]} />
          <meshStandardMaterial color="#9aa0a6" metalness={1} roughness={0.2} />
        </mesh>
      ))}
      {/* wheels */}
      {wheels.map(([x, z], i) => (
        <group key={i} position={[x, 0.058, z]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.058, 0.058, 0.046, 28]} />
            <meshStandardMaterial color="#111" roughness={0.8} />
          </mesh>
          <mesh position={[0, z > 0 ? 0.0235 : -0.0235, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.005, 20]} />
            <meshStandardMaterial color="#c9ced4" metalness={1} roughness={0.15} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function TokenGeometry({ tokenCode, colourHex }) {
  const gold = tokenCode === 'gold_crown';
  const m = {
    color: gold ? '#F5C518' : '#D8DCE2',
    metalness: 0.85,
    roughness: 0.2,
  };
  const dark = { color: '#1c1c20', metalness: 0.4, roughness: 0.35 };
  const mat = (o) => <meshStandardMaterial {...o} />;

  return (
    <group>
      <group position={[0, 0.0, 0]}>
        {tokenCode === 'top_hat' && (
          <group>
            {/* pork pie hat: short crown, flat top with soft dent, snap brim */}
            <Lathe pts={PORK_BRIM_PTS}>{mat(dark)}</Lathe>
            <Lathe pts={PORK_CROWN_PTS}>{mat(dark)}</Lathe>
            <mesh position={[0, 0.085, 0]} castShadow>
              <cylinderGeometry args={[0.152, 0.152, 0.04, 32]} />
              {mat({ color: colourHex || '#C0392B', roughness: 0.5 })}
            </mesh>
          </group>
        )}

        {tokenCode === 'car' && <GTRCar colourHex={colourHex} />}

        {tokenCode === 'battleship' && (
          <group position={[0, 0.02, 0]}>
            <mesh position={[0, 0.05, 0]} scale={[1, 1, 0.42]} castShadow>
              <cylinderGeometry args={[0.24, 0.17, 0.1, 4, 1]} />
              {mat(m)}
            </mesh>
            <mesh position={[0, 0.05, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.25, 1, 0.55]} castShadow>
              <cylinderGeometry args={[0.17, 0.12, 0.1, 4]} />
              {mat(m)}
            </mesh>
            <mesh position={[-0.02, 0.15, 0]} castShadow>
              <boxGeometry args={[0.14, 0.09, 0.1]} />
              {mat(m)}
            </mesh>
            <mesh position={[-0.02, 0.26, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.14, 12]} />
              {mat(m)}
            </mesh>
            <mesh position={[0.12, 0.13, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.014, 0.014, 0.16, 10]} />
              {mat(dark)}
            </mesh>
          </group>
        )}

        {tokenCode === 'scottish_terrier' && (
          <group position={[0, 0.02, 0]}>
            {[[-0.08, 0.05], [-0.08, -0.05], [0.07, 0.05], [0.07, -0.05]].map(([x, z], i) => (
              <mesh key={i} position={[x, 0.04, z]} castShadow>
                <cylinderGeometry args={[0.025, 0.03, 0.08, 10]} />
                {mat(m)}
              </mesh>
            ))}
            <mesh position={[0, 0.14, 0]} scale={[1.6, 0.85, 0.85]} castShadow>
              <sphereGeometry args={[0.12, 24, 16]} />
              {mat(m)}
            </mesh>
            <mesh position={[0.15, 0.24, 0]} castShadow>
              <sphereGeometry args={[0.075, 20, 16]} />
              {mat(m)}
            </mesh>
            <mesh position={[0.22, 0.22, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
              <coneGeometry args={[0.04, 0.09, 12]} />
              {mat(m)}
            </mesh>
            {[0.04, -0.04].map((z, i) => (
              <mesh key={i} position={[0.14, 0.32, z]} castShadow>
                <coneGeometry args={[0.02, 0.07, 8]} />
                {mat(m)}
              </mesh>
            ))}
            <mesh position={[-0.2, 0.2, 0]} rotation={[0, 0, 0.7]} castShadow>
              <cylinderGeometry args={[0.012, 0.018, 0.12, 8]} />
              {mat(m)}
            </mesh>
          </group>
        )}

        {tokenCode === 'boot' && (
          <group position={[0, 0.02, 0]}>
            <mesh position={[0.05, 0.04, 0]} scale={[1.5, 0.7, 0.9]} castShadow>
              <sphereGeometry args={[0.11, 24, 16]} />
              {mat(m)}
            </mesh>
            <mesh position={[-0.07, 0.19, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 0.26, 24]} />
              {mat(m)}
            </mesh>
            <mesh position={[-0.07, 0.33, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.075, 0.015, 8, 24]} />
              {mat(dark)}
            </mesh>
            <mesh position={[0.04, 0.0, 0]} castShadow>
              <boxGeometry args={[0.3, 0.025, 0.15]} />
              {mat(dark)}
            </mesh>
          </group>
        )}

        {tokenCode === 'thimble' && (
          <group>
            <Lathe pts={THIMBLE_PTS}>{mat(m)}</Lathe>
            <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.14, 0.01, 8, 32]} />
              {mat(m)}
            </mesh>
          </group>
        )}

        {tokenCode === 'gold_crown' && (
          <group>
            <mesh position={[0, 0.06, 0]} castShadow>
              <cylinderGeometry args={[0.17, 0.14, 0.12, 24, 1, true]} />
              <meshStandardMaterial {...m} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.14, 0.015, 8, 32]} />
              {mat(m)}
            </mesh>
            {Array.from({ length: 6 }).map((_, i) => {
              const a = (i / 6) * Math.PI * 2;
              return (
                <group key={i} position={[Math.cos(a) * 0.16, 0.16, Math.sin(a) * 0.16]}>
                  <mesh castShadow>
                    <coneGeometry args={[0.045, 0.14, 8]} />
                    {mat(m)}
                  </mesh>
                  <mesh position={[0, 0.09, 0]}>
                    <sphereGeometry args={[0.022, 12, 10]} />
                    {mat({ color: colourHex || '#E11D48', metalness: 0.3, roughness: 0.1 })}
                  </mesh>
                </group>
              );
            })}
          </group>
        )}

        {tokenCode === 'neon_rocket' && (
          <group>
            <Lathe pts={ROCKET_PTS}>{mat({ color: '#EEF2F7', metalness: 0.6, roughness: 0.2 })}</Lathe>
            <mesh position={[0, 0.4, 0]}>
              <coneGeometry args={[0.055, 0.12, 16]} />
              {mat({ color: '#ff3b5c', emissive: '#ff3b5c', emissiveIntensity: 0.5 })}
            </mesh>
            <mesh position={[0.1, 0.27, 0]} rotation={[0, Math.PI / 2, 0]}>
              <circleGeometry args={[0.04, 16]} />
              {mat({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.8 })}
            </mesh>
            {[0, 1, 2].map((i) => {
              const a = (i / 3) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(a) * 0.12, 0.08, Math.sin(a) * 0.12]} rotation={[0, -a, -0.3]} castShadow>
                  <boxGeometry args={[0.08, 0.14, 0.015]} />
                  {mat({ color: '#ff3b5c', metalness: 0.4, roughness: 0.3 })}
                </mesh>
              );
            })}
            <mesh position={[0, -0.0, 0]}>
              <cylinderGeometry args={[0.05, 0.07, 0.03, 16]} />
              {mat({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1 })}
            </mesh>
          </group>
        )}

        {tokenCode === 'crystal_gem' && (
          <group position={[0, 0.2, 0]}>
            <mesh position={[0, 0.07, 0]} castShadow>
              <coneGeometry args={[0.17, 0.12, 8]} />
              {mat({ color: '#bfeaff', metalness: 0.3, roughness: 0.05, emissive: '#5bb8ff', emissiveIntensity: 0.25, flatShading: true })}
            </mesh>
            <mesh position={[0, -0.06, 0]} rotation={[Math.PI, 0, 0]} castShadow>
              <coneGeometry args={[0.17, 0.2, 8]} />
              {mat({ color: '#bfeaff', metalness: 0.3, roughness: 0.05, emissive: '#5bb8ff', emissiveIntensity: 0.25, flatShading: true })}
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

export function getTargetCoords(position, inJail, slotIndex, totalInSlot) {
  const rect = getTileWorldRect(position);
  let x = rect.x;
  let z = rect.z;

  if (position === 10) {
    if (inJail) {
      x = rect.x + 0.22;
      z = rect.z - 0.22;
    } else {
      x = rect.x - 0.32;
      z = rect.z + 0.32;
    }
  }

  if (totalInSlot > 1) {
    const angle = (slotIndex / totalInSlot) * Math.PI * 2;
    x += Math.cos(angle) * 0.22;
    z += Math.sin(angle) * 0.22;
  }

  return { x, z };
}

function AnimatedToken({
  player,
  slotIndex,
  totalInSlot,
  isActiveTurn,
  tokenAnimating,
  activeMoveCommand,
  activeFocusUserId,
  onMoveLegComplete,
  activeTokenPosRef,
  tokenPositionsRef,
  tokenCashPulseRef,
  goTilePulseRef,
}) {
  const groupRef = useRef(null);
  const stepQueueRef = useRef([]);
  const moveMetaRef = useRef({
    isCardMove: false,
    totalSteps: 0,
    completedSteps: 0,
    lastStepSoundAt: 0,
  });
  const visualPosRef = useRef({ tileId: player.position, inJail: Boolean(player.inJail) });
  const activeCmdRef = useRef(null);
  const lastCmdSeqRef = useRef(0);
  const passGoFiredRef = useRef(false);
  const currentVec = useRef(new THREE.Vector3(0, 0.03, 0));
  const targetVecRef = useRef(new THREE.Vector3());
  const initializedRef = useRef(false);

  useEffect(() => {
    const uid = Number(player.userId);
    const map = tokenPositionsRef?.current;
    return () => {
      map?.delete(uid);
    };
  }, [player.userId, tokenPositionsRef]);

  useEffect(() => {
    if (!initializedRef.current) {
      const start = getTargetCoords(player.position, player.inJail, slotIndex, totalInSlot);
      currentVec.current.set(start.x, 0.03, start.z);
      visualPosRef.current = { tileId: player.position, inJail: Boolean(player.inJail) };
      initializedRef.current = true;
    }
  }, [player.position, player.inJail, slotIndex, totalInSlot]);

  // Sync resting visual position ONLY when fully idle (never during dice roll / pre-walk phases)
  useEffect(() => {
    if (!tokenAnimating && !activeMoveCommand && !activeFocusUserId && stepQueueRef.current.length === 0) {
      visualPosRef.current = { tileId: player.position, inJail: Boolean(player.inJail) };
    }
  }, [player.position, player.inJail, tokenAnimating, activeMoveCommand, activeFocusUserId]);

  // Execute explicit move leg from store choreographer
  useEffect(() => {
    if (
      !activeMoveCommand ||
      activeMoveCommand.userId !== player.userId ||
      activeMoveCommand.seq === lastCmdSeqRef.current
    ) {
      return;
    }

    lastCmdSeqRef.current = activeMoveCommand.seq;
    const { from, to, reason, inJailAfter, backwards } = activeMoveCommand;
    const steps = [];
    const isCardMove = reason === 'CARD' || reason === 'CARD_RELATIVE';

    if (reason === 'GO_TO_JAIL') {
      steps.push({ tileId: 10, inJail: true });
    } else if (reason === 'TELEPORT') {
      steps.push({ tileId: to, inJail: Boolean(inJailAfter) });
    } else if (isCardMove) {
      const goBackwards = backwards === true || (reason === 'CARD_RELATIVE' && backwards !== false);
      if (goBackwards) {
        const bwd = (from - to + 40) % 40;
        if (bwd > 0) {
          for (let s = 1; s <= bwd; s += 1) {
            steps.push({ tileId: (from - s + 40) % 40, inJail: false });
          }
        } else {
          steps.push({ tileId: to, inJail: Boolean(inJailAfter) });
        }
      } else {
        const fwd = (to - from + 40) % 40;
        if (fwd > 0) {
          for (let s = 1; s <= fwd; s += 1) {
            steps.push({ tileId: (from + s) % 40, inJail: false });
          }
        } else {
          steps.push({ tileId: to, inJail: Boolean(inJailAfter) });
        }
      }
    } else {
      const fwd = (to - from + 40) % 40;
      if (fwd > 0 && fwd <= 12) {
        for (let s = 1; s <= fwd; s += 1) {
          steps.push({ tileId: (from + s) % 40, inJail: false });
        }
      } else {
        steps.push({ tileId: to, inJail: Boolean(inJailAfter) });
      }
    }

    visualPosRef.current = { tileId: from, inJail: false };
    stepQueueRef.current = steps;
    moveMetaRef.current = {
      isCardMove,
      totalSteps: steps.length,
      completedSteps: 0,
      lastStepSoundAt: performance.now(),
    };
    activeCmdRef.current = activeMoveCommand;
    passGoFiredRef.current = false;
    if (steps.length > 0) {
      soundManager.playStep(player.tokenCode);
    }
  }, [activeMoveCommand, player.userId, player.tokenCode]);

  useFrame((state, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const queue = stepQueueRef.current;
    const meta = moveMetaRef.current;
    const dt = Math.min(delta, 0.05);
    let targetCoords;
    if (queue.length > 0) {
      const step = queue[0];
      const isLast = queue.length === 1;
      targetCoords = getTargetCoords(
        step.tileId,
        step.inJail,
        isLast ? slotIndex : 0,
        isLast ? totalInSlot : 1
      );
    } else {
      targetCoords = getTargetCoords(
        visualPosRef.current.tileId,
        visualPosRef.current.inJail,
        slotIndex,
        totalInSlot
      );
    }

    const target = targetVecRef.current.set(targetCoords.x, 0.03, targetCoords.z);
    let dist = currentVec.current.distanceTo(target);

    if (queue.length > 0 && meta.isCardMove && meta.totalSteps > 1) {
      // Smoothly accelerate from slow initial steps to fast momentum on longer card journeys
      const c = meta.completedSteps;
      const moveSpeed = Math.min(28, 4.5 + c * 1.45 + c * c * 0.14);
      const maxMove = moveSpeed * dt;
      if (dist <= maxMove || dist < 0.06) {
        currentVec.current.copy(target);
        dist = 0;
      } else {
        currentVec.current.lerp(target, maxMove / dist);
        dist = currentVec.current.distanceTo(target);
      }
    } else {
      const speed = queue.length > 1 ? 6.2 : 5.0;
      currentVec.current.lerp(target, Math.min(1, dt * speed));
      dist = currentVec.current.distanceTo(target);
    }

    if (queue.length > 0 && dist < 0.06) {
      const completedStep = queue.shift();
      meta.completedSteps += 1;
      if (
        activeCmdRef.current?.passedGo &&
        !passGoFiredRef.current &&
        (completedStep.tileId === 0 || queue.length === 0)
      ) {
        passGoFiredRef.current = true;
        soundManager.play('passGo');
        if (goTilePulseRef) {
          goTilePulseRef.current = { startedAt: performance.now() };
        }
      }
      if (queue.length > 0) {
        const nowMs = performance.now();
        if (!meta.isCardMove || nowMs - meta.lastStepSoundAt >= 95) {
          meta.lastStepSoundAt = nowMs;
          soundManager.playStep(player.tokenCode);
        }
      } else {
        visualPosRef.current = {
          tileId: completedStep.tileId,
          inJail: completedStep.inJail,
        };
        if (activeCmdRef.current) {
          const doneSeq = activeCmdRef.current.seq;
          activeCmdRef.current = null;
          onMoveLegComplete?.(doneSeq);
        }
      }
    }

    const hop = dist > 0.04 ? Math.min(0.45, dist * 0.42) : 0;
    const pulse = isActiveTurn ? Math.sin(state.clock.elapsedTime * 4) * 0.035 : 0;
    const baseY = currentVec.current.y + hop + pulse;

    let extraY = 0;
    const uid = Number(player.userId);
    const pulseMap = tokenCashPulseRef?.current;
    const cashPulse = pulseMap?.get(uid);
    if (cashPulse) {
      const ageSec = (performance.now() - cashPulse.startedAt) / 1000;
      if (ageSec >= 0 && ageSec < 0.48) {
        if (cashPulse.kind === 'OUT') {
          const amp = 0.16 * cashPulse.intensity * Math.exp(-7.5 * ageSec);
          const scaleY = 1 - amp * Math.sin(ageSec * 22);
          const scaleXZ = 1 / Math.sqrt(Math.max(0.75, scaleY));
          extraY = Math.max(0, Math.sin((ageSec * Math.PI) / 0.24)) * 0.08 * cashPulse.intensity;
          g.scale.set(scaleXZ, scaleY, scaleXZ);
        } else {
          const amp = 0.22 * cashPulse.intensity * Math.exp(-6.2 * ageSec);
          const scaleY = 1 + amp * Math.sin(ageSec * 18);
          const scaleXZ = 1 / Math.sqrt(Math.max(0.75, scaleY));
          extraY =
            ageSec < 0.28 ? Math.sin((ageSec / 0.28) * Math.PI) * 0.22 * cashPulse.intensity : 0;
          g.scale.set(scaleXZ, scaleY, scaleXZ);
        }
      } else {
        g.scale.set(1, 1, 1);
        if (ageSec >= 0.48) {
          pulseMap.delete(uid);
        }
      }
    } else if (g.scale.x !== 1 || g.scale.y !== 1 || g.scale.z !== 1) {
      g.scale.set(1, 1, 1);
    }

    g.position.set(currentVec.current.x, baseY + extraY, currentVec.current.z);

    if (tokenPositionsRef?.current) {
      tokenPositionsRef.current.set(uid, {
        x: currentVec.current.x,
        y: baseY,
        z: currentVec.current.z,
      });
    }

    const shouldReportPos =
      activeFocusUserId != null ? player.userId === activeFocusUserId : isActiveTurn;
    if (shouldReportPos && activeTokenPosRef) {
      activeTokenPosRef.current = {
        x: currentVec.current.x,
        z: currentVec.current.z,
      };
    }
  });

  return (
    <group ref={groupRef}>
      <TokenGeometry tokenCode={player.tokenCode} colourHex={player.colourHex || '#FFFFFF'} />
      {isActiveTurn && (
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.29, 0.36, 32]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      )}
    </group>
  );
}

export function PlayerTokens({
  gameState,
  tokenAnimating = false,
  activeMoveCommand,
  activeFocusUserId,
  onMoveLegComplete,
  activeTokenPosRef,
  tokenPositionsRef,
  tokenCashPulseRef,
  goTilePulseRef,
}) {
  const players = Object.values(gameState?.players || {}).filter((p) => !p.bankrupt);
  const currentTurnUserId = gameState?.currentTurnUserId;

  const slotGroups = new Map();
  for (const p of players) {
    const key = `${p.position}_${p.inJail ? 'J' : 'V'}`;
    if (!slotGroups.has(key)) slotGroups.set(key, []);
    slotGroups.get(key).push(p.userId);
  }

  return (
    <group>
      {players.map((p) => {
        const key = `${p.position}_${p.inJail ? 'J' : 'V'}`;
        const list = slotGroups.get(key) || [p.userId];
        return (
          <AnimatedToken
            key={p.userId}
            player={p}
            slotIndex={list.indexOf(p.userId)}
            totalInSlot={list.length}
            isActiveTurn={p.userId === currentTurnUserId}
            tokenAnimating={tokenAnimating}
            activeMoveCommand={activeMoveCommand}
            activeFocusUserId={activeFocusUserId}
            onMoveLegComplete={onMoveLegComplete}
            activeTokenPosRef={activeTokenPosRef}
            tokenPositionsRef={tokenPositionsRef}
            tokenCashPulseRef={tokenCashPulseRef}
            goTilePulseRef={goTilePulseRef}
          />
        );
      })}
    </group>
  );
}
