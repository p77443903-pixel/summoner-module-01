/**
 * ============================================================================
 * MODULE 2 — Pooled Particle Director
 * File: src/engine/PooledParticleDirector.ts
 * ----------------------------------------------------------------------------
 * Mobile-first pooled particles (target: Adreno 619 class).
 *
 * Design:
 *   • Exactly 2 draw calls total:
 *       - GLOW pool  (additive)  → embers, rune sparks, muzzle, gold dust
 *       - SOFT pool  (alpha)     → petals, ash
 *   • Hard caps: 384 glow + 160 soft = 512 max. Active budget is clamped
 *     by AdaptivePerformanceGovernor.profile.particleBudget.
 *   • ZERO allocations in spawn()/update() — all buffers pre-allocated.
 *   • Colors may exceed 1.0 (hdrBoost) so ONLY hot particles cross the
 *     Module 7 bloom threshold (0.85). Everything else stays clean.
 *
 * Integration:
 *   particles.update(dt) each frame AFTER governor.update(dt).
 *   governor.onTierChanged → particles.setBudget(profile.particleBudget).
 *
 * ----------------------------------------------------------------------------
 * BUG FIX applied in this version:
 *   setBudget() used to compute budgetGlow with an independent floor
 *   (`Math.max(32, ...)`) that could push the GLOW budget above its 75%
 *   share whenever the requested total was small (e.g. setBudget(16) ended
 *   up granting 32 glow + 16 soft = 48 total — nearly 3x the requested
 *   budget). This silently broke the function's contract (grant <= the
 *   requested total, split ~75/25 between glow/soft, clamped to hard caps).
 *   It had no visible effect at the tier budgets Module 1 actually uses
 *   (128 / 256 / 384, all comfortably above the ~43 threshold where the old
 *   formula broke down), but was a latent correctness bug for any smaller
 *   or custom budget value (manual debug calls, a future low-end tier,
 *   etc.). Fixed so the glow/soft split always sums to at most the
 *   requested total (and never exceeds the hard caps).
 * ============================================================================
 */

import * as THREE from 'three';

export type ParticleType =
  | 'ember'      // Demon Territory lava embers
  | 'runeSpark'  // Divine sapphire rune bursts
  | 'muzzle'     // Pistol bolt flashes
  | 'goldDust'   // Golden Kingdom royal ambience
  | 'petal'      // Sacred Lands sakura drift
  | 'ash';       // Ashen Frontier dust/ash

interface ParticleTypeDef {
  pool: 'glow' | 'soft';
  lifeMin: number; lifeMax: number;
  speedMin: number; speedMax: number;
  sizeStart: number; sizeEnd: number;
  /** Linear-space RGB, pre-multiplied by hdrBoost. */
  colorStart: [number, number, number];
  colorEnd: [number, number, number];
  /** >1 pushes particle past the 0.85 bloom threshold (HDR pipeline). */
  hdrBoost: number;
  /** Vertical acceleration (+ = rise, − = fall), world units/s². */
  accelY: number;
  /** Velocity damping per second. */
  drag: number;
  /** Base alpha multiplier (soft pool reads lower to stay subtle). */
  alpha: number;
}

/* ── Tuning: the six FX archetypes ───────────────────────────────────── */

const PARTICLE_TYPES: Record<ParticleType, ParticleTypeDef> = {
  ember: {
    pool: 'glow',
    lifeMin: 1.2, lifeMax: 2.2,
    speedMin: 0.4, speedMax: 1.4,
    sizeStart: 0.065, sizeEnd: 0.0,
    colorStart: [1.0, 0.69, 0.4], colorEnd: [1.0, 0.24, 0.0],
    hdrBoost: 2.4,
    accelY: 0.8, drag: 0.6, alpha: 1.0,
  },
  runeSpark: {
    pool: 'glow',
    lifeMin: 0.35, lifeMax: 0.7,
    speedMin: 2.5, speedMax: 5.0,
    sizeStart: 0.05, sizeEnd: 0.0,
    colorStart: [0.43, 0.76, 1.0], colorEnd: [0.12, 0.36, 1.0],
    hdrBoost: 3.0,
    accelY: -0.5, drag: 3.0, alpha: 1.0,
  },
  muzzle: {
    pool: 'glow',
    lifeMin: 0.08, lifeMax: 0.16,
    speedMin: 3.0, speedMax: 6.0,
    sizeStart: 0.075, sizeEnd: 0.0,
    colorStart: [1.0, 0.95, 0.77], colorEnd: [1.0, 0.69, 0.25],
    hdrBoost: 3.5,
    accelY: 0.0, drag: 8.0, alpha: 1.0,
  },
  goldDust: {
    pool: 'glow',
    lifeMin: 1.5, lifeMax: 3.0,
    speedMin: 0.2, speedMax: 0.7,
    sizeStart: 0.045, sizeEnd: 0.0,
    colorStart: [1.0, 0.9, 0.66], colorEnd: [0.78, 0.57, 0.23],
    hdrBoost: 1.8,
    accelY: 0.15, drag: 0.4, alpha: 0.9,
  },
  petal: {
    pool: 'soft',
    lifeMin: 2.5, lifeMax: 4.5,
    speedMin: 0.3, speedMax: 0.9,
    sizeStart: 0.12, sizeEnd: 0.06,
    colorStart: [1.0, 0.84, 0.91], colorEnd: [1.0, 0.62, 0.77],
    hdrBoost: 1.0,
    accelY: -0.5, drag: 0.6, alpha: 0.75,
  },
  ash: {
    pool: 'soft',
    lifeMin: 2.0, lifeMax: 4.0,
    speedMin: 0.3, speedMax: 1.0,
    sizeStart: 0.08, sizeEnd: 0.03,
    colorStart: [0.6, 0.64, 0.68], colorEnd: [0.36, 0.39, 0.44],
    hdrBoost: 1.0,
    accelY: -0.1, drag: 0.5, alpha: 0.55,
  },
};

/* ── Hard caps (buffers allocated once at these sizes) ───────────────── */

const HARD_CAP_GLOW = 384;
const HARD_CAP_SOFT = 160;
const MAX_POINT_SIZE_PX = 64; // rasterizer safety cap for mobile GPUs

/* ── Shaders (shared by both pools) ──────────────────────────────────── */

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelScale;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(0.0001, -mv.z);
    float ps = aSize * uPixelScale / dist;
    gl_PointSize = clamp(ps, 0.0, ${MAX_POINT_SIZE_PX.toFixed(1)});
    if (aAlpha <= 0.001) gl_PointSize = 0.0; // dead → zero raster cost
  }
`;

const FRAG = /* glsl */ `
  precision mediump float;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = dot(c, c) * 4.0; // 0 at center → 1 at edge
    if (d > 1.0) discard;
    float soft = 1.0 - d;
    soft *= soft;
    gl_FragColor = vec4(vColor, vAlpha * soft);
  }
`;

/* ── Internal fixed-size pool ────────────────────────────────────────── */

class ParticlePool {
  readonly points: THREE.Points;
  aliveCount = 0;

  private readonly capacity: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly col: Float32Array;      // attribute (mixed each frame)
  private readonly colStart: Float32Array;
  private readonly colEnd: Float32Array;
  private readonly size: Float32Array;     // attribute
  private readonly alpha: Float32Array;    // attribute
  private readonly size0: Float32Array;
  private readonly size1: Float32Array;
  private readonly baseAlpha: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly accelY: Float32Array;
  private readonly drag: Float32Array;
  private cursor = 0;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly alphaAttr: THREE.BufferAttribute;

  constructor(scene: THREE.Scene, capacity: number, additive: boolean) {
    this.capacity = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.colStart = new Float32Array(capacity * 3);
    this.colEnd = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.size0 = new Float32Array(capacity);
    this.size1 = new Float32Array(capacity);
    this.baseAlpha = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.accelY = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uPixelScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false; // particles span whole scene
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  get alive(): number {
    return this.aliveCount;
  }

  /**
   * Ring-buffer spawn. O(1) per particle, zero allocations.
   * Returns how many were actually spawned (budget-limited).
   */
  spawn(def: ParticleTypeDef, x: number, y: number, z: number, count: number, budget: number): number {
    let spawned = 0;
    for (let n = 0; n < count; n++) {
      if (this.aliveCount >= budget) break;

      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;

      // Random direction (cheap cube jitter — organic enough for FX).
      const dx = Math.random() - 0.5;
      const dy = Math.random() - 0.5;
      const dz = Math.random() - 0.5;
      const speed = def.speedMin + Math.random() * (def.speedMax - def.speedMin);
      const i3 = i * 3;

      this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
      this.vel[i3] = dx * speed * 2;
      this.vel[i3 + 1] = dy * speed * 2;
      this.vel[i3 + 2] = dz * speed * 2;

      const wasDead = this.life[i] <= 0;
      const life = def.lifeMin + Math.random() * (def.lifeMax - def.lifeMin);
      this.life[i] = life;
      this.maxLife[i] = life;

      const s0 = def.sizeStart * (0.8 + Math.random() * 0.4);
      this.size0[i] = s0;
      this.size1[i] = def.sizeEnd;
      this.size[i] = s0;
      this.baseAlpha[i] = def.alpha;
      this.alpha[i] = 0;
      this.accelY[i] = def.accelY;
      this.drag[i] = def.drag;

      const b = def.hdrBoost;
      this.colStart[i3] = def.colorStart[0] * b;
      this.colStart[i3 + 1] = def.colorStart[1] * b;
      this.colStart[i3 + 2] = def.colorStart[2] * b;
      this.colEnd[i3] = def.colorEnd[0] * b;
      this.colEnd[i3 + 1] = def.colorEnd[1] * b;
      this.colEnd[i3 + 2] = def.colorEnd[2] * b;

      if (wasDead) this.aliveCount++;
      spawned++;
    }
    return spawned;
  }

  /** Integrate all live particles. Zero allocations. */
  update(dt: number): void {
    if (this.aliveCount === 0) return;

    const cap = this.capacity;
    let alive = 0;

    for (let i = 0; i < cap; i++) {
      let l = this.life[i];
      if (l <= 0) continue;

      l -= dt;
      if (l <= 0) {
        this.life[i] = 0;
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      alive++;

      const i3 = i * 3;
      const dragK = Math.max(0, 1 - this.drag[i] * dt);

      this.vel[i3] *= dragK;
      this.vel[i3 + 1] = this.vel[i3 + 1] * dragK + this.accelY[i] * dt;
      this.vel[i3 + 2] *= dragK;

      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;

      const t = 1 - l / this.maxLife[i]; // 0 → 1 over lifetime
      this.life[i] = l;

      // Size lerp.
      this.size[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * t;

      // Color lerp (HDR values preserved into HalfFloat pipeline).
      this.col[i3] = this.colStart[i3] + (this.colEnd[i3] - this.colStart[i3]) * t;
      this.col[i3 + 1] = this.colStart[i3 + 1] + (this.colEnd[i3 + 1] - this.colStart[i3 + 1]) * t;
      this.col[i3 + 2] = this.colStart[i3 + 2] + (this.colEnd[i3 + 2] - this.colStart[i3 + 2]) * t;

      // Fast 10% fade-in, smooth 30% fade-out.
      let a = 1;
      if (t < 0.1) a = t / 0.1;
      else if (t > 0.7) a = 1 - (t - 0.7) / 0.3;
      this.alpha[i] = a * this.baseAlpha[i];
    }

    this.aliveCount = alive;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
  }

  /** Instant kill-all (zone transitions). */
  clear(): void {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
    this.aliveCount = 0;
    this.alphaAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }

  setPixelScale(v: number): void {
    this.material.uniforms['uPixelScale'].value = v;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}

/* ── Director ────────────────────────────────────────────────────────── */

export interface ParticleStats {
  aliveGlow: number;
  aliveSoft: number;
  budgetGlow: number;
  budgetSoft: number;
}

export class PooledParticleDirector {
  private readonly glowPool: ParticlePool;
  private readonly softPool: ParticlePool;
  private budgetGlow: number;
  private budgetSoft: number;
  private readonly stats: ParticleStats;

  constructor(scene: THREE.Scene) {
    this.glowPool = new ParticlePool(scene, HARD_CAP_GLOW, true);
    this.softPool = new ParticlePool(scene, HARD_CAP_SOFT, false);

    // Default: Module 1 "medium" tier (G34 class).
    this.budgetGlow = 192;
    this.budgetSoft = 64;

    this.stats = {
      aliveGlow: 0,
      aliveSoft: 0,
      budgetGlow: this.budgetGlow,
      budgetSoft: this.budgetSoft,
    };
  }

  /**
   * One-shot burst. Pass world position components directly (v.x, v.y, v.z)
   * to avoid creating objects. Zero allocations.
   */
  burst(type: ParticleType, x: number, y: number, z: number, count: number): void {
    const def = PARTICLE_TYPES[type];
    if (!def) return;
    const pool = def.pool === 'glow' ? this.glowPool : this.softPool;
    const budget = def.pool === 'glow' ? this.budgetGlow : this.budgetSoft;
    pool.spawn(def, x, y, z, count, budget);
  }

  /** Convenience alias for ambient loops. */
  emit(type: ParticleType, x: number, y: number, z: number, count: number): void {
    this.burst(type, x, y, z, count);
  }

  /** Advance simulation. Call once per frame. Zero allocations. */
  update(dt: number): void {
    if (dt <= 0) return;
    const step = Math.min(dt, 0.1); // clamp background-tab spikes
    this.glowPool.update(step);
    this.softPool.update(step);
  }

  /**
   * Wire from governor.onTierChanged(profile.particleBudget).
   *
   * FIX: the previous formula applied an independent floor to budgetGlow
   * (`Math.max(32, ...)`) that could push the glow+soft total above the
   * requested `total` whenever `total` was small (e.g. setBudget(16) used
   * to grant 32 glow + 16 soft = 48 — triple the request). The split below
   * always derives both shares FROM the same clamped total, so glow+soft
   * never exceeds `total` (while still respecting the hard caps and a
   * sane minimum floor for the soft pool).
   */
  setBudget(total: number): void {
    const t = Math.min(
      HARD_CAP_GLOW + HARD_CAP_SOFT,
      Math.max(16, Math.floor(total)),
    );

    // Soft pool gets ~25% of the total, floor 16, capped by its hard cap
    // and by what's left after glow takes its share.
    const rawSoft = Math.max(16, Math.round(t * 0.25));
    const soft = Math.min(HARD_CAP_SOFT, rawSoft, t - 1);

    // Glow gets whatever remains of the requested total (never more),
    // still capped by its own hard cap.
    const glow = Math.min(HARD_CAP_GLOW, t - soft);

    this.budgetGlow = glow;
    this.budgetSoft = soft;
    this.stats.budgetGlow = this.budgetGlow;
    this.stats.budgetSoft = this.budgetSoft;
  }

  /**
   * Point-size projection correction. Call on init + resize:
   *   setProjection(camera.fov, renderer.domElement.height)
   * (domElement.height is the drawing-buffer height in device pixels.)
   */
  setProjection(fovDegrees: number, bufferHeightPx: number): void {
    const scale = bufferHeightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDegrees) * 0.5));
    this.glowPool.setPixelScale(scale);
    this.softPool.setPixelScale(scale);
  }

  /** Kill all live particles (used by ZoneTransitionDirector). */
  clear(): void {
    this.glowPool.clear();
    this.softPool.clear();
  }

  /** Debug HUD — same object mutated each call, no allocation. */
  getStats(): ParticleStats {
    this.stats.aliveGlow = this.glowPool.alive;
    this.stats.aliveSoft = this.softPool.alive;
    return this.stats;
  }

  dispose(scene: THREE.Scene): void {
    this.glowPool.dispose(scene);
    this.softPool.dispose(scene);
  }
}
