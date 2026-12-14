import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTileWorldRect } from '@monopoly/shared';

function createPitchedBuildingGeometry(width, wallHeight, roofPeak, depth) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, wallHeight);
  shape.lineTo(0, wallHeight + roofPeak);
  shape.lineTo(-hw, wallHeight);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

const _dummy = new THREE.Object3D();
const PUFF_GEOMETRY = new THREE.SphereGeometry(0.11, 10, 10);
const PUFF_SEEDS = Array.from({ length: 10 }, (_, idx) => {
  const angle = (idx / 10) * Math.PI * 2 + (idx % 2) * 0.25;
  const dist = 0.14 + (idx % 3) * 0.08;
  return {
    dx: Math.cos(angle) * dist,
    dz: Math.sin(angle) * dist,
    dy: 0.28 + (idx % 4) * 0.09,
    baseScale: 0.65 + (idx % 3) * 0.25,
    delay: (idx % 3) * 0.05,
  };
});

function SmokeBurst({ burst }) {
  const groupRef = useRef(null);
  const puffRefs = useRef([]);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: burst.isBuild ? '#F8FAFC' : '#CBD5E1',
        emissive: burst.isBuild ? '#FFFFFF' : '#94A3B8',
        emissiveIntensity: 0.22,
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    [burst.isBuild]
  );

  useEffect(() => {
    return () => material.dispose();
  }, [material]);

  useFrame(() => {
    const elapsedSec = (performance.now() - burst.startedAt) / 1000;
    const overall = Math.min(1, elapsedSec / 0.95);
    material.opacity = Math.max(0, 0.82 * (1 - overall * overall));

    puffRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const seed = PUFF_SEEDS[idx];
      const t = Math.min(1, Math.max(0, (elapsedSec - seed.delay) / 0.85));
      const easeOut = 1 - Math.pow(1 - t, 2);
      mesh.position.set(
        seed.dx * easeOut,
        0.08 + seed.dy * t,
        seed.dz * easeOut
      );
      const scale = seed.baseScale * (0.55 + easeOut * 1.15);
      mesh.scale.setScalar(scale);
    });
  });

  return (
    <group ref={groupRef} position={[burst.x, burst.y, burst.z]}>
      {PUFF_SEEDS.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            puffRefs.current[idx] = el;
          }}
          geometry={PUFF_GEOMETRY}
          material={material}
        />
      ))}
    </group>
  );
}

export function Buildings({ gameState }) {
  const houseMeshRef = useRef(null);
  const hotelMeshRef = useRef(null);
  const instancesRef = useRef({ houses: [], hotels: [] });
  const prevCountsRef = useRef({});
  const popAnimRef = useRef(new Map());
  const dirtyRef = useRef(true);
  const burstSeqRef = useRef(0);
  const smokeTimersRef = useRef(new Set());
  const [smokeBursts, setSmokeBursts] = useState([]);

  useEffect(() => {
    const timers = smokeTimersRef.current;
    return () => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const houseGeom = useMemo(() => createPitchedBuildingGeometry(0.16, 0.11, 0.07, 0.16), []);
  const hotelGeom = useMemo(() => createPitchedBuildingGeometry(0.32, 0.16, 0.1, 0.2), []);

  // Classic matte Green Houses and Red Hotels
  const houseMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.45, metalness: 0.08 }),
    []
  );
  const hotelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.4, metalness: 0.12 }),
    []
  );
  const houseArgs = useMemo(() => [houseGeom, houseMat, 32], [houseGeom, houseMat]);
  const hotelArgs = useMemo(() => [hotelGeom, hotelMat, 12], [hotelGeom, hotelMat]);

  useEffect(() => {
    const properties = gameState?.properties || {};
    const prevCounts = prevCountsRef.current;
    const now = performance.now();

    const houses = [];
    const hotels = [];
    const newBursts = [];

    for (const [idStr, prop] of Object.entries(properties)) {
      const tileId = Number(idStr);
      const rect = getTileWorldRect(tileId);
      const prev = prevCounts[tileId];
      const curHouses = prop.houses || 0;
      const curHasHotel = Boolean(prop.hasHotel);

      // Detect building addition or removal to emit a 3D smoke puff
      if (prev && (prev.houses !== curHouses || prev.hasHotel !== curHasHotel)) {
        const localCenter = new THREE.Vector3(0, 0.06, -rect.depth * 0.37);
        localCenter.applyAxisAngle(new THREE.Vector3(0, 1, 0), rect.rotY);
        const prevUnits = prev.hasHotel ? 5 : prev.houses || 0;
        const curUnits = curHasHotel ? 5 : curHouses;
        newBursts.push({
          id: ++burstSeqRef.current,
          x: rect.x + localCenter.x,
          y: 0.06,
          z: rect.z + localCenter.z,
          startedAt: now,
          isBuild: curUnits >= prevUnits,
        });
      }

      if (curHasHotel && hotels.length < 12) {
        const localPos = new THREE.Vector3(0, 0.02, -rect.depth * 0.37);
        localPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), rect.rotY);
        if (prev && !prev.hasHotel) {
          popAnimRef.current.set(`hotel_${tileId}`, now);
        }
        hotels.push({
          key: `hotel_${tileId}`,
          x: rect.x + localPos.x,
          y: 0.02,
          z: rect.z + localPos.z,
          rotY: rect.rotY,
        });
      } else if (curHouses > 0) {
        const count = Math.min(4, curHouses);
        const spacing = 0.2;
        const startX = -((count - 1) * spacing) / 2;
        for (let i = 0; i < count && houses.length < 32; i += 1) {
          const localPos = new THREE.Vector3(startX + i * spacing, 0.02, -rect.depth * 0.37);
          localPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), rect.rotY);
          if (prev && count > (prev.houses || 0) && i === count - 1) {
            popAnimRef.current.set(`house_${tileId}_${i}`, now);
          }
          houses.push({
            key: `house_${tileId}_${i}`,
            x: rect.x + localPos.x,
            y: 0.02,
            z: rect.z + localPos.z,
            rotY: rect.rotY,
          });
        }
      }

      prevCounts[tileId] = { houses: curHouses, hasHotel: curHasHotel };
    }

    instancesRef.current = { houses, hotels };
    dirtyRef.current = true;

    if (newBursts.length > 0) {
      setSmokeBursts((prevList) => [...prevList, ...newBursts]);
      const addedIds = new Set(newBursts.map((b) => b.id));
      const timer = setTimeout(() => {
        smokeTimersRef.current.delete(timer);
        setSmokeBursts((prevList) => prevList.filter((b) => !addedIds.has(b.id)));
      }, 1050);
      smokeTimersRef.current.add(timer);
    }
  }, [gameState?.properties]);

  useFrame(() => {
    const houseMesh = houseMeshRef.current;
    const hotelMesh = hotelMeshRef.current;
    if (!houseMesh || !hotelMesh) return;
    if (!dirtyRef.current && popAnimRef.current.size === 0) return;

    const now = performance.now();
    const { houses, hotels } = instancesRef.current;

    houses.forEach((item, idx) => {
      const start = popAnimRef.current.get(item.key);
      let s = 1;
      if (start != null) {
        const p = Math.min(1, (now - start) / 550);
        if (p >= 1) {
          popAnimRef.current.delete(item.key);
        } else {
          // Overshoot pop-in curve
          s = p < 0.7 ? (p / 0.7) * 1.28 : 1.28 - ((p - 0.7) / 0.3) * 0.28;
        }
      }
      _dummy.position.set(item.x, item.y, item.z);
      _dummy.rotation.set(0, item.rotY, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      houseMesh.setMatrixAt(idx, _dummy.matrix);
    });
    houseMesh.count = houses.length;
    houseMesh.instanceMatrix.needsUpdate = true;

    hotels.forEach((item, idx) => {
      const start = popAnimRef.current.get(item.key);
      let s = 1;
      if (start != null) {
        const p = Math.min(1, (now - start) / 600);
        if (p >= 1) {
          popAnimRef.current.delete(item.key);
        } else {
          s = p < 0.7 ? (p / 0.7) * 1.32 : 1.32 - ((p - 0.7) / 0.3) * 0.32;
        }
      }
      _dummy.position.set(item.x, item.y, item.z);
      _dummy.rotation.set(0, item.rotY, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      hotelMesh.setMatrixAt(idx, _dummy.matrix);
    });
    hotelMesh.count = hotels.length;
    hotelMesh.instanceMatrix.needsUpdate = true;
    if (popAnimRef.current.size === 0) {
      dirtyRef.current = false;
    }
  });

  return (
    <group>
      <instancedMesh
        ref={houseMeshRef}
        args={houseArgs}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={hotelMeshRef}
        args={hotelArgs}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      {smokeBursts.map((burst) => (
        <SmokeBurst key={burst.id} burst={burst} />
      ))}
    </group>
  );
}
