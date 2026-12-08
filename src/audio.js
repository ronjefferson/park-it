export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.masterGain = null;
    this._whiteBuffer = null;
    this._pinkBuffer = null;
    this._lastHoverPerf = 0;
  }

  _buildNoiseBuffers() {
    const sr = this.ctx.sampleRate || 44100;

    const whiteLen = Math.round(sr * 1.2);
    const whiteBuf = this.ctx.createBuffer(1, whiteLen, sr);
    const wCh = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) wCh[i] = Math.random() * 2 - 1;
    this._whiteBuffer = whiteBuf;

    const pinkLen = Math.round(sr * 0.8);
    const pinkBuf = this.ctx.createBuffer(1, pinkLen, sr);
    const pCh = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let maxAbs = 0.001;
    for (let i = 0; i < pinkLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
      pCh[i] = sample;
      const a = Math.abs(sample);
      if (a > maxAbs) maxAbs = a;
    }
    const inv = 0.85 / maxAbs;
    for (let i = 0; i < pinkLen; i++) pCh[i] *= inv;
    this._pinkBuffer = pinkBuf;
  }

  unlock() {
    if (this.started) {
      if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.started = true;

      this._buildNoiseBuffers();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1.0;
      this.masterGain.connect(this.ctx.destination);
    } catch {
      this.started = false;
    }
  }

  _isReady() {
    return this.started && this.ctx && this.ctx.state === 'running';
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  _triggerBubble(startTime, startFreq, endFreq, dur, peakGain, harmonicMix = 0.2) {
    const dest = this.masterGain || this.ctx.destination;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur * 0.85);

    gain.gain.setValueAtTime(0.0006, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.007, dur * 0.16));
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + dur + 0.01);

    if (harmonicMix > 0) {
      const over = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      over.type = 'sine';
      over.frequency.setValueAtTime(startFreq * 2.02, startTime);
      over.frequency.exponentialRampToValueAtTime(endFreq * 1.95, startTime + dur * 0.72);

      oGain.gain.setValueAtTime(0.0004, startTime);
      oGain.gain.linearRampToValueAtTime(peakGain * harmonicMix, startTime + 0.004);
      oGain.gain.exponentialRampToValueAtTime(0.0004, startTime + dur * 0.75);

      over.connect(oGain);
      oGain.connect(dest);
      over.onended = () => {
        over.disconnect();
        oGain.disconnect();
      };
      over.start(startTime);
      over.stop(startTime + dur * 0.8 + 0.01);
    }
  }

  playUiPop(kind = 'click') {
    if (this.muted) return;
    if (kind !== 'hover') this.unlock();
    if (!this._isReady()) return;

    try {
      const now = this.ctx.currentTime;
      if (kind === 'hover') {
        const perfNow = performance.now();
        if (perfNow - this._lastHoverPerf < 70) return;
        this._lastHoverPerf = perfNow;
        this._triggerBubble(now, 610, 890, 0.032, 0.016, 0.12);
        return;
      }

      if (kind === 'primary') {
        this._triggerBubble(now, 370, 770, 0.062, 0.088, 0.22);
        this._triggerBubble(now + 0.048, 540, 1120, 0.072, 0.078, 0.24);
        return;
      }

      if (kind === 'back') {
        this._triggerBubble(now, 540, 270, 0.062, 0.068, 0.14);
        return;
      }

      if (kind === 'tab') {
        this._triggerBubble(now, 480, 920, 0.046, 0.064, 0.2);
        return;
      }

      const jitter = 0.96 + Math.random() * 0.08;
      this._triggerBubble(now, 355 * jitter, 760 * jitter, 0.058, 0.078, 0.22);
    } catch {
    }
  }

  playAirBrake(kind = 'stop') {
    if (!this._isReady() || this.muted || !this._whiteBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const isGo = kind === 'go';

      const noise = this.ctx.createBufferSource();
      noise.buffer = this._whiteBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(isGo ? 980 : 760, now);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(isGo ? 1.6 : 1.25, now);
      if (isGo) {
        bp.frequency.setValueAtTime(1450, now);
        bp.frequency.exponentialRampToValueAtTime(2800, now + 0.16);
      } else {
        bp.frequency.setValueAtTime(2550, now);
        bp.frequency.exponentialRampToValueAtTime(1050, now + 0.36);
      }

      const hissGain = this.ctx.createGain();
      const peak = isGo ? 0.09 : 0.115;
      const dur = isGo ? 0.2 : 0.36;
      hissGain.gain.setValueAtTime(0.001, now);
      hissGain.gain.linearRampToValueAtTime(peak, now + 0.014);
      hissGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      noise.connect(hp);
      hp.connect(bp);
      bp.connect(hissGain);
      hissGain.connect(this.masterGain || this.ctx.destination);
      noise.onended = () => {
        noise.disconnect();
        hp.disconnect();
        bp.disconnect();
        hissGain.disconnect();
      };
      noise.start(now, Math.random() * 0.4, dur + 0.03);

      const valve = this.ctx.createOscillator();
      const valveGain = this.ctx.createGain();
      valve.type = 'sine';
      valve.frequency.setValueAtTime(isGo ? 96 : 145, now);
      valve.frequency.exponentialRampToValueAtTime(isGo ? 42 : 62, now + (isGo ? 0.07 : 0.045));

      valveGain.gain.setValueAtTime(isGo ? 0.08 : 0.045, now);
      valveGain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.08 : 0.055));

      valve.connect(valveGain);
      valveGain.connect(this.masterGain || this.ctx.destination);
      valve.onended = () => {
        valve.disconnect();
        valveGain.disconnect();
      };
      valve.start(now);
      valve.stop(now + (isGo ? 0.09 : 0.065));
    } catch {
    }
  }

  playTurnTick(turnNumber) {
    if (!this._isReady() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const base = 360 + Math.min(turnNumber, 8) * 32;
      this._triggerBubble(now, base, base * 1.55, 0.062, 0.072, 0.22);
    } catch {
    }
  }

  playBump(intensity = 0.6) {
    if (!this._isReady() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const safeInt = Number.isFinite(intensity) ? Math.max(0, Math.min(1, intensity)) : 0.5;
      const dest = this.masterGain || this.ctx.destination;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(102, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.13);

      const vol = Math.min(0.22, 0.075 + safeInt * 0.13);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.16);

      if (this._pinkBuffer) {
        const thud = this.ctx.createBufferSource();
        thud.buffer = this._pinkBuffer;
        const lpf = this.ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(290 + safeInt * 180, now);
        const tGain = this.ctx.createGain();
        tGain.gain.setValueAtTime(Math.min(0.18, 0.05 + safeInt * 0.11), now);
        tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

        thud.connect(lpf);
        lpf.connect(tGain);
        tGain.connect(dest);
        thud.onended = () => {
          thud.disconnect();
          lpf.disconnect();
          tGain.disconnect();
        };
        thud.start(now, Math.random() * 0.3, 0.12);
      }
    } catch {
    }
  }

  playVictory() {
    if (!this._isReady() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.082;
        this._triggerBubble(t, freq * 0.86, freq * 1.04, 0.22, 0.088, 0.24);
      });
    } catch {
    }
  }
}
