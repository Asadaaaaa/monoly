import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTileWorldRect } from '@monopoly/shared';
import { getTargetCoords } from './PlayerToken.jsx';
import { soundManager } from '../../utils/soundManager.js';

const MAX_BILLS = 220;
const MAX_RINGS = 8;
const BILL_WIDTH = 0.68;
const BILL_HEIGHT = 0.34;

const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _axisX = new THREE.Vector3();
const _axisY = new THREE.Vector3();
const _axisZ = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _baseQuat = new THREE.Quaternion();
const _flutterQuat = new THREE.Quaternion();
const _flutterEuler = new THREE.Euler();
const _scaleVec = new THREE.Vector3();
const _instMat = new THREE.Matrix4();
const _startSnap = new THREE.Vector3();
const _endSnap = new THREE.Vector3();

function createDollarBillTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Soft parchment-mint base paper gradient
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 24, w * 0.5, h * 0.5, w * 0.62);
  bg.addColorStop(0, '#E2F2D5');
  bg.addColorStop(0.65, '#CEE8BC');
  bg.addColorStop(1, '#B9DCA6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal security-line hatching across the body
  ctx.strokeStyle = 'rgba(22, 101, 52, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 26; y < h - 24; y += 6) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(w - 22, y);
    ctx.stroke();
  }

  // Outer deep emerald ornate border
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Inner ornamental border
  ctx.strokeStyle = '#1F7A44';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, w - 44, h - 44);

  // Repeating scallop / notch accents along top & bottom inner rails
  ctx.fillStyle = '#14532D';
  for (let x = 36; x <= w - 36; x += 18) {
    ctx.beginPath();
    ctx.arc(x, 22, 2.2, 0, Math.PI * 2);
    ctx.arc(x, h - 22, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let y = 36; y <= h - 36; y += 18) {
    ctx.beginPath();
    ctx.arc(22, y, 2.2, 0, Math.PI * 2);
    ctx.arc(w - 22, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flanking treasury seals & subtle serial-number accents
  ctx.strokeStyle = 'rgba(21, 128, 61, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(122, h * 0.5 + 8, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - 122, h * 0.5 + 8, 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(20, 83, 45, 0.65)';
  ctx.font = '700 13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M 8842107 A', 122, 54);
  ctx.fillText('M 8842107 A', w - 122, h - 52);

  // Central guilloché oval medallion
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = '#166534';
  ctx.beginPath();
  ctx.ellipse(0, 0, 74, 88, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#DDF2CE';
  ctx.beginPath();
  ctx.ellipse(0, 0, 62, 76, 0, 0, Math.PI * 2);
  ctx.fill();

  // Decorative radial guilloché ticks inside the medallion ring
  ctx.strokeStyle = '#DDF2CE';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 63, Math.sin(a) * 77);
    ctx.lineTo(Math.cos(a) * 71, Math.sin(a) * 85);
    ctx.stroke();
  }

  ctx.strokeStyle = '#166534';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 70, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Bold central $ emblem with subtle gold highlight
  ctx.font = '900 84px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#14532D';
  ctx.strokeText('$', 0, 4);
  const symGrad = ctx.createLinearGradient(0, -34, 0, 34);
  symGrad.addColorStop(0, '#FACC15');
  symGrad.addColorStop(0.5, '#22C55E');
  symGrad.addColorStop(1, '#15803D');
  ctx.fillStyle = symGrad;
  ctx.fillText('$', 0, 4);
  ctx.restore();

  // Four ornate dark-green corner medallions with crisp $ marks
  const corners = [
    [48, 46],
    [w - 48, 46],
    [48, h - 46],
    [w - 48, h - 46],
  ];
  for (const [x, y] of corners) {
    ctx.fillStyle = '#14532D';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#DDF2CE';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(x, y, 18, 14, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', x, y + 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDeltaLabelTexture(amount, isGain) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  // Subtle drop shadow
  ctx.fillStyle = 'rgba(7, 19, 43, 0.5)';
  ctx.beginPath();
  ctx.roundRect(10, 14, w - 20, h - 22, 24);
  ctx.fill();

  const grad = ctx.createLinearGradient(0, 8, 0, h - 14);
  if (isGain) {
    grad.addColorStop(0, '#22C55E');
    grad.addColorStop(1, '#15803D');
  } else {
    grad.addColorStop(0, '#EF4444');
    grad.addColorStop(1, '#B91C1C');
  }

  ctx.fillStyle = grad;
  ctx.strokeStyle = isGain ? '#BBF7D0' : '#FECACA';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(10, 8, w - 20, h - 22, 24);
  ctx.fill();
  ctx.stroke();

  const label = `${isGain ? '+' : '-'}$${Math.round(Number(amount) || 0).toLocaleString()}`;
  ctx.font = '900 36px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#07132B';
  ctx.strokeText(label, w * 0.5, h * 0.5 - 1);

  ctx.fillStyle = isGain ? '#FEF08A' : '#FFFFFF';
  ctx.fillText(label, w * 0.5, h * 0.5 - 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getBillCount(amount, batterySaver) {
  const amt = Math.max(1, Number(amount) || 0);
  const raw = Math.round(6 + Math.pow(amt, 0.56) * 1.48);
  return batterySaver
    ? Math.min(26, Math.max(5, raw))
    : Math.min(110, Math.max(8, raw));
}

function resolveEndpointPos(id, tileId, tokenPositionsRef, gameState, outVec) {
  if (tileId != null) {
    const rect = getTileWorldRect(tileId);
    outVec.set(rect.x, 0.25, rect.z);
    return outVec;
  }

  if (id === 'BANK' || id == null) {
    outVec.set(0, 0.16, 0);
    return outVec;
  }

  const uid = Number(id);
  const livePos = tokenPositionsRef?.current?.get(uid);
  if (livePos) {
    outVec.set(livePos.x, Math.max(0.03, livePos.y) + 0.42, livePos.z);
    return outVec;
  }

  const playersMap = gameState?.players || {};
  const player = playersMap[uid] || playersMap[String(uid)];
  if (player) {
    const activePlayers = Object.values(playersMap).filter((p) => !p.bankrupt);
    const key = `${player.position}_${player.inJail ? 'J' : 'V'}`;
    const peers = activePlayers.filter(
      (p) => `${p.position}_${p.inJail ? 'J' : 'V'}` === key
    );
    const slotIndex = Math.max(
      0,
      peers.findIndex((p) => Number(p.userId) === uid)
    );
    const totalInSlot = Math.max(1, peers.length);
    const coords = getTargetCoords(
      player.position,
      Boolean(player.inJail),
      slotIndex,
      totalInSlot
    );
    outVec.set(coords.x, 0.45, coords.z);
    return outVec;
  }

  outVec.set(0, 0.16, 0);
  return outVec;
}

export function MoneyTransfer3D({
  cashEvents = [],
  gameState,
  tokenPositionsRef,
  tokenCashPulseRef,
  cashAnimBusyRef,
  batterySaver = false,
}) {
  const meshRef = useRef(null);
  const ringsGroupRef = useRef(null);
  const labelsGroupRef = useRef(null);

  const seenIdsRef = useRef(new Set());
  const billsRef = useRef([]);
  const transfersRef = useRef([]);
  const ringSlotsRef = useRef([]);
  const labelsRef = useRef([]);
  const uniformsRef = useRef({ uTime: { value: 0 } });

  const dollarTex = useMemo(() => createDollarBillTexture(), []);

  const { geometry, bendAttr, material, ringGeo, ringMaterials } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(BILL_WIDTH, BILL_HEIGHT, 10, 4);
    const bendArray = new Float32Array(MAX_BILLS * 4);
    const attr = new THREE.InstancedBufferAttribute(bendArray, 4);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aBend', attr);

    const mat = new THREE.MeshStandardMaterial({
      map: dollarTex,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.04,
    });
    mat.customProgramCacheKey = () => 'dollar_bill_flutter_v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniformsRef.current.uTime;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
attribute vec4 aBend;
uniform float uTime;`
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
float b_nx = position.x / 0.34;
float b_ny = position.y / 0.17;
float b_ph = aBend.x + uTime * aBend.w;
float b_sinTwist = sin(b_ph * 1.15 + 1.2);
float b_cosCup = cos(b_ph * 0.65);
float b_sinCross = sin(b_ph * 0.9);
float b_dzdx = cos(b_nx * 2.6 - b_ph) * (2.6 / 0.34) * aBend.y
  + (2.0 * b_nx / 0.34) * aBend.z * b_cosCup
  + (b_ny / 0.34) * b_sinTwist * (aBend.y * 0.72);
float b_dzdy = (b_nx / 0.17) * b_sinTwist * (aBend.y * 0.72)
  + (2.0 * b_ny / 0.17) * aBend.y * 0.35 * b_sinCross;
objectNormal = normalize(vec3(-b_dzdx, -b_dzdy, 1.0));`
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float v_nx = position.x / 0.34;
float v_ny = position.y / 0.17;
float v_ph = aBend.x + uTime * aBend.w;
float v_wave = sin(v_nx * 2.6 - v_ph) * aBend.y;
float v_cup = (v_nx * v_nx - 0.35) * aBend.z * cos(v_ph * 0.65);
float v_twist = v_nx * v_ny * sin(v_ph * 1.15 + 1.2) * (aBend.y * 0.72);
float v_crossFlex = (v_ny * v_ny - 0.3) * aBend.y * 0.35 * sin(v_ph * 0.9);
transformed.z += v_wave + v_cup + v_twist + v_crossFlex;`
      );
    };

    const rGeo = new THREE.RingGeometry(0.24, 0.36, 28);
    const rMats = [];
    for (let i = 0; i < MAX_RINGS; i += 1) {
      rMats.push(
        new THREE.MeshBasicMaterial({
          color: '#4ADE80',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
    }

    return {
      geometry: geo,
      bendAttr: attr,
      material: mat,
      ringGeo: rGeo,
      ringMaterials: rMats,
    };
  }, [dollarTex]);

  useEffect(() => {
    const labelsGroup = labelsGroupRef.current;
    return () => {
      dollarTex.dispose();
      geometry.dispose();
      material.dispose();
      ringGeo.dispose();
      for (const m of ringMaterials) m.dispose();

      for (const item of labelsRef.current) {
        labelsGroup?.remove(item.sprite);
        item.texture.dispose();
        item.material.dispose();
      }
      labelsRef.current = [];
      billsRef.current = [];
      transfersRef.current = [];
      if (cashAnimBusyRef) {
        cashAnimBusyRef.current = false;
      }
    };
  }, [dollarTex, geometry, material, ringGeo, ringMaterials, cashAnimBusyRef]);

  function spawnRing(x, z, colorHex) {
    const slots = ringSlotsRef.current;
    let targetSlot = slots.find((s) => !s.active);
    if (!targetSlot && slots.length < MAX_RINGS) {
      const idx = slots.length;
      const mesh = new THREE.Mesh(ringGeo, ringMaterials[idx]);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      ringsGroupRef.current?.add(mesh);
      targetSlot = {
        active: false,
        age: 0,
        duration: 0.55,
        mesh,
        material: ringMaterials[idx],
      };
      slots.push(targetSlot);
    }
    if (!targetSlot) {
      targetSlot = slots[0];
    }
    if (!targetSlot) return;

    targetSlot.active = true;
    targetSlot.age = 0;
    targetSlot.duration = 0.55;
    targetSlot.material.color.set(colorHex);
    targetSlot.material.opacity = 0.75;
    targetSlot.mesh.position.set(x, 0.04, z);
    targetSlot.mesh.scale.setScalar(0.25);
    targetSlot.mesh.visible = true;
  }

  function spawnDeltaLabel(x, z, amount, isGain) {
    const group = labelsGroupRef.current;
    if (!group) return;
    const tex = createDeltaLabelTexture(amount, isGain);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 20;
    sprite.position.set(x, 1.15, z);
    sprite.scale.set(0.01, 0.01, 1);
    group.add(sprite);

    labelsRef.current.push({
      sprite,
      texture: tex,
      material: mat,
      baseX: x,
      baseZ: z,
      age: 0,
      duration: 1.85,
    });
  }

  useEffect(() => {
    if (!cashEvents || cashEvents.length === 0) return;

    for (const ev of cashEvents) {
      if (
        !ev ||
        !ev.id ||
        (ev.kind !== 'TRANSFER' && ev.kind !== 'BANK_PAY' && ev.kind !== 'BANK_GAIN')
      ) {
        continue;
      }
      if (seenIdsRef.current.has(ev.id)) continue;
      seenIdsRef.current.add(ev.id);

      if (seenIdsRef.current.size > 200) {
        for (const oldId of seenIdsRef.current) {
          seenIdsRef.current.delete(oldId);
          if (seenIdsRef.current.size <= 160) break;
        }
      }

      const amount = Math.max(1, Number(ev.amount) || 0);
      const speedScale = Math.min(1, Math.max(0.35, Number(ev.durationScale) || 1));
      const intensity = Math.min(1, Math.max(0.25, Math.log10(Math.max(10, amount)) / 3.2));
      const count = getBillCount(amount, batterySaver);

      resolveEndpointPos(ev.fromId, ev.fromTileId, tokenPositionsRef, gameState, _startSnap);
      resolveEndpointPos(ev.toId, ev.toTileId, tokenPositionsRef, gameState, _endSnap);

      // Immediate source reactions (pulse + floating -$ label or bank/property burst ring)
      if (ev.fromTileId != null) {
        spawnRing(_startSnap.x, _startSnap.z, '#FACC15');
      } else if (ev.fromId !== 'BANK' && ev.fromId != null) {
        const fromUid = Number(ev.fromId);
        tokenCashPulseRef?.current?.set(fromUid, {
          kind: 'OUT',
          startedAt: performance.now(),
          intensity,
        });
        spawnDeltaLabel(_startSnap.x, _startSnap.z, amount, false);
      } else {
        spawnRing(_startSnap.x, _startSnap.z, '#FACC15');
      }

      // Compute horizontal basis between endpoints with safe fallback for same-tile players
      const dx = _endSnap.x - _startSnap.x;
      const dz = _endSnap.z - _startSnap.z;
      const horizDist = Math.hypot(dx, dz);
      if (horizDist >= 0.05) {
        _dir.set(dx / horizDist, 0, dz / horizDist);
      } else {
        const angle = Math.random() * Math.PI * 2;
        _dir.set(Math.cos(angle), 0, Math.sin(angle));
      }
      _perp.set(-_dir.z, 0, _dir.x);

      // Flowing staggered stream with wide spatial fan-out so bills don't clump
      const emitSpan = Math.min(0.95, 0.42 + count * 0.008) * speedScale;
      const initialLeadCount = Math.min(4, Math.max(1, Math.round(count * 0.12)));

      for (let i = 0; i < count; i += 1) {
        if (billsRef.current.length >= MAX_BILLS) {
          billsRef.current.shift();
        }

        const delay =
          i < initialLeadCount
            ? Math.random() * 0.08 * speedScale
            : ((i - initialLeadCount) / Math.max(1, count - initialLeadCount)) * emitSpan +
              Math.random() * 0.14 * speedScale;
        const duration = (1.55 + Math.random() * 0.55) * speedScale;

        const fountainH =
          2.6 + Math.min(1.6, Math.log10(Math.max(10, amount)) * 0.45) + Math.random() * 2.1;
        const spreadAngle = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.9;
        const spreadRadius = 0.75 + Math.random() * 2.0;
        const p1 = new THREE.Vector3(
          _startSnap.x + Math.cos(spreadAngle) * spreadRadius + _dir.x * 0.3,
          _startSnap.y + fountainH,
          _startSnap.z + Math.sin(spreadAngle) * spreadRadius + _dir.z * 0.3
        );

        const sideSign = i % 2 === 0 ? 1 : -1;
        const lateral = sideSign * (0.45 + Math.random() * 1.55) + (Math.random() - 0.5) * 1.2;
        const sameTileSideOffset =
          horizDist < 0.8 ? sideSign * (1.25 + Math.random() * 0.9) : 0;
        const p2 = new THREE.Vector3(
          _startSnap.x + dx * 0.62 + _perp.x * (lateral + sameTileSideOffset),
          Math.max(_startSnap.y, _endSnap.y) + 2.1 + Math.random() * 2.1,
          _startSnap.z + dz * 0.62 + _perp.z * (lateral + sameTileSideOffset)
        );

        billsRef.current.push({
          delay,
          age: -delay,
          duration,
          p0: _startSnap.clone(),
          p1,
          p2,
          p3: _endSnap.clone(),
          flutterFreq: 4.8 + Math.random() * 4.2,
          flutterPhase: Math.random() * Math.PI * 2,
          driftAmp: 0.26 + Math.random() * 0.24,
          baseBend: 0.052 + Math.random() * 0.04,
          baseCurl: 0.036 + Math.random() * 0.038,
          shaderSpeed: 6.5 + Math.random() * 5.0,
          rollBias: (Math.random() - 0.5) * 0.9,
          pitchRate: (Math.random() - 0.5) * 1.8,
          yawRate: (Math.random() - 0.5) * 2.1,
          halfFlip: Math.random() < 0.35 ? (Math.random() < 0.5 ? 1 : -1) * Math.PI : 0,
        });
      }

      transfersRef.current.push({
        age: 0,
        landDelay: 1.25 * speedScale,
        landed: false,
        amount,
        intensity,
        toId: ev.toId,
        toTileId: ev.toTileId ?? null,
        endX: _endSnap.x,
        endZ: _endSnap.z,
      });
    }

    if (cashAnimBusyRef) {
      cashAnimBusyRef.current = true;
    }
  }, [cashEvents, gameState, tokenPositionsRef, tokenCashPulseRef, cashAnimBusyRef, batterySaver]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    uniformsRef.current.uTime.value = state.clock.elapsedTime;

    // 1. Update transfer landing triggers
    const transfers = transfersRef.current;
    for (let i = transfers.length - 1; i >= 0; i -= 1) {
      const tr = transfers[i];
      tr.age += dt;
      if (!tr.landed && tr.age >= tr.landDelay) {
        tr.landed = true;
        if (tr.toTileId != null) {
          spawnRing(tr.endX, tr.endZ, '#FACC15');
        } else if (tr.toId !== 'BANK' && tr.toId != null) {
          const toUid = Number(tr.toId);
          tokenCashPulseRef?.current?.set(toUid, {
            kind: 'IN',
            startedAt: performance.now(),
            intensity: tr.intensity,
          });
          spawnRing(tr.endX, tr.endZ, '#4ADE80');
          spawnDeltaLabel(tr.endX, tr.endZ, tr.amount, true);
        } else {
          spawnRing(tr.endX, tr.endZ, '#FACC15');
        }
        soundManager.playCashLandFlutter(tr.amount);
        transfers.splice(i, 1);
      }
    }

    // 2. Update ground burst rings
    let activeRings = 0;
    const rings = ringSlotsRef.current;
    for (let i = 0; i < rings.length; i += 1) {
      const r = rings[i];
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        r.material.opacity = 0;
      } else {
        activeRings += 1;
        const ease = 1 - Math.pow(1 - t, 2);
        const s = 0.25 + ease * 1.1;
        r.mesh.scale.setScalar(s);
        r.material.opacity = 0.75 * (1 - t);
      }
    }

    // 3. Update floating 3D delta labels
    const labels = labelsRef.current;
    const labelsGroup = labelsGroupRef.current;
    for (let i = labels.length - 1; i >= 0; i -= 1) {
      const item = labels[i];
      item.age += dt;
      if (item.age >= item.duration) {
        labelsGroup?.remove(item.sprite);
        item.texture.dispose();
        item.material.dispose();
        labels.splice(i, 1);
        continue;
      }

      const age = item.age;
      let popScale = 1;
      if (age < 0.18) {
        const p = age / 0.18;
        popScale = p < 0.7 ? (p / 0.7) * 1.18 : 1.18 - ((p - 0.7) / 0.3) * 0.18;
      }

      const moveT = Math.min(1, age / item.duration);
      const liftEase = 1 - Math.pow(1 - moveT, 2);
      item.sprite.position.set(item.baseX, 1.15 + liftEase * 1.3, item.baseZ);
      item.sprite.scale.set(1.65 * popScale, 0.62 * popScale, 1);

      if (age > 1.25) {
        item.material.opacity = Math.max(0, 1 - (age - 1.25) / 0.6);
      } else {
        item.material.opacity = 1;
      }
    }

    // 4. Update instanced green dollar bills
    const mesh = meshRef.current;
    const bills = billsRef.current;
    let activeBillCount = 0;
    let pendingBills = 0;

    if (mesh) {
      const bendArray = bendAttr.array;

      for (let i = bills.length - 1; i >= 0; i -= 1) {
        const b = bills[i];
        b.age += dt;

        if (b.age < 0) {
          pendingBills += 1;
          continue;
        }
        if (b.age >= b.duration) {
          bills.splice(i, 1);
          continue;
        }

        const t = b.age / b.duration;
        // Fast explosive burst up, floaty airy middle, crisp dive-in
        const u = t < 0.5 ? 0.5 * Math.pow(t * 2, 0.76) : 1 - 0.5 * Math.pow((1 - t) * 2, 1.32);
        const inv = 1 - u;

        // Cubic Bézier position P(u)
        const w0 = inv * inv * inv;
        const w1 = 3 * inv * inv * u;
        const w2 = 3 * inv * u * u;
        const w3 = u * u * u;

        _pos.set(
          w0 * b.p0.x + w1 * b.p1.x + w2 * b.p2.x + w3 * b.p3.x,
          w0 * b.p0.y + w1 * b.p1.y + w2 * b.p2.y + w3 * b.p3.y,
          w0 * b.p0.z + w1 * b.p1.z + w2 * b.p2.z + w3 * b.p3.z
        );

        // Cubic Bézier tangent T(u)
        const d0 = 3 * inv * inv;
        const d1 = 6 * inv * u;
        const d2 = 3 * u * u;
        _tan.set(
          d0 * (b.p1.x - b.p0.x) + d1 * (b.p2.x - b.p1.x) + d2 * (b.p3.x - b.p2.x),
          d0 * (b.p1.y - b.p0.y) + d1 * (b.p2.y - b.p1.y) + d2 * (b.p3.y - b.p2.y),
          d0 * (b.p1.z - b.p0.z) + d1 * (b.p2.z - b.p1.z) + d2 * (b.p3.z - b.p2.z)
        );
        if (_tan.lengthSq() < 0.0001) {
          _tan.set(0, 1, 0);
        } else {
          _tan.normalize();
        }

        // Leaf-like lateral & vertical drift enveloped by sin(t * PI)
        const airEnv = Math.sin(t * Math.PI);
        const ph = b.flutterPhase + b.age * b.flutterFreq;
        _perp.crossVectors(_tan, _up);
        if (_perp.lengthSq() < 0.0001) {
          _perp.set(1, 0, 0);
        } else {
          _perp.normalize();
        }

        const sway = Math.sin(ph) * b.driftAmp * airEnv;
        const bob = Math.cos(ph * 0.72) * (b.driftAmp * 0.52) * airEnv;
        _pos.x += _perp.x * sway;
        _pos.z += _perp.z * sway;
        _pos.y += bob;

        // Tangent-aligned basis (plane lies in X-Y with normal Z -> align X along travel direction)
        _axisX.copy(_tan);
        _axisZ.crossVectors(_axisX, _perp);
        if (_axisZ.lengthSq() < 0.0001) {
          _axisZ.set(0, 1, 0);
        } else {
          _axisZ.normalize();
        }
        _axisY.crossVectors(_axisZ, _axisX).normalize();
        _rotMat.makeBasis(_axisX, _axisY, _axisZ);
        _baseQuat.setFromRotationMatrix(_rotMat);

        // Organic paper pitch/roll/yaw wobble + occasional graceful half-flip
        const pitchWobble = Math.sin(ph * 0.85) * 0.48 * airEnv + b.pitchRate * b.age * 0.28;
        const rollWobble = Math.cos(ph * 1.1) * 0.55 * airEnv + b.rollBias + b.halfFlip * u;
        const yawWobble = Math.sin(ph * 0.6) * 0.35 * airEnv + b.yawRate * b.age * 0.24;
        _flutterEuler.set(rollWobble, yawWobble, pitchWobble, 'XYZ');
        _flutterQuat.setFromEuler(_flutterEuler);
        _baseQuat.multiply(_flutterQuat);

        // Scale envelope: quick pop-in, buoyant apex swell, crisp absorb shrink
        let scale = 1.0 + 0.14 * airEnv;
        if (t < 0.08) {
          scale *= t / 0.08;
        } else if (t > 0.9) {
          scale *= Math.max(0.05, (1 - t) / 0.1);
        }
        _scaleVec.setScalar(scale);

        _instMat.compose(_pos, _baseQuat, _scaleVec);
        mesh.setMatrixAt(activeBillCount, _instMat);

        const limpFactor = 0.35 + 0.85 * airEnv;
        const idx4 = activeBillCount * 4;
        bendArray[idx4] = b.flutterPhase;
        bendArray[idx4 + 1] = b.baseBend * limpFactor;
        bendArray[idx4 + 2] = b.baseCurl * limpFactor;
        bendArray[idx4 + 3] = b.shaderSpeed;

        activeBillCount += 1;
        if (activeBillCount >= MAX_BILLS) break;
      }

      mesh.count = activeBillCount;
      mesh.visible = activeBillCount > 0;
      if (activeBillCount > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        bendAttr.needsUpdate = true;
      }
    }

    if (cashAnimBusyRef) {
      cashAnimBusyRef.current =
        activeBillCount > 0 || pendingBills > 0 || activeRings > 0 || labels.length > 0 || transfers.length > 0;
    }
  });

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[geometry, material, MAX_BILLS]}
        visible={false}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
      />
      <group ref={ringsGroupRef} />
      <group ref={labelsGroupRef} />
    </group>
  );
}
