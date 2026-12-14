import { useCallback, useEffect, useRef, useState } from 'react';
import { Dices, X } from 'lucide-react';
import {
  cancelAnalogRoll,
  diceAnalogState,
  launchAnalogRoll,
  startAnalogCharge,
  updateAnalogCharge,
} from '../../utils/diceAnalogState.js';
import {
  hapticCancel,
  hapticEnterCancel,
  hapticGrab,
  hapticLeaveCancel,
  hapticSwirlTick,
  hapticThrow,
} from '../../utils/haptics.js';
import { soundManager } from '../../utils/soundManager.js';

export function AnalogRollControl({ disabled = false, compact = false, onRoll }) {
  const socketRef = useRef(null);
  const knobRef = useRef(null);
  const ringRef = useRef(null);
  const iconRef = useRef(null);
  const cancelRef = useRef(null);

  const [isActive, setIsActive] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);

  const socketSize = compact ? 88 : 104;
  const knobSize = compact ? 60 : 72;
  const maxTravel = compact ? 26 : 32;
  const ringStroke = 4;
  const ringRadius = socketSize / 2 - ringStroke / 2 - 2;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const dragRef = useRef({
    active: false,
    pointerId: null,
    dx: 0,
    dy: 0,
    magnitude: 0,
    angle: 0,
    prevAngle: null,
    angularVel: 0,
    charge: 0,
    spinVisualDeg: 0,
    hapticAngleAcc: 0,
    lastHapticAt: 0,
    lastSustainedAt: 0,
    lastFrameAt: 0,
    isCanceling: false,
    rafId: null,
  });

  const resetVisualDOM = useCallback(() => {
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (ringRef.current) {
      ringRef.current.style.strokeDashoffset = String(ringCircumference);
    }
    if (iconRef.current) {
      iconRef.current.style.transform = 'rotate(0deg)';
    }
  }, [ringCircumference]);

  const stopLoop = useCallback(() => {
    const drag = dragRef.current;
    if (drag.rafId != null) {
      cancelAnimationFrame(drag.rafId);
      drag.rafId = null;
    }
  }, []);

  const abortDrag = useCallback(
    (shouldCancelDice = true) => {
      const drag = dragRef.current;
      if (!drag.active) return;
      drag.active = false;
      drag.pointerId = null;
      drag.isCanceling = false;
      stopLoop();
      resetVisualDOM();
      setIsActive(false);
      setIsCanceling(false);
      if (shouldCancelDice && diceAnalogState.phase === 'charging') {
        cancelAnalogRoll();
      }
    },
    [resetVisualDOM, stopLoop]
  );

  useEffect(() => {
    if (disabled) {
      abortDrag(true);
    }
  }, [disabled, abortDrag]);

  useEffect(() => {
    return () => {
      stopLoop();
      if (dragRef.current.active) {
        dragRef.current.active = false;
        if (diceAnalogState.phase === 'charging') {
          cancelAnalogRoll();
        }
      }
    };
  }, [stopLoop]);

  const tickLoop = useCallback(() => {
    const drag = dragRef.current;
    if (!drag.active) return;

    const now = performance.now();
    const dt = drag.lastFrameAt ? Math.min(0.05, (now - drag.lastFrameAt) / 1000) : 0.016;
    drag.lastFrameAt = now;

    // Decay pointer angular speed when user holds steady without orbiting
    drag.angularVel *= Math.exp(-dt * 7);
    if (Math.abs(drag.angularVel) < 0.05) {
      drag.angularVel = 0;
    }

    // Gentle sustained swirl charge while held deflected outside cancel zone
    if (!drag.isCanceling && drag.magnitude > 0.25) {
      drag.charge = Math.min(1, drag.charge + dt * 0.28 * drag.magnitude);
      const sustainedSpin =
        (Math.abs(drag.angularVel) > 0.35 ? drag.angularVel : 4.2 * drag.magnitude) *
        dt *
        (180 / Math.PI) *
        0.35;
      drag.spinVisualDeg += sustainedSpin;

      if (drag.magnitude > 0.35 && now - drag.lastSustainedAt >= 175) {
        drag.lastSustainedAt = now;
        const intensity = Math.min(1, 0.22 + drag.magnitude * 0.3 + drag.charge * 0.25);
        hapticSwirlTick(intensity * 0.7);
        soundManager.playDiceShake(intensity * 0.7);
      }
    }

    updateAnalogCharge({
      dx: drag.dx,
      dy: drag.dy,
      magnitude: drag.magnitude,
      angle: drag.angle,
      angularVel: drag.angularVel,
      charge: drag.charge,
      isCanceling: drag.isCanceling,
    });

    if (ringRef.current) {
      const targetOffset = drag.isCanceling ? 0 : ringCircumference * (1 - drag.charge);
      ringRef.current.style.strokeDashoffset = String(targetOffset);
    }
    if (iconRef.current) {
      iconRef.current.style.transform = drag.isCanceling
        ? 'rotate(0deg)'
        : `rotate(${drag.spinVisualDeg.toFixed(1)}deg)`;
    }

    drag.rafId = requestAnimationFrame(tickLoop);
  }, [ringCircumference]);

  const handlePointerDown = (e) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.stopPropagation();
    e.preventDefault();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    const now = performance.now();
    const drag = dragRef.current;
    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.dx = 0;
    drag.dy = 0;
    drag.magnitude = 0;
    drag.angle = 0;
    drag.prevAngle = null;
    drag.angularVel = 0;
    drag.charge = 0;
    drag.spinVisualDeg = 0;
    drag.hapticAngleAcc = 0;
    drag.lastHapticAt = now;
    drag.lastSustainedAt = now;
    drag.lastFrameAt = now;
    drag.isCanceling = false;

    startAnalogCharge();
    hapticGrab();
    soundManager.playDiceShake(0.35);

    setIsActive(true);
    setIsCanceling(false);

    stopLoop();
    drag.rafId = requestAnimationFrame(tickLoop);
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    e.stopPropagation();

    const socketEl = socketRef.current;
    if (!socketEl) return;

    const rect = socketEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawDx = e.clientX - cx;
    const rawDy = e.clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const socketRadius = rect.width / 2;

    // Cancel target hit-test with subtle hysteresis to avoid edge jitter
    let nextCancel = drag.isCanceling;
    const cancelEl = cancelRef.current;
    if (cancelEl) {
      const cRect = cancelEl.getBoundingClientRect();
      const cancelCx = cRect.left + cRect.width / 2;
      const cancelCy = cRect.top + cRect.height / 2;
      const cancelRadius = cRect.width / 2;
      const distToCancel = Math.hypot(e.clientX - cancelCx, e.clientY - cancelCy);

      if (!drag.isCanceling) {
        nextCancel =
          distToCancel <= cancelRadius + 16 ||
          (rawDx > socketRadius + 30 && Math.abs(rawDy) < 58);
      } else {
        nextCancel =
          distToCancel <= cancelRadius + 24 ||
          (rawDx > socketRadius + 36 && Math.abs(rawDy) < 62);
      }
    } else {
      nextCancel = rawDx > socketRadius + 30 && Math.abs(rawDy) < 58;
    }

    if (nextCancel !== drag.isCanceling) {
      drag.isCanceling = nextCancel;
      setIsCanceling(nextCancel);
      if (nextCancel) {
        hapticEnterCancel();
      } else {
        hapticLeaveCancel();
      }
    }

    // Clamp thumb displacement visually (stretch smoothly toward X when canceling)
    let visX = rawDx;
    let visY = rawDy;
    const visCap = drag.isCanceling ? maxTravel + 10 : maxTravel;
    if (dist > visCap && dist > 0) {
      const s = visCap / dist;
      visX = rawDx * s;
      visY = rawDy * s;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${visX.toFixed(1)}px, ${visY.toFixed(1)}px, 0px)`;
    }

    const clampedDist = Math.min(dist, maxTravel);
    const mag = maxTravel > 0 ? clampedDist / maxTravel : 0;
    drag.magnitude = mag;
    drag.dx = dist > 0 ? (rawDx / dist) * mag : 0;
    drag.dy = dist > 0 ? (rawDy / dist) * mag : 0;

    // Track angular swirling speed & tactile ticks
    const now = performance.now();
    if (dist > 8) {
      const currAngle = Math.atan2(rawDy, rawDx);
      drag.angle = currAngle;
      if (drag.prevAngle !== null) {
        const dAngle = Math.atan2(
          Math.sin(currAngle - drag.prevAngle),
          Math.cos(currAngle - drag.prevAngle)
        );
        const stepDt = Math.max(0.008, (now - drag.lastFrameAt) / 1000 || 0.016);
        const instantVel = Math.max(-24, Math.min(24, dAngle / stepDt));
        drag.angularVel = drag.angularVel * 0.55 + instantVel * 0.45;
        drag.spinVisualDeg += (dAngle * 180) / Math.PI;

        if (!drag.isCanceling) {
          drag.charge = Math.min(1, drag.charge + Math.abs(dAngle) * 0.085);
          drag.hapticAngleAcc += Math.abs(dAngle);
          if (drag.hapticAngleAcc >= Math.PI / 4 && now - drag.lastHapticAt >= 65) {
            drag.hapticAngleAcc = 0;
            drag.lastHapticAt = now;
            drag.lastSustainedAt = now;
            const intensity = Math.min(
              1,
              0.25 + Math.abs(drag.angularVel) / 16 + drag.charge * 0.35
            );
            hapticSwirlTick(intensity);
            soundManager.playDiceShake(intensity);
          }
        }
      }
      drag.prevAngle = currAngle;
    } else {
      drag.prevAngle = null;
    }

    updateAnalogCharge({
      dx: drag.dx,
      dy: drag.dy,
      magnitude: drag.magnitude,
      angle: drag.angle,
      angularVel: drag.angularVel,
      charge: drag.charge,
      isCanceling: drag.isCanceling,
    });
  };

  const handlePointerFinish = (e) => {
    const drag = dragRef.current;
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    e.stopPropagation();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const wasCanceling = drag.isCanceling || e.type === 'pointercancel';
    const releaseCharge = drag.charge;

    drag.active = false;
    drag.pointerId = null;
    drag.isCanceling = false;
    stopLoop();
    resetVisualDOM();
    setIsActive(false);
    setIsCanceling(false);

    if (wasCanceling) {
      cancelAnalogRoll();
      hapticCancel();
      soundManager.playCancel();
      return;
    }

    hapticThrow(releaseCharge);
    launchAnalogRoll();

    Promise.resolve(onRoll?.())
      .then((res) => {
        if (res && res.ok === false && diceAnalogState.phase === 'launching') {
          cancelAnalogRoll();
        }
      })
      .catch(() => {
        if (diceAnalogState.phase === 'launching') {
          cancelAnalogRoll();
        }
      });
  };

  const cancelBtnSize = compact ? 48 : 56;
  const cancelOffset = compact ? 16 : 18;

  return (
    <div className="relative flex touch-none flex-col items-center select-none">
      {/* Floating Status Hint */}
      {isActive && (
        <div
          className={`pointer-events-none absolute bottom-[calc(100%+10px)] rounded-full border-2 px-3 py-1 text-[10px] font-black tracking-wide whitespace-nowrap uppercase shadow-lg ${
            isCanceling
              ? 'border-[#7F1D1D] bg-[#DC2626] text-white'
              : 'border-[#07132B] bg-[#0B1E44]/95 text-[#FFE259]'
          }`}
        >
          {isCanceling ? 'Release to Cancel' : 'Spin & Release to Roll'}
        </div>
      )}

      {/* Analog Joystick Socket + Floating Cancel X */}
      <div
        ref={socketRef}
        role="button"
        aria-label="Roll Dice Analog Stick"
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerFinish}
        onPointerCancel={handlePointerFinish}
        style={{ width: socketSize, height: socketSize }}
        className={`relative flex touch-none items-center justify-center rounded-full border-[3px] select-none transition-colors duration-150 ${
          disabled
            ? 'cursor-not-allowed border-[#1B2438] bg-[#0B1730]/80 opacity-65'
            : isCanceling
              ? 'cursor-grabbing border-[#EF4444] bg-[#220B16]/95 shadow-[inset_0_6px_14px_rgba(0,0,0,0.75),0_0_24px_rgba(239,68,68,0.45)]'
              : isActive
                ? 'cursor-grabbing border-[#FFE259] bg-[#0A1A3B]/95 shadow-[inset_0_6px_14px_rgba(0,0,0,0.75),0_0_24px_rgba(255,226,89,0.4)]'
                : 'cursor-grab border-[#07132B] bg-[#0A1A3B]/92 shadow-[inset_0_6px_14px_rgba(0,0,0,0.7),0_10px_28px_rgba(0,0,0,0.55)]'
        }`}
      >
        {/* Inner Analog Guide Ring & Cardinal Ticks */}
        <div className="pointer-events-none absolute inset-2.5 rounded-full border border-dashed border-[#60A5FA]/30" />
        <span className="pointer-events-none absolute top-1.5 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-[#93C5FD]/45" />
        <span className="pointer-events-none absolute bottom-1.5 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-[#93C5FD]/45" />
        <span className="pointer-events-none absolute top-1/2 left-1.5 h-0.5 w-1.5 -translate-y-1/2 rounded-full bg-[#93C5FD]/45" />
        <span className="pointer-events-none absolute top-1/2 right-1.5 h-0.5 w-1.5 -translate-y-1/2 rounded-full bg-[#93C5FD]/45" />

        {/* Charge Progress SVG Ring */}
        <svg
          width={socketSize}
          height={socketSize}
          viewBox={`0 0 ${socketSize} ${socketSize}`}
          className="pointer-events-none absolute inset-0 -rotate-90"
        >
          <circle
            cx={socketSize / 2}
            cy={socketSize / 2}
            r={ringRadius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={ringStroke}
          />
          <circle
            ref={ringRef}
            cx={socketSize / 2}
            cy={socketSize / 2}
            r={ringRadius}
            fill="none"
            stroke={isCanceling ? '#EF4444' : '#FFE259'}
            strokeWidth={ringStroke}
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringCircumference}
          />
        </svg>

        {/* Movable Analog Thumb Knob */}
        <div
          ref={knobRef}
          style={{ width: knobSize, height: knobSize }}
          className={`pointer-events-none will-change-transform ${
            isActive ? '' : 'transition-transform duration-150 ease-out'
          }`}
        >
          <div
            className={`cr-btn-round flex h-full w-full flex-col items-center justify-center gap-0.5 shadow-[0_8px_18px_rgba(0,0,0,0.55)] transition-transform duration-100 ${
              isCanceling ? 'cr-btn-red scale-95' : 'cr-btn-gold'
            } ${isActive && !isCanceling ? 'scale-105' : ''}`}
          >
            <span ref={iconRef} className="inline-flex items-center justify-center">
              {isCanceling ? (
                <X className={compact ? 'h-6 w-6' : 'h-7 w-7'} strokeWidth={3} />
              ) : (
                <Dices className={compact ? 'h-6 w-6' : 'h-7 w-7'} />
              )}
            </span>
            <span className="font-game text-[10px] leading-none uppercase">
              {isCanceling ? 'Cancel' : isActive ? 'Spin' : 'Roll'}
            </span>
          </div>
        </div>

        {/* Floating Cancel (X) Drop Target */}
        <div
          ref={cancelRef}
          style={{
            width: cancelBtnSize,
            height: cancelBtnSize,
            left: `calc(100% + ${cancelOffset}px)`,
          }}
          className={`pointer-events-none absolute top-1/2 flex -translate-y-1/2 flex-col items-center justify-center rounded-full border-[2.5px] transition-all duration-150 ${
            !isActive
              ? 'scale-75 border-transparent opacity-0'
              : isCanceling
                ? 'scale-115 border-[#FECACA] bg-gradient-to-b from-[#FF6B6B] to-[#DC2626] text-white opacity-100 shadow-[0_0_24px_rgba(239,68,68,0.85)]'
                : 'scale-100 border-[#EF4444]/75 bg-[#1B1226]/92 text-[#FCA5A5] opacity-100 shadow-[0_8px_20px_rgba(0,0,0,0.55)]'
          }`}
        >
          <X className={compact ? 'h-5 w-5' : 'h-6 w-6'} strokeWidth={3} />
          <span className="font-game text-[8px] leading-none tracking-wider uppercase">
            Cancel
          </span>
        </div>
      </div>

      {/* Subtle Idle Helper */}
      {!isActive && !disabled && (
        <span className="pointer-events-none mt-1 rounded-full bg-[#07132B]/80 px-2.5 py-0.5 text-[9px] font-black tracking-wider text-[#BFDBFE] uppercase">
          Hold & Spin
        </span>
      )}
    </div>
  );
}
