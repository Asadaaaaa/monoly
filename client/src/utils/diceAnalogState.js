export const diceAnalogState = {
  phase: 'idle', // 'idle' | 'charging' | 'launching' | 'canceling'
  dx: 0,
  dy: 0,
  magnitude: 0,
  angle: 0,
  angularVel: 0,
  charge: 0,
  isCanceling: false,
  launchAt: 0,
  cancelAt: 0,
  releaseDx: 0,
  releaseDy: 0,
  releaseCharge: 0,
};

export function startAnalogCharge() {
  diceAnalogState.phase = 'charging';
  diceAnalogState.dx = 0;
  diceAnalogState.dy = 0;
  diceAnalogState.magnitude = 0;
  diceAnalogState.angle = 0;
  diceAnalogState.angularVel = 0;
  diceAnalogState.charge = 0;
  diceAnalogState.isCanceling = false;
}

export function updateAnalogCharge({ dx, dy, magnitude, angle, angularVel, charge, isCanceling }) {
  if (diceAnalogState.phase !== 'charging') return;
  diceAnalogState.dx = dx;
  diceAnalogState.dy = dy;
  diceAnalogState.magnitude = magnitude;
  diceAnalogState.angle = angle;
  diceAnalogState.angularVel = angularVel;
  diceAnalogState.charge = charge;
  diceAnalogState.isCanceling = Boolean(isCanceling);
}

export function launchAnalogRoll() {
  diceAnalogState.releaseDx = diceAnalogState.dx;
  diceAnalogState.releaseDy = diceAnalogState.dy;
  diceAnalogState.releaseCharge = diceAnalogState.charge;
  diceAnalogState.isCanceling = false;
  diceAnalogState.phase = 'launching';
  diceAnalogState.launchAt = performance.now();
}

export function cancelAnalogRoll() {
  diceAnalogState.isCanceling = false;
  diceAnalogState.phase = 'canceling';
  diceAnalogState.cancelAt = performance.now();
}

export function resetDiceAnalogState() {
  diceAnalogState.phase = 'idle';
  diceAnalogState.dx = 0;
  diceAnalogState.dy = 0;
  diceAnalogState.magnitude = 0;
  diceAnalogState.angle = 0;
  diceAnalogState.angularVel = 0;
  diceAnalogState.charge = 0;
  diceAnalogState.isCanceling = false;
  diceAnalogState.launchAt = 0;
  diceAnalogState.cancelAt = 0;
  diceAnalogState.releaseDx = 0;
  diceAnalogState.releaseDy = 0;
  diceAnalogState.releaseCharge = 0;
}
