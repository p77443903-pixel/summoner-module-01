import * as THREE from 'three';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { buildEnemyRig } from './EnemyRigFactory.js';
import { buildBossRig, upgradeFinalDemonLordFromGLB } from './BossRigFactory.js';
import { getTerrainHeight, getBridgeFloorY } from '../world/WorldTerrain.js';
import { createContactShadowBlob } from '../engine/ProceduralPBRFactory.js';
import { BossTelegraphPool, clampBossToArenaBounds } from '../engine/BossCinemaAndTelegraphs.js';

/**
 * SUMMONER — Module 01: Aggressive Action-RPG Combat Manager (Pass C Upgrade)
 *  - Full Enemy & Boss Finite State Machine:
 *    PATROL -> AGGRO (range + BVH LOS) -> CHASE/FLANK (neighbor separation)
 *    -> TELEGRAPH (0.6s-1.2s wind-up + pooled circle/cone/line ground decals + warning SFX)
 *    -> ATTACK (active hitbox / projectiles) -> RECOVERY / STAGGER (2.5s kneel punish window)
 *    -> REPOSITION -> DYING (death dissolve)
 *  - All 3 Guardian Bosses + 4-Phase Final Demon Lord (unfurling Phase 4 wings!)
 *  - Pooled telegraph decals & projectiles + distance-cull AI sleep (> 75u) + zero-GC vectors
 *  - Hit-flash, knockback, 40ms hit-stop + micro camera shake juice callbacks!
 */

const TELEGRAPH_POOL_SIZE = 14;
const PROJECTILE_POOL_SIZE = 18;
const PLAYER_HIT_RADIUS = 0.45;

/** Shifts child meshes vertically so a grounded rig's lowest point rests flush at local Y = 0. */
function alignPivotToFeet(mesh) {
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.005) {
    for (let i = 0; i < mesh.children.length; i++) {
      mesh.children[i].position.y -= box.min.y;
    }
  }
}

/** Exact XZ circle hit test matching visual AoE telegraph ring radius. */
function hitCircleXZ(playerPos, center, visualRadius) {
  const dx = playerPos.x - center.x;
  const dz = playerPos.z - center.z;
  const dy = Math.abs(playerPos.y - center.y);
  const r = visualRadius + PLAYER_HIT_RADIUS * 0.5;
  return dy <= 3.2 && (dx * dx + dz * dz) <= r * r;
}

/** Exact XZ cone hit test matching _coneGeo (-0.52..+0.52 rad). */
function hitConeXZ(playerPos, origin, yaw, visualRadius, halfAngleRad = 0.52) {
  const dx = playerPos.x - origin.x;
  const dz = playerPos.z - origin.z;
  const dy = Math.abs(playerPos.y - origin.y);
  if (dy > 3.6) return false;
  const dSq = dx * dx + dz * dz;
  const maxR = visualRadius + PLAYER_HIT_RADIUS;
  if (dSq > maxR * maxR) return false;
  if (dSq < 1e-4) return true;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return ((dx * fx + dz * fz) / Math.sqrt(dSq)) >= Math.cos(halfAngleRad);
}

export class CombatManager {
  constructor(scene, materialLib, charMat, fortress, vfx, sfx, bossUi, callbacks = {}) {
    this.scene = scene;
    this.materialLib = materialLib;
    this.charMat = charMat;
    this.fortress = fortress;
    this.vfx = vfx;
    this.sfx = sfx;
    this.bossUi = bossUi;
    this.callbacks = callbacks;

    this.enemies = [];
    this.bosses = [];
    this.telegraphs = [];
    this.projectiles = [];
    this.lavaZones = [];
    this.bossesDefeatedCount = 0;
    this.finalLordDefeated = false;
    this.victoryTriggered = false;

    // Pre-allocated scratch vectors (ZERO per-frame GC!)
    this._dir = new THREE.Vector3();
    this._sep = new THREE.Vector3();
    this._dmgPos = new THREE.Vector3();
    this._losOrigin = new THREE.Vector3();
    this._losDir = new THREE.Vector3();
    this._avoidVec = new THREE.Vector3();

    this._initTelegraphPool();
    this.telegraphRings = new BossTelegraphPool(scene, 8);
    this.bossArenaBounds = {
      dreadMarshal: { minX: 368, maxX: 402, minZ: -2, maxZ: 28, padding: 2.0 },
      abyssalDragon: { minX: 368, maxX: 402, minZ: -30, maxZ: -2, padding: 2.2 },
      soulMatriarch: { minX: 402, maxX: 430, minZ: -26, maxZ: -4, padding: 1.8 },
      finalDemonLord: { minX: 430, maxX: 470, minZ: -24, maxZ: 24, padding: 2.2 },
    };
    this._initProjectilePool();
    this._spawnAll16BestiaryUnits();
    this._spawnAll4Bosses();
  }

  setLavaZones(zones = []) {
    this.lavaZones = Array.isArray(zones) ? zones : [];
  }

  _computeLavaAvoidance(x, y, z, out) {
    out.set(0, 0, 0);
    for (let i = 0; i < this.lavaZones.length; i++) {
      const lz = this.lavaZones[i];
      if (Math.abs(y - lz.y) > 4.0) continue;
      const dx = x - lz.x;
      const dz = z - lz.z;
      const cos = Math.cos(-(lz.rotY || 0));
      const sin = Math.sin(-(lz.rotY || 0));
      const lx = dx * cos - dz * sin;
      const lzLocal = dx * sin + dz * cos;
      const margin = 2.4;
      if (Math.abs(lx) <= lz.halfW + margin && Math.abs(lzLocal) <= lz.halfD + margin) {
        // Push perpendicular out of trench along shortest escape axis
        const penX = (lz.halfW + margin) - Math.abs(lx);
        const penZ = (lz.halfD + margin) - Math.abs(lzLocal);
        let pushX = 0;
        let pushZ = 0;
        if (penZ <= penX) pushZ = lzLocal >= 0 ? 1 : -1;
        else pushX = lx >= 0 ? 1 : -1;
        const wCos = Math.cos(lz.rotY || 0);
        const wSin = Math.sin(lz.rotY || 0);
        out.x += (pushX * wCos - pushZ * wSin) * 5.2;
        out.z += (pushX * wSin + pushZ * wCos) * 5.2;
      }
    }
    return out;
  }

  _applyObstacleAvoidance(origin, moveX, moveZ, collisionWorld, out) {
    if (!collisionWorld) return out;
    const len = Math.hypot(moveX, moveZ);
    if (len < 0.05) return out;
    this._losOrigin.set(origin.x, origin.y + 1.0, origin.z);
    this._losDir.set(moveX / len, 0, moveZ / len);
    const hit = collisionWorld.raycastFirstHitDistance(this._losOrigin, this._losDir, 3.2);
    if (hit > 0 && hit < 3.2) {
      // Steer tangentially around wall/pillar instead of getting stuck
      out.x += -this._losDir.z * 3.8;
      out.z += this._losDir.x * 3.8;
    }
    return out;
  }

  setGroundSampler(fn) {
    if (typeof fn === 'function') this._groundSampler = fn;
  }

  _groundY(x, z) {
    if (this._groundSampler) return this._groundSampler(x, z);
    const fY = this.fortress.getElevatedFloorY ? this.fortress.getElevatedFloorY(x, z) : -Infinity;
    if (fY > -Infinity) return fY;
    const bridgeY = getBridgeFloorY(x, z);
    if (bridgeY > -Infinity && x >= 224.5 && x <= 271.5) return bridgeY;
    return Math.max(getTerrainHeight(x, z), bridgeY);
  }

  _initTelegraphPool() {
    this._circleGeo = new THREE.CircleGeometry(1.0, 28).rotateX(-Math.PI / 2);
    this._ringGeo = new THREE.RingGeometry(0.86, 1.0, 28).rotateX(-Math.PI / 2);
    this._coneGeo = new THREE.CircleGeometry(1.0, 16, -0.52, 1.04).rotateX(-Math.PI / 2);
    this._lineGeo = new THREE.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI / 2);
    this._lineGeo.translate(0, 0, 0.5);

    this._telePool = [];
    for (let i = 0; i < TELEGRAPH_POOL_SIZE; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const fillMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
      const rimMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });

      const circleFill = new THREE.Mesh(this._circleGeo, fillMat);
      const circleRim = new THREE.Mesh(this._ringGeo, rimMat);
      const coneMesh = new THREE.Mesh(this._coneGeo, fillMat);
      const lineMesh = new THREE.Mesh(this._lineGeo, fillMat);
      group.add(circleFill, circleRim, coneMesh, lineMesh);
      this.scene.add(group);

      this._telePool.push({
        active: false, group, fillMat, rimMat, circleFill, circleRim, coneMesh, lineMesh,
        shape: 'circle', age: 0, duration: 0.8, radius: 3, length: 6, width: 2,
        yaw: 0, posX: 0, posY: 0, posZ: 0, onImpact: null,
      });
    }
  }

  _initProjectilePool() {
    const geo = new THREE.OctahedronGeometry(0.32, 1);
    for (let i = 0; i < PROJECTILE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xa855f7, toneMapped: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        active: false, mesh, mat, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        dmg: 30, life: 0, maxLife: 3.0, homing: false,
      });
    }
  }

  _spawnTelegraph(pos, { shape = 'circle', radius = 4.0, length = 10, width = 2.6, yaw = 0, duration = 0.85, color = 0xdc2626, onImpact = null }) {
    for (let i = 0; i < this._telePool.length; i++) {
      const tg = this._telePool[i];
      if (tg.active) continue;
      tg.active = true;
      tg.shape = shape;
      tg.age = 0;
      tg.duration = duration;
      tg.radius = radius;
      tg.length = length;
      tg.width = width;
      tg.yaw = yaw;
      tg.posX = pos.x;
      tg.posY = pos.y + 0.14;
      tg.posZ = pos.z;
      tg.onImpact = onImpact;
      tg.fillMat.color.setHex(color);
      tg.rimMat.color.setHex(color);

      tg.group.position.set(tg.posX, tg.posY, tg.posZ);
      tg.group.rotation.set(0, yaw, 0);
      tg.circleFill.visible = false;
      tg.circleRim.visible = false;
      tg.coneMesh.visible = shape === 'cone';
      tg.lineMesh.visible = shape === 'line';

      if (shape === 'circle') {
        const hex = '#' + (color >>> 0).toString(16).padStart(6, '0');
        this.telegraphRings.spawn(pos, radius, duration, hex);
      } else if (shape === 'cone') {
        tg.coneMesh.scale.setScalar(radius);
        tg.coneMesh.rotation.y = -Math.PI * 0.5;
      } else if (shape === 'line') {
        tg.lineMesh.scale.set(width, 1, length);
      }
      tg.group.visible = true;
      this.telegraphs.push(tg);
      return tg;
    }
    return null;
  }

  _spawnProjectile(origin, dir, speed, dmg, color = 0xa855f7, homing = false, maxLife = 3.2) {
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (pr.active) continue;
      pr.active = true;
      pr.pos.copy(origin);
      pr.pos.y += 1.4;
      pr.vel.copy(dir).normalize().multiplyScalar(speed);
      pr.dmg = dmg;
      pr.life = 0;
      pr.maxLife = maxLife;
      pr.homing = homing;
      pr.mat.color.setHex(color);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.visible = true;
      return pr;
    }
    return null;
  }

  _setHitFlash(refs, enabled) {
    if (!refs?.origMats?.length) return;
    for (let i = 0; i < refs.origMats.length; i++) {
      const entry = refs.origMats[i];
      entry.mesh.material = enabled ? (entry.flashMat || entry.mat) : entry.mat;
    }
  }

  _spawnEnemy(typeId, x, z) {
    const spec = BALANCE_CONFIG.enemies[typeId];
    if (!spec) return null;
    const mesh = buildEnemyRig(typeId, this.materialLib, this.charMat);
    if (typeId !== 'demon_flyer') alignPivotToFeet(mesh);
    mesh.add(createContactShadowBlob(0.72, 0.45));
    const y = this._groundY(x, z);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const rec = {
      typeId, zone: x < 160 ? 'sacred' : x < 342 ? 'outside' : 'fortress',
      mesh, refs: mesh.userData.refs,
      pos: new THREE.Vector3(x, y, z),
      home: new THREE.Vector3(x, y, z),
      knockVel: new THREE.Vector3(),
      deathVel: new THREE.Vector3(),
      deathSpin: new THREE.Vector3(),
      hp: spec.hp, maxHp: spec.hp, dmg: spec.dmg,
      speed: spec.speed, range: spec.range, gold: spec.gold,
      aiState: 'patrol', stateTimer: 0, attackCd: 0.9 + Math.random() * 1.1,
      staggerTimer: 0, hitFlash: 0, flashed: false,
      alarmFired: false, blinkCd: 5.5, flankSign: Math.random() > 0.5 ? 1 : -1,
      alive: true, dying: false, dissolveT: 0, animPhase: Math.random() * 6.28,
    };
    this.enemies.push(rec);
    return rec;
  }

  _spawnAll16BestiaryUnits() {
    // A. Sacred Lands — 4 Units (untouched)
    this._spawnEnemy('corrupted_wolf', -325, 42);
    this._spawnEnemy('crystal_beetle', -245, 76);
    this._spawnEnemy('ancient_golem', -232, 92);
    this._spawnEnemy('fallen_guardian', -222, -98);

    // B1. Ashen Frontier Vanguard — 8 Units (before the Chained Obsidian Bridge)
    this._spawnEnemy('demon_soldier', 175, -6);
    this._spawnEnemy('demon_soldier', 180, 10);
    this._spawnEnemy('demon_archer', 196, -58);
    this._spawnEnemy('demon_archer', 202, -12);
    this._spawnEnemy('demon_berserker', 208, 22);
    this._spawnEnemy('demon_mage', 216, -24);
    this._spawnEnemy('demon_flyer', 194, 34);
    this._spawnEnemy('demon_flyer', 210, 6);

    // B2. Corrupted Wilds & Infernal Wastes Legion — 10 Units (guards the Demon Fortress Gate!)
    this._spawnEnemy('demon_soldier', 280, -8);
    this._spawnEnemy('demon_soldier', 284, 10);
    this._spawnEnemy('demon_beast', 286, -26);
    this._spawnEnemy('demon_beast', 292, 24);
    this._spawnEnemy('demon_berserker', 298, -6);
    this._spawnEnemy('demon_archer', 306, -34);
    this._spawnEnemy('demon_mage', 308, 16);
    this._spawnEnemy('demon_flyer', 316, -12);
    this._spawnEnemy('abyss_knight', 324, 8);
    this._spawnEnemy('demon_berserker', 328, -8);

    // C. Demon Fortress Elites — 10 Units (must fall alongside the 3 Guardian Lords before Throne Hall opens!)
    this._spawnEnemy('abyss_knight', 356, -4);
    this._spawnEnemy('abyss_knight', 358, 10);
    this._spawnEnemy('soul_watcher', 360, 6);
    this._spawnEnemy('executioner', 376, 16);
    this._spawnEnemy('executioner', 378, -8);
    this._spawnEnemy('soul_witch', 410, -10);
    this._spawnEnemy('soul_witch', 412, 8);
    this._spawnEnemy('shadow_stalker', 396, -20);
    this._spawnEnemy('hellbeast', 416, 12);
    this._spawnEnemy('hellbeast', 420, -6);
  }

  _spawnBoss(id, x, z) {
    const spec = BALANCE_CONFIG.bosses[id];
    const mesh = buildBossRig(id, this.materialLib);
    if (id !== 'soulMatriarch' && id !== 'abyssalDragon') alignPivotToFeet(mesh);
    if (id === 'finalDemonLord') {
      upgradeFinalDemonLordFromGLB(mesh, './assets/models/final_demon_lord.glb').then((ok) => {
        if (ok && mesh.userData.refs?.body) {
          mesh.userData.refs.body.position.y = 0;
        }
      });
    }
    mesh.add(createContactShadowBlob(id === 'abyssalDragon' ? 2.4 : 1.75, 0.56));
    const y = this._groundY(x, z);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const rec = {
      id, name: spec.name, mesh, refs: mesh.userData.refs,
      pos: new THREE.Vector3(x, y, z),
      deathVel: new THREE.Vector3(),
      deathSpin: new THREE.Vector3(),
      hp: spec.maxHp, maxHp: spec.maxHp, dmg: spec.dmg || spec.baseDmg,
      gold: spec.gold || spec.victoryGoldBonus || 1200,
      phase: 1, stagger: 0, staggered: false, staggerTimer: 0,
      aiState: 'idle', stateTimer: 0, attackCd: 1.8, patternIdx: 0,
      dashVel: new THREE.Vector3(),
      alive: true, dying: false, dissolveT: 0, hitFlash: 0, flashed: false,
      phaseFlags: { p2: false, p3: false, p4: false },
    };
    this.bosses.push(rec);
    return rec;
  }

  _spawnAll4Bosses() {
    this._spawnBoss('dreadMarshal', 386, 12);   // Zone 2: Bloodstone Courtyard
    this._spawnBoss('abyssalDragon', 386, -17); // Zone 3: Spire Overlook
    this._spawnBoss('soulMatriarch', 416, -15); // Zone 4: Ritual Chamber dais
    this._spawnBoss('finalDemonLord', 454, 0);  // Zone 6: Throne Hall (LOCKED Win Condition!)
  }

  playerAttackHit(origin, range, baseDmg, weaponMode, camera, isParryCounter = false, facingDir = null) {
    let hitCount = 0;
    const fx = facingDir ? facingDir.x : 0;
    const fz = facingDir ? facingDir.z : 0;
    const checkCone = !!facingDir && !isParryCounter;
    const minDot = weaponMode === 'pistols' ? 0.25 : 0.0;
    const cw = this._collisionWorld || null;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive || e.dying) continue;
      const dist = origin.distanceTo(e.pos);
      if (dist > range + 1.2) continue;
      if (checkCone && dist > (weaponMode === 'sword' ? 2.4 : 3.2)) {
        const inv = 1 / Math.max(0.001, Math.hypot(e.pos.x - origin.x, e.pos.z - origin.z));
        const dot = (e.pos.x - origin.x) * inv * fx + (e.pos.z - origin.z) * inv * fz;
        if (dot < minDot) continue;
      }
      if (cw && dist > 2.2 && !this._hasLineOfSight(origin, e.pos, cw)) continue;

      let dmg = baseDmg;
      if (weaponMode === 'pistols' && (e.typeId === 'demon_flyer' || e.typeId === 'soul_watcher' || e.typeId === 'demon_mage')) dmg *= 1.65;
      if (e.typeId === 'crystal_beetle' && weaponMode === 'sword' && !isParryCounter) dmg *= 0.65;
      if (e.staggerTimer > 0) dmg *= 1.5;

      e.hp -= dmg;
      e.hitFlash = 0.12;
      this._setHitFlash(e.refs, true);
      e.flashed = true;

      // Crisp knockback push away from Captain
      this._dir.subVectors(e.pos, origin);
      this._dir.y = 0;
      if (this._dir.lengthSq() > 1e-4) {
        this._dir.normalize().multiplyScalar(weaponMode === 'sword' ? (isParryCounter ? 9.5 : 5.2) : 2.6);
        e.knockVel.copy(this._dir);
      }

      hitCount++;
      this._dmgPos.copy(e.pos); this._dmgPos.y += 1.6;
      this.callbacks.onImpactSparks?.(this._dmgPos, weaponMode === 'sword' ? 14 : 10);
      this.bossUi.spawnDamageNumber(this._dmgPos, dmg, camera, dmg > baseDmg * 1.25);
      this.sfx.playHitClang(false);

      if (e.hp <= 0) {
        e.dying = true;
        e.dissolveT = 0;
        e.aiState = 'dying';
        this._initDeathCollapse(e, origin, 5.4);
        this.vfx.spawnShockwaveRing(e.pos, 0xf5d68a, 2.8);
        this.callbacks.onEnemyKilled?.(e);
      }
    }

    for (let i = 0; i < this.bosses.length; i++) {
      const b = this.bosses[i];
      if (!b.alive || b.dying) continue;
      const bDist = origin.distanceTo(b.pos);
      if (bDist > range + 3.4) continue;
      if (checkCone && bDist > (weaponMode === 'sword' ? 4.2 : 5.0)) {
        const inv = 1 / Math.max(0.001, Math.hypot(b.pos.x - origin.x, b.pos.z - origin.z));
        const dot = (b.pos.x - origin.x) * inv * fx + (b.pos.z - origin.z) * inv * fz;
        if (dot < minDot) continue;
      }
      if (cw && bDist > 4.2 && !this._hasLineOfSight(origin, b.pos, cw)) continue;

      let dmg = baseDmg;
      if (weaponMode === 'pistols' && b.id === 'abyssalDragon') dmg *= 1.45;
      if (b.id === 'finalDemonLord') {
        const barrierMod = Math.max(0.55, 1.0 - (3 - this.bossesDefeatedCount) * BALANCE_CONFIG.bosses.finalDemonLord.barrierReductionPerBoss * 0.5);
        dmg *= barrierMod;
      }
      if (b.staggered) dmg *= 1.5;

      b.hp -= dmg;
      // Dual Pistols interrupt boss wind-ups for 2x bonus Stagger!
      const isInterrupt = weaponMode === 'pistols' && b.aiState === 'telegraph';
      const stGain = isInterrupt ? 22 : (weaponMode === 'sword' ? (isParryCounter ? 24 : 15) : 9);
      if (!b.staggered) {
        b.stagger = Math.min(100, b.stagger + stGain);
        if (b.stagger >= 100) {
          b.staggered = true;
          b.staggerTimer = 2.5; // 2.5s kneel punish window!
          b.aiState = 'stagger';
          b.stagger = 0;
          this.sfx.playWardGong();
          this.callbacks.onHitJuice?.(true, 0.055);
          this.callbacks.onToast?.(`${b.name.toUpperCase()} STAGGERED · 2.5S PUNISH!`);
        }
      }

      b.hitFlash = 0.12;
      this._setHitFlash(b.refs, true);
      b.flashed = true;
      hitCount++;
      this._dmgPos.copy(b.pos); this._dmgPos.y += 3.4;
      this.callbacks.onImpactSparks?.(this._dmgPos, weaponMode === 'sword' ? 18 : 12);
      this.bossUi.spawnDamageNumber(this._dmgPos, dmg, camera, b.staggered || isInterrupt);
      this.sfx.playHitClang(true);

      this._evaluateBossPhases(b);
      if (b.hp <= 0) this._killBoss(b, origin);
    }

    if (hitCount > 0 && (isParryCounter || (weaponMode === 'sword' && baseDmg >= 120))) {
      this.callbacks.onHitJuice?.(true);
    }
    return hitCount;
  }

  _evaluateBossPhases(b) {
    if (b.id !== 'finalDemonLord' || !b.alive || b.dying) return;
    const ratio = b.hp / b.maxHp;
    const th = BALANCE_CONFIG.bosses.finalDemonLord.phaseThresholds;

    if (ratio <= th[1] && !b.phaseFlags.p2) {
      b.phaseFlags.p2 = true; b.phase = 2;
      this.sfx.playBossRoar();
      this.callbacks.onHitJuice?.(true);
      this.callbacks.onBossPhaseShift?.(2);
      this._escalateAura(b);
      this.callbacks.onToast?.('PHASE 2/4 · WRATH OF THE ABYSS — MOLTEN ARMOR IGNITED!');
      this._spawnEnemy('abyss_knight', 444, -6);
      this._spawnEnemy('soul_watcher', 446, 6);
    }
    if (ratio <= th[2] && !b.phaseFlags.p3) {
      b.phaseFlags.p3 = true; b.phase = 3;
      this.sfx.playBossRoar();
      this.fortress.shatterThrone();
      this.callbacks.onHitJuice?.(true);
      this.callbacks.onBossPhaseShift?.(3);
      this._escalateAura(b);
      this.callbacks.onToast?.('PHASE 3/4 · THE FALLEN THRONE — ABYSSAL PILLARS!');
    }
    if (ratio <= th[3] && !b.phaseFlags.p4) {
      b.phaseFlags.p4 = true; b.phase = 4;
      // Unfurl massive demonic wings in True Demon Form!
      if (b.refs.wingL && b.refs.wingR) {
        b.refs.wingL.visible = true;
        b.refs.wingR.visible = true;
      }
      b.mesh.scale.setScalar(1.22);
      this.sfx.playBossRoar();
      this.callbacks.onHitJuice?.(true);
      this.callbacks.onBossPhaseShift?.(4);
      this._escalateAura(b);
      this.callbacks.onToast?.('PHASE 4/4 · TRUE DEMON FORM — FINAL COVENANT READY!');
    }
  }

  _escalateAura(b) {
    const ring = b.refs.auraRing;
    if (!ring) return;
    ring.material.color.setHex([0xdc2626, 0xf97316, 0xa855f7, 0xff2d2d][b.phase - 1]);
    ring.material.opacity = 0.42 + (b.phase - 1) * 0.16;
    ring.scale.setScalar(1 + (b.phase - 1) * 0.18);
  }

  _initDeathCollapse(actor, hitOrigin = null, force = 5.0) {
    let dx = 0;
    let dz = -1;
    if (hitOrigin) {
      dx = actor.pos.x - hitOrigin.x;
      dz = actor.pos.z - hitOrigin.z;
      const len = Math.hypot(dx, dz);
      if (len > 1e-3) { dx /= len; dz /= len; }
      else { dx = 0; dz = -1; }
    }
    if (!actor.deathVel) actor.deathVel = new THREE.Vector3();
    if (!actor.deathSpin) actor.deathSpin = new THREE.Vector3();
    actor.deathVel.set(dx * force, force * 0.82, dz * force);
    actor.deathSpin.set(6.2, (Math.random() - 0.5) * 3.8, (Math.random() - 0.5) * 4.5);
  }

  _stepDeathCollapse(actor, dt, settleTime = 1.0, totalTime = 1.8) {
    actor.dissolveT += dt;
    if (!actor.deathVel || !actor.deathSpin) this._initDeathCollapse(actor, null, 3.8);
    actor.deathVel.y -= 18.0 * dt;
    actor.pos.addScaledVector(actor.deathVel, dt);
    const floorY = this._groundY(actor.pos.x, actor.pos.z) + 0.32;
    if (actor.pos.y < floorY) {
      actor.pos.y = floorY;
      actor.deathVel.y *= -0.26;
      actor.deathVel.x *= 0.68;
      actor.deathVel.z *= 0.68;
      actor.deathSpin.multiplyScalar(0.58);
    }
    actor.mesh.position.copy(actor.pos);
    actor.mesh.rotation.x = THREE.MathUtils.clamp(
      actor.mesh.rotation.x + actor.deathSpin.x * dt,
      -Math.PI * 0.52,
      Math.PI * 0.52
    );
    actor.mesh.rotation.z += actor.deathSpin.z * dt;
    if (actor.dissolveT > settleTime) {
      const fade = Math.max(0.01, 1 - (actor.dissolveT - settleTime) / Math.max(0.1, totalTime - settleTime));
      actor.mesh.scale.setScalar(fade);
    }
    if (actor.dissolveT >= totalTime) {
      actor.alive = false;
      actor.mesh.visible = false;
    }
  }

  _killBoss(b, hitOrigin = null) {
    if (b.dying) return;
    b.dying = true;
    b.dissolveT = 0;
    b.aiState = 'dying';
    b.hp = 0;
    this._initDeathCollapse(b, hitOrigin, 4.2);
    this.vfx.spawnDivinePowerBurst(b.pos);

    if (b.id === 'finalDemonLord') {
      this.finalLordDefeated = true;
      this.victoryTriggered = true;
      this.sfx.playVictoryFanfare();
      this.callbacks.onVictory?.(this.bossesDefeatedCount);
    } else {
      this.bossesDefeatedCount += 1;
      this.sfx.playDivineShockwave();
      this.callbacks.onBossDefeated?.(b, this.bossesDefeatedCount);
    }
  }

  triggerFinalDivineCovenant(playerPos, camera) {
    const lord = this.bosses.find((b) => b.id === 'finalDemonLord');
    if (!lord || !lord.alive) return false;
    this.vfx.spawnDivinePowerBurst(playerPos);
    this.vfx.spawnDivinePowerBurst(lord.pos);
    this.sfx.playVictoryFanfare();
    this.callbacks.onHitJuice?.(true);
    const dmg = BALANCE_CONFIG.covenant.finalCovenantCoreBreakDmg;
    lord.hp -= dmg;
    this._dmgPos.copy(lord.pos); this._dmgPos.y += 4.2;
    this.bossUi.spawnDamageNumber(this._dmgPos, dmg, camera, true);
    this._evaluateBossPhases(lord);
    if (lord.hp <= 0) this._killBoss(lord);
    return true;
  }

  getActiveNearbyBoss(playerPos) {
    let best = null;
    let bestD = 36;
    for (let i = 0; i < this.bosses.length; i++) {
      const b = this.bosses[i];
      if (!b.alive || b.dying) continue;
      const d = playerPos.distanceTo(b.pos);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  getActiveTelegraphs() {
    return this.telegraphs;
  }

  getRemainingOutsideDemons() {
    let n = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.alive && !e.dying && e.zone === 'outside') n++;
    }
    return n;
  }

  getRemainingFortressElites() {
    let n = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.alive && !e.dying && e.zone === 'fortress') n++;
    }
    return n;
  }

  getRemainingGuardianLords() {
    let n = 0;
    for (let i = 0; i < this.bosses.length; i++) {
      const b = this.bosses[i];
      if (b.id !== 'finalDemonLord' && b.alive && !b.dying) n++;
    }
    return n;
  }

  canEnterFortress() {
    return this.getRemainingOutsideDemons() === 0;
  }

  canEnterThroneHall() {
    return this.getRemainingGuardianLords() === 0 && this.getRemainingFortressElites() === 0;
  }

  _hasLineOfSight(from, to, collisionWorld) {
    if (!collisionWorld) return true;
    this._losOrigin.set(from.x, from.y + 1.4, from.z);
    this._losDir.set(to.x - from.x, (to.y + 1.2) - (from.y + 1.4), to.z - from.z);
    const dist = this._losDir.length();
    if (dist < 1.5) return true;
    this._losDir.divideScalar(dist);
    const hitDist = collisionWorld.raycastFirstHitDistance(this._losOrigin, this._losDir, dist);
    return hitDist < 0 || hitDist >= dist - 0.8;
  }

  update(dt, elapsedSec, playerPos, isGuarding, isParrying, camera, collisionWorld = null) {
    this._collisionWorld = collisionWorld;
    this.telegraphRings.update(dt);
    // 1. Tick pooled telegraph ground decals (circle / cone / line)
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.age += dt;
      const k = Math.min(1, tg.age / tg.duration);
      tg.fillMat.opacity = Math.min(0.32, (0.14 + k * 0.22) * (0.85 + 0.15 * Math.sin(elapsedSec * 18)));
      tg.rimMat.opacity = 0.48 + k * 0.46;
      if (k >= 1) {
        tg.onImpact?.();
        tg.active = false;
        tg.group.visible = false;
        tg.onImpact = null;
        this.telegraphs.splice(i, 1);
      }
    }

    // 2. Tick pooled enemy/boss projectiles (with wall ray-segment blocking)
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) continue;
      pr.life += dt;
      if (pr.homing) {
        this._dir.subVectors(playerPos, pr.pos);
        this._dir.y += 1.0;
        const spd = pr.vel.length();
        pr.vel.lerp(this._dir.normalize().multiplyScalar(spd), Math.min(1, dt * 2.2));
      }
      const stepDist = pr.vel.length() * dt;
      if (collisionWorld && stepDist > 0.01) {
        this._losOrigin.copy(pr.pos);
        this._losDir.copy(pr.vel).divideScalar(Math.max(0.001, pr.vel.length()));
        const wallHit = collisionWorld.raycastFirstHitDistance(this._losOrigin, this._losDir, stepDist + 0.25);
        if (wallHit > 0 && wallHit <= stepDist + 0.25) {
          this.callbacks.onImpactSparks?.(pr.pos, 6);
          pr.active = false; pr.mesh.visible = false;
          continue;
        }
      }
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.y += dt * 7;

      const hitPlayer = pr.pos.distanceToSquared(playerPos) < 2.2 * 2.2;
      if (hitPlayer) {
        const dmg = isParrying ? 0 : isGuarding ? Math.round(pr.dmg * 0.28) : pr.dmg;
        if (dmg > 0) this.callbacks.onPlayerHit?.(dmg);
        else { this.sfx.playWardGong(); this.callbacks.onToast?.('BOLT PARRIED!'); }
        pr.active = false; pr.mesh.visible = false;
      } else if (pr.life >= pr.maxLife) {
        pr.active = false; pr.mesh.visible = false;
      }
    }

    // 3. Aggressive Enemy AI FSM (distance-culled when > 75u from player!)
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      if (e.dying) {
        this._stepDeathCollapse(e, dt, 0.9, 1.6);
        continue;
      }

      if (e.flashed) {
        e.hitFlash -= dt;
        if (e.hitFlash <= 0) { e.flashed = false; this._setHitFlash(e.refs, false); }
      }

      // Distance sleep culling (near-zero CPU outside active biome!)
      const dx = playerPos.x - e.pos.x;
      const dz = playerPos.z - e.pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 75 * 75) continue;
      const dist = Math.sqrt(distSq);

      // Ambient idle/wing/orb animations
      e.animPhase += dt * 4.5;
      if (e.refs.orbs.length) {
        for (let o = 0; o < e.refs.orbs.length; o++) {
          const orb = e.refs.orbs[o];
          if (e.typeId === 'soul_watcher') { orb.rotation.x += dt * 1.4; orb.rotation.y += dt * 1.1; }
          else {
            const a = elapsedSec * 2.6 + o * 2.1;
            orb.position.set(Math.cos(a) * 0.9, 1.45 + Math.sin(a * 1.6) * 0.18, Math.sin(a) * 0.9);
          }
        }
      }
      if (e.refs.wingL && e.refs.wingR) {
        const flap = Math.sin(elapsedSec * 9.5 + i) * 0.48;
        e.refs.wingL.rotation.z = flap;
        e.refs.wingR.rotation.z = -flap;
      }

      // Apply knockback decay
      if (e.knockVel.lengthSq() > 0.05) {
        e.pos.x += e.knockVel.x * dt;
        e.pos.z += e.knockVel.z * dt;
        e.knockVel.multiplyScalar(Math.max(0, 1 - dt * 9));
        if (collisionWorld) collisionWorld.resolveCapsuleXZ(e.pos, 0.48, 1.85);
      }

      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        e.refs.body.rotation.x = 0.25;
        e.mesh.position.copy(e.pos);
        continue;
      }
      e.refs.body.rotation.x = 0;

      // FSM state transitions
      if (e.aiState === 'patrol') {
        if (dist < 28 && this._hasLineOfSight(e.pos, playerPos, collisionWorld)) {
          e.aiState = 'chase';
          e.attackCd = 0.7;
        } else {
          // Subtle patrol breathing/sway around home (grounded & wall-collided)
          const pAng = elapsedSec * 0.6 + i * 1.7;
          e.pos.x = e.home.x + Math.cos(pAng) * 2.0;
          e.pos.z = e.home.z + Math.sin(pAng) * 2.0;
          if (e.typeId !== 'demon_flyer' && e.typeId !== 'soul_watcher') {
            e.pos.y = this._groundY(e.pos.x, e.pos.z);
          }
          if (collisionWorld) collisionWorld.resolveCapsuleXZ(e.pos, 0.48, 1.85);
          e.mesh.position.copy(e.pos);
          continue;
        }
      }

      if (dist > 44) { e.aiState = 'patrol'; continue; }
      const yaw = Math.atan2(dx, dz);
      e.mesh.rotation.y = yaw;

      // Soul Watcher Alarm Gong
      if (e.typeId === 'soul_watcher' && dist < 18 && !e.alarmFired) {
        e.alarmFired = true;
        this.sfx.playWatcherAlarm();
        this.callbacks.onToast?.('SOUL WATCHER ALARM GONG · ABYSS KNIGHT SUMMONED!');
        this._spawnEnemy('abyss_knight', e.pos.x + 2, e.pos.z - 2);
      }

      // Shadow Stalker stealth blink (destination-grounded & LOS-checked)
      if (e.typeId === 'shadow_stalker' && dist < 16 && e.aiState === 'chase') {
        e.blinkCd -= dt;
        if (e.blinkCd <= 0) {
          e.blinkCd = 5.8;
          const bx = playerPos.x - Math.sin(yaw) * 2.5;
          const bz = playerPos.z - Math.cos(yaw) * 2.5;
          const by = this._groundY(bx, bz);
          this._dir.set(bx, by, bz);
          if (this._hasLineOfSight(e.pos, this._dir, collisionWorld)) {
            e.pos.set(bx, by, bz);
            if (collisionWorld) collisionWorld.resolveCapsuleXZ(e.pos, 0.5, 1.8);
            this.vfx.spawnShockwaveRing(e.pos, 0xa855f7, 2.2);
          }
        }
      }

      if (e.aiState === 'telegraph') {
        e.stateTimer -= dt;
        if (e.refs.armR) e.refs.armR.rotation.x = -1.35; // Clear wind-up pose!
        if (e.stateTimer <= 0) { e.aiState = 'recovery'; e.stateTimer = 0.65; }
        e.mesh.position.copy(e.pos);
        continue;
      }

      if (e.aiState === 'recovery') {
        e.stateTimer -= dt;
        if (e.refs.armR) e.refs.armR.rotation.x = 0.55;
        if (e.stateTimer <= 0) { e.aiState = 'chase'; e.attackCd = 1.6 + Math.random() * 0.9; }
        e.mesh.position.copy(e.pos);
        continue;
      }

      // CHASE / FLANK with neighbor separation so enemies never overlap!
      this._sep.set(0, 0, 0);
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j || !this.enemies[j].alive || this.enemies[j].dying) continue;
        const ox = e.pos.x - this.enemies[j].pos.x;
        const oz = e.pos.z - this.enemies[j].pos.z;
        const odSq = ox * ox + oz * oz;
        if (odSq > 0.01 && odSq < 9.0) {
          const inv = 1 / Math.sqrt(odSq);
          this._sep.x += ox * inv;
          this._sep.z += oz * inv;
        }
      }

      const isRanged = e.typeId === 'demon_archer' || e.typeId === 'demon_mage' || e.typeId === 'soul_witch';
      const nx = dx / Math.max(dist, 0.1);
      const nz = dz / Math.max(dist, 0.1);
      let vx = this._sep.x * 2.2;
      let vz = this._sep.z * 2.2;

      if (isRanged && dist < 7.5) {
        vx -= nx * e.speed * 0.72; vz -= nz * e.speed * 0.72;
      } else if (dist > e.range * 0.92) {
        // Tactical flanking arc so mobs circle aggressively instead of straight-lining
        vx += (nx - nz * 0.34 * e.flankSign) * e.speed;
        vz += (nz + nx * 0.34 * e.flankSign) * e.speed;
      }
      // Lava avoidance steering (enemies steer out of magma trenches & fissures)
      this._computeLavaAvoidance(e.pos.x, e.pos.y, e.pos.z, this._avoidVec);
      vx += this._avoidVec.x;
      vz += this._avoidVec.z;
      // BVH obstacle avoidance steering (whisker ray around pillars & walls)
      this._avoidVec.set(0, 0, 0);
      this._applyObstacleAvoidance(e.pos, vx, vz, collisionWorld, this._avoidVec);
      vx += this._avoidVec.x;
      vz += this._avoidVec.z;
      e.pos.x += vx * dt;
      e.pos.z += vz * dt;
      e.pos.y = this._groundY(e.pos.x, e.pos.z);
      if (collisionWorld) collisionWorld.resolveCapsuleXZ(e.pos, 0.48, 1.85);
      e.mesh.position.copy(e.pos);

      if (e.refs.legL && e.refs.legR) {
        const swing = Math.sin(e.animPhase * 1.4) * 0.36;
        e.refs.legL.rotation.x = swing; e.refs.legR.rotation.x = -swing;
      }
      if (e.refs.armR) e.refs.armR.rotation.x = 0;

      // Launch aggressive telegraphed attack!
      e.attackCd -= dt;
      if (e.attackCd <= 0 && dist <= (isRanged ? e.range : e.range + 1.8)) {
        e.aiState = 'telegraph';
        const windUp = isRanged ? 0.72 : 0.78;
        e.stateTimer = windUp;
        if (isRanged) {
          this._spawnTelegraph(e.pos, { shape: 'line', width: 1.2, length: Math.min(dist + 2, 16), yaw, duration: windUp, color: 0xa855f7, onImpact: () => {
            if (!e.alive || e.dying) return;
            this._dir.set(Math.sin(yaw), 0, Math.cos(yaw));
            this._spawnProjectile(e.pos, this._dir, 18, e.dmg, e.typeId === 'demon_archer' ? 0xf97316 : 0xa855f7, false);
          }});
        } else {
          const meleeR = e.range + 1.0;
          this._spawnTelegraph(e.pos, { shape: 'circle', radius: meleeR, duration: windUp, color: 0xdc2626, onImpact: () => {
            if (!e.alive || e.dying) return;
            if (hitCircleXZ(playerPos, e.pos, meleeR)) {
              if (isParrying) {
                e.staggerTimer = 2.0;
                this.sfx.playWardGong();
                this.callbacks.onToast?.(`PARRIED ${e.typeId.replace('_', ' ').toUpperCase()}!`);
              } else {
                this.callbacks.onPlayerHit?.(isGuarding ? Math.round(e.dmg * 0.28) : e.dmg);
              }
            }
          }});
        }
      }
    }

    // 4. Aggressive Boss FSM (3 Guardian Bosses + 4-Phase Final Demon Lord!)
    for (let i = 0; i < this.bosses.length; i++) {
      const b = this.bosses[i];
      if (!b.alive) continue;

      if (b.dying) {
        this._stepDeathCollapse(b, dt, 1.4, 2.5);
        continue;
      }

      if (b.flashed) {
        b.hitFlash -= dt;
        if (b.hitFlash <= 0) { b.flashed = false; this._setHitFlash(b.refs, false); }
      }

      // Continuous boss animations (lanterns, wings, Phase 4 wing unfurl, core pulse!)
      if (b.refs.lanterns.length) {
        for (let l = 0; l < b.refs.lanterns.length; l++) {
          const a = elapsedSec * 1.85 + l * 2.09;
          b.refs.lanterns[l].position.set(Math.cos(a) * 2.5, 2.3 + Math.sin(a * 1.7) * 0.45, Math.sin(a) * 2.5);
          b.refs.lanterns[l].rotation.y += dt * 1.8;
        }
      }
      if (b.refs.wingL && b.refs.wingR && b.refs.wingL.visible) {
        if (b.id === 'finalDemonLord' && b.phase === 4) {
          const s = b.refs.wingL.scale.x + (1.28 - b.refs.wingL.scale.x) * Math.min(1, dt * 3.0);
          b.refs.wingL.scale.setScalar(s); b.refs.wingR.scale.setScalar(s);
        }
        const fl = Math.sin(elapsedSec * (b.id === 'abyssalDragon' ? 4.8 : 3.2)) * 0.36;
        b.refs.wingL.rotation.z = fl; b.refs.wingR.rotation.z = -fl;
      }
      if (b.refs.tail) b.refs.tail.rotation.y = Math.sin(elapsedSec * 2.4) * 0.25;
      if (b.refs.jaw) {
        const targetJaw = b.aiState === 'telegraph' ? 0.56 : (b.aiState === 'recovery' ? 0.22 : 0.1 + Math.max(0, Math.sin(elapsedSec * 2.2 + i)) * 0.12);
        b.refs.jaw.rotation.x += (targetJaw - b.refs.jaw.rotation.x) * Math.min(1, dt * 8.0);
      }
      if (b.refs.auraRing) b.refs.auraRing.rotation.z += dt * (b.phase === 4 ? 1.8 : 0.75);
      if (b.refs.core) {
        const pulse = 1 + Math.sin(elapsedSec * (b.phase >= 2 ? 6.0 : 2.5)) * 0.1;
        b.refs.core.scale.set(0.85 * pulse, 1.3 * pulse, 0.52 * pulse);
      }

      const dist = playerPos.distanceTo(b.pos);
      if (dist > 40) continue;

      // Kneel stagger punish pose (2.5s!)
      if (b.staggered) {
        b.staggerTimer -= dt;
        b.refs.body.position.y = b.id === 'soulMatriarch' ? 0.55 : -0.78;
        b.refs.body.rotation.x = 0.28;
        if (b.staggerTimer <= 0) {
          b.staggered = false;
          b.aiState = 'chase';
          b.refs.body.position.y = b.id === 'soulMatriarch' ? 1.2 : 0;
          b.refs.body.rotation.x = 0;
        }
        continue;
      }
      b.refs.body.position.y = b.id === 'soulMatriarch' ? 1.2 + Math.sin(elapsedSec * 2.0) * 0.25 : 0;
      b.refs.body.rotation.x = 0;

      const dx = playerPos.x - b.pos.x;
      const dz = playerPos.z - b.pos.z;
      const yaw = Math.atan2(dx, dz);
      b.mesh.rotation.y = yaw;

      // Rapid Phase 2+ dash velocity
      if (b.dashVel.lengthSq() > 0.2) {
        b.pos.x += b.dashVel.x * dt;
        b.pos.z += b.dashVel.z * dt;
        b.dashVel.multiplyScalar(Math.max(0, 1 - dt * 5.0));
        b.pos.y = this._groundY(b.pos.x, b.pos.z);
        if (collisionWorld) collisionWorld.resolveCapsuleXZ(b.pos, 1.15, 3.2);
        clampBossToArenaBounds(b.pos, this.bossArenaBounds[b.id]);
        b.mesh.position.copy(b.pos);
      }

      if (b.aiState === 'telegraph') {
        b.stateTimer -= dt;
        if (b.refs.armR) b.refs.armR.rotation.x = -1.6;
        if (b.stateTimer <= 0) { b.aiState = 'recovery'; b.stateTimer = 0.72; }
        continue;
      }
      if (b.aiState === 'recovery') {
        b.stateTimer -= dt;
        if (b.refs.armR) b.refs.armR.rotation.x = 0.6;
        if (b.stateTimer <= 0) b.aiState = 'chase';
        continue;
      }

      b.aiState = 'chase';
      if (dist > 5.0 && b.id !== 'soulMatriarch') {
        const sp = b.id === 'finalDemonLord' ? 3.8 + b.phase * 0.5 : 3.4;
        const bnx = dx / dist;
        const bnz = dz / dist;
        const flankBias = Math.sin(elapsedSec * 0.85 + i * 2.1) * 0.32;
        let bvx = (bnx - bnz * flankBias) * sp;
        let bvz = (bnz + bnx * flankBias) * sp;
        this._computeLavaAvoidance(b.pos.x, b.pos.y, b.pos.z, this._avoidVec);
        bvx += this._avoidVec.x * 0.8;
        bvz += this._avoidVec.z * 0.8;
        this._avoidVec.set(0, 0, 0);
        this._applyObstacleAvoidance(b.pos, bvx, bvz, collisionWorld, this._avoidVec);
        bvx += this._avoidVec.x * 0.7;
        bvz += this._avoidVec.z * 0.7;
        b.pos.x += bvx * dt;
        b.pos.z += bvz * dt;
        b.pos.y = this._groundY(b.pos.x, b.pos.z);
        if (collisionWorld) collisionWorld.resolveCapsuleXZ(b.pos, b.id === 'abyssalDragon' ? 2.4 : 1.15, 3.2);
        clampBossToArenaBounds(b.pos, this.bossArenaBounds[b.id]);
        b.mesh.position.copy(b.pos);
      } else if (b.id === 'soulMatriarch' && dist < 8.5) {
        let bvx = -(dx / dist) * 2.8;
        let bvz = -(dz / dist) * 2.8;
        this._computeLavaAvoidance(b.pos.x, b.pos.y, b.pos.z, this._avoidVec);
        bvx += this._avoidVec.x * 0.7;
        bvz += this._avoidVec.z * 0.7;
        b.pos.x += bvx * dt;
        b.pos.z += bvz * dt;
        b.pos.y = this._groundY(b.pos.x, b.pos.z);
        if (collisionWorld) collisionWorld.resolveCapsuleXZ(b.pos, 0.9, 3.0);
        clampBossToArenaBounds(b.pos, this.bossArenaBounds[b.id]);
        b.mesh.position.copy(b.pos);
      }

      // Boss pattern attacks with clear crimson/violet ground telegraphs!
      b.attackCd -= dt;
      if (b.attackCd <= 0) {
        b.patternIdx = (b.patternIdx + 1) % 3;
        b.aiState = 'telegraph';
        const windUp = b.id === 'finalDemonLord' ? Math.max(0.75, 1.15 - b.phase * 0.08) : 0.95;
        b.stateTimer = windUp;
        b.attackCd = b.id === 'finalDemonLord' ? Math.max(1.85, 3.2 - b.phase * 0.32) : 2.9;

        const baseDmg = b.dmg + (b.id === 'finalDemonLord' ? (b.phase - 1) * 16 : 0);
        const dealAoE = (center, radius) => {
          if (!b.alive || b.dying || b.staggered) return;
          this.vfx.spawnShockwaveRing(center, b.id === 'soulMatriarch' ? 0xa855f7 : 0xdc2626, radius);
          this.callbacks.onBossSlam?.(center, radius);
          if (hitCircleXZ(playerPos, center, radius)) {
            const dmg = isParrying ? 0 : isGuarding ? Math.round(baseDmg * 0.28) : baseDmg;
            if (dmg > 0) this.callbacks.onPlayerHit?.(dmg);
            else { this.sfx.playWardGong(); this.callbacks.onToast?.('BOSS SLAM PARRIED!'); }
          }
        };
        const dealConeAoE = (origin, coneYaw, radius, halfAngle = 0.52) => {
          if (!b.alive || b.dying || b.staggered) return;
          this.vfx.spawnShockwaveRing(origin, 0xf97316, radius * 0.55);
          this.callbacks.onBossSlam?.(origin, radius * 0.55);
          if (hitConeXZ(playerPos, origin, coneYaw, radius, halfAngle)) {
            const dmg = isParrying ? 0 : isGuarding ? Math.round(baseDmg * 0.28) : baseDmg;
            if (dmg > 0) this.callbacks.onPlayerHit?.(dmg);
            else { this.sfx.playWardGong(); this.callbacks.onToast?.('BREATH CONE PARRIED!'); }
          }
        };

        if (b.id === 'abyssalDragon') {
          // Alternating telegraphed fire-breath cone & tail whip slam (exact visual == hitbox!)
          if (b.patternIdx % 2 === 0) {
            const coneR = 13.5;
            this._spawnTelegraph(b.pos, { shape: 'cone', radius: coneR, yaw, duration: windUp, color: 0xf97316, onImpact: () => {
              if (!b.alive || b.dying || b.staggered) return;
              this._dir.set(Math.sin(yaw), 0, Math.cos(yaw));
              this._spawnProjectile(b.pos, this._dir, 17, baseDmg * 0.85, 0xf97316, false);
              dealConeAoE(b.pos, yaw, coneR, 0.52);
            }});
          } else {
            this._spawnTelegraph(b.pos, { shape: 'circle', radius: 8.5, duration: windUp, color: 0xa21caf, onImpact: () => dealAoE(b.pos, 8.5) });
          }
        } else if (b.id === 'soulMatriarch') {
          // Homing soul bolts + ritual curse circle!
          if (b.patternIdx % 2 === 0) {
            const snap = playerPos.clone();
            this._spawnTelegraph(snap, { shape: 'circle', radius: 5.5, duration: windUp, color: 0xa855f7, onImpact: () => dealAoE(snap, 5.5) });
          } else {
            this._spawnTelegraph(b.pos, { shape: 'line', width: 2.2, length: 14, yaw, duration: windUp, color: 0xa855f7, onImpact: () => {
              if (!b.alive || b.dying || b.staggered) return;
              this._dir.set(Math.sin(yaw), 0, Math.cos(yaw));
              this._spawnProjectile(b.pos, this._dir, 12.5, baseDmg * 0.72, 0xa855f7, true);
            }});
          }
        } else if (b.id === 'finalDemonLord') {
          // Escalating 4-Phase Demon Lord moveset!
          if (b.phase === 1 || b.patternIdx === 0) {
            this._spawnTelegraph(b.pos, { shape: 'line', width: 3.4, length: 15, yaw, duration: windUp, color: 0xdc2626, onImpact: () => {
              if (!b.alive || b.dying || b.staggered) return;
              this._dir.set(Math.sin(yaw), 0, Math.cos(yaw));
              this._spawnProjectile(b.pos, this._dir, 19, baseDmg, 0xdc2626, false);
            }});
          } else if (b.phase === 2) {
            b.dashVel.set(Math.sin(yaw) * 18, 0, Math.cos(yaw) * 18);
            this._spawnTelegraph(b.pos, { shape: 'circle', radius: 8.5, duration: windUp, color: 0xf97316, onImpact: () => dealAoE(b.pos, 8.5) });
          } else if (b.phase === 3) {
            const snap = playerPos.clone();
            this._spawnTelegraph(snap, { shape: 'circle', radius: 6.8, duration: windUp, color: 0xa855f7, onImpact: () => dealAoE(snap, 6.8) });
            this._dir.set(Math.sin(yaw), 0, Math.cos(yaw));
            this._spawnProjectile(b.pos, this._dir, 13, baseDmg * 0.7, 0xa855f7, true);
          } else {
            // Phase 4 True Demon Form arena-wide telegraphed ultimate!
            this._spawnTelegraph(b.pos, { shape: 'circle', radius: 12.5, duration: windUp + 0.15, color: 0xdc2626, onImpact: () => dealAoE(b.pos, 12.5) });
          }
        } else {
          // Dread Marshal molten shockwave slam — single source of truth from balanceConfig!
          const slamR = BALANCE_CONFIG.bosses.dreadMarshal.shockwaveRadius;
          this._spawnTelegraph(b.pos, { shape: 'circle', radius: slamR, duration: windUp, color: 0xdc2626, onImpact: () => dealAoE(b.pos, slamR) });
        }
      }
    }

    // 5. Update Top-Center Cinematic Boss Bar (zero per-frame querySelector!)
    this.bossUi.updateBossHud(this.getActiveNearbyBoss(playerPos), this.bossesDefeatedCount);
  }
}
