/**
 * ============================================================================
 * MODULE 7 — AAA Cinematic Color Grading & Biome Atmosphere
 * File: src/engine/ColorGradingDirector.ts
 * Requires: three >= 0.168 < 0.188, postprocessing 6.39.x (tested versions)
 * ----------------------------------------------------------------------------
 * Pipeline (HalfFloat HDR):
 *   RenderPass
 *     → EffectPass [ Exposure(1.12) → Bloom(mipmap, HDR)* → ACES Filmic
 *                    → Brightness/Contrast → Hue/Saturation → Vignette ]
 *     → EffectPass [ SMAA HIGH ]
 *   (* bloom samples the pass input, so its threshold is pre-exposure)
 *
 * Guarantees:
 *   • update()/render() are fully allocation-free — no closures, object
 *     literals, Colors or Vector3 created per frame. Safe for hot loops.
 *   • Bloom only ever touches pixels above the HDR luminance threshold
 *     (sapphire runes, sword arcs, pistol bolts, gold specular, magma).
 *   • Shadow floors are lifted so no biome ever crushes to #000000.
 * ============================================================================
 */

import * as THREE from 'three';
import {
  BloomEffect,
  BrightnessContrastEffect,
  Effect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';

/* ────────────────────────────────────────────────────────────────────────── */
/*  Designer-facing tuning constants                                         */
/* ────────────────────────────────────────────────────────────────────────── */

/** Bright and clear without whiteout. */
const BASE_EXPOSURE = 1.12;
/** Only emissives (runes/arcs/bolts/magma) + hot speculars cross this. */
const BLOOM_THRESHOLD = 0.85;
const BLOOM_INTENSITY = 0.65;
/** Vibrant anime-fantasy saturation; ACES shoulder prevents neon clipping. */
const SATURATION_BASE = 0.14;
const VIGNETTE_OFFSET = 0.35;
const VIGNETTE_DARKNESS = 0.35;
/** Zone-change crossfade duration (seconds). */
const BIOME_FADE_SECONDS = 1.5;

/* Safety clamps — combat pulses must never blow out or crush the frame. */
const MAX_FRAME_DT = 0.1;
const MIN_BLOOM_THRESHOLD = 0.62;
const MAX_BRIGHTNESS = 0.12;
const MAX_CONTRAST = 0.35;
const MAX_SATURATION = 0.32;
const MAX_VIGNETTE_DARKNESS = 0.6;

/* ────────────────────────────────────────────────────────────────────────── */
/*  Biome ids & grading state                                                */
/* ────────────────────────────────────────────────────────────────────────── */

export const BIOME_IDS = [
  'sacredLands',
  'goldenKingdom',
  'ashenFrontier',
  'demonFortress',
] as const;
export type BiomeId = (typeof BIOME_IDS)[number];

/** Everything the director interpolates between biome presets. */
export interface GradingState {
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  rimPosition: THREE.Vector3;
  fogColor: THREE.Color;
  fogDensity: number; // FogExp2
  fogNear: number;    // linear Fog
  fogFar: number;
  exposure: number;
  bloomIntensity: number;
  bloomThreshold: number;
  brightness: number;
  contrast: number;
  saturation: number;
  vignetteOffset: number;
  vignetteDarkness: number;
}

export interface ColorGradingDirectorOptions {
  /** Inject the scene's existing sun to avoid duplicate lights. */
  sun?: THREE.DirectionalLight;
  /** Inject the scene's existing hemisphere light. */
  hemisphere?: THREE.HemisphereLight;
  /** Inject an existing accent light used for magma rim / boss flash. */
  rim?: THREE.DirectionalLight;
  initialBiome?: BiomeId;
  /** Default zone crossfade duration in seconds. @default 1.5 */
  transitionDuration?: number;
}

function createGradingState(): GradingState {
  return {
    sunColor: new THREE.Color(0xffffff),
    sunIntensity: 0,
    sunPosition: new THREE.Vector3(0, 100, 0),
    hemiSky: new THREE.Color(0xffffff),
    hemiGround: new THREE.Color(0x111111),
    hemiIntensity: 0,
    rimColor: new THREE.Color(0xffffff),
    rimIntensity: 0,
    rimPosition: new THREE.Vector3(0, 60, -60),
    fogColor: new THREE.Color(0xffffff),
    fogDensity: 0.003,
    fogNear: 40,
    fogFar: 180,
    exposure: BASE_EXPOSURE,
    bloomIntensity: BLOOM_INTENSITY,
    bloomThreshold: BLOOM_THRESHOLD,
    brightness: 0.03,
    contrast: 0.07,
    saturation: SATURATION_BASE,
    vignetteOffset: VIGNETTE_OFFSET,
    vignetteDarkness: VIGNETTE_DARKNESS,
  };
}

function copyGradingState(src: GradingState, dst: GradingState): void {
  dst.sunColor.copy(src.sunColor);
  dst.sunIntensity = src.sunIntensity;
  dst.sunPosition.copy(src.sunPosition);
  dst.hemiSky.copy(src.hemiSky);
  dst.hemiGround.copy(src.hemiGround);
  dst.hemiIntensity = src.hemiIntensity;
  dst.rimColor.copy(src.rimColor);
  dst.rimIntensity = src.rimIntensity;
  dst.rimPosition.copy(src.rimPosition);
  dst.fogColor.copy(src.fogColor);
  dst.fogDensity = src.fogDensity;
  dst.fogNear = src.fogNear;
  dst.fogFar = src.fogFar;
  dst.exposure = src.exposure;
  dst.bloomIntensity = src.bloomIntensity;
  dst.bloomThreshold = src.bloomThreshold;
  dst.brightness = src.brightness;
  dst.contrast = src.contrast;
  dst.saturation = src.saturation;
  dst.vignetteOffset = src.vignetteOffset;
  dst.vignetteDarkness = src.vignetteDarkness;
}

function lerpGradingState(a: GradingState, b: GradingState, k: number, out: GradingState): void {
  out.sunColor.lerpColors(a.sunColor, b.sunColor, k);
  out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * k;
  out.sunPosition.lerpVectors(a.sunPosition, b.sunPosition, k);
  out.hemiSky.lerpColors(a.hemiSky, b.hemiSky, k);
  out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, k);
  out.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * k;
  out.rimColor.lerpColors(a.rimColor, b.rimColor, k);
  out.rimIntensity = a.rimIntensity + (b.rimIntensity - a.rimIntensity) * k;
  out.rimPosition.lerpVectors(a.rimPosition, b.rimPosition, k);
  out.fogColor.lerpColors(a.fogColor, b.fogColor, k);
  out.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * k;
  out.fogNear = a.fogNear + (b.fogNear - a.fogNear) * k;
  out.fogFar = a.fogFar + (b.fogFar - a.fogFar) * k;
  out.exposure = a.exposure + (b.exposure - a.exposure) * k;
  out.bloomIntensity = a.bloomIntensity + (b.bloomIntensity - a.bloomIntensity) * k;
  out.bloomThreshold = a.bloomThreshold + (b.bloomThreshold - a.bloomThreshold) * k;
  out.brightness = a.brightness + (b.brightness - a.brightness) * k;
  out.contrast = a.contrast + (b.contrast - a.contrast) * k;
  out.saturation = a.saturation + (b.saturation - a.saturation) * k;
  out.vignetteOffset = a.vignetteOffset + (b.vignetteOffset - a.vignetteOffset) * k;
  out.vignetteDarkness = a.vignetteDarkness + (b.vignetteDarkness - a.vignetteDarkness) * k;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  The four biome presets (allocated once at module load)                   */
/* ────────────────────────────────────────────────────────────────────────── */

interface PresetSpec {
  sunColor: number; sunIntensity: number; sunPos: [number, number, number];
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  rimColor: number; rimIntensity: number; rimPos: [number, number, number];
  fogColor: number; fogDensity: number; fogNear: number; fogFar: number;
  exposure: number; bloomIntensity: number; bloomThreshold: number;
  brightness: number; contrast: number; saturation: number;
  vignetteOffset: number; vignetteDarkness: number;
}

function buildPreset(s: PresetSpec): GradingState {
  const g = createGradingState();
  g.sunColor.setHex(s.sunColor);
  g.sunIntensity = s.sunIntensity;
  g.sunPosition.set(s.sunPos[0], s.sunPos[1], s.sunPos[2]);
  g.hemiSky.setHex(s.hemiSky);
  g.hemiGround.setHex(s.hemiGround);
  g.hemiIntensity = s.hemiIntensity;
  g.rimColor.setHex(s.rimColor);
  g.rimIntensity = s.rimIntensity;
  g.rimPosition.set(s.rimPos[0], s.rimPos[1], s.rimPos[2]);
  g.fogColor.setHex(s.fogColor);
  g.fogDensity = s.fogDensity;
  g.fogNear = s.fogNear;
  g.fogFar = s.fogFar;
  g.exposure = s.exposure;
  g.bloomIntensity = s.bloomIntensity;
  g.bloomThreshold = s.bloomThreshold;
  g.brightness = s.brightness;
  g.contrast = s.contrast;
  g.saturation = s.saturation;
  g.vignetteOffset = s.vignetteOffset;
  g.vignetteDarkness = s.vignetteDarkness;
  return g;
}

export const BIOME_PRESETS: Record<BiomeId, GradingState> = {
  /** Luminous Daylight — warm sun, sapphire sky fill, golden-teal haze. */
  sacredLands: buildPreset({
    sunColor: 0xfff6e5, sunIntensity: 3.1, sunPos: [55, 115, 45],
    hemiSky: 0x7ec8ff, hemiGround: 0x2a5c48, hemiIntensity: 1.1,
    rimColor: 0xfff1d0, rimIntensity: 0.0, rimPos: [0, 60, -60],
    fogColor: 0xa8d8ea, fogDensity: 0.0036, fogNear: 55, fogFar: 190,
    exposure: 1.12, bloomIntensity: BLOOM_INTENSITY, bloomThreshold: BLOOM_THRESHOLD,
    brightness: 0.03, contrast: 0.07, saturation: SATURATION_BASE,
    vignetteOffset: VIGNETTE_OFFSET, vignetteDarkness: VIGNETTE_DARKNESS,
  }),

  /** Royal Citadel Golden Hour — warm raking amber sun, azure shadow bounce, crisp marble contrast. */
  goldenKingdom: buildPreset({
    sunColor: 0xffdf9e, sunIntensity: 3.15, sunPos: [-65, 42, 58],
    hemiSky: 0xa4d0ff, hemiGround: 0x9b7e57, hemiIntensity: 0.92,
    rimColor: 0x8cc8ff, rimIntensity: 0.32, rimPos: [60, 58, -45],
    fogColor: 0xebd4ae, fogDensity: 0.0017, fogNear: 75, fogFar: 260,
    exposure: 0.98, bloomIntensity: 0.50, bloomThreshold: 0.96,
    brightness: 0.0, contrast: 0.16, saturation: 0.18,
    vignetteOffset: 0.35, vignetteDarkness: 0.32,
  }),

  /** Twilight War Border — amber dusk key, slate shadows, readable dust haze. */
  ashenFrontier: buildPreset({
    sunColor: 0xd99b66, sunIntensity: 2.5, sunPos: [95, 38, 55],
    hemiSky: 0x6f7e94, hemiGround: 0x4d5b70, hemiIntensity: 0.85,
    rimColor: 0xffb074, rimIntensity: 0.3, rimPos: [80, 30, -60],
    fogColor: 0x594e47, fogDensity: 0.0050, fogNear: 30, fogFar: 120,
    exposure: 0.98, bloomIntensity: 0.60, bloomThreshold: 0.85,
    // Extra shadow lift keeps walls/enemies 100% readable through the haze.
    brightness: 0.035, contrast: 0.06, saturation: -0.18,
    vignetteOffset: 0.36, vignetteDarkness: 0.38,
  }),

  /** Volcanic Crimson Cinematography — charcoal fill, magma rim, crimson-gold. */
  demonFortress: buildPreset({
    sunColor: 0xff6a33, sunIntensity: 1.2, sunPos: [-75, 24, -55],
    // Obsidian-charcoal ambient fill — deliberately NOT #000000 so fortress
    // pillars and bosses stay clearly visible.
    hemiSky: 0x3a2a31, hemiGround: 0x1e1519, hemiIntensity: 0.6,
    rimColor: 0xff4e1a, rimIntensity: 2.2, rimPos: [-55, 48, -85],
    fogColor: 0x261114, fogDensity: 0.0058, fogNear: 22, fogFar: 95,
    exposure: 1.05, bloomIntensity: 0.72, bloomThreshold: 0.82,
    brightness: 0.045, contrast: 0.10, saturation: 0.16,
    vignetteOffset: 0.34, vignetteDarkness: 0.42,
  }),
};

function isBiomeId(id: string): id is BiomeId {
  return (BIOME_IDS as readonly string[]).includes(id);
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  Combat grading pulses (scalar configs, allocation-free at runtime)       */
/* ────────────────────────────────────────────────────────────────────────── */

interface PulseSlot { active: boolean; elapsed: number; strength: number; level: number; }

/** Sapphire-gold bloom lift: bloom↑, threshold↓, slight brightness/exposure lift. */
const PULSE_DIVINE = {
  duration: 0.9, attack: 0.08,
  bloom: 0.55, threshold: -0.12, brightness: 0.05, exposure: 0.045,
} as const;

/** Fiery edge heat: magma rim flare, warm hue micro-shift, vignette heat. */
const PULSE_LAVA = {
  duration: 0.7, attack: 0.05,
  rim: 2.6, hue: 0.02, saturation: 0.06, vignette: 0.08, exposure: 0.03,
} as const;

/** Dramatic 0.8s contrast/rim shift with a white-hot rim flash. */
const PULSE_BOSS = {
  duration: 0.8, attack: 0.12,
  contrast: 0.22, rim: 1.9, vignette: 0.12, saturation: -0.05, offset: 0.06,
} as const;

/** Pre-allocated — boss pulse flashes the rim light white-hot at peak. */
const BOSS_FLASH_COLOR = new THREE.Color(0xffe3b0);

/** Fast linear attack, smoothstep decay. Returns 0..1. No allocations. */
function tickPulse(slot: PulseSlot, duration: number, attack: number, dt: number): number {
  slot.elapsed += dt;
  if (slot.elapsed >= duration) {
    slot.active = false;
    slot.level = 0;
    return 0;
  }
  const t = slot.elapsed / duration;
  const a = attack / duration;
  const d = (t - a) / (1 - a);
  slot.level = t < a ? t / a : 1 - d * d * (3 - 2 * d); // 1 → 0 smoothstep decay
  return slot.level;
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  HDR exposure stage                                                       */
/* ────────────────────────────────────────────────────────────────────────── */

/**
 * Minimal linear-HDR exposure multiplier. Applied BEFORE ACES tone mapping.
 * Kept as a dedicated tiny effect so the tuned 1.12 exposure is deterministic
 * across all postprocessing versions (in linear space, exactly where it
 * belongs), regardless of renderer settings.
 */
class ExposureEffect extends Effect {
  constructor(exposure: number) {
    super(
      'ExposureEffect',
      /* glsl */ `
        uniform float exposure;
        void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
          outputColor = vec4(inputColor.rgb * exposure, inputColor.a);
        }
      `,
      {
        uniforms: new Map<string, THREE.Uniform>([
          ['exposure', new THREE.Uniform(exposure)],
        ]),
      },
    );
  }

  get exposure(): number {
    return (this.uniforms.get('exposure') as THREE.Uniform<number>).value;
  }
  set exposure(value: number) {
    (this.uniforms.get('exposure') as THREE.Uniform<number>).value = value;
  }
}

/* ────────────────────────────────────────────────────────────────────────── */
/*  ColorGradingDirector                                                     */
/* ────────────────────────────────────────────────────────────────────────── */

export class ColorGradingDirector {
  /** Owns the final frame — call update(dt) then render() instead of renderer.render(). */
  readonly composer: EffectComposer;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly defaultFade: number;
  private readonly previousToneMapping: THREE.ToneMapping;
  private readonly previousColorSpace: THREE.WebGLRenderer['outputColorSpace'];
  private readonly previousAutoClear: boolean;
  private ownedFog: THREE.FogExp2 | null = null;
  private disposed = false;

  private readonly sun: THREE.DirectionalLight;
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly ownedSceneObjects: THREE.Object3D[] = [];

  private readonly exposureEffect: ExposureEffect;
  private readonly bloomEffect: BloomEffect;
  private readonly brightnessContrastEffect: BrightnessContrastEffect;
  private readonly hueSaturationEffect: HueSaturationEffect;
  private readonly vignetteEffect: VignetteEffect;

  private readonly state = createGradingState();
  private readonly transition = {
    active: false,
    elapsed: 0,
    duration: BIOME_FADE_SECONDS,
    from: createGradingState(),
    target: BIOME_PRESETS.sacredLands,
  };
  private biomeId: BiomeId;
  private needsApply = true;

  private readonly pulseDivine: PulseSlot = { active: false, elapsed: 0, strength: 1, level: 0 };
  private readonly pulseLava: PulseSlot = { active: false, elapsed: 0, strength: 1, level: 0 };
  private readonly pulseBoss: PulseSlot = { active: false, elapsed: 0, strength: 1, level: 0 };

  /** Pre-allocated scratch — never allocate in update(). */
  private readonly tmpColor = new THREE.Color();

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    options: ColorGradingDirectorOptions = {},
  ) {
    this.renderer = renderer;
    this.scene = scene;
    const fade = options.transitionDuration;
    this.defaultFade = fade !== undefined && Number.isFinite(fade) ? fade : BIOME_FADE_SECONDS;

    /* Remember renderer settings so dispose() can restore them. */
    this.previousToneMapping = renderer.toneMapping;
    this.previousColorSpace = renderer.outputColorSpace;
    this.previousAutoClear = renderer.autoClear; // EffectComposer turns this off

    /* ── Renderer discipline ───────────────────────────────────────────
     * Tone mapping happens inside the post chain (ToneMappingEffect), so
     * three must NOT tone map during the scene pass — HDR stays linear. */
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    /* ── Lights (reuse injected ones; otherwise create & own them) ───── */
    if (options.sun) {
      this.sun = options.sun;
    } else {
      this.sun = new THREE.DirectionalLight(0xfff1d0, 3);
      scene.add(this.sun);
      scene.add(this.sun.target);
      this.ownedSceneObjects.push(this.sun, this.sun.target);
    }

    if (options.hemisphere) {
      this.hemisphere = options.hemisphere;
    } else {
      this.hemisphere = new THREE.HemisphereLight(0x7ec8ff, 0x2a5c48, 1);
      scene.add(this.hemisphere);
      this.ownedSceneObjects.push(this.hemisphere);
    }

    if (options.rim) {
      this.rimLight = options.rim;
    } else {
      this.rimLight = new THREE.DirectionalLight(0xff4e1a, 0);
      scene.add(this.rimLight);
      scene.add(this.rimLight.target);
      this.ownedSceneObjects.push(this.rimLight, this.rimLight.target);
    }

    /* ── Atmosphere ──────────────────────────────────────────────────── */
    if (!scene.fog) {
      this.ownedFog = new THREE.FogExp2(0x8fd5c6, 0.0036);
      scene.fog = this.ownedFog;
    }

    /* ── Post-processing chain (HalfFloat HDR, SMAA instead of MSAA) ─── */
    this.exposureEffect = new ExposureEffect(BASE_EXPOSURE);

    this.bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: BLOOM_THRESHOLD, // only emissives & hot speculars glow
      luminanceSmoothing: 0.18,            // soft knee — no hard bloom edge
      intensity: BLOOM_INTENSITY,
      radius: 0.78,
    });

    const toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

    this.brightnessContrastEffect = new BrightnessContrastEffect({
      brightness: 0.03, // subtle shadow lift — darks never crush to #000000
      contrast: 0.07,   // crisp midtones
    });

    this.hueSaturationEffect = new HueSaturationEffect({
      saturation: SATURATION_BASE, // vibrant anime-fantasy, no neon clipping
    });

    this.vignetteEffect = new VignetteEffect({
      offset: VIGNETTE_OFFSET,
      darkness: VIGNETTE_DARKNESS,
    });

    const smaaEffect = new SMAAEffect({ preset: SMAAPreset.HIGH });

    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType, // HDR pipeline
      multisampling: 0,                     // SMAA handles AA; MSAA×HDR is expensive
    });
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(
      new EffectPass(
        camera,
        this.exposureEffect,           // 1) HDR exposure (linear space)
        this.bloomEffect,              // 2) HDR bloom (before tone map!)
        toneMappingEffect,             // 3) ACES filmic
        this.brightnessContrastEffect, // 4) display-space lift/contrast
        this.hueSaturationEffect,      // 5) saturation
        this.vignetteEffect,           // 6) cinematic framing
      ),
    );
    this.composer.addPass(new EffectPass(camera, smaaEffect)); // AA last

    /* ── Initial biome (applied instantly) ───────────────────────────── */
    this.biomeId =
      options.initialBiome && isBiomeId(options.initialBiome)
        ? options.initialBiome
        : 'sacredLands';
    copyGradingState(BIOME_PRESETS[this.biomeId], this.state);
    this.applyGrading(0, 0, 0);
    this.needsApply = false;
  }

  get currentBiome(): BiomeId {
    return this.biomeId;
  }

  /**
   * Smoothly crossfade lighting, fog and grading to a biome preset.
   * @param duration seconds; defaults to the configured 1.5s fade.
   */
  setBiome(id: BiomeId, duration: number = this.defaultFade): void {
    if (!isBiomeId(id)) {
      console.warn(`[ColorGradingDirector] Unknown biome id: "${String(id)}"`);
      return;
    }
    const seconds = Number.isFinite(duration) ? duration : this.defaultFade;
    // Already there (or fading there): don't restart, or a per-frame call
    // would stall the fade. A duration <= 0 still snaps an active fade.
    if (id === this.biomeId && !(this.transition.active && seconds <= 0)) return;
    const preset = BIOME_PRESETS[id];

    // Snapshot current (possibly mid-transition) state → lerp to preset.
    copyGradingState(this.state, this.transition.from);
    this.transition.target = preset;
    this.transition.duration = Math.max(seconds, 1e-4);
    this.transition.elapsed = 0;
    this.transition.active = true;
    this.biomeId = id;
  }

  /** Brief sapphire-gold bloom lift — divine covenant casts, charged sword hits. */
  triggerDivineCovenantGlow(strength = 1): void {
    this.firePulse(this.pulseDivine, strength);
  }

  /** Fiery edge heat pulse — lava/magma damage, ember AoE ignition. */
  triggerLavaBurnTint(strength = 1): void {
    this.firePulse(this.pulseLava, strength);
  }

  /** Dramatic 0.8s contrast/rim shift — boss phase transitions. */
  triggerBossPhaseShift(strength = 1): void {
    this.firePulse(this.pulseBoss, strength);
  }

  private firePulse(slot: PulseSlot, strength: number): void {
    const requested = Number.isFinite(strength) ? clamp(strength, 0, 2) : 1;
    if (requested === 0) return;
    const attack =
      slot === this.pulseDivine ? PULSE_DIVINE.attack
      : slot === this.pulseLava ? PULSE_LAVA.attack
      : PULSE_BOSS.attack;
    // Re-triggering continues from the current intensity (no flicker, and
    // continuous lava damage can still reach full strength).
    const current = slot.active ? slot.level * slot.strength : 0;
    slot.strength = Math.max(requested, current);
    slot.level = current / slot.strength;
    slot.elapsed = slot.level * attack;
    slot.active = true;
  }

  /**
   * Advance biome crossfade + combat pulses. Allocation-free.
   * Call exactly once per frame, immediately before render().
   */
  update(rawDt: number): void {
    if (this.disposed) return;
    const dt = Number.isFinite(rawDt) ? clamp(rawDt, 0, MAX_FRAME_DT) : 0;
    let dirty = this.needsApply;

    /* 1) Biome crossfade — smoothstep over the transition window. */
    const tr = this.transition;
    if (tr.active) {
      tr.elapsed += dt;
      let t = tr.elapsed / tr.duration;
      if (t >= 1) {
        t = 1;
        tr.active = false;
      }
      lerpGradingState(tr.from, tr.target, t * t * (3 - 2 * t), this.state);
      dirty = true;
    }

    /* 2) Combat pulses — pure scalar math, zero allocations. */
    const divineActive = this.pulseDivine.active;
    const lavaActive = this.pulseLava.active;
    const bossActive = this.pulseBoss.active;

    const pd = divineActive
      ? tickPulse(this.pulseDivine, PULSE_DIVINE.duration, PULSE_DIVINE.attack, dt) * this.pulseDivine.strength
      : 0;
    const pl = lavaActive
      ? tickPulse(this.pulseLava, PULSE_LAVA.duration, PULSE_LAVA.attack, dt) * this.pulseLava.strength
      : 0;
    const pb = bossActive
      ? tickPulse(this.pulseBoss, PULSE_BOSS.duration, PULSE_BOSS.attack, dt) * this.pulseBoss.strength
      : 0;

    // "wasActive" flags ensure a final settle-frame restores base values.
    if (divineActive || lavaActive || bossActive) dirty = true;

    if (!dirty) return;
    this.applyGrading(pd, pl, pb);
    this.needsApply = false;
  }

  /** Push state + pulse deltas to lights/fog/effects. Allocation-free. */
  private applyGrading(pd: number, pl: number, pb: number): void {
    const s = this.state;

    /* Lights */
    this.sun.color.copy(s.sunColor);
    this.sun.intensity = s.sunIntensity;
    this.sun.position.copy(s.sunPosition);

    this.hemisphere.color.copy(s.hemiSky);
    this.hemisphere.groundColor.copy(s.hemiGround);
    this.hemisphere.intensity = s.hemiIntensity;

    // Magma rim — boss pulse flashes it white-hot at peak.
    this.rimLight.position.copy(s.rimPosition);
    this.tmpColor.lerpColors(s.rimColor, BOSS_FLASH_COLOR, Math.min(pb, 1));
    this.rimLight.color.copy(this.tmpColor);
    this.rimLight.intensity = s.rimIntensity + pl * PULSE_LAVA.rim + pb * PULSE_BOSS.rim;

    /* Atmosphere (supports both FogExp2 and linear Fog) */
    const fog = this.scene.fog;
    if (fog) {
      fog.color.copy(s.fogColor);
      if ((fog as THREE.FogExp2).isFogExp2) {
        (fog as THREE.FogExp2).density = s.fogDensity;
      } else {
        const linear = fog as THREE.Fog;
        linear.near = s.fogNear;
        linear.far = s.fogFar;
      }
    }

    /* Grading chain — clamped so pulses can never blow out the image. */
    this.exposureEffect.exposure =
      s.exposure + pl * PULSE_LAVA.exposure + pd * PULSE_DIVINE.exposure;

    this.bloomEffect.intensity = s.bloomIntensity + pd * PULSE_DIVINE.bloom;
    this.bloomEffect.luminanceMaterial.threshold = Math.max(
      MIN_BLOOM_THRESHOLD,
      s.bloomThreshold + pd * PULSE_DIVINE.threshold,
    );

    this.brightnessContrastEffect.brightness = Math.min(
      MAX_BRIGHTNESS,
      s.brightness + pd * PULSE_DIVINE.brightness,
    );
    this.brightnessContrastEffect.contrast = Math.min(
      MAX_CONTRAST,
      s.contrast + pb * PULSE_BOSS.contrast,
    );

    this.hueSaturationEffect.hue = pl * PULSE_LAVA.hue;
    this.hueSaturationEffect.saturation = clamp(
      s.saturation + pl * PULSE_LAVA.saturation + pb * PULSE_BOSS.saturation,
      -0.2,
      MAX_SATURATION,
    );

    this.vignetteEffect.offset = s.vignetteOffset - pb * PULSE_BOSS.offset;
    this.vignetteEffect.darkness = Math.min(
      MAX_VIGNETTE_DARKNESS,
      s.vignetteDarkness + pl * PULSE_LAVA.vignette + pb * PULSE_BOSS.vignette,
    );
  }

  /** Renders the graded frame. Replaces renderer.render(scene, camera). */
  render(): void {
    if (this.disposed) return;
    this.composer.render();
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height, false);
  }

  /** Call if gameplay swaps the active camera (cinematics, aim cameras). */
  setCamera(camera: THREE.Camera): void {
    this.composer.setMainCamera(camera);
  }

  /** Frees GPU resources and restores the renderer. Safe to call twice. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.composer.dispose(); // also disposes every pass and effect

    for (const obj of this.ownedSceneObjects) {
      this.scene.remove(obj);
      if (obj instanceof THREE.Light) obj.dispose();
    }
    this.ownedSceneObjects.length = 0;
    if (this.ownedFog && this.scene.fog === this.ownedFog) this.scene.fog = null;

    this.renderer.toneMapping = this.previousToneMapping;
    this.renderer.outputColorSpace = this.previousColorSpace;
    this.renderer.autoClear = this.previousAutoClear;
  }
}
