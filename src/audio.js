// Procedural Web Audio API sound engine for ParkIt (zero external assets required).
// Hardened against AudioParam event-queue buildup and suspended-context freezes.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.started = false;
    this._lastEngineUpdate = 0;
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

      // Subtle, warm engine purr (low-pass filtered dual oscillator)
      this.engineOsc = this.ctx.createOscillator();
      this.engineSub = this.ctx.createOscillator();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineGain = this.ctx.createGain();

      this.engineOsc.type = 'sawtooth';
      this.engineSub.type = 'triangle';
      this.engineOsc.frequency.value = 54;
      this.engineSub.frequency.value = 27;

      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 170;
      this.engineFilter.Q.value = 1.4;

      this.engineGain.gain.value = 0;

      this.engineOsc.connect(this.engineFilter);
      this.engineSub.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.engineOsc.start();
      this.engineSub.start();
    } catch {
      this.started = false;
    }
  }

  _isReady() {
    return this.started && this.ctx && this.ctx.state === 'running';
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.engineGain || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      this.engineGain.gain.cancelScheduledValues(now);
      this.engineGain.gain.setTargetAtTime(0, now, 0.04);
    } catch {
      // Ignore audio errors
    }
  }

  updateEngine(speed, isAccelerating) {
    if (!this._isReady() || !this.engineGain) return;
    const perfNow = performance.now();
    // Throttle AudioParam automation to ~20 Hz so the timeline queue never grows unbounded
    if (perfNow - this._lastEngineUpdate < 50) return;
    this._lastEngineUpdate = perfNow;

    try {
      const now = this.ctx.currentTime;
      if (this.muted || !Number.isFinite(speed)) {
        this.engineGain.gain.cancelScheduledValues(now);
        this.engineGain.gain.setTargetAtTime(0, now, 0.05);
        return;
      }
      const absSpd = Math.min(20, Math.abs(speed));
      const targetFreq = 48 + absSpd * 8.2 + (isAccelerating ? 8 : 0);
      const targetVol = 0.012 + Math.min(0.032, absSpd * 0.0038) + (isAccelerating ? 0.008 : 0);
      const targetCutoff = 140 + absSpd * 38;

      this.engineOsc.frequency.cancelScheduledValues(now);
      this.engineSub.frequency.cancelScheduledValues(now);
      this.engineFilter.frequency.cancelScheduledValues(now);
      this.engineGain.gain.cancelScheduledValues(now);

      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
      this.engineSub.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.08);
    } catch {
      // Never let audio throw into the render loop
    }
  }

  playTurnTick(turnNumber) {
    if (!this._isReady() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const base = 360 + Math.min(turnNumber, 8) * 28;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.07);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // Ignore audio errors
    }
  }

  playBump(intensity = 0.6) {
    if (!this._isReady() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);

      const safeInt = Number.isFinite(intensity) ? Math.max(0, Math.min(1, intensity)) : 0.5;
      const vol = Math.min(0.22, 0.07 + safeInt * 0.14);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // Ignore audio errors
    }
  }

  playVictory() {
    if (!this._isReady() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.085;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.095, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.45);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(t);
        osc.stop(t + 0.48);
      });
    } catch {
      // Ignore audio errors
    }
  }
}
