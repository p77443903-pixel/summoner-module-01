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
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { BIOME_PRESETS } from '../config/biomeConfig.js';

/**
 * SUMMONER — Module 01: AAA Renderer Pipeline
 * Actively integrates:
 *  - pmndrs/postprocessing: EffectComposer + RenderPass + EffectPass +
 *    selective mipmap BloomEffect (threshold 0.96, intensity 0.22) + SMAAEffect +
 *    ToneMappingEffect (ACES_FILMIC) + subtle VignetteEffect.
 *  - three/examples/jsm/objects/Sky.js: physical Rayleigh/Mie atmospheric scattering sky.
 *  - three/examples/jsm/loaders/RGBELoader.js + PMREMGenerator: realistic gold/ivory reflections.
 */

export class EnginePipeline {
  constructor(canvas, materialLib) {
    this.canvas = canvas;
    this.materialLib = materialLib;
    this.currentBiome = BIOME_PRESETS.sacred_lands;
    this.targetBiome = BIOME_PRESETS.sacred_lands;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.currentBiome.fogColor, this.currentBiome.fogDensity);

    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);

    this.camera = new THREE.PerspectiveCamera(
      BALANCE_CONFIG.camera.fov,
      width / height,
      BALANCE_CONFIG.camera.near,
      BALANCE_CONFIG.camera.far
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // Handled crisply by SMAAEffect inside postprocessing EffectPass!
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, BALANCE_CONFIG.rendering.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = BALANCE_CONFIG.rendering.toneMappingExposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this._pmrem = new THREE.PMREMGenerator(this.renderer);
    this._pmrem.compileEquirectangularShader();
    this._rgbeLoader = new RGBELoader();

    this._setupIBL();
    this._setupLights();
    this._setupPhysicalSky();
    this._setupPostProcessing(width, height);

    window.addEventListener('resize', () => this.resize());
  }

  _setupIBL() {
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this._pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.28;
    roomEnv.dispose();
  }

  /**
   * Ready HDR environment loader hook using Three.js RGBELoader + PMREMGenerator
   */
  loadHDREnvironment(url) {
    return new Promise((resolve, reject) => {
      this._rgbeLoader.load(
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
    this.keyLight.shadow.mapSize.set(
      BALANCE_CONFIG.rendering.shadowMapSize,
      BALANCE_CONFIG.rendering.shadowMapSize
    );
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 360;
    const d = 48;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.06;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight(b.fillColor, b.fillIntensity);
    this.fillLight.position.set(-70, 50, -60);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(b.rimColor, b.rimIntensity);
    this.rimLight.position.set(-45, 58, -90);
    this.scene.add(this.rimLight);

    this.altarLight = new THREE.PointLight(0x3b82f6, 12, 26, 1.8);
    this.altarLight.position.set(0, 3.6, 0);
    this.scene.add(this.altarLight);
  }

  followShadowTarget(pos) {
    const sunOff = this.currentBiome.sunPos || [90, 120, 75];
    this.keyLight.target.position.set(pos.x, pos.y, pos.z);
    this.keyLight.position.set(pos.x + sunOff[0], pos.y + sunOff[1], pos.z + sunOff[2]);
  }

  _setupPhysicalSky() {
    // Official Three.js physical atmospheric Sky addon
    this.sky = new Sky();
    this.sky.scale.setScalar(1800);
    this.scene.add(this.sky);

    this._sunVec = new THREE.Vector3();
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6.5;
    u.rayleigh.value = 1.65;
    u.mieCoefficient.value = 0.0045;
    u.mieDirectionalG.value = 0.78;
    this._sunVec.set(90, 120, 75).normalize();
    u.sunPosition.value.copy(this._sunVec);
  }

  _setupPostProcessing(width, height) {
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
    });
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Selective mipmap Bloom (strictly high threshold so white armor/sky never blow out!)
    this.bloomPass = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: BALANCE_CONFIG.rendering.bloomThreshold,
      luminanceSmoothing: 0.14,
      intensity: BALANCE_CONFIG.rendering.bloomStrength,
      radius: BALANCE_CONFIG.rendering.bloomRadius,
    });
    // Compatibility properties for QA status inspection
    this.bloomPass.threshold = BALANCE_CONFIG.rendering.bloomThreshold;
    this.bloomPass.strength = BALANCE_CONFIG.rendering.bloomStrength;

    this.smaaEffect = new SMAAEffect();
    this.toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });
    this.vignetteEffect = new VignetteEffect({
      eskil: false,
      offset: 0.35,
      darkness: 0.38,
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
    if (!next) return;
    this.targetBiome = next;
  }

  updateBiomeTransition(dt) {
    const alpha = Math.min(1, dt * 1.9);
    const t = this.targetBiome;

    if (!this._cTmp) {
      this._cTmp = new THREE.Color();
      this._vTmp = new THREE.Vector3();
    }
    this.scene.fog.color.lerp(this._cTmp.set(t.fogColor), alpha);
    this.scene.fog.density += (t.fogDensity - this.scene.fog.density) * alpha;

    this.keyLight.color.lerp(this._cTmp.set(t.sunColor), alpha);
    this.keyLight.intensity += (t.sunIntensity - this.keyLight.intensity) * alpha;
    this.keyLight.position.lerp(this._vTmp.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]), alpha);

    this.fillLight.color.lerp(this._cTmp.set(t.fillColor), alpha);
    this.fillLight.intensity += (t.fillIntensity - this.fillLight.intensity) * alpha;

    this.rimLight.color.lerp(this._cTmp.set(t.rimColor), alpha);
    this.rimLight.intensity += (t.rimIntensity - this.rimLight.intensity) * alpha;

    this.hemiLight.color.lerp(this._cTmp.set(t.hemiSky), alpha);
    this.hemiLight.groundColor.lerp(this._cTmp.set(t.hemiGround), alpha);
    this.hemiLight.intensity += (t.hemiIntensity - this.hemiLight.intensity) * alpha;

    this.renderer.toneMappingExposure += (t.exposure - this.renderer.toneMappingExposure) * alpha;

    // Smoothly shift physical Sky scattering parameters between daylight & infernal realms
    if (this.sky) {
      const u = this.sky.material.uniforms;
      const isDemon = t.id === 'demon_territory';
      const isAshen = t.id === 'ashen_frontier';
      const targetTurb = isDemon ? 14.0 : isAshen ? 9.5 : 6.0;
      const targetRay = isDemon ? 3.8 : isAshen ? 2.4 : 1.55;
      u.turbidity.value += (targetTurb - u.turbidity.value) * alpha;
      u.rayleigh.value += (targetRay - u.rayleigh.value) * alpha;
      const targetSun = this._vTmp.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]).normalize();
      if (isDemon) targetSun.y = Math.max(0.04, targetSun.y * 0.25);
      else if (isAshen) targetSun.y = Math.max(0.12, targetSun.y * 0.45);
      u.sunPosition.value.lerp(targetSun, alpha).normalize();
    }
  }

  resize() {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
  }

  render() {
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.composer.render();
  }

  dispose() {
    this.envRenderTarget?.dispose();
    this._pmrem?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
