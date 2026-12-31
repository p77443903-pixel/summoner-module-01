import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ColorGradingDirector } from '../engine/ColorGradingDirector.ts';
import { AdaptivePerformanceGovernor } from '../engine/AdaptivePerformanceGovernor.ts';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { BIOME_PRESETS } from '../config/biomeConfig.js';

const DIRECTOR_BIOME_MAP = {
  sacred_lands: 'sacredLands',
  golden_kingdom: 'goldenKingdom',
  ashen_frontier: 'ashenFrontier',
  demon_territory: 'demonFortress',
  sacredLands: 'sacredLands',
  goldenKingdom: 'goldenKingdom',
  ashenFrontier: 'ashenFrontier',
  demonFortress: 'demonFortress',
};

/**
 * SUMMONER — Module 01: Mobile-First AAA Renderer Pipeline
 * Automatically detects Android/touch mobile GPUs and engages a silky-fast 60 FPS path:
 *  - Mobile (Android APK / touch): 1.0x DPR, direct WebGLRender (zero HalfFloat FBO / SMAA / bloom stall),
 *    native ACESFilmicToneMapping, fast 512px PCFShadowMap (d=34), lightweight biome skyDome shader.
 *  - Desktop: Uploaded ColorGradingDirector (HalfFloat HDR + Exposure + Mipmap Bloom + ACES_FILMIC +
 *    Brightness/Contrast + Hue/Saturation + Vignette + SMAA HIGH + 4 biome presets & combat pulses),
 *    with safe fallback to standard EffectComposer if HalfFloat FBO creation fails.
 */

export const IS_MOBILE_GPU = typeof navigator !== 'undefined' && (
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
  (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches)
);

export class EnginePipeline {
  constructor(canvas, materialLib) {
    this.canvas = canvas;
    this.materialLib = materialLib;
    this.isMobile = IS_MOBILE_GPU;
    this.currentBiome = BIOME_PRESETS.sacred_lands;
    this.targetBiome = BIOME_PRESETS.sacred_lands;
    this.colorDirector = null;
    this.governor = null;
    this._mobileLavaFlash = 0;
    this._mobileDivineFlash = 0;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.currentBiome.fogColor, this.currentBiome.fogDensity);

    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);

    this.camera = new THREE.PerspectiveCamera(
      BALANCE_CONFIG.camera.fov,
      width / height,
      BALANCE_CONFIG.camera.near,
      this.isMobile ? 950 : BALANCE_CONFIG.camera.far
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.isMobile, // Native MSAA on mobile fast-path; SMAA on desktop composer
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    const dprCap = this.isMobile ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.currentBiome.exposure ?? BALANCE_CONFIG.rendering.toneMappingExposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;

    this._pmrem = new THREE.PMREMGenerator(this.renderer);
    this._pmrem.compileEquirectangularShader();
    this._hdrLoader = new HDRLoader();

    this._cTmp = new THREE.Color();
    this._vTmp = new THREE.Vector3();

    this._setupIBL();
    this._setupLights();
    this._setupSky();
    if (!this.isMobile) {
      this._setupPostProcessing(width, height);
    }

    // Single resize & dynamic resolution driver (lock mobile tier to 'low' so DPR stays <= 1.0 & shadow <= 512)
    this.governor = new AdaptivePerformanceGovernor(this.renderer, this.isMobile ? 'low' : 'medium');
    if (this.isMobile) {
      this.governor.setTier('low');
    }
    this._lastShadowSize = this.keyLight.shadow.mapSize.x;
    this.governor.onResize((w, h) => this._handleResize(w, h));
    this.governor.onTierChanged((_tier, profile) => {
      const targetSize = this.isMobile ? Math.min(512, profile.shadowMapSize) : profile.shadowMapSize;
      if (targetSize !== this._lastShadowSize) {
        this._lastShadowSize = targetSize;
        if (this.keyLight.shadow.map) {
          this.keyLight.shadow.map.dispose();
          this.keyLight.shadow.map = null;
        }
        this.keyLight.shadow.mapSize.setScalar(targetSize);
        this.keyLight.shadow.needsUpdate = true;
      }
    });
  }

  _setupIBL() {
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this._pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.36;
    roomEnv.dispose();
  }

  loadHDREnvironment(url) {
    return new Promise((resolve, reject) => {
      this._hdrLoader.load(
        url,
        (texture) => {
          const envRT = this._pmrem.fromEquirectangular(texture);
          texture.dispose();
          this.envRenderTarget?.dispose();
          this.envRenderTarget = envRT;
          this.scene.environment = envRT.texture;
          resolve(envRT);
        },
        undefined,
        reject
      );
    });
  }

  _setupLights() {
    const b = this.currentBiome;

    this.hemiLight = new THREE.HemisphereLight(b.hemiSky, b.hemiGround, b.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(b.sunColor, b.sunIntensity);
    this.keyLight.position.set(...b.sunPos);
    this.keyLight.castShadow = true;
    const smSize = this.isMobile ? 512 : BALANCE_CONFIG.rendering.shadowMapSize;
    this.keyLight.shadow.mapSize.set(smSize, smSize);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = this.isMobile ? 240 : 320;
    const d = this.isMobile ? 34 : 48;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.08;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // On mobile, boost hemisphere subtly instead of stacking extra directional fill lights per pixel
    this.fillLight = new THREE.DirectionalLight(b.fillColor, this.isMobile ? 0 : b.fillIntensity);
    this.fillLight.position.set(-70, 50, -60);
    if (!this.isMobile) this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(b.rimColor, b.rimIntensity);
    this.rimLight.position.set(-45, 58, -90);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Single player-following PointLight (keeps fragment shader fast on mobile)
    this.altarLight = new THREE.PointLight(0x3b82f6, 10, 24, 1.8);
    this.altarLight.position.set(0, 3.6, 0);
    this.scene.add(this.altarLight);
  }

  followShadowTarget(pos) {
    const sunOff = this.targetBiome?.sunPos || this.currentBiome.sunPos || [55, 115, 45];
    this.keyLight.target.position.set(pos.x, pos.y, pos.z);
    this.keyLight.position.set(pos.x + sunOff[0], pos.y + sunOff[1], pos.z + sunOff[2]);
  }

  _setupSky() {
    if (this.isMobile) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(860, 18, 12),
        this.materialLib.materials.skyDome
      );
      dome.name = 'Mobile_BiomeSkyDome';
      this.scene.add(dome);
      this.skyDome = dome;
      return;
    }
    this.sky = new Sky();
    this.sky.scale.setScalar(1800);
    this.scene.add(this.sky);

    this._sunVec = new THREE.Vector3();
    const u = this.sky.material.uniforms;
    u.turbidity.value = 5.5;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.78;
    this._sunVec.set(55, 115, 45).normalize();
    u.sunPosition.value.copy(this._sunVec);
  }

  _setupPostProcessing(width, height) {
    try {
      this.colorDirector = new ColorGradingDirector(this.renderer, this.scene, this.camera, {
        sun: this.keyLight,
        hemisphere: this.hemiLight,
        rim: this.rimLight,
        initialBiome: 'sacredLands',
        transitionDuration: 1.5,
      });
      this.colorDirector.setSize(width, height);
      this.composer = this.colorDirector.composer;
      return;
    } catch (err) {
      console.warn('[EnginePipeline] ColorGradingDirector init failed, falling back:', err);
      this.colorDirector = null;
    }

    // Safe fallback composer if HalfFloat/SMAA pipeline cannot initialize
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
    });
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: BALANCE_CONFIG.rendering.bloomThreshold,
      luminanceSmoothing: 0.14,
      intensity: BALANCE_CONFIG.rendering.bloomStrength,
      radius: BALANCE_CONFIG.rendering.bloomRadius,
    });
    this.smaaEffect = new SMAAEffect();
    this.toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });
    this.vignetteEffect = new VignetteEffect({
      eskil: false,
      offset: 0.35,
      darkness: 0.34,
    });

    this.effectPass = new EffectPass(
      this.camera,
      this.bloomPass,
      this.smaaEffect,
      this.vignetteEffect,
      this.toneMappingEffect
    );
    this.composer.addPass(this.effectPass);
    this.composer.setSize(width, height);
  }

  setBiome(biomeId) {
    const next = BIOME_PRESETS[biomeId];
    if (next) {
      this.currentBiome = next;
      this.targetBiome = next;
    }
    const directorId = DIRECTOR_BIOME_MAP[biomeId];
    if (this.colorDirector && directorId) {
      this.colorDirector.setBiome(directorId, 1.5);
    }
  }

  setCamera(camera) {
    if (camera) this.camera = camera;
    this.colorDirector?.setCamera(camera);
  }

  triggerDivineCovenantGlow(strength = 1) {
    if (this.colorDirector) this.colorDirector.triggerDivineCovenantGlow(strength);
    else this._mobileDivineFlash = Math.min(1, Math.max(this._mobileDivineFlash, strength));
  }

  triggerLavaBurnTint(strength = 1) {
    if (this.colorDirector) this.colorDirector.triggerLavaBurnTint(strength);
    else this._mobileLavaFlash = Math.min(1, Math.max(this._mobileLavaFlash, strength));
  }

  triggerBossPhaseShift(strength = 1) {
    if (this.colorDirector) this.colorDirector.triggerBossPhaseShift(strength);
  }

  updateBiomeTransition(dt) {
    const alpha = Math.min(1, dt * 1.9);
    const t = this.targetBiome;

    if (this.colorDirector) {
      this.colorDirector.update(dt);
      if (!this.isMobile && this.fillLight) {
        this.fillLight.color.lerp(this._cTmp.set(t.fillColor), alpha);
        this.fillLight.intensity += (t.fillIntensity - this.fillLight.intensity) * alpha;
      }
    } else {
      this.scene.fog.color.lerp(this._cTmp.set(t.fogColor), alpha);
      this.scene.fog.density += (t.fogDensity - this.scene.fog.density) * alpha;

      this.keyLight.color.lerp(this._cTmp.set(t.sunColor), alpha);
      this.keyLight.intensity += (t.sunIntensity - this.keyLight.intensity) * alpha;
      this.keyLight.position.lerp(this._vTmp.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]), alpha);

      if (!this.isMobile && this.fillLight) {
        this.fillLight.color.lerp(this._cTmp.set(t.fillColor), alpha);
        this.fillLight.intensity += (t.fillIntensity - this.fillLight.intensity) * alpha;
      }

      this._mobileLavaFlash = Math.max(0, this._mobileLavaFlash - dt * 1.8);
      this._mobileDivineFlash = Math.max(0, this._mobileDivineFlash - dt * 1.4);

      this.rimLight.color.lerp(this._cTmp.set(this._mobileLavaFlash > 0.1 ? 0xff4e1a : t.rimColor), alpha);
      this.rimLight.intensity += (t.rimIntensity + this._mobileLavaFlash * 1.6 - this.rimLight.intensity) * alpha;

      this.hemiLight.color.lerp(this._cTmp.set(t.hemiSky), alpha);
      this.hemiLight.groundColor.lerp(this._cTmp.set(t.hemiGround), alpha);
      this.hemiLight.intensity += (t.hemiIntensity - this.hemiLight.intensity) * alpha;

      const targetExp = t.exposure + this._mobileDivineFlash * 0.12 + this._mobileLavaFlash * 0.05;
      this.renderer.toneMappingExposure += (targetExp - this.renderer.toneMappingExposure) * alpha;
    }

    if (this.isMobile) {
      this.materialLib.applyBiomeSky(t, alpha);
    } else if (this.sky) {
      const u = this.sky.material.uniforms;
      const isDemon = t.id === 'demon_territory';
      const isAshen = t.id === 'ashen_frontier';
      const targetTurb = isDemon ? 12.0 : isAshen ? 8.5 : 5.5;
      const targetRay = isDemon ? 3.2 : isAshen ? 2.1 : 1.4;
      u.turbidity.value += (targetTurb - u.turbidity.value) * alpha;
      u.rayleigh.value += (targetRay - u.rayleigh.value) * alpha;
      const targetSun = this._vTmp.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]).normalize();
      if (isDemon) targetSun.y = Math.max(0.08, targetSun.y * 0.35);
      else if (isAshen) targetSun.y = Math.max(0.14, targetSun.y * 0.5);
      u.sunPosition.value.lerp(targetSun, alpha).normalize();
    }
  }

  updateGovernor(dt) {
    this.governor?.update(dt);
  }

  getGovernorSnapshot() {
    return this.governor ? this.governor.getSnapshot() : null;
  }

  _handleResize(w, h) {
    const width = Math.max(w, 1);
    const height = Math.max(h, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.colorDirector) this.colorDirector.setSize(width, height);
    else this.composer?.setSize(width, height);
  }

  resize() {
    if (this.governor) {
      this.governor.resize();
      return;
    }
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    this.renderer.setSize(width, height, false);
    this._handleResize(width, height);
  }

  render() {
    this.renderer.info.reset();
    if (this.colorDirector) {
      this.colorDirector.render();
    } else if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.governor?.dispose();
    this.envRenderTarget?.dispose();
    this._pmrem?.dispose();
    if (this.colorDirector) this.colorDirector.dispose();
    else this.composer?.dispose();
    this.renderer.dispose();
  }
}
