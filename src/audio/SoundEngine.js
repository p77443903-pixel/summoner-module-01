/**
 * SUMMONER — Module 01: Realistic Layered Web Audio Foley Synthesizer
 * Replaces simple oscillator boops with filtered pink/white noise bursts,
 * forged-steel bandpass resonance, arcane energy snaps, shield clangs,
 * grinding stone rumbles, and deep orchestral/war-drum boss thuds.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
  }

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.noiseBuffer = this._createNoiseBuffer(this.ctx, 1.8);
      }
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _createNoiseBuffer(ctx, durationSec) {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise for realistic organic air/impact foley
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 2.1));
    }
    return buf;
  }

  _noiseBurst(t, dur, startFreq, endFreq, q, gainVal, type = 'bandpass') {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(gainVal, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t, Math.random() * 0.4, dur + 0.04);
  }

  _metalClang(t, baseFreq, dur, gainVal) {
    const ctx = this.ctx;
    // Inharmonic partials produce authentic forged steel ring
    const partials = [1.0, 2.71, 4.18];
    partials.forEach((p, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq * p, t);
      gain.gain.setValueAtTime(gainVal / (idx + 1.2), t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + dur / (1 + idx * 0.35));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }

  _warDrumThud(t, dur = 0.45, gainVal = 0.24) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + dur);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.04);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.08);
    this._noiseBurst(t, dur * 0.4, 240, 65, 0.9, gainVal * 0.55, 'lowpass');
  }

  playSwordSwing(comboStep = 1) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Crisp slicing wind whoosh
    const hi = 1450 + comboStep * 280;
    this._noiseBurst(t, 0.19, hi, 260, 2.2, 0.18, 'bandpass');
    // Subtle drawn steel resonance
    this._metalClang(t + 0.02, 420 + comboStep * 70, 0.22, 0.032);
    if (comboStep === 4) {
      this._warDrumThud(t + 0.05, 0.38, 0.18);
      this._noiseBurst(t + 0.05, 0.35, 2200, 180, 1.4, 0.14, 'bandpass');
    }
  }

  playPistolBolt() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Tight arcane snap crack + energy whip tail
    this._noiseBurst(t, 0.09, 3600, 480, 1.8, 0.19, 'bandpass');
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.11);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, t);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  playWeaponSwap() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._noiseBurst(t, 0.11, 2400, 820, 3.2, 0.1, 'bandpass');
    this._metalClang(t, 880, 0.14, 0.035);
  }

  playWardGong() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._warDrumThud(t, 0.36, 0.14);
    this._metalClang(t, 260, 0.72, 0.075);
    this._noiseBurst(t, 0.28, 1200, 340, 2.5, 0.09, 'bandpass');
  }

  playCovenantPulse(kind = 'hp') {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const freqs = kind === 'xp' ? [293.66, 440, 587.33] : [261.63, 329.63, 392.0];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      g.gain.setValueAtTime(0.001, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.045, t + i * 0.06 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.06 + 0.75);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.8);
    });
  }

  playDivineShockwave() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._warDrumThud(t, 0.75, 0.28);
    this._noiseBurst(t, 0.65, 1600, 120, 1.1, 0.22, 'lowpass');
    this.playCovenantPulse('xp');
  }

  playHitClang(heavy = false) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._noiseBurst(t, heavy ? 0.14 : 0.08, heavy ? 900 : 1800, 220, 1.6, heavy ? 0.16 : 0.1, 'bandpass');
    this._metalClang(t, heavy ? 290 : 620, heavy ? 0.28 : 0.16, heavy ? 0.065 : 0.045);
    if (heavy) this._warDrumThud(t, 0.24, 0.14);
  }

  playWatcherAlarm() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._metalClang(t, 195, 0.85, 0.11);
    this._metalClang(t + 0.34, 155, 0.9, 0.1);
    this._warDrumThud(t, 0.5, 0.16);
  }

  playBossRoar() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._warDrumThud(t, 0.85, 0.3);
    this._noiseBurst(t, 0.95, 480, 95, 1.5, 0.26, 'lowpass');
  }

  playStoneGateOpen() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._noiseBurst(t, 1.4, 210, 62, 0.9, 0.22, 'lowpass');
    this._warDrumThud(t, 0.7, 0.18);
  }

  playVictoryFanfare() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this._warDrumThud(t, 0.65, 0.22);
    const notes = [196, 261.63, 329.63, 392, 523.25];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1300;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.14);
      g.gain.setValueAtTime(0.06, t + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.14 + 1.4);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(t + i * 0.14);
      osc.stop(t + i * 0.14 + 1.45);
    });
  }
}
