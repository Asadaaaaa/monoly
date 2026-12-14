import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createDeckCardTexture } from './boardTextureGenerator.js';

export function CardDraw3D({ cardDrawTrigger }) {
  const groupRef = useRef(null);
  const chestTex = useMemo(() => createDeckCardTexture('communityChest'), []);
  const chanceTex = useMemo(() => createDeckCardTexture('chance'), []);

  useEffect(() => {
    return () => {
      chestTex.dispose();
      chanceTex.dispose();
    };
  }, [chestTex, chanceTex]);

  const animRef = useRef({
    active: false,
    elapsed: 0,
    duration: 0.9,
    startPos: new THREE.Vector3(0, 0.16, 0),
    endPos: new THREE.Vector3(0, 3.6, 2.2),
  });
  const lastSeqRef = useRef(0);

  const isChance = cardDrawTrigger?.deck === 'chance';
  const deckTex = isChance ? chanceTex : chestTex;

  useEffect(() => {
    const g = groupRef.current;
    if (!cardDrawTrigger?.seq || cardDrawTrigger.seq === lastSeqRef.current) return;
    lastSeqRef.current = cardDrawTrigger.seq;

    const startPos = isChance
      ? new THREE.Vector3(1.65, 0.17, 1.65)
      : new THREE.Vector3(-1.65, 0.17, -1.65);

    animRef.current = {
      active: true,
      elapsed: 0,
      duration: 0.9,
      startPos,
      endPos: new THREE.Vector3(0, 3.6, 2.1),
    };

    if (g) {
      g.visible = true;
      g.position.copy(startPos);
      g.rotation.set(0, Math.PI / 4, 0);
      g.scale.setScalar(1);
    }
  }, [cardDrawTrigger, isChance]);

  useFrame((_, delta) => {
    const g = groupRef.current;
    const anim = animRef.current;
    if (!g || !anim.active) return;

    anim.elapsed += Math.min(delta, 0.05);
    const t = Math.min(1, anim.elapsed / anim.duration);
    const ease = 1 - Math.pow(1 - t, 3);

    g.position.lerpVectors(anim.startPos, anim.endPos, ease);
    g.position.y += Math.sin(t * Math.PI) * 1.1;

    // Spin & flip open toward the camera
    g.rotation.y = THREE.MathUtils.lerp(Math.PI / 4, 0, ease);
    g.rotation.x = THREE.MathUtils.lerp(0, -Math.PI * 1.18, ease);
    g.scale.setScalar(THREE.MathUtils.lerp(1, 2.15, ease));

    if (t >= 1) {
      anim.active = false;
      g.visible = false;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {/* Card back (illustrated deck face) */}
      <mesh position={[0, 0.012, 0]} castShadow>
        <boxGeometry args={[1.45, 0.018, 0.92]} />
        <meshStandardMaterial map={deckTex} roughness={0.4} metalness={0.08} />
      </mesh>
      {/* Card front (cream parchment face revealed after flip) */}
      <mesh position={[0, -0.008, 0]}>
        <boxGeometry args={[1.42, 0.018, 0.89]} />
        <meshStandardMaterial color="#FFFBF0" roughness={0.5} />
      </mesh>
    </group>
  );
}
