import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { BIOME_PRESETS } from '../config/biomeConfig.js';

/**
 * SUMMONER — Module 01: AAA Renderer, IBL, Three-Point Lighting & Selective Bloom Pipeline
 * Implements M01-ART-001:
 *  - SRGBColorSpace + ACESFilmicToneMapping (exposure 1.15)
 *  - PCFSoftShadowMap (2048x2048 directional shadow map)
 *  - PMREMGenerator + RoomEnvironment IBL
 *  - Three-Point Cinematic Lighting + Anime Rim Backlight + biome-reactive FogExp2
 *  - EffectComposer + RenderPass + selective UnrealBloomPass (0.85 threshold, 0.45 strength, 0.4 radius)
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
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, BALANCE_CONFIG.rendering.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = BALANCE_CONFIG.rendering.toneMappingExposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this._setupIBL();
    this._setupLights();
    this._setupSkyDome();
    this._setupPostProcessing(width, height);

    window.addEventListener('resize', () => this.resize());
  }

  _setupIBL() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    // Lower IBL strength so ivory armor & stone floors keep crisp shadow depth without whiteout!
    this.scene.environmentIntensity = 0.28;
    roomEnv.dispose();
    pmrem.dispose();
  }

  _setupLights() {
    const b = this.currentBiome;

    // 1. Hemisphere ambient fill (grounded shadow contrast)
    this.hemiLight = new THREE.HemisphereLight(b.hemiSky, b.hemiGround, b.hemiIntensity);
    this.scene.add(this.hemiLight);

    // 2. Primary Sun Key Light with crisp 2048x2048 PCFSoftShadowMap following player!
    this.keyLight = new THREE.DirectionalLight(b.sunColor, b.sunIntensity);
    this.keyLight.position.set(...b.sunPos);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(
      BALANCE_CONFIG.rendering.shadowMapSize,
      BALANCE_CONFIG.rendering.shadowMapSize
    );
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 360;
    const d = 75;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.06;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // 3. Cool Sapphire Fill Light (subtle contrast without washing shadows)
    this.fillLight = new THREE.DirectionalLight(b.fillColor, b.fillIntensity);
    this.fillLight.position.set(-70, 50, -60);
    this.scene.add(this.fillLight);

    // 4. Anime Rim Backlight (crisp hero silhouette pop!)
    this.rimLight = new THREE.DirectionalLight(b.rimColor, b.rimIntensity);
    this.rimLight.position.set(-45, 58, -90);
    this.scene.add(this.rimLight);

    // 5. Local Altar Sapphire Glow PointLight
    this.altarLight = new THREE.PointLight(0x3b82f6, 12, 26, 1.8);
    this.altarLight.position.set(0, 3.6, 0);
    this.scene.add(this.altarLight);
  }

  followShadowTarget(pos) {
    const sunOff = this.currentBiome.sunPos || [90, 120, 75];
    this.keyLight.target.position.set(pos.x, pos.y, pos.z);
    this.keyLight.position.set(pos.x + sunOff[0], pos.y + sunOff[1], pos.z + sunOff[2]);
  }

  _setupSkyDome() {
    const skyGeo = new THREE.SphereGeometry(950, 32, 20);
    this.skyDome = new THREE.Mesh(skyGeo, this.materialLib.materials.skyDome);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);
    this.materialLib.applyBiomeSky(this.currentBiome, 1.0);
  }

  _setupPostProcessing(width, height) {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      BALANCE_CONFIG.rendering.bloomStrength,
      BALANCE_CONFIG.rendering.bloomRadius,
      BALANCE_CONFIG.rendering.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  setBiome(biomeId) {
    const next = BIOME_PRESETS[biomeId];
    if (!next) return;
    this.targetBiome = next;
  }

  updateBiomeTransition(dt) {
    const alpha = Math.min(1, dt * 1.9);
    const t = this.targetBiome;

    this.scene.fog.color.lerp(new THREE.Color(t.fogColor), alpha);
    this.scene.fog.density += (t.fogDensity - this.scene.fog.density) * alpha;

    this.keyLight.color.lerp(new THREE.Color(t.sunColor), alpha);
    this.keyLight.intensity += (t.sunIntensity - this.keyLight.intensity) * alpha;
    this.keyLight.position.lerp(new THREE.Vector3(...t.sunPos), alpha);

    this.fillLight.color.lerp(new THREE.Color(t.fillColor), alpha);
    this.fillLight.intensity += (t.fillIntensity - this.fillLight.intensity) * alpha;

    this.rimLight.color.lerp(new THREE.Color(t.rimColor), alpha);
    this.rimLight.intensity += (t.rimIntensity - this.rimLight.intensity) * alpha;

    this.hemiLight.color.lerp(new THREE.Color(t.hemiSky), alpha);
    this.hemiLight.groundColor.lerp(new THREE.Color(t.hemiGround), alpha);
    this.hemiLight.intensity += (t.hemiIntensity - this.hemiLight.intensity) * alpha;

    this.renderer.toneMappingExposure += (t.exposure - this.renderer.toneMappingExposure) * alpha;
    this.materialLib.applyBiomeSky(t, alpha);
  }

  resize() {
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  render() {
    this.composer.render();
  }

  dispose() {
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
  }
}
