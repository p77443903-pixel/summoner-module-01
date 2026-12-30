import * as THREE from 'three';
import {
  BatchedRenderer,
  ParticleSystem,
  ConstantValue,
  IntervalValue,
  ColorRange,
  SizeOverLife,
  PiecewiseBezier,
  Bezier,
  PointEmitter,
  SphereEmitter,
  ConeEmitter,
  RenderMode,
} from 'three.quarks';

/**
 * SUMMONER — Module 01: GPU-Batched Particle VFX System (Alchemist0823/three.quarks)
 * Single BatchedRenderer powers:
 *  - Sword slash sapphire-gold spark bursts
 *  - Dual-pistol arcane muzzle flash & tracer sparks
 *  - Divine Covenant aura sparks
 *  - Celestial Waterfall mist plumes (continuous world emitter)
 *  - Ashen Frontier / Demon Territory drifting embers (continuous world emitter)
 */

function createSoftGlowTexture(innerRgba, outerRgba) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.45, outerRgba);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class QuarksVFXSystem {
  constructor(scene) {
    this.scene = scene;
    this.batchRenderer = new BatchedRenderer();
    this.scene.add(this.batchRenderer);

    this.sparkTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(96,165,250,0.65)');
    this.goldTex = createSoftGlowTexture('rgba(255,245,200,1)', 'rgba(212,164,70,0.65)');
    this.mistTex = createSoftGlowTexture('rgba(215,236,255,0.45)', 'rgba(150,198,235,0.12)');
    this.emberTex = createSoftGlowTexture('rgba(255,210,120,0.95)', 'rgba(220,38,38,0.55)');

    this._initAmbientEmitters();
  }

  _initAmbientEmitters() {
    // 1. Celestial Waterfall Mist Plume (-365, 2, -118)
    const mistMat = new THREE.MeshBasicMaterial({
      map: this.mistTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const wfMist = new ParticleSystem({
      duration: 6,
      looping: true,
      startLife: new IntervalValue(2.4, 4.0),
      startSpeed: new IntervalValue(2.5, 5.5),
      startSize: new IntervalValue(6.5, 14.0),
      startColor: new ColorRange(new THREE.Vector4(0.82, 0.92, 1.0, 0.25), new THREE.Vector4(0.65, 0.85, 1.0, 0.08)),
      worldSpace: true,
      emissionOverTime: new ConstantValue(14),
      shape: new SphereEmitter({ radius: 14, thickness: 1 }),
      material: mistMat,
      renderMode: RenderMode.BillBoard,
    });
    wfMist.emitter.position.set(-365, 5.0, -118);
    wfMist.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.6, 0.95, 1.25, 1.5), 0]])));
    this.scene.add(wfMist.emitter);
    this.batchRenderer.addSystem(wfMist);

    // 2. Ashen Frontier & Demon Territory Drifting Ember Storm
    const emberMat = new THREE.MeshBasicMaterial({
      map: this.emberTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const embers = new ParticleSystem({
      duration: 8,
      looping: true,
      startLife: new IntervalValue(3.0, 5.5),
      startSpeed: new IntervalValue(2.2, 6.0),
      startSize: new IntervalValue(0.45, 1.15),
      startColor: new ColorRange(new THREE.Vector4(1.0, 0.65, 0.22, 0.9), new THREE.Vector4(0.86, 0.15, 0.15, 0.25)),
      worldSpace: true,
      emissionOverTime: new ConstantValue(22),
      shape: new SphereEmitter({ radius: 95, thickness: 1 }),
      material: emberMat,
      renderMode: RenderMode.BillBoard,
    });
    embers.emitter.position.set(275, 18, 0);
    embers.emitter.rotation.x = -Math.PI * 0.5;
    embers.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(1.0, 0.9, 0.5, 0.0), 0]])));
    this.scene.add(embers.emitter);
    this.batchRenderer.addSystem(embers);
  }

  _spawnOneShotBurst(origin, { texture, colorA, colorB, count = 16, speed = [3, 9], size = [0.22, 0.52], life = [0.25, 0.55], additive = true, spread = 0.8 }) {
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const ps = new ParticleSystem({
      duration: 0.45,
      looping: false,
      autoDestroy: true,
      startLife: new IntervalValue(life[0], life[1]),
      startSpeed: new IntervalValue(speed[0], speed[1]),
      startSize: new IntervalValue(size[0], size[1]),
      startColor: new ColorRange(colorA, colorB),
      worldSpace: true,
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [{ time: 0, count: new ConstantValue(count), cycle: 1, interval: 0.01, probability: 1 }],
      shape: spread > 0 ? new SphereEmitter({ radius: spread, thickness: 1 }) : new PointEmitter(),
      material: mat,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.copy(origin);
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(1.0, 0.85, 0.4, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
  }

  spawnSwordSparks(origin, isFinisher = false) {
    this._spawnOneShotBurst(new THREE.Vector3(origin.x, origin.y + 1.35, origin.z), {
      texture: isFinisher ? this.goldTex : this.sparkTex,
      colorA: isFinisher ? new THREE.Vector4(1.0, 0.88, 0.45, 1) : new THREE.Vector4(0.45, 0.78, 1.0, 1),
      colorB: new THREE.Vector4(0.25, 0.55, 1.0, 0.15),
      count: isFinisher ? 26 : 14,
      speed: isFinisher ? [4, 13] : [3, 9],
      size: isFinisher ? [0.3, 0.68] : [0.18, 0.42],
      life: [0.22, 0.48],
      spread: 0.9,
    });
  }

  spawnPistolSparks(origin) {
    this._spawnOneShotBurst(origin, {
      texture: this.sparkTex,
      colorA: new THREE.Vector4(0.7, 0.92, 1.0, 1),
      colorB: new THREE.Vector4(0.22, 0.52, 1.0, 0.1),
      count: 10,
      speed: [3, 10],
      size: [0.14, 0.34],
      life: [0.12, 0.28],
      spread: 0.15,
    });
  }

  spawnCovenantSparks(origin) {
    this._spawnOneShotBurst(new THREE.Vector3(origin.x, origin.y + 1.2, origin.z), {
      texture: this.goldTex,
      colorA: new THREE.Vector4(0.95, 0.82, 0.42, 1),
      colorB: new THREE.Vector4(0.35, 0.68, 1.0, 0.1),
      count: 28,
      speed: [3, 11],
      size: [0.25, 0.62],
      life: [0.38, 0.75],
      spread: 1.4,
    });
  }

  spawnConeBurst(origin, direction) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.goldTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ps = new ParticleSystem({
      duration: 0.5,
      looping: false,
      autoDestroy: true,
      startLife: new IntervalValue(0.25, 0.55),
      startSpeed: new IntervalValue(5, 14),
      startSize: new IntervalValue(0.28, 0.65),
      startColor: new ColorRange(new THREE.Vector4(0.55, 0.82, 1.0, 1), new THREE.Vector4(0.95, 0.78, 0.32, 0)),
      worldSpace: true,
      emissionOverTime: new ConstantValue(0),
      emissionBursts: [{ time: 0, count: new ConstantValue(22), cycle: 1, interval: 0.01, probability: 1 }],
      shape: new ConeEmitter({ radius: 0.45, angle: 0.5 }),
      material: mat,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.copy(origin);
    if (direction) ps.emitter.lookAt(origin.clone().add(direction));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
  }

  update(dt) {
    this.batchRenderer.update(dt);
  }
}
