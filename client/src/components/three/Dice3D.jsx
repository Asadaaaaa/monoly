import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { soundManager } from '../../utils/soundManager.js';
import { cancelAnalogRoll, diceAnalogState, resetDiceAnalogState } from '../../utils/diceAnalogState.js';

const DIE_SIZE = 0.56;
const HALF_DIE = DIE_SIZE / 2;
const BOARD_SURFACE_Y = 0.02;
const FLOOR_Y = HALF_DIE + BOARD_SURFACE_Y;
const GRAVITY_ACC = 28;

const DEFAULT_POS_1 = [-0.48, FLOOR_Y, 0.22];
const DEFAULT_POS_2 = [0.48, FLOOR_Y, -0.22];

const _upVec = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _qYaw = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _qSide = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qErr = new THREE.Quaternion();
const _qSpinStep = new THREE.Quaternion();
const _tumbleAxis = new THREE.Vector3();
const _targetHoverPos = new THREE.Vector3();

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function extractAxisAngleShortest(quat) {
  const q = quat.clone().normalize();
  if (q.w < 0) {
    q.set(-q.x, -q.y, -q.z, -q.w);
  }
  const w = clamp(q.w, -1, 1);
  const angle = 2 * Math.acos(w);
  const s = Math.sqrt(Math.max(0, 1 - w * w));
  const axis = s > 1e-4 ? new THREE.Vector3(q.x / s, q.y / s, q.z / s) : new THREE.Vector3(0, 1, 0);
  return { axis, angle: s > 1e-4 ? angle : 0 };
}

function getCubeSupportY(quat) {
  _mat4.makeRotationFromQuaternion(quat);
  const e = _mat4.elements;
  return HALF_DIE * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]));
}

function buildPiecewiseTrack(specs) {
  const segments = [];
  let acc = 0;
  for (const s of specs) {
    if (s.duration <= 0) continue;
    const area = 0.5 * (s.vStart + s.vEnd) * s.duration;
    segments.push({
      start: s.start,
      duration: s.duration,
      end: s.start + s.duration,
      vStart: s.vStart,
      vEnd: s.vEnd,
      startVal: acc,
    });
    acc += area;
  }
  return { segments, total: acc > 0 ? acc : 1 };
}

function evalPiecewiseTrack(elapsed, track) {
  const { segments, total } = track;
  if (segments.length === 0) return 1;
  if (elapsed <= segments[0].start) return 0;
  const last = segments[segments.length - 1];
  if (elapsed >= last.end) return 1;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (elapsed <= seg.end) {
      const tau = Math.max(0, elapsed - seg.start);
      const accel = (seg.vEnd - seg.vStart) / seg.duration;
      const delta = seg.vStart * tau + 0.5 * accel * tau * tau;
      return Math.min(1, Math.max(0, (seg.startVal + delta) / total));
    }
  }
  return 1;
}

function evalAirClearance(elapsed, airPhases) {
  for (let i = 0; i < airPhases.length; i += 1) {
    const phase = airPhases[i];
    if (elapsed <= phase.end) {
      const tau = Math.max(0, elapsed - phase.start);
      const y = phase.y0 + phase.v0 * tau - 0.5 * GRAVITY_ACC * tau * tau;
      return Math.max(0, y);
    }
  }
  return 0;
}

function pseudoRand(rollSeq, factor, salt) {
  const s = Math.sin(rollSeq * factor + salt) * 43758.5453;
  return s - Math.floor(s);
}

function buildBounceTrajectory({
  startX,
  startZ,
  targetPos,
  endQuat,
  isRightDie,
  rollSeq,
  fromAnalog = false,
  startPosVec = null,
  startQuat = null,
  releaseCharge = 0,
}) {
  let effectiveStartX = startX;
  let effectiveStartZ = startZ;
  let h0 = isRightDie ? 2.42 : 2.05;
  let v0y = isRightDie ? 1.55 : 1.1;
  let useStartQuat = false;
  let errAxis = _upVec.clone();
  let errAngle = 0;

  if (fromAnalog && startPosVec && startQuat) {
    effectiveStartX = startPosVec.x;
    effectiveStartZ = startPosVec.z;
    h0 = Math.max(0.05, startPosVec.y - BOARD_SURFACE_Y - getCubeSupportY(startQuat));
    v0y = v0y + Math.max(0, 2.0 - h0) * 3.15;

    const qDiff = startQuat.clone().multiply(endQuat.clone().invert());
    const extracted = extractAxisAngleShortest(qDiff);
    errAxis = extracted.axis;
    errAngle = extracted.angle;
    useStartQuat = true;
  }

  const [e1, e2, e3] = isRightDie ? [0.44, 0.41, 0.36] : [0.42, 0.40, 0.35];
  const dtRoll = isRightDie ? 0.2 : 0.19;

  const vImp1 = Math.sqrt(v0y * v0y + 2 * GRAVITY_ACC * h0);
  const dt0 = (v0y + vImp1) / GRAVITY_ACC;
  const t1 = dt0;

  const vy1 = vImp1 * e1;
  const dt1 = (2 * vy1) / GRAVITY_ACC;
  const t2 = t1 + dt1;

  const vy2 = vy1 * e2;
  const dt2 = (2 * vy2) / GRAVITY_ACC;
  const t3 = t2 + dt2;

  const vy3 = vy2 * e3;
  const dt3 = (2 * vy3) / GRAVITY_ACC;
  const t4 = t3 + dt3;

  const tEnd = t4 + dtRoll;

  const airPhases = [
    { start: 0, end: t1, y0: h0, v0: v0y },
    { start: t1, end: t2, y0: 0, v0: vy1 },
    { start: t2, end: t3, y0: 0, v0: vy2 },
    { start: t3, end: t4, y0: 0, v0: vy3 },
  ];

  const bounces = [
    { t: t1, intensity: 0.95, played: false },
    { t: t2, intensity: 0.52, played: false },
    { t: t3, intensity: 0.28, played: false },
    { t: t4, intensity: 0.16, played: false },
  ];

  const dx = targetPos[0] - effectiveStartX;
  const dz = targetPos[2] - effectiveStartZ;
  const horizLen = Math.hypot(dx, dz);
  const throwDir =
    horizLen > 1e-4
      ? new THREE.Vector3(dx / horizLen, 0, dz / horizLen)
      : new THREE.Vector3(1, 0, 0);
  const axisRoll = new THREE.Vector3().crossVectors(_upVec, throwDir).normalize();
  const axisSide = throwDir.clone();

  const horizTrack = buildPiecewiseTrack([
    { start: 0, duration: dt0, vStart: 1.0, vEnd: 1.0 },
    { start: t1, duration: dt1, vStart: 0.5, vEnd: 0.5 },
    { start: t2, duration: dt2, vStart: 0.225, vEnd: 0.225 },
    { start: t3, duration: dt3, vStart: 0.08, vEnd: 0.08 },
    { start: t4, duration: dtRoll, vStart: 0.08, vEnd: 0 },
  ]);

  const rollTrack = buildPiecewiseTrack([
    { start: 0, duration: dt0, vStart: 1.0, vEnd: 1.0 },
    { start: t1, duration: dt1, vStart: 0.55, vEnd: 0.55 },
    { start: t2, duration: dt2, vStart: 0.34, vEnd: 0.34 },
    { start: t3, duration: dt3, vStart: 0.18, vEnd: 0.18 },
    { start: t4, duration: dtRoll, vStart: 0.18, vEnd: 0 },
  ]);

  const settleSideYawTrack = buildPiecewiseTrack([
    { start: 0, duration: dt0, vStart: 1.0, vEnd: 1.0 },
    { start: t1, duration: dt1, vStart: 0.42, vEnd: 0.42 },
    { start: t2, duration: dt2, vStart: 0.22, vEnd: 0 },
  ]);

  const u1 = pseudoRand(rollSeq, isRightDie ? 91.3458 : 37.719, 1.1);
  const u2 = pseudoRand(rollSeq, isRightDie ? 47.123 : 63.841, 2.7);
  const u3 = pseudoRand(rollSeq, isRightDie ? 19.654 : 83.297, 4.3);

  return {
    active: true,
    elapsed: 0,
    tEnd,
    startX: effectiveStartX,
    startZ: effectiveStartZ,
    targetX: targetPos[0],
    targetZ: targetPos[2],
    endQuat,
    airPhases,
    bounces,
    axisRoll,
    axisSide,
    horizTrack,
    rollTrack,
    sideTrack: settleSideYawTrack,
    yawTrack: settleSideYawTrack,
    useStartQuat,
    errAxis,
    errAngle,
    errTrack: settleSideYawTrack,
    totalRoll: useStartQuat ? (releaseCharge > 0.45 ? 3 : 2) * Math.PI * 2 : 15.5 + u1 * 4.5,
    totalSide: (isRightDie ? 1 : -1) * (5.0 + u2 * 3.5),
    totalYaw: (isRightDie ? -1 : 1) * (2.4 + u3 * 2.2),
  };
}

function applyTrajectoryPose(mesh, sim, elapsed) {
  const t = Math.min(elapsed, sim.tEnd);
  const h = evalPiecewiseTrack(t, sim.horizTrack);
  const rRoll = evalPiecewiseTrack(t, sim.rollTrack);
  const thetaRoll = -sim.totalRoll * (1 - rRoll);

  if (sim.useStartQuat) {
    const rErr = evalPiecewiseTrack(t, sim.errTrack);
    const thetaErr = sim.errAngle * (1 - rErr);
    _qRoll.setFromAxisAngle(sim.axisRoll, thetaRoll);
    if (sim.errAngle > 1e-4) {
      _qErr.setFromAxisAngle(sim.errAxis, thetaErr);
      mesh.quaternion.copy(_qRoll).multiply(_qErr).multiply(sim.endQuat);
    } else {
      mesh.quaternion.copy(_qRoll).multiply(sim.endQuat);
    }
  } else {
    const rSide = evalPiecewiseTrack(t, sim.sideTrack);
    const rYaw = evalPiecewiseTrack(t, sim.yawTrack);
    const thetaSide = sim.totalSide * (1 - rSide);
    const thetaYaw = sim.totalYaw * (1 - rYaw);

    _qYaw.setFromAxisAngle(_upVec, thetaYaw);
    _qRoll.setFromAxisAngle(sim.axisRoll, thetaRoll);
    _qSide.setFromAxisAngle(sim.axisSide, thetaSide);
    _qDelta.copy(_qYaw).multiply(_qRoll).multiply(_qSide);
    mesh.quaternion.copy(_qDelta).multiply(sim.endQuat);
  }

  const supportY = getCubeSupportY(mesh.quaternion);
  const airClearance = evalAirClearance(t, sim.airPhases);
  mesh.position.set(
    sim.startX + (sim.targetX - sim.startX) * h,
    BOARD_SURFACE_Y + supportY + airClearance,
    sim.startZ + (sim.targetZ - sim.startZ) * h
  );
}

function createPipFaceTexture(value) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FAF9F5';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);

  const pips = {
    1: [[64, 64]],
    2: [[34, 34], [94, 94]],
    3: [[34, 34], [64, 64], [94, 94]],
    4: [[34, 34], [94, 34], [34, 94], [94, 94]],
    5: [[34, 34], [94, 34], [64, 64], [34, 94], [94, 94]],
    6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]],
  };

  ctx.fillStyle = '#111111';
  for (const [x, y] of pips[value] || []) {
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function targetEulerForValue(val) {
  switch (val) {
    case 1:
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 2:
      return new THREE.Euler(0, 0, 0);
    case 3:
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 4:
      return new THREE.Euler(Math.PI / 2, 0, 0);
    case 5:
      return new THREE.Euler(Math.PI, 0, 0);
    case 6:
    default:
      return new THREE.Euler(0, 0, -Math.PI / 2);
  }
}

function createTargetQuat(val, yaw) {
  const faceQ = new THREE.Quaternion().setFromEuler(targetEulerForValue(val || 1));
  const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return yawQ.multiply(faceQ);
}

function SingleDie({
  value,
  rollSeq,
  defaultPos,
  targetPos,
  yaw,
  isRightDie,
  analogMeta,
}) {
  const meshRef = useRef(null);
  const lastRollSeqRef = useRef(0);

  const simRef = useRef({
    active: false,
    elapsed: 1.4,
    tEnd: 1.25,
    endQuat: createTargetQuat(value, isRightDie ? 0.2 : -0.15),
  });

  const analogRef = useRef({
    swirlTime: 0,
    orbitAngle: isRightDie ? Math.PI : 0,
    restPos: new THREE.Vector3(defaultPos[0], defaultPos[1], defaultPos[2]),
    restQuat: createTargetQuat(value || 1, isRightDie ? 0.2 : -0.15),
    cancelStartPos: new THREE.Vector3(),
    cancelStartQuat: new THREE.Quaternion(),
    cancelElapsed: 0,
    cancelSoundPlayed: false,
    wasPhase: 'idle',
  });

  const materials = useMemo(() => {
    const faceOrder = [1, 6, 2, 5, 3, 4];
    return faceOrder.map(
      (v) =>
        new THREE.MeshStandardMaterial({
          map: createPipFaceTexture(v),
          roughness: 0.28,
          metalness: 0.05,
        })
    );
  }, []);

  // Place resting dice once on mount
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const q = createTargetQuat(value || 1, isRightDie ? 0.2 : -0.15);
    mesh.position.set(defaultPos[0], defaultPos[1], defaultPos[2]);
    mesh.quaternion.copy(q);
    analogRef.current.restPos.copy(mesh.position);
    analogRef.current.restQuat.copy(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trigger throw physics ONLY when rollSeq advances to a real new roll (> 10)
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    if (!rollSeq || rollSeq <= 10) {
      const q = createTargetQuat(value || 1, isRightDie ? 0.2 : -0.15);
      mesh.position.set(defaultPos[0], defaultPos[1], defaultPos[2]);
      mesh.quaternion.copy(q);
      simRef.current.active = false;
      analogRef.current.wasPhase = 'idle';
      analogRef.current.restPos.copy(mesh.position);
      analogRef.current.restQuat.copy(q);
      return;
    }

    if (rollSeq === lastRollSeqRef.current) {
      return;
    }
    lastRollSeqRef.current = rollSeq;

    const endQuat = createTargetQuat(value || 1, yaw);
    const useAnalogLaunch = Boolean(analogMeta?.seq === rollSeq && analogMeta?.fromAnalog);

    // Throw from live swirling airborne pose (if user spun the analog stick) or visible side throw
    const startX = targetPos[0] - (isRightDie ? 1.95 : 2.15);
    const startZ = targetPos[2] + (isRightDie ? 1.45 : 1.3);

    const sim = buildBounceTrajectory({
      startX,
      startZ,
      targetPos,
      endQuat,
      isRightDie,
      rollSeq,
      fromAnalog: useAnalogLaunch,
      startPosVec: useAnalogLaunch ? mesh.position.clone() : null,
      startQuat: useAnalogLaunch ? mesh.quaternion.clone() : null,
      releaseCharge: analogMeta?.releaseCharge || 0,
    });

    simRef.current = sim;
    analogRef.current.wasPhase = 'idle';
    analogRef.current.restPos.set(targetPos[0], FLOOR_Y, targetPos[2]);
    analogRef.current.restQuat.copy(endQuat);
    applyTrajectoryPose(mesh, sim, 0);
  }, [rollSeq, value, defaultPos, targetPos, yaw, isRightDie, analogMeta]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const sim = simRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);

    if (sim.active) {
      sim.elapsed += dt;

      for (let i = 0; i < sim.bounces.length; i += 1) {
        const bounce = sim.bounces[i];
        if (!bounce.played && sim.elapsed >= bounce.t) {
          bounce.played = true;
          soundManager.playDiceBounce(bounce.intensity);
        }
      }

      if (sim.elapsed >= sim.tEnd) {
        sim.active = false;
        mesh.position.set(sim.targetX, FLOOR_Y, sim.targetZ);
        mesh.quaternion.copy(sim.endQuat);
        analogRef.current.restPos.copy(mesh.position);
        analogRef.current.restQuat.copy(sim.endQuat);
        return;
      }

      applyTrajectoryPose(mesh, sim, sim.elapsed);
      return;
    }

    const analog = analogRef.current;
    const phase = diceAnalogState.phase;

    if (phase === 'charging' || phase === 'launching') {
      if (analog.wasPhase === 'idle') {
        analog.restPos.copy(mesh.position);
        analog.restQuat.copy(mesh.quaternion);
        analog.orbitAngle = isRightDie ? Math.PI : 0;
        analog.swirlTime = 0;
      }

      // Safety fallback if server launch ACK times out
      if (
        phase === 'launching' &&
        !isRightDie &&
        performance.now() - diceAnalogState.launchAt > 1800
      ) {
        cancelAnalogRoll();
      }

      analog.wasPhase = phase;
      analog.swirlTime += dt;

      const { dx, dy, magnitude, angularVel, charge, isCanceling } = diceAnalogState;
      const orbitDir = Math.abs(angularVel) > 0.35 ? Math.sign(angularVel) : 1;
      const orbitSpeed = isCanceling
        ? 1.2
        : 2.6 + charge * 4.2 + Math.min(10, Math.abs(angularVel) * 0.5) + magnitude * 2.2;
      analog.orbitAngle += orbitDir * orbitSpeed * dt;

      const orbitRadius = 0.62 + 0.08 * Math.sin(analog.swirlTime * 4.5);
      const bobOffset = Math.sin(analog.swirlTime * 6 + (isRightDie ? 1.7 : 0)) * 0.1;
      const hoverY =
        (isRightDie ? 2.45 : 2.15) +
        charge * 0.35 +
        (phase === 'launching' ? 0.25 : 0) -
        (isCanceling ? 0.65 : 0) +
        bobOffset;

      const centerX = dx * 0.65;
      const centerZ = dy * 0.65;
      _targetHoverPos.set(
        centerX + Math.cos(analog.orbitAngle) * orbitRadius,
        Math.max(BOARD_SURFACE_Y + getCubeSupportY(mesh.quaternion) + 0.12, hoverY),
        centerZ + Math.sin(analog.orbitAngle) * orbitRadius
      );

      const posBlend = 1 - Math.exp(-dt * 11);
      mesh.position.lerp(_targetHoverPos, posBlend);

      const spinSpeed = isCanceling
        ? 2.0
        : 6.5 + magnitude * 8.5 + Math.min(18, Math.abs(angularVel) * 1.15) + charge * 5.5;
      if (isRightDie) {
        _tumbleAxis.set(-0.65 + dy * 0.45, 0.55 + angularVel * 0.04, 0.72 - dx * 0.45);
      } else {
        _tumbleAxis.set(0.72 - dy * 0.45, 0.58 - angularVel * 0.04, 0.62 + dx * 0.45);
      }
      if (_tumbleAxis.lengthSq() < 1e-4) {
        _tumbleAxis.set(1, 0.6, 0.4);
      }
      _tumbleAxis.normalize();

      _qSpinStep.setFromAxisAngle(_tumbleAxis, spinSpeed * dt);
      mesh.quaternion.premultiply(_qSpinStep).normalize();
      return;
    }

    if (phase === 'canceling') {
      if (analog.wasPhase !== 'canceling') {
        analog.cancelStartPos.copy(mesh.position);
        analog.cancelStartQuat.copy(mesh.quaternion);
        analog.cancelElapsed = 0;
        analog.cancelSoundPlayed = false;
      }
      analog.wasPhase = 'canceling';
      analog.cancelElapsed += dt;

      const duration = 0.34;
      const u = Math.min(1, analog.cancelElapsed / duration);
      const ease = 1 - Math.pow(1 - u, 3);

      mesh.quaternion.slerpQuaternions(analog.cancelStartQuat, analog.restQuat, ease);
      mesh.position.lerpVectors(analog.cancelStartPos, analog.restPos, ease);
      const minSafeY = BOARD_SURFACE_Y + getCubeSupportY(mesh.quaternion);
      if (mesh.position.y < minSafeY) {
        mesh.position.y = minSafeY;
      }

      if (u >= 1) {
        mesh.position.copy(analog.restPos);
        mesh.quaternion.copy(analog.restQuat);
        if (!isRightDie && !analog.cancelSoundPlayed) {
          analog.cancelSoundPlayed = true;
          soundManager.playDiceBounce(0.2);
          diceAnalogState.phase = 'idle';
        } else if (isRightDie) {
          diceAnalogState.phase = 'idle';
        }
        analog.wasPhase = 'idle';
      }
      return;
    }

    analog.wasPhase = 'idle';
  });

  return (
    <mesh ref={meshRef} material={materials} castShadow receiveShadow>
      <boxGeometry args={[DIE_SIZE, DIE_SIZE, DIE_SIZE]} />
    </mesh>
  );
}

export function Dice3D({ lastDiceRoll }) {
  const [d1, d2] = lastDiceRoll?.dice || [1, 6];
  const seq = lastDiceRoll?.seq || 0;

  // Snapshot analog launch metadata once per seq change BEFORE children useEffects & parent reset
  const rollLayout = useMemo(() => {
    if (!seq || seq <= 10) {
      return {
        p1: DEFAULT_POS_1,
        p2: DEFAULT_POS_2,
        yaw1: -0.15,
        yaw2: 0.2,
        analogMeta: { seq: 0, fromAnalog: false, releaseCharge: 0 },
      };
    }

    const fromAnalog =
      diceAnalogState.phase === 'launching' &&
      performance.now() - diceAnalogState.launchAt < 2500;
    const releaseDx = fromAnalog ? diceAnalogState.releaseDx : 0;
    const releaseDy = fromAnalog ? diceAnalogState.releaseDy : 0;
    const releaseCharge = fromAnalog ? diceAnalogState.releaseCharge : 0;

    const seed1 = Math.sin(seq * 12.9898) * 43758.5453;
    const seed2 = Math.sin(seq * 78.233) * 43758.5453;
    const r1 = seed1 - Math.floor(seed1);
    const r2 = seed2 - Math.floor(seed2);

    const biasX = clamp(releaseDx * 0.55, -0.85, 0.85);
    const biasZ = clamp(releaseDy * 0.55, -0.85, 0.85);
    const cx = fromAnalog ? clamp((r1 - 0.5) * 0.9 + biasX, -1.0, 1.0) : (r1 - 0.5) * 1.3;
    const cz = fromAnalog ? clamp((r2 - 0.5) * 0.8 + biasZ, -0.9, 0.9) : (r2 - 0.5) * 1.1;
    const angle = r1 * Math.PI * 2;
    const sep = 0.58;

    return {
      p1: [cx - Math.cos(angle) * sep, FLOOR_Y, cz - Math.sin(angle) * sep],
      p2: [cx + Math.cos(angle) * sep, FLOOR_Y, cz + Math.sin(angle) * sep],
      yaw1: r1 * Math.PI * 2,
      yaw2: r2 * Math.PI * 2,
      analogMeta: { seq, fromAnalog, releaseCharge },
    };
  }, [seq]);

  // Clear analog launch flags after both SingleDie children have captured their launch poses
  useEffect(() => {
    if (seq > 10 && rollLayout.analogMeta?.fromAnalog && diceAnalogState.phase === 'launching') {
      resetDiceAnalogState();
    }
  }, [seq, rollLayout]);

  return (
    <group>
      <SingleDie
        value={d1}
        rollSeq={seq}
        defaultPos={DEFAULT_POS_1}
        targetPos={rollLayout.p1}
        yaw={rollLayout.yaw1}
        isRightDie={false}
        analogMeta={rollLayout.analogMeta}
      />
      <SingleDie
        value={d2}
        rollSeq={seq}
        defaultPos={DEFAULT_POS_2}
        targetPos={rollLayout.p2}
        yaw={rollLayout.yaw2}
        isRightDie
        analogMeta={rollLayout.analogMeta}
      />
    </group>
  );
}
