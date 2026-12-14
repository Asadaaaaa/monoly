const MUTE_KEY = 'monopoly3d_muted';

const SOUND_FILES = {
  card: '/sounds/snd_sys_card_chest.wav',
  coinGain: '/sounds/snd_sys_cash_gain_big.wav',
  coinLoss: '/sounds/snd_sys_cash_loose_big.wav',
  chat: '/sounds/snd_sys_chat_received.wav',
  pause: '/sounds/snd_sys_confirm.wav',
  confirm: '/sounds/snd_sys_confirm.wav',
  dice1: '/sounds/snd_sys_dice_1.wav',
  dice2: '/sounds/snd_sys_dice_2.wav',
  dice3: '/sounds/snd_sys_dice_3.wav',
  dice4: '/sounds/snd_sys_dice_4.wav',
  dice5: '/sounds/snd_sys_dice_5.wav',
  diceEnd1: '/sounds/snd_sys_dice_end_1.wav',
  diceEnd2: '/sounds/snd_sys_dice_end_2.wav',
  jail: '/sounds/snd_sys_jail.wav',
  jailLeave: '/sounds/snd_sys_jail_leave.wav',
  lose: '/sounds/snd_sys_loosegame.wav',
  passGo: '/sounds/snd_sys_passgo.wav',
  buy: '/sounds/snd_sys_prop_buy.wav',
  build: '/sounds/snd_sys_prop_improve.wav',
  bid: '/sounds/snd_sys_select.wav',
  swipe: '/sounds/snd_sys_swipe.wav',
  win: '/sounds/snd_sys_wingame.wav',
  rent: '/sounds/snd_sys_cash_gain_big.wav',
  step: '/sounds/snd_token_shoe_move.wav',
};

const DICE_BOUNCE_KEYS = ['dice1', 'dice2', 'dice3', 'dice4', 'dice5'];
const DICE_END_KEYS = ['diceEnd1', 'diceEnd2'];

class SoundManager {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.activeStepSource = null;
    this.noiseBuffer = null;
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
  }

  isMuted() {
    return this.muted;
  }

  setMuted(val) {
    this.muted = Boolean(val);
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
  }

  ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async loadBuffer(key) {
    const url = SOUND_FILES[key];
    if (!url) return null;
    if (this.buffers.has(key)) return this.buffers.get(key);
    if (this.loading.has(key)) return this.loading.get(key);

    const ctx = this.ensureCtx();
    if (!ctx) return null;

    const p = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (buf) this.buffers.set(key, buf);
        this.loading.delete(key);
        return buf;
      })
      .catch(() => {
        this.loading.delete(key);
        return null;
      });

    this.loading.set(key, p);
    return p;
  }

  playKey(key, { volume = 0.65, stopPreviousStep = false, playbackRate = 1, offset = 0 } = {}) {
    if (this.muted || typeof window === 'undefined') return;
    const url = SOUND_FILES[key];
    if (!url) return;

    const ctx = this.ensureCtx();
    const cached = this.buffers.get(key);
    if (ctx && cached) {
      if (stopPreviousStep && this.activeStepSource) {
        try {
          this.activeStepSource.stop();
        } catch {
          // already stopped
        }
        this.activeStepSource = null;
      }
      const src = ctx.createBufferSource();
      src.buffer = cached;
      if (playbackRate !== 1) {
        src.playbackRate.setValueAtTime(playbackRate, ctx.currentTime);
      }
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.min(1, Math.max(0.05, volume)), ctx.currentTime);
      src.connect(gain);
      gain.connect(ctx.destination);
      if (stopPreviousStep) {
        this.activeStepSource = src;
        src.onended = () => {
          if (this.activeStepSource === src) this.activeStepSource = null;
        };
      }
      if (offset > 0 && offset < cached.duration) {
        src.start(0, offset);
      } else {
        src.start(0);
      }
      return;
    }

    // Trigger background decode for future low-latency playback, play HTMLAudio immediately
    this.loadBuffer(key);
    try {
      const audio = new Audio(url);
      audio.volume = Math.min(1, Math.max(0.05, volume));
      if (playbackRate !== 1) {
        audio.playbackRate = playbackRate;
      }
      if (offset > 0) {
        audio.currentTime = offset;
      }
      audio.play().catch(() => {});
    } catch {
      // Ignore autoplay blocks
    }
  }

  playDiceBounce(intensity = 1) {
    if (this.muted) return;
    const keys = intensity < 0.42 ? DICE_END_KEYS : DICE_BOUNCE_KEYS;
    const pick = keys[Math.floor(Math.random() * keys.length)];
    const vol = Math.min(0.85, Math.max(0.22, intensity * 0.85));
    this.playKey(pick, { volume: vol });
  }

  playDiceShake(intensity = 0.5) {
    if (this.muted) return;
    const clamped = Math.min(1, Math.max(0, intensity));
    const keys = clamped < 0.6 ? DICE_END_KEYS : DICE_BOUNCE_KEYS;
    const pick = keys[Math.floor(Math.random() * keys.length)];
    const vol = 0.1 + clamped * 0.18;
    const playbackRate = 1.05 + Math.random() * 0.3;
    this.playKey(pick, { volume: vol, playbackRate });
  }

  playCancel() {
    if (this.muted) return;
    this.playKey('swipe', { volume: 0.25, playbackRate: 0.78 });
  }

  playStep() {
    if (this.muted) return;
    this.playKey('step', { volume: 0.55, stopPreviousStep: true });
  }

  getNoiseBuffer(ctx) {
    if (this.noiseBuffer) return this.noiseBuffer;
    const sampleRate = ctx.sampleRate || 44100;
    const length = sampleRate;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  playCashNotif(isPureLoss = false) {
    if (this.muted) return;
    this.playKey('bid', {
      volume: 0.24,
      playbackRate: isPureLoss ? 0.9 : 1.15,
    });
  }

  playCashFlutter(amount = 200, durationScale = 1) {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    try {
      const noiseBuffer = this.getNoiseBuffer(ctx);
      const scale = Math.min(1, Math.max(0.35, Number(durationScale) || 1));
      const intensity = Math.min(
        1,
        Math.max(0.25, Math.log10(Math.max(10, Number(amount) || 10)) / 3.2)
      );
      const now = ctx.currentTime;
      const totalFlicks = Math.round(7 + intensity * 11);
      const emitSpan = (0.36 + intensity * 0.38) * scale;

      for (let i = 0; i < totalFlicks; i += 1) {
        const progress = totalFlicks > 1 ? i / (totalFlicks - 1) : 0;
        const startOffset = progress * emitSpan + Math.random() * 0.045 * scale;
        const startAt = now + startOffset;
        const dur = 0.034 + Math.random() * 0.03;

        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1150, startAt);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2300 + progress * 1200 + Math.random() * 900, startAt);
        bp.Q.setValueAtTime(1.7 + Math.random() * 0.8, startAt);

        const gain = ctx.createGain();
        const peak = 0.72 + intensity * 0.28 * (0.75 + Math.random() * 0.25);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(peak, startAt + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);

        src.connect(hp);
        hp.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);

        const bufOffset = Math.random() * Math.max(0.05, noiseBuffer.duration - dur - 0.02);
        src.start(startAt, bufOffset, dur + 0.01);
      }

      // Soft airy lift whoosh underneath the paper flicks
      const whooshSrc = ctx.createBufferSource();
      whooshSrc.buffer = noiseBuffer;
      const whooshBp = ctx.createBiquadFilter();
      whooshBp.type = 'bandpass';
      whooshBp.Q.setValueAtTime(1.2, now);
      const whooshDur = 0.72 * scale;
      whooshBp.frequency.setValueAtTime(1350, now);
      whooshBp.frequency.exponentialRampToValueAtTime(2600, now + 0.26 * scale);
      whooshBp.frequency.exponentialRampToValueAtTime(1150, now + whooshDur);

      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.0001, now);
      whooshGain.gain.linearRampToValueAtTime(0.15 * intensity, now + 0.14 * scale);
      whooshGain.gain.exponentialRampToValueAtTime(0.0008, now + whooshDur);

      whooshSrc.connect(whooshBp);
      whooshBp.connect(whooshGain);
      whooshGain.connect(ctx.destination);
      whooshSrc.start(now, Math.random() * 0.2, whooshDur + 0.03);
    } catch {
      // Ignore WebAudio playback failures
    }
  }

  playCashLandFlutter(amount = 200) {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    try {
      const noiseBuffer = this.getNoiseBuffer(ctx);
      const intensity = Math.min(
        1,
        Math.max(0.25, Math.log10(Math.max(10, Number(amount) || 10)) / 3.2)
      );
      const now = ctx.currentTime;
      const count = intensity > 0.6 ? 3 : 2;

      for (let i = 0; i < count; i += 1) {
        const startAt = now + i * 0.045;
        const dur = 0.025 + Math.random() * 0.02;

        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1100 + Math.random() * 1000, startAt);
        bp.Q.setValueAtTime(1.5, startAt);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(0.64 * intensity, startAt + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);

        src.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);

        const bufOffset = Math.random() * Math.max(0.05, noiseBuffer.duration - dur - 0.02);
        src.start(startAt, bufOffset, dur + 0.01);
      }
    } catch {
      // Ignore WebAudio playback failures
    }
  }

  play(effect) {
    if (this.muted) return;
    switch (effect) {
      case 'dice': {
        this.playKey('swipe', { volume: 0.45 });
        const pick = DICE_BOUNCE_KEYS[Math.floor(Math.random() * DICE_BOUNCE_KEYS.length)];
        this.playKey(pick, { volume: 0.7 });
        break;
      }
      case 'step':
        this.playStep(null);
        break;
      case 'coinGain':
        this.playKey('coinGain', { volume: 0.24 });
        break;
      case 'coinLoss':
        this.playKey('coinLoss', { volume: 0.24 });
        break;
      case 'buy':
        this.playKey('buy', { volume: 0.7 });
        break;
      case 'build':
        this.playKey('build', { volume: 0.75, offset: 0.28 });
        break;
      case 'rent':
        this.playKey('rent', { volume: 0.24 });
        break;
      case 'bid':
        this.playKey('bid', { volume: 0.6 });
        break;
      case 'jail':
        this.playKey('jail', { volume: 0.7 });
        break;
      case 'jailLeave':
        this.playKey('jailLeave', { volume: 0.7 });
        break;
      case 'passGo':
        this.playKey('passGo', { volume: 0.35 });
        break;
      case 'card':
        this.playKey('card', { volume: 0.7 });
        break;
      case 'pause':
        this.playKey('pause', { volume: 0.6 });
        break;
      case 'win':
        this.playKey('win', { volume: 0.75 });
        break;
      case 'lose':
        this.playKey('lose', { volume: 0.75 });
        break;
      default:
        break;
    }
  }
}

export const soundManager = new SoundManager();
