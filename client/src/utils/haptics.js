function vibratePattern(pattern) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration errors in restricted browsers or webviews
  }
}

export function hapticGrab() {
  vibratePattern(12);
}

export function hapticSwirlTick(intensity = 0.5) {
  const clamped = Math.min(1, Math.max(0, intensity));
  vibratePattern(Math.round(6 + clamped * 8));
}

export function hapticEnterCancel() {
  vibratePattern([18, 22, 18]);
}

export function hapticLeaveCancel() {
  vibratePattern(10);
}

export function hapticCancel() {
  vibratePattern(25);
}

export function hapticThrow(charge = 0) {
  vibratePattern(charge > 0.45 ? [16, 20, 38] : [14, 24]);
}

export function hapticCashBurst(amount = 200) {
  vibratePattern(amount >= 400 ? [8, 28, 10, 28, 12] : [8, 30, 8]);
}

export function hapticCashLand() {
  vibratePattern(10);
}
