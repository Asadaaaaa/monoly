import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { getTileWorldRect } from '@monopoly/shared';
import { diceAnalogState } from '../../utils/diceAnalogState.js';

const GAME_POS = new THREE.Vector3(0, 21.5, 18.5);
const ZOOM_OUT_POS = new THREE.Vector3(0, 24.5, 21.2);
const SHOWCASE_POS = new THREE.Vector3(0, 12.2, 12.4);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
const MANUAL_RETURN_DELAY_MS = 3500;

export function CameraRig({
  cameraSignal,
  cameraFocus,
  inspectedTileId = null,
  auctionFocusTileId = null,
  animPhase = 'IDLE',
  activeTokenPosRef,
  onCameraResetComplete,
  showcase = false,
  autoRotate = false,
}) {
  const controlsRef = useRef(null);
  const { camera } = useThree();

  const desiredTarget = useRef(new THREE.Vector3(0, 0, 0));
  const desiredCamPos = useRef(new THREE.Vector3(0, 12.2, 10.2));
  const desiredAzimuthDelta = useRef(0);
  const desiredReset = useRef(false);
  const lastSeq = useRef(0);
  const userInteractingRef = useRef(false);
  const manualOrbitEndAtRef = useRef(0);
  const resetNotifiedRef = useRef(false);

  useEffect(() => {
    if (animPhase === 'CAMERA_RESET') {
      resetNotifiedRef.current = false;
    }
  }, [animPhase]);

  useEffect(() => {
    if (!cameraSignal || cameraSignal.seq === lastSeq.current) return;
    lastSeq.current = cameraSignal.seq;

    if (cameraSignal.type === 'rotateLeft') {
      desiredAzimuthDelta.current += Math.PI / 2;
    } else if (cameraSignal.type === 'rotateRight') {
      desiredAzimuthDelta.current -= Math.PI / 2;
    } else if (cameraSignal.type === 'reset') {
      desiredReset.current = true;
      desiredAzimuthDelta.current = 0;
      desiredTarget.current.set(0, 0, 0);
    }
  }, [cameraSignal]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const dt = Math.min(delta, 0.1);
    const resetPos = showcase ? SHOWCASE_POS : GAME_POS;

    if (desiredReset.current) {
      camera.position.lerp(resetPos, dt * 6);
      controls.target.lerp(DEFAULT_TARGET, dt * 6);
      if (camera.position.distanceTo(resetPos) < 0.08) {
        camera.position.copy(resetPos);
        controls.target.copy(DEFAULT_TARGET);
        desiredReset.current = false;
      }
      controls.update();
      return;
    }

    if (Math.abs(desiredAzimuthDelta.current) > 0.002) {
      const step = desiredAzimuthDelta.current * Math.min(1, dt * 8);
      desiredAzimuthDelta.current -= step;
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), step);
      camera.position.copy(controls.target).add(offset);
    }

    if (!showcase) {
      const now = Date.now();
      const liveToken = activeTokenPosRef?.current;
      const isTokenTrackingPhase =
        animPhase === 'CAMERA_TO_TOKEN' ||
        animPhase === 'TOKEN_WALKING' ||
        animPhase === 'POST_WALK_PAUSE';

      const focusTileId = inspectedTileId != null ? inspectedTileId : auctionFocusTileId;
      const shouldFocusTile =
        focusTileId != null &&
        animPhase === 'IDLE' &&
        (inspectedTileId != null || !userInteractingRef.current);

      if (shouldFocusTile) {
        const rect = getTileWorldRect(focusTileId);
        let ox = 0;
        let oz = 1;
        if (
          focusTileId === 0 ||
          focusTileId === 10 ||
          focusTileId === 20 ||
          focusTileId === 30
        ) {
          const len = Math.hypot(rect.x, rect.z) || 1;
          ox = rect.x / len;
          oz = rect.z / len;
        } else if (rect.side === 0) {
          ox = 0;
          oz = 1;
        } else if (rect.side === 1) {
          ox = -1;
          oz = 0;
        } else if (rect.side === 2) {
          ox = 0;
          oz = -1;
        } else {
          ox = 1;
          oz = 0;
        }
        if (inspectedTileId != null) {
          desiredTarget.current.set(rect.x, 0.2, rect.z);
          desiredCamPos.current.set(rect.x + ox * 4.2, 4.6, rect.z + oz * 4.2);
          controls.target.lerp(desiredTarget.current, dt * 6.0);
          camera.position.lerp(desiredCamPos.current, dt * 5.0);
        } else {
          desiredTarget.current.set(rect.x + ox * 0.65, 0.15, rect.z + oz * 0.65);
          desiredCamPos.current.set(rect.x + ox * 5.0, 5.2, rect.z + oz * 5.0);
          controls.target.lerp(desiredTarget.current, dt * 5.0);
          camera.position.lerp(desiredCamPos.current, dt * 4.2);
        }
      } else if (!userInteractingRef.current) {
        if (cameraFocus && now < cameraFocus.until) {
          if (cameraFocus.mode === 'DICE') {
            desiredTarget.current.set(0, 0.25, 0);
            desiredCamPos.current.set(0, 11.8, 9.8);
            controls.target.lerp(desiredTarget.current, dt * 4.5);
            camera.position.lerp(desiredCamPos.current, dt * 3.5);
          } else if (cameraFocus.mode === 'ZOOM_OUT') {
            controls.target.lerp(DEFAULT_TARGET, dt * 4.2);
            camera.position.lerp(ZOOM_OUT_POS, dt * 4.2);
          } else if (cameraFocus.mode === 'CARD') {
            desiredTarget.current.set(0, 1.3, 0.7);
            desiredCamPos.current.set(0, 11.0, 9.4);
            controls.target.lerp(desiredTarget.current, dt * 4.5);
            camera.position.lerp(desiredCamPos.current, dt * 3.5);
          } else if (cameraFocus.mode === 'BUILD' && cameraFocus.tileId != null) {
            const rect = getTileWorldRect(cameraFocus.tileId);
            const len = Math.hypot(rect.x, rect.z) || 1;
            const ox = rect.x / len;
            const oz = rect.z / len;
            desiredTarget.current.set(rect.x * 0.75, 0.25, rect.z * 0.75);
            desiredCamPos.current.set(
              desiredTarget.current.x + ox * 6.8,
              7.4,
              desiredTarget.current.z + oz * 6.8
            );
            controls.target.lerp(desiredTarget.current, dt * 4.5);
            camera.position.lerp(desiredCamPos.current, dt * 3.5);
          }
        } else if (diceAnalogState.phase === 'charging' || diceAnalogState.phase === 'launching') {
          desiredTarget.current.set(0, 0.45, 0);
          desiredCamPos.current.set(0, 12.6, 10.6);
          controls.target.lerp(desiredTarget.current, dt * 4.5);
          camera.position.lerp(desiredCamPos.current, dt * 3.8);
        } else if (isTokenTrackingPhase && liveToken) {
          const tx = liveToken.x;
          const tz = liveToken.z;
          const len = Math.hypot(tx, tz) || 1;
          const ox = tx / len;
          const oz = tz / len;
          const tanX = -oz;
          const tanZ = ox;

          desiredTarget.current.set(tx * 0.8, 0.25, tz * 0.8);
          desiredCamPos.current.set(
            desiredTarget.current.x + ox * 6.8 - tanX * 4.4,
            7.2,
            desiredTarget.current.z + oz * 6.8 - tanZ * 4.4
          );
          const targetLerp = animPhase === 'CAMERA_TO_TOKEN' ? 6.5 : 5.0;
          const posLerp = animPhase === 'CAMERA_TO_TOKEN' ? 5.6 : 3.6;
          controls.target.lerp(desiredTarget.current, dt * targetLerp);
          camera.position.lerp(desiredCamPos.current, dt * posLerp);
        } else if (
          animPhase === 'CAMERA_RESET' ||
          manualOrbitEndAtRef.current === 0 ||
          now - manualOrbitEndAtRef.current >= MANUAL_RETURN_DELAY_MS
        ) {
          const isResetting = animPhase === 'CAMERA_RESET';
          controls.target.lerp(DEFAULT_TARGET, dt * (isResetting ? 5.2 : 2.6));
          camera.position.lerp(GAME_POS, dt * (isResetting ? 4.8 : 2.2));
        }
      }

      if (animPhase === 'CAMERA_RESET' && !resetNotifiedRef.current) {
        const settled =
          userInteractingRef.current ||
          (camera.position.distanceTo(GAME_POS) < 0.45 &&
            controls.target.distanceTo(DEFAULT_TARGET) < 0.18);
        if (settled) {
          resetNotifiedRef.current = true;
          onCameraResetComplete?.();
        }
      }
    }

    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      enableRotate={inspectedTileId == null}
      enableZoom={!showcase && inspectedTileId == null}
      autoRotate={autoRotate}
      autoRotateSpeed={1.2}
      minDistance={inspectedTileId != null ? 4.5 : 6.5}
      maxDistance={40}
      minPolarAngle={showcase ? 0.55 : 0.35}
      maxPolarAngle={showcase ? 0.96 : 1.18}
      onStart={() => {
        userInteractingRef.current = true;
      }}
      onEnd={() => {
        userInteractingRef.current = false;
        manualOrbitEndAtRef.current = Date.now();
      }}
    />
  );
}
