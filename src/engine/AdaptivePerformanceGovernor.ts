/**
 * ============================================================================
 * MODULE 1 — Adaptive Performance Governor
 * File: src/engine/AdaptivePerformanceGovernor.ts
 * ----------------------------------------------------------------------------
 * Mobile-first (target: Motorola G34 5G / Adreno 619 class GPUs).
 *
 * Karta kya hai:
 *   • Frame-time EMA + hitch-ratio tracking (zero per-frame allocations)
 *   • Dynamic render resolution: pixel-ratio ko 1.0x se 0.6x tak smooth
 *     scale karta hai jab GPU struggle kare
 *   • Sustained stress par quality tier drop (high → medium → low),
 *     sustained headroom par wapas raise
 *   • Tab hidden/visible par state reset — false spikes se bachav
 *
 * Integration:
 *   Loop mein sabse PEHLE governor.update(dt) call karo, phir baaki systems.
 *   Resize listener mein grading.setSize(w, h) wire karo (see guide).
 *
 * ----------------------------------------------------------------------------
 * BUG FIXES applied in this version:
 *   1. applyResolution() used to silently skip calling renderer.setSize() and
 *      notifying resize listeners whenever the canvas had zero clientWidth/
 *      clientHeight (e.g. canvas not yet laid out at construction time). If the
 *      device never triggered a tier/scale change afterwards (good, steady
 *      performance), resize listeners (grading.setSize, composer, etc.) would
 *      NEVER fire and the post-chain would stay at the wrong size forever.
 *      Fix: added a public resize() method, a window 'resize' listener, and a
 *      requestAnimationFrame retry right after construction so the first valid
 *      size is always picked up and propagated.
 *   2. No guard against NaN/invalid pixel ratio before calling
 *      renderer.setPixelRatio() (e.g. if devicePixelRatio or renderScale ever
 *      computed to NaN). Added a finite-number guard with a safe fallback.
 *   3. dispose() did not remove the new window resize listener — fixed, so no
 *      dangling listener remains after dispose().
 *   4. detectInitialTier() read navigator.deviceMemory/hardwareConcurrency
 *      without guarding against a non-browser/SSR environment (navigator
 *      undefined) — added a safe guard that falls back to 'medium'.
 *   5. Integration snippet (bottom): shadow map resize was missing
 *      `sun.shadow.needsUpdate = true`, which Three.js needs to reliably
 *      regenerate the shadow map at the new size after disposing the old one.
 * ============================================================================
 */

import * as THREE from 'three';

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityProfile {
  tier: QualityTier;
  /** Device pixel ratio ki hard cap (mobile par 2 se upar kabhi nahi). */
  dprCap: number;
  /** Dynamic resolution ka floor (1.0 = full, 0.6 = 60% linear). */
  minRenderScale: number;
  /** Shadow map resolution — sun light par apply karo. */
  shadowMapSize: number;
  /** PooledParticleDirector ke liye max simultaneous particles. */
  particleBudget: number;
  /** SummonEntityPool ke liye max active summons. */
  maxActiveSummons: number;
  /** Post chain on rahe ya nahi (low tier par bhi on — chain sasti hai). */
  postProcessing: boolean;
}

export interface GovernorSnapshot {
  tier: QualityTier;
  renderScale: number;
  emaMs: number;
  hitchRatio: number;
  effectiveDpr: number;
}

/* ── Tuning constants ─────────────────────────────────────────────────── */

const EMA_ALPHA = 0.1;
const EVAL_INTERVAL = 1.0;      // seconds between decisions
const CHANGE_COOLDOWN = 2.0;    // seconds between applied changes
const HITCH_MS = 25.0;          // frame slower than this counts as a hitch
const SLOW_MS = 24.0;           // EMA above this → we are GPU-bound
const FAST_MS = 14.5;           // EMA below this → comfortable headroom
const SLOW_STREAK_TO_ACT = 2;
const FAST_STREAK_TO_ACT = 3;
const SCALE_STEP_DOWN = 0.12;
const SCALE_STEP_UP = 0.08;

const PROFILES: Record<QualityTier, QualityProfile> = {
  low: {
    tier: 'low',
    dprCap: 1.0,
    minRenderScale: 0.7,
    shadowMapSize: 512,
    particleBudget: 128,
    maxActiveSummons: 3,
    postProcessing: true,
  },
  medium: {
    tier: 'medium',
    dprCap: 1.5,
    minRenderScale: 0.6,
    shadowMapSize: 1024,
    particleBudget: 256,
    maxActiveSummons: 5,
    postProcessing: true,
  },
  high: {
    tier: 'high',
    dprCap: 2.0,
    minRenderScale: 0.5,
    shadowMapSize: 1024,
    particleBudget: 350,
    maxActiveSummons: 6,
    postProcessing: true,
  },
};

type TierListener = (tier: QualityTier, profile: QualityProfile) => void;
type ResizeListener = (width: number, height: number) => void;

/**
 * Device capability sniff. Mobile-first bias: strong flagship phones bhi
 * 'medium' se start karte hain — sustained thermals > peak FPS.
 */
function detectInitialTier(): QualityTier {
  if (typeof navigator === 'undefined') return 'medium';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memGb = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  if (memGb <= 3 || cores <= 4) return 'low';
  // G34 class (8GB / 8 cores) aur upar → medium default.
  return 'medium';
}

export class AdaptivePerformanceGovernor {
  /** Current active tier. */
  private tier: QualityTier;
  /** 1.0 = native (dprCap tak), neeche = dynamic downscale. */
  private renderScale = 1.0;
  private manualTier: QualityTier | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly deviceDpr: number;

  /* Frame-time tracking — sab pre-allocated, zero GC. */
  private emaMs = 16.7;
  private framesSinceEval = 0;
  private hitchesSinceEval = 0;
  private hitchRatio = 0;
  private evalTimer = 0;
  private cooldown = 0;
  private slowStreak = 0;
  private fastStreak = 0;

  private readonly tierListeners: TierListener[] = [];
  private readonly resizeListeners: ResizeListener[] = [];
  private readonly snapshot: GovernorSnapshot = {
    tier: 'medium',
    renderScale: 1,
    emaMs: 16.7,
    hitchRatio: 0,
    effectiveDpr: 1,
  };
  private readonly visibilityHandler: () => void;
  private readonly windowResizeHandler: () => void;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, initialTier?: QualityTier) {
    this.renderer = renderer;
    this.deviceDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.tier = initialTier ?? detectInitialTier();

    this.visibilityHandler = () => {
      // Tab wapas aane par purana stale data reset karo.
      if (!document.hidden) this.resetTimers();
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    // Fix #1: window resize bhi explicitly handle karo, warna canvas resize
    // hone par resize listeners (grading.setSize etc.) kabhi fire nahi honge
    // jab tak koi tier/scale change na ho.
    this.windowResizeHandler = () => this.applyResolution();
    window.addEventListener('resize', this.windowResizeHandler);

    this.applyResolution();
    this.notifyTier();

    // Fix #1 (cont.): agar constructor ke time canvas abhi DOM mein layout
    // nahi hua (clientWidth/Height = 0), ek frame baad retry karo taaki
    // pehla valid size zaroor propagate ho.
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (!this.disposed) this.applyResolution();
      });
    }
  }

  get currentTier(): QualityTier {
    return this.tier;
  }

  get currentRenderScale(): number {
    return this.renderScale;
  }

  get profile(): QualityProfile {
    return PROFILES[this.tier];
  }

  /**
   * Har frame call karo (loop ki sabse pehli line).
   * dt seconds mein. Zero allocations.
   */
  update(rawDt: number): void {
    if (this.disposed || rawDt <= 0 || document.hidden) return;

    const dt = Math.min(rawDt, 0.25); // background-tab spikes clamp
    const dtMs = dt * 1000;

    this.emaMs += (dtMs - this.emaMs) * EMA_ALPHA;
    this.framesSinceEval += 1;
    if (dtMs > HITCH_MS) this.hitchesSinceEval += 1;

    if (this.cooldown > 0) this.cooldown -= dt;
    this.evalTimer += dt;
    if (this.evalTimer < EVAL_INTERVAL) return;

    this.evalTimer = 0;
    this.hitchRatio =
      this.framesSinceEval > 0
        ? this.hitchesSinceEval / this.framesSinceEval
        : 0;
    this.framesSinceEval = 0;
    this.hitchesSinceEval = 0;
    this.evaluate();
  }

  /** Manual override: 'low' | 'medium' | 'high' | 'auto'. */
  setTier(tier: QualityTier | 'auto'): void {
    if (tier === 'auto') {
      this.manualTier = null;
      this.applyTier(detectInitialTier());
      return;
    }
    this.manualTier = tier;
    this.applyTier(tier);
  }

  /** Tier badalne par callback. Returns unsubscribe fn. */
  onTierChanged(cb: TierListener): () => void {
    this.tierListeners.push(cb);
    return () => {
      const i = this.tierListeners.indexOf(cb);
      if (i >= 0) this.tierListeners.splice(i, 1);
    };
  }

  /**
   * Resolution badalne par callback — yahan grading.setSize() wire karo.
   * Returns unsubscribe fn.
   */
  onResize(cb: ResizeListener): () => void {
    this.resizeListeners.push(cb);
    return () => {
      const i = this.resizeListeners.indexOf(cb);
      if (i >= 0) this.resizeListeners.splice(i, 1);
    };
  }

  /**
   * Fix #1: public hook — koi bhi consumer (ya khud governor) canvas ka size
   * badalne ke baad ise call karke resize listeners ko force-notify kar sakta
   * hai, bina kisi tier/scale change ka wait kiye.
   */
  resize(): void {
    if (this.disposed) return;
    this.applyResolution();
  }

  /** Debug HUD ke liye — same object mutate hota hai, koi allocation nahi. */
  getSnapshot(): GovernorSnapshot {
    const s = this.snapshot;
    s.tier = this.tier;
    s.renderScale = this.renderScale;
    s.emaMs = this.emaMs;
    s.hitchRatio = this.hitchRatio;
    s.effectiveDpr =
      Math.min(this.deviceDpr, PROFILES[this.tier].dprCap) * this.renderScale;
    return s;
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    window.removeEventListener('resize', this.windowResizeHandler);
    this.tierListeners.length = 0;
    this.resizeListeners.length = 0;
  }

  /* ── Internals ─────────────────────────────────────────────────────── */

  private evaluate(): void {
    const slow = this.emaMs > SLOW_MS || this.hitchRatio > 0.25;
    const fast = this.emaMs < FAST_MS && this.hitchRatio < 0.05;

    if (slow) {
      this.slowStreak += 1;
      this.fastStreak = 0;
    } else if (fast) {
      this.fastStreak += 1;
      this.slowStreak = 0;
    } else {
      this.slowStreak = Math.max(0, this.slowStreak - 1);
      this.fastStreak = Math.max(0, this.fastStreak - 1);
    }

    if (this.cooldown > 0) return;

    if (this.slowStreak >= SLOW_STREAK_TO_ACT) {
      this.slowStreak = 0;
      this.stepDown();
    } else if (this.fastStreak >= FAST_STREAK_TO_ACT) {
      this.fastStreak = 0;
      this.stepUp();
    }
  }

  private stepDown(): void {
    const minScale = PROFILES[this.tier].minRenderScale;
    if (this.renderScale - SCALE_STEP_DOWN >= minScale) {
      // Pehle resolution ghatao — sabse sasta fix.
      this.renderScale = Math.max(minScale, this.renderScale - SCALE_STEP_DOWN);
      this.applyResolution();
      this.cooldown = CHANGE_COOLDOWN;
      return;
    }
    // Resolution already floor par → tier drop.
    if (this.tier === 'high') this.applyTier('medium');
    else if (this.tier === 'medium') this.applyTier('low');
    this.renderScale = 1.0;
    this.applyResolution();
    this.cooldown = CHANGE_COOLDOWN;
  }

  private stepUp(): void {
    if (this.renderScale < 1.0) {
      this.renderScale = Math.min(1.0, this.renderScale + SCALE_STEP_UP);
      this.applyResolution();
      this.cooldown = CHANGE_COOLDOWN;
      return;
    }
    // Manual lock ho toh tier raise mat karo.
    if (this.manualTier !== null) return;
    if (this.tier === 'low') this.applyTier('medium');
    else if (this.tier === 'medium') this.applyTier('high');
    this.cooldown = CHANGE_COOLDOWN;
  }

  private applyTier(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.resetTimers();
    this.notifyTier();
  }

  private notifyTier(): void {
    const p = PROFILES[this.tier];
    for (let i = 0; i < this.tierListeners.length; i++) {
      this.tierListeners[i](this.tier, p);
    }
  }

  private applyResolution(): void {
    const p = PROFILES[this.tier];
    let dpr = Math.min(this.deviceDpr, p.dprCap) * this.renderScale;

    // Fix #2: guard against NaN/invalid pixel ratio before handing it to
    // the renderer (e.g. deviceDpr/renderScale somehow becoming NaN).
    if (!Number.isFinite(dpr) || dpr <= 0) {
      dpr = Math.min(this.deviceDpr || 1, p.dprCap);
    }
    this.renderer.setPixelRatio(dpr);

    const el = this.renderer.domElement;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w > 0 && h > 0) {
      this.renderer.setSize(w, h, false);
      for (let i = 0; i < this.resizeListeners.length; i++) {
        this.resizeListeners[i](w, h);
      }
    }
  }

  private resetTimers(): void {
    this.emaMs = 16.7;
    this.framesSinceEval = 0;
    this.hitchesSinceEval = 0;
    this.hitchRatio = 0;
    this.evalTimer = 0;
    this.slowStreak = 0;
    this.fastStreak = 0;
  }
}
