import * as THREE from 'three';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { buildEnemyRig } from './EnemyRigFactory.js';
import { buildBossRig } from './BossRigFactory.js';
import { getTerrainHeight } from '../world/WorldTerrain.js';

/**
 * SUMMONER — Module 01: Combat Manager — All 16 Enemies, 3 Guardian Bosses & 4-Phase Final Demon Lord
 * Implements role-based AI, telegraphed ground warning decals, parry stagger,
 * Soul Watcher Alarm Gong, Final Divine Covenant core-break climax & Victory state.
 */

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
    this.bossesDefeatedCount = 0;
    this.finalLordDefeated = false;
    this.victoryTriggered = false;

    this._telegraphGeo = new THREE.RingGeometry(0.1, 1.0, 28).rotateX(-Math.PI / 2);
    this._spawnAll16BestiaryUnits();
    this._spawnAll4Bosses();
  }

  _groundY(x, z) {
    return x >= 342 ? this.fortress.floorY : getTerrainHeight(x, z);
  }

  _spawnEnemy(typeId, x, z) {
    const spec = BALANCE_CONFIG.enemies[typeId];
    if (!spec) return null;
    const mesh = buildEnemyRig(typeId, this.materialLib, this.charMat);
    const y = this._groundY(x, z);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const rec = {
      typeId,
      mesh,
      refs: mesh.userData.refs,
      pos: new THREE.Vector3(x, y, z),
      home: new THREE.Vector3(x, y, z),
      hp: spec.hp,
      maxHp: spec.hp,
      dmg: spec.dmg,
      speed: spec.speed,
      range: spec.range,
      gold: spec.gold,
      state: 'patrol',
      attackCd: 1.0 + Math.random(),
      staggerTimer: 0,
      alarmFired: false,
      blinkCd: 5.5,
      alive: true,
      hitFlash: 0,
    };
    this.enemies.push(rec);
    return rec;
  }

  _spawnAll16BestiaryUnits() {
    // A. Sacred Lands — 4 Units (Figure 10)
    this._spawnEnemy('corrupted_wolf', -325, 42);
    this._spawnEnemy('crystal_beetle', -245, 76);
    this._spawnEnemy('ancient_golem', -232, 92);
    this._spawnEnemy('fallen_guardian', -222, -98);

    // B. Demon Army — 6 Units (Figure 11 — Ashen Frontier & Demon Territory)
    this._spawnEnemy('demon_soldier', 175, -6);
    this._spawnEnemy('demon_archer', 196, -58);
    this._spawnEnemy('demon_berserker', 208, 22);
    this._spawnEnemy('demon_mage', 216, -24);
    this._spawnEnemy('demon_flyer', 194, 34);
    this._spawnEnemy('demon_beast', 286, -26);

    // C. Demon Fortress Elites — 6 Units (Figure 12 — Inside 6-Zone Fortress X: 342..470)
    this._spawnEnemy('abyss_knight', 356, -4);
    this._spawnEnemy('soul_watcher', 360, 6);
    this._spawnEnemy('executioner', 380, 16);
    this._spawnEnemy('soul_witch', 380, -12);
    this._spawnEnemy('shadow_stalker', 398, -18);
    this._spawnEnemy('hellbeast', 416, 12);
  }

  _spawnBoss(id, x, z) {
    const spec = BALANCE_CONFIG.bosses[id];
    const mesh = buildBossRig(id, this.materialLib);
    const y = this._groundY(x, z);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const rec = {
      id,
      name: spec.name,
      mesh,
      refs: mesh.userData.refs,
      pos: new THREE.Vector3(x, y, z),
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      dmg: spec.dmg || spec.baseDmg,
      gold: spec.gold || spec.victoryGoldBonus || 1200,
      phase: 1,
      stagger: 0,
      staggered: false,
      staggerTimer: 0,
      attackCd: 2.2,
      alive: true,
      hitFlash: 0,
      phaseFlags: { p2: false, p3: false, p4: false },
    };
    this.bosses.push(rec);
    return rec;
  }

  _spawnAll4Bosses() {
    this._spawnBoss('dreadMarshal', 386, 12);   // Zone 2: Bloodstone Courtyard
    this._spawnBoss('soulMatriarch', 386, -17); // Zone 3: Soul Prison
    this._spawnBoss('abyssalDragon', 416, -15); // Zone 4: Ritual Chamber
    this._spawnBoss('finalDemonLord', 454, 0);  // Zone 6: Throne Hall (LOCKED Win Condition!)
  }

  _spawnTelegraph(pos, radius, duration, color, onImpact) {
    // Sleek glowing outer rim + translucent pulsing inner fill (opacity: 0.25!)
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y + 0.16, pos.z);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(0.88, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    g.add(rim, fill);
    g.scale.setScalar(radius);
    this.scene.add(g);
    this.telegraphs.push({ mesh: g, fillMat: fill.material, rimMat: rim.material, radius, age: 0, duration, onImpact });
  }

  playerAttackHit(origin, range, baseDmg, weaponMode, camera, isParryCounter = false) {
    let hitCount = 0;

    // 1. Check regular 16 bestiary units
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (origin.distanceTo(e.pos) > range + 1.2) continue;

      let dmg = baseDmg;
      // Role weaknesses from PDF bestiary tables!
      if (weaponMode === 'pistols' && (e.typeId === 'demon_flyer' || e.typeId === 'soul_watcher' || e.typeId === 'demon_mage')) {
        dmg *= 1.65;
      }
      if (e.typeId === 'crystal_beetle' && weaponMode === 'sword' && !isParryCounter) {
        dmg *= 0.65; // Frontal carapace deflection!
      }
      if (e.staggerTimer > 0) dmg *= 1.5;

      e.hp -= dmg;
      e.hitFlash = 0.18;
      hitCount++;
      this.bossUi.spawnDamageNumber(e.pos, dmg, camera, dmg > baseDmg * 1.25);
      this.sfx.playHitClang(false);

      if (e.hp <= 0) {
        e.alive = false;
        e.mesh.visible = false;
        this.vfx.spawnShockwaveRing(e.pos, 0xf5d68a, 2.8);
        this.callbacks.onEnemyKilled?.(e);
      }
    }

    // 2. Check Guardian Bosses & Final Demon Lord
    for (const b of this.bosses) {
      if (!b.alive) continue;
      if (origin.distanceTo(b.pos) > range + 3.2) continue;

      let dmg = baseDmg;
      if (weaponMode === 'pistols' && b.id === 'abyssalDragon') dmg *= 1.45;
      if (b.id === 'finalDemonLord') {
        const barrierMod = Math.max(0.55, 1.0 - (3 - this.bossesDefeatedCount) * BALANCE_CONFIG.bosses.finalDemonLord.barrierReductionPerBoss * 0.5);
        dmg *= barrierMod;
      }
      if (b.staggered) dmg *= 1.5;

      b.hp -= dmg;
      b.stagger = Math.min(100, b.stagger + (weaponMode === 'sword' ? 14 : 9));
      if (b.stagger >= 100 && !b.staggered) {
        b.staggered = true;
        b.staggerTimer = 3.0;
        b.stagger = 0;
        this.callbacks.onToast?.(`${b.name.toUpperCase()} STAGGERED!`);
      }
      b.hitFlash = 0.14;
      hitCount++;
      this.bossUi.spawnDamageNumber(b.pos.clone().add(new THREE.Vector3(0, 3.2, 0)), dmg, camera, b.staggered);
      this.sfx.playHitClang(true);

      this._evaluateBossPhases(b);

      if (b.hp <= 0) {
        this._killBoss(b);
      }
    }

    return hitCount;
  }

  _evaluateBossPhases(b) {
    if (b.id !== 'finalDemonLord' || !b.alive) return;
    const ratio = b.hp / b.maxHp;
    const th = BALANCE_CONFIG.bosses.finalDemonLord.phaseThresholds;

    if (ratio <= th[1] && !b.phaseFlags.p2) {
      b.phaseFlags.p2 = true;
      b.phase = 2;
      this.sfx.playBossRoar();
      this.callbacks.onToast?.('PHASE 2/4 · WRATH OF THE ABYSS — WATCHERS SUMMONED!');
      this._spawnEnemy('abyss_knight', 444, -6);
      this._spawnEnemy('soul_watcher', 446, 6);
    }
    if (ratio <= th[2] && !b.phaseFlags.p3) {
      b.phaseFlags.p3 = true;
      b.phase = 3;
      this.sfx.playBossRoar();
      this.fortress.shatterThrone();
      this.callbacks.onToast?.('PHASE 3/4 · THE FALLEN THRONE — SHATTERED COVER!');
    }
    if (ratio <= th[3] && !b.phaseFlags.p4) {
      b.phaseFlags.p4 = true;
      b.phase = 4;
      b.mesh.scale.setScalar(1.24);
      this.sfx.playBossRoar();
      this.callbacks.onToast?.('PHASE 4/4 · TRUE DEMON FORM — COVENANT OVERDRIVE READY!');
    }
  }

  _killBoss(b) {
    b.alive = false;
    b.hp = 0;
    b.mesh.visible = false;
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
    // Blazing 4-player Covenant Overdrive shatters the Final Demon Lord's core!
    this.vfx.spawnDivinePowerBurst(playerPos);
    this.vfx.spawnDivinePowerBurst(lord.pos);
    this.sfx.playVictoryFanfare();
    const dmg = BALANCE_CONFIG.covenant.finalCovenantCoreBreakDmg;
    lord.hp -= dmg;
    this.bossUi.spawnDamageNumber(lord.pos.clone().add(new THREE.Vector3(0, 4.2, 0)), dmg, camera, true);
    if (lord.hp <= 0) {
      this._killBoss(lord);
    }
    return true;
  }

  getActiveNearbyBoss(playerPos) {
    let best = null;
    let bestD = 32;
    for (const b of this.bosses) {
      if (!b.alive) continue;
      const d = playerPos.distanceTo(b.pos);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  getBossColliders() {
    return this.bosses.filter((b) => b.alive).map((b) => b.mesh);
  }

  update(dt, elapsedSec, playerPos, isGuarding, isParrying, camera) {
    // 1. Tick active sleek translucent telegraph rings
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.age += dt;
      const k = Math.min(1, tg.age / tg.duration);
      const pulse = 0.22 + 0.08 * Math.sin(elapsedSec * 16);
      if (tg.fillMat) {
        tg.fillMat.opacity = Math.min(0.28, pulse * (0.5 + k * 0.7));
        tg.rimMat.opacity = 0.45 + k * 0.42;
      }
      if (k >= 1) {
        tg.onImpact?.();
        this.scene.remove(tg.mesh);
        tg.fillMat?.dispose();
        tg.rimMat?.dispose();
        this.telegraphs.splice(i, 1);
      }
    }

    // 2. Animate & run role-based AI for all 16 enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.refs.orbs?.length) {
        e.refs.orbs.forEach((o, i) => {
          if (e.typeId === 'soul_watcher') {
            o.rotation.x += dt * (1.2 + i * 0.4);
            o.rotation.y += dt * (0.9 + i * 0.3);
          } else {
            const a = elapsedSec * 2.5 + i * 2.1;
            o.position.set(Math.cos(a) * 0.9, 1.35 + Math.sin(a * 1.5) * 0.2, Math.sin(a) * 0.9);
          }
        });
      }
      if (e.refs.wingL && e.refs.wingR) {
        const flap = Math.sin(elapsedSec * 9.5) * 0.42;
        e.refs.wingL.rotation.z = flap;
        e.refs.wingR.rotation.z = -flap;
      }

      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        continue;
      }

      const dist = playerPos.distanceTo(e.pos);
      if (dist > 26) {
        e.state = 'patrol';
        continue;
      }

      const dx = playerPos.x - e.pos.x;
      const dz = playerPos.z - e.pos.z;
      e.mesh.rotation.y = Math.atan2(dx, dz);

      // Stealth Blink (Shadow Stalker)
      if (e.typeId === 'shadow_stalker' && dist < 16) {
        e.blinkCd -= dt;
        if (e.blinkCd <= 0) {
          e.blinkCd = 6.2;
          e.pos.set(playerPos.x - Math.sin(e.mesh.rotation.y) * 2.4, this._groundY(playerPos.x, playerPos.z), playerPos.z - Math.cos(e.mesh.rotation.y) * 2.4);
          this.vfx.spawnShockwaveRing(e.pos, 0xa855f7, 2.2);
        }
      }

      // Soul Watcher Alarm Gong summons Abyss Knight if ignored!
      if (e.typeId === 'soul_watcher' && dist < 18 && !e.alarmFired) {
        e.alarmFired = true;
        this.sfx.playWatcherAlarm();
        this.callbacks.onToast?.('SOUL WATCHER ALARM GONG · ABYSS KNIGHT SUMMONED!');
        this._spawnEnemy('abyss_knight', e.pos.x + 2, e.pos.z - 2);
      }

      // Ranged kite vs melee engage
      const isRanged = e.typeId === 'demon_archer' || e.typeId === 'demon_mage' || e.typeId === 'soul_witch';
      if (isRanged && dist < 6.5) {
        e.pos.x -= (dx / Math.max(dist, 0.1)) * e.speed * 0.7 * dt;
        e.pos.z -= (dz / Math.max(dist, 0.1)) * e.speed * 0.7 * dt;
      } else if (dist > e.range) {
        e.pos.x += (dx / Math.max(dist, 0.1)) * e.speed * dt;
        e.pos.z += (dz / Math.max(dist, 0.1)) * e.speed * dt;
      }

      e.pos.y = this._groundY(e.pos.x, e.pos.z);
      e.mesh.position.copy(e.pos);

      e.attackCd -= dt;
      if (dist <= e.range + 1.0 && e.attackCd <= 0) {
        e.attackCd = 2.6 + Math.random() * 1.2;
        this._spawnTelegraph(e.pos, e.range + 1.0, 0.85, 0xdc2626, () => {
          if (!e.alive) return;
          if (playerPos.distanceTo(e.pos) <= e.range + 1.4) {
            if (isParrying) {
              e.staggerTimer = 2.0;
              this.sfx.playWardGong();
              this.callbacks.onToast?.(`PARRIED ${e.typeId.replace('_', ' ').toUpperCase()}!`);
            } else {
              const dmg = isGuarding ? Math.round(e.dmg * 0.28) : e.dmg;
              this.callbacks.onPlayerHit?.(dmg);
            }
          }
        });
      }
    }

    // 3. Animate & run AI for 3 Guardian Bosses + 4-Phase Final Demon Lord
    for (const b of this.bosses) {
      if (!b.alive) continue;
      if (b.refs.lanterns?.length) {
        b.refs.lanterns.forEach((l, i) => {
          const a = elapsedSec * 1.8 + i * 2.09;
          l.position.set(Math.cos(a) * 2.4, 2.2 + Math.sin(a * 1.6) * 0.4, Math.sin(a) * 2.4);
        });
      }
      if (b.refs.wingL && b.refs.wingR) {
        const fl = Math.sin(elapsedSec * 4.5) * 0.35;
        b.refs.wingL.rotation.z = fl;
        b.refs.wingR.rotation.z = -fl;
      }
      if (b.refs.auraRing) b.refs.auraRing.rotation.z += dt * 0.8;

      if (b.staggered) {
        b.staggerTimer -= dt;
        if (b.staggerTimer <= 0) b.staggered = false;
        continue;
      }

      const dist = playerPos.distanceTo(b.pos);
      if (dist > 34) continue;

      const dx = playerPos.x - b.pos.x;
      const dz = playerPos.z - b.pos.z;
      b.mesh.rotation.y = Math.atan2(dx, dz);

      if (dist > 4.6) {
        const sp = b.id === 'finalDemonLord' ? 3.2 + b.phase * 0.45 : 3.0;
        b.pos.x += (dx / dist) * sp * dt;
        b.pos.z += (dz / dist) * sp * dt;
        b.mesh.position.set(b.pos.x, this._groundY(b.pos.x, b.pos.z), b.pos.z);
      }

      b.attackCd -= dt;
      if (b.attackCd <= 0) {
        b.attackCd = b.id === 'finalDemonLord' ? Math.max(1.8, 3.6 - b.phase * 0.4) : 3.4;
        const r = b.id === 'dreadMarshal' ? 6.8 : b.id === 'finalDemonLord' ? 6.2 + b.phase : 5.6;
        const color = b.id === 'soulMatriarch' ? 0xa855f7 : 0xdc2626;
        this._spawnTelegraph(playerPos.clone(), r, 1.05, color, () => {
          if (!b.alive) return;
          this.vfx.spawnShockwaveRing(b.pos, color, r);
          if (playerPos.distanceTo(b.pos) <= r + 3.0) {
            const raw = b.dmg + (b.id === 'finalDemonLord' ? (b.phase - 1) * 18 : 0);
            const dmg = isParrying ? 0 : isGuarding ? Math.round(raw * 0.28) : raw;
            if (dmg > 0) this.callbacks.onPlayerHit?.(dmg);
            else this.callbacks.onToast?.('BOSS SLAM PARRIED!');
          }
        });
      }
    }

    // 4. Update Top-Center Cinematic Boss Bar
    const nearBoss = this.getActiveNearbyBoss(playerPos);
    this.bossUi.updateBossHud(nearBoss, this.bossesDefeatedCount);
  }
}
