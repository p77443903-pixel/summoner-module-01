/**
 * SUMMONER — Module 01: Procedural Fantasy Web Audio Foley Synthesizer
 * Zero external audio assets required; unlocks cleanly on first user gesture.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
  }

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playSwordSwing(comboStep = 1) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Metallic ring + filtered whoosh
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = 260 + comboStep * 55;
    osc.frequency.setValueAtTime(base * 2.1, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.65, t + 0.16);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.22);

    // Subtle chime overtone on 4th radiant arc
    if (comboStep === 4) {
      const ch = ctx.createOscillator();
      const cg = ctx.createGain();
      ch.type = 'sine';
      ch.frequency.setValueAtTime(880, t + 0.04);
      ch.frequency.exponentialRampToValueAtTime(1320, t + 0.34);
      cg.gain.setValueAtTime(0.07, t + 0.04);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      ch.connect(cg).connect(ctx.destination);
      ch.start(t + 0.04);
      ch.stop(t + 0.46);
    }
  }

  playPistolBolt() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.11);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, t);
    gain.gain.setValueAtTime(0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  playWeaponSwap() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(940, t + 0.09);
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playWardGong() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [freq, amp] of [[196, 0.09], [294, 0.05], [588, 0.035]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(amp, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.68);
    }
  }

  playCovenantPulse(kind = 'hp') {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const chord = kind === 'xp' ? [523.25, 659.25, 783.99, 1046.5] : [392, 493.88, 587.33, 784];
    chord.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.045);
      gain.gain.setValueAtTime(0.045, t + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.58);
    });
  }

  playDivineShockwave() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(38, t + 0.55);
    sg.gain.setValueAtTime(0.18, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    sub.connect(sg).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.62);

    this.playCovenantPulse('xp');
  }

  playHitClang(heavy = false) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 420, t);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 95 : 210, t + 0.12);
    gain.gain.setValueAtTime(heavy ? 0.08 : 0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playWatcherAlarm() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [f, d] of [[240, 0.0], [312, 0.16], [240, 0.34]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t + d);
      gain.gain.setValueAtTime(0.075, t + d);
      gain.gain.exponentialRampToValueAtTime(0.001, t + d + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + d);
      osc.stop(t + d + 0.26);
    }
  }

  playBossRoar() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.65);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.72);
  }

  playVictoryFanfare() {
    const ctx = this._ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.11);
      g.gain.setValueAtTime(0.075, t + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 1.1);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 1.15);
    });
  }
}
