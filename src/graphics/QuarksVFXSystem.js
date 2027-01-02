import { FireField } from './AmbientFX.js';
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
    this.fireField = new FireField(scene);
    this.scene = scene;
    this.batchRenderer = new BatchedRenderer();
    this.scene.add(this.batchRenderer);
    this.isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    this.rateScale = this.isMobile ? 0.45 : 0.85;
    this.ambientSystems = [];
    this._cullAccum = 0;

    this.sparkTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(96,165,250,0.65)');
    this.goldTex = createSoftGlowTexture('rgba(255,245,200,1)', 'rgba(212,164,70,0.65)');
    this.mistTex = createSoftGlowTexture('rgba(215,236,255,0.45)', 'rgba(150,198,235,0.12)');
    this.emberTex = createSoftGlowTexture('rgba(255,210,120,0.95)', 'rgba(220,38,38,0.55)');

    this._initAmbientEmitters();
  }

  _trackAmbient(ps, x, y, z, cullDist = 95) {
    this.ambientSystems.push({ ps, x, y, z, cullDistSq: cullDist * cullDist });
    return ps;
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

    this._flameMatGold = new THREE.MeshBasicMaterial({
      map: this.emberTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._flameMatSapphire = new THREE.MeshBasicMaterial({
      map: this.sparkTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._moteMat = new THREE.MeshBasicMaterial({
      map: this.sparkTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._mistMat = mistMat;
  }

  /**
   * Continuous royal brazier flame emitter (gold or sapphire) batched on GPU
   */
  addBrazierFlame(pos, colorType = 'gold', scale = 1.0) {
    this.fireField.add(pos, colorType === 'sapphire', scale);
    const isSapphire = colorType === 'sapphire';
    const ps = new ParticleSystem({
      duration: 2.0,
      looping: true,
      startLife: new IntervalValue(0.45, 0.95),
      startSpeed: new IntervalValue(1.4 * scale, 3.0 * scale),
      startSize: new IntervalValue(0.55 * scale, 1.05 * scale),
      startColor: isSapphire
        ? new ColorRange(new THREE.Vector4(0.55, 0.85, 1.0, 0.92), new THREE.Vector4(0.16, 0.36, 0.98, 0.0))
        : new ColorRange(new THREE.Vector4(1.0, 0.84, 0.36, 0.95), new THREE.Vector4(0.92, 0.28, 0.08, 0.0)),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(3, Math.round(8 * this.rateScale))),
      shape: new ConeEmitter({ radius: 0.28 * scale, angle: 0.22 }),
      material: isSapphire ? this._flameMatSapphire : this._flameMatGold,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(pos.x, pos.y, pos.z);
    ps.emitter.rotation.x = -Math.PI * 0.5;
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.8, 1.0, 0.45, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, pos.x, pos.y, pos.z, 75);
  }

  /**
   * Soft rising healing motes for Queen Elara's Sanctuary sapphire fountain
   */
  addHealingMotes(pos, radius = 3.6) {
    const ps = new ParticleSystem({
      duration: 4.5,
      looping: true,
      startLife: new IntervalValue(2.0, 3.6),
      startSpeed: new IntervalValue(0.8, 1.9),
      startSize: new IntervalValue(0.24, 0.56),
      startColor: new ColorRange(
        new THREE.Vector4(0.58, 0.95, 1.0, 0.88),
        new THREE.Vector4(0.96, 0.88, 0.55, 0.0)
      ),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(4, Math.round(10 * this.rateScale))),
      shape: new SphereEmitter({ radius, thickness: 0.9 }),
      material: this._moteMat,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(pos.x, pos.y, pos.z);
    ps.emitter.rotation.x = -Math.PI * 0.5;
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.35, 1.0, 0.75, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, pos.x, pos.y, pos.z, 75);
  }

  /**
   * Rising glowing furnace sparks for Golden Kingdom Royal Forge
   */
  addForgeSparks(pos) {
    const ps = new ParticleSystem({
      duration: 3.0,
      looping: true,
      startLife: new IntervalValue(0.9, 1.9),
      startSpeed: new IntervalValue(2.0, 4.6),
      startSize: new IntervalValue(0.14, 0.34),
      startColor: new ColorRange(
        new THREE.Vector4(1.0, 0.86, 0.42, 1.0),
        new THREE.Vector4(0.92, 0.24, 0.06, 0.0)
      ),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(4, Math.round(12 * this.rateScale))),
      shape: new ConeEmitter({ radius: 0.55, angle: 0.45 }),
      material: this._flameMatGold,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(pos.x, pos.y, pos.z);
    ps.emitter.rotation.x = -Math.PI * 0.5;
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(1.0, 0.85, 0.4, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, pos.x, pos.y, pos.z, 70);
  }

  /**
   * Extra mist plume for multi-tier Celestial Waterfalls ledges
   */
  addWaterfallMist(pos, radius = 12, rate = 10) {
    const ps = new ParticleSystem({
      duration: 5.5,
      looping: true,
      startLife: new IntervalValue(2.0, 3.6),
      startSpeed: new IntervalValue(1.8, 4.2),
      startSize: new IntervalValue(5.5, 11.5),
      startColor: new ColorRange(new THREE.Vector4(0.84, 0.94, 1.0, 0.24), new THREE.Vector4(0.65, 0.86, 1.0, 0.0)),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(3, Math.round(rate * this.rateScale))),
      shape: new SphereEmitter({ radius, thickness: 1 }),
      material: this._mistMat,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(pos.x, pos.y, pos.z);
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.65, 1.0, 1.25, 1.5), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, pos.x, pos.y, pos.z, 130);
  }

  /**
   * Bioluminescent drifting fireflies for Sacred Lands Luminous Forest
   */
  addFireflies(center, radius = 82, rate = 20) {
    const ps = new ParticleSystem({
      duration: 7.0,
      looping: true,
      startLife: new IntervalValue(2.8, 5.2),
      startSpeed: new IntervalValue(0.6, 1.8),
      startSize: new IntervalValue(0.28, 0.62),
      startColor: new ColorRange(
        new THREE.Vector4(0.38, 0.88, 1.0, 0.92),
        new THREE.Vector4(0.95, 0.84, 0.36, 0.0)
      ),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(5, Math.round(rate * this.rateScale))),
      shape: new SphereEmitter({ radius, thickness: 0.9 }),
      material: this._moteMat,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(center.x, center.y, center.z);
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.2, 1.0, 0.85, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, center.x, center.y, center.z, 145);
  }

  /**
   * Drifting violet-crimson spirit wisps for Demon Fortress Soul Prison
   */
  addSoulWisps(center, radius = 16, rate = 14) {
    const ps = new ParticleSystem({
      duration: 6.0,
      looping: true,
      startLife: new IntervalValue(2.2, 4.2),
      startSpeed: new IntervalValue(0.6, 1.8),
      startSize: new IntervalValue(0.32, 0.78),
      startColor: new ColorRange(
        new THREE.Vector4(0.68, 0.34, 1.0, 0.88),
        new THREE.Vector4(0.86, 0.14, 0.28, 0.0)
      ),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(4, Math.round(rate * this.rateScale))),
      shape: new SphereEmitter({ radius, thickness: 0.9 }),
      material: this._moteMat,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(center.x, center.y, center.z);
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.25, 1.0, 0.8, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, center.x, center.y, center.z, 85);
  }

  /**
   * Rising volcanic embers localized inside Demon Fortress gothic halls
   */
  addDemonEmbers(center, radius = 26, rate = 14) {
    const ps = new ParticleSystem({
      duration: 5.5,
      looping: true,
      startLife: new IntervalValue(1.8, 3.6),
      startSpeed: new IntervalValue(1.2, 3.2),
      startSize: new IntervalValue(0.22, 0.52),
      startColor: new ColorRange(
        new THREE.Vector4(1.0, 0.55, 0.18, 0.92),
        new THREE.Vector4(0.86, 0.12, 0.12, 0.0)
      ),
      worldSpace: true,
      emissionOverTime: new ConstantValue(Math.max(4, Math.round(rate * this.rateScale))),
      shape: new SphereEmitter({ radius, thickness: 0.9 }),
      material: this._flameMatGold,
      renderMode: RenderMode.BillBoard,
    });
    ps.emitter.position.set(center.x, center.y, center.z);
    ps.emitter.rotation.x = -Math.PI * 0.5;
    ps.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.9, 1.0, 0.5, 0.0), 0]])));
    this.scene.add(ps.emitter);
    this.batchRenderer.addSystem(ps);
    return this._trackAmbient(ps, center.x, center.y, center.z, 95);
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

  spawnLavaSparks(origin) {
    this._spawnOneShotBurst(new THREE.Vector3(origin.x, origin.y + 0.35, origin.z), {
      texture: this.emberTex,
      colorA: new THREE.Vector4(1.0, 0.76, 0.24, 1.0),
      colorB: new THREE.Vector4(0.88, 0.14, 0.08, 0.0),
      count: this.isMobile ? 8 : 16,
      speed: [2.5, 8.5],
      size: [0.18, 0.42],
      life: [0.25, 0.6],
      spread: 0.55,
    });
  }

  spawnFootFire(origin) {
    this._spawnOneShotBurst(new THREE.Vector3(origin.x, origin.y + 0.15, origin.z), {
      texture: this.emberTex,
      colorA: new THREE.Vector4(1.0, 0.55, 0.14, 0.95),
      colorB: new THREE.Vector4(0.86, 0.12, 0.06, 0.0),
      count: this.isMobile ? 5 : 10,
      speed: [1.0, 3.2],
      size: [0.24, 0.52],
      life: [0.22, 0.48],
      spread: 0.38,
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

  update(dt, focusPos = null) {
    if (focusPos && this.ambientSystems.length > 0) {
      this._cullAccum += dt;
      if (this._cullAccum >= 0.25) {
        this._cullAccum = 0;
        const fx = focusPos.x, fz = focusPos.z;
        for (let i = 0; i < this.ambientSystems.length; i++) {
          const item = this.ambientSystems[i];
          const dx = fx - item.x;
          const dz = fz - item.z;
          const active = (dx * dx + dz * dz) <= item.cullDistSq;
          if (item.ps.emitter.visible !== active) {
            item.ps.emitter.visible = active;
            item.ps.paused = !active;
          }
        }
      }
    }
    this.fireField?.update(dt);
    this.batchRenderer.update(dt);
  }
}
