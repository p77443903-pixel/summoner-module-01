import * as THREE from 'three';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';

/**
 * SUMMONER — Module 01: GOD Character Full Animation State Machine (Page 8 LOCKED)
 *
 * States:
 *  - idle, walk, run (with forward sprint lean, cape physics & boot dust)
 *  - sword_combo (4-hit chain: cleave, reverse sweep, lunge thrust, overhead radiant arc)
 *  - pistol_fire (alternating twin-fire recoil + crystal-chamber flourish reload)
 *  - defence (diagonal blade guard + hexagonal sapphire ward shield + parry flash)
 *  - divine_power (hover, skyward blade raise, radiant shockwave slam)
 *  - support (outstretched palm Covenant pulse)
 *  - victory (grounded royal sword salute)
 */

export class GodAnimationController {
  constructor(rig, vfx, sfx) {
    this.rig = rig;
    this.vfx = vfx;
    this.sfx = sfx;

    this.state = 'idle';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.walkPhase = 0;
    this.dustCooldown = 0;

    // Sword 4-hit combo tracking
    this.comboStep = 0;
    this.comboResetTimer = 0;

    // Dual pistols tracking
    this.pistolHandToggle = 1;
    this.pistolAmmo = BALANCE_CONFIG.godCharacter.pistolMagSize;
    this.reloadTimer = 0;
    this.recoilR = 0;
    this.recoilL = 0;

    // Defence guard/ward & timed parry state
    this.isGuarding = false;
    this.guardTimer = 0;
    this.parryWindowTimer = 0;
    this.hitStopTimer = 0;

    this.attackImpulse = 0;
    this.lookPitch = 0;
    this.bank = 0;
    this._weapon = rig.activeWeapon;
    this._muzzleWorld = new THREE.Vector3();
    this._dir = new THREE.Vector3();
  }

  triggerAttack(facingYaw) {
    if (this.rig.activeWeapon === 'sword') {
      if (this.state === 'sword_combo' && this.stateTimer < 0.14) return;
      this.comboStep = (this.comboStep % 4) + 1;
      this.comboResetTimer = BALANCE_CONFIG.godCharacter.swordComboWindow;
      this.state = 'sword_combo';
      this.stateTimer = 0;
      this.stateDuration = this.comboStep === 4 ? 0.56 : 0.36;
      this.attackImpulse = this.comboStep === 4 ? 1.2 : 0.72;
      if (this.comboStep >= 3) {
        this.hitStopTimer = BALANCE_CONFIG.godCharacter.swordHitStopSec;
      }

      this.vfx.spawnSwordSlash(this.rig.root.position, facingYaw, this.comboStep);
      this.sfx.playSwordSwing(this.comboStep);
      return { type: 'sword', comboStep: this.comboStep };
    }

    // Secondary: Royal Dual Pistols alternating arcane twin-fire
    if (this.reloadTimer > 0) return null;
    if (this.pistolAmmo <= 0) {
      this.reloadTimer = BALANCE_CONFIG.godCharacter.pistolReloadSec;
      this.state = 'pistol_reload';
      this.stateTimer = 0;
      this.stateDuration = this.reloadTimer;
      this.sfx.playWeaponSwap();
      return { type: 'reload' };
    }

    this.pistolAmmo -= 1;
    this.pistolHandToggle *= -1;
    const isRight = this.pistolHandToggle > 0;
    if (isRight) this.recoilR = 1.0;
    else this.recoilL = 1.0;

    this.state = 'pistol_fire';
    this.stateTimer = 0;
    this.stateDuration = 0.24;
    this.attackImpulse = 0.35;

    const pistol = isRight ? this.rig.weapons.pistolR : this.rig.weapons.pistolL;
    pistol.userData.muzzle.getWorldPosition(this._muzzleWorld);
    this._dir.set(Math.sin(facingYaw), 0.02, Math.cos(facingYaw)).normalize();
    this.vfx.spawnPistolBolt(this._muzzleWorld, this._dir);
    this.sfx.playPistolBolt();

    if (this.pistolAmmo === 0) {
      this.reloadTimer = BALANCE_CONFIG.godCharacter.pistolReloadSec;
    }
    return { type: 'pistol', ammo: this.pistolAmmo, hand: isRight ? 'right' : 'left' };
  }

  triggerDefence() {
    this.isGuarding = true;
    this.guardTimer = 1.35;
    this.parryWindowTimer = BALANCE_CONFIG.godCharacter.parryWindowSec;
    this.state = 'defence';
    this.stateTimer = 0;
    this.stateDuration = 1.35;
    this.rig.wardShield.visible = true;
    this.vfx.spawnShockwaveRing(this.rig.root.position, 0x60a5fa, 3.2);
    this.vfx.spawnShockwaveRing(this.rig.root.position, 0xf5d68a, 2.0);
    this.sfx.playWardGong();
  }

  triggerSupport() {
    this.state = 'support';
    this.stateTimer = 0;
    this.stateDuration = 0.85;
    this.attackImpulse = 0.85;
    this.vfx.spawnShockwaveRing(this.rig.root.position, 0xf5d68a, 5.2);
    this.sfx.playCovenantPulse('hp');
  }

  triggerDivinePower(facingYaw = 0) {
    this.state = 'divine_power';
    this.stateTimer = 0;
    this.stateDuration = 1.05;
    this.attackImpulse = 1.45;
    this.hitStopTimer = BALANCE_CONFIG.godCharacter.swordHitStopSec * 1.3;
    this.vfx.spawnSwordSlash(this.rig.root.position, facingYaw, 4);
    this.vfx.spawnDivinePowerBurst(this.rig.root.position);
    this.sfx.playDivineShockwave();
  }

  triggerVictorySalute() {
    this.state = 'victory';
    this.stateTimer = 0;
    this.stateDuration = 2.4;
    this.vfx.spawnShockwaveRing(this.rig.root.position, 0xf5d68a, 4.6);
    this.sfx.playCovenantPulse('xp');
  }

  _lerpBone(bone, rx, ry, rz, alpha) {
    if (!bone) return;
    bone.rotation.x += (rx - bone.rotation.x) * alpha;
    bone.rotation.y += (ry - bone.rotation.y) * alpha;
    bone.rotation.z += (rz - bone.rotation.z) * alpha;
  }

  update(dt, elapsedSec, speedRatio = 0, turnBank = 0) {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      dt *= 0.14; // Crisp impact hit-stop freeze feel
    }
    if (this.parryWindowTimer > 0) {
      this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    }

    const b = this.rig.bones;
    const alpha = 1 - Math.exp(-15 * dt);

    // Decay timers
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      // Spin sapphire crystal chambers during reload flourish!
      for (const p of [this.rig.weapons.pistolR, this.rig.weapons.pistolL]) {
        if (p.userData.chamber) p.userData.chamber.rotation.x += dt * 16;
      }
      if (this.reloadTimer === 0) {
        this.pistolAmmo = BALANCE_CONFIG.godCharacter.pistolMagSize;
      }
    }
    this.recoilR = Math.max(0, this.recoilR - dt * 8.5);
    this.recoilL = Math.max(0, this.recoilL - dt * 8.5);
    this.attackImpulse = Math.max(0, this.attackImpulse - dt * 2.2);

    if (this.guardTimer > 0) {
      this.guardTimer -= dt;
      this.rig.wardShield.visible = true;
      const pulse = 0.94 + Math.sin(elapsedSec * 14) * 0.05;
      this.rig.wardShield.scale.setScalar(pulse);
      if (this.guardTimer <= 0) {
        this.isGuarding = false;
        this.rig.wardShield.visible = false;
      }
    }

    // Advance active action state timer
    const inAction =
      this.state !== 'idle' && this.state !== 'walk' && this.state !== 'run';
    if (inAction) {
      this.stateTimer += dt;
      if (this.stateTimer >= this.stateDuration) {
        this.state = speedRatio > 0.1 ? (speedRatio > 0.65 ? 'run' : 'walk') : 'idle';
        this.stateTimer = 0;
      }
    } else {
      this.state = speedRatio > 0.08 ? (speedRatio > 0.65 ? 'run' : 'walk') : 'idle';
    }

    // Default neutral targets
    let hipsY = 1.02;
    let spineX = 0, spineY = 0;
    let chestX = 0, chestY = 0;
    let rShX = 0.12, rShY = 0, rShZ = -0.18, rElX = -0.25;
    let lShX = 0.08, lShY = 0, lShZ = 0.18, lElX = -0.22;
    let rHipX = 0, lHipX = 0, rKneeX = 0, lKneeX = 0;

    if (this.state === 'idle') {
      const breath = Math.sin(elapsedSec * 2.1);
      hipsY = 0.995 + breath * 0.014;
      chestX = Math.sin(elapsedSec * Math.PI * 2 * 0.35) * 0.03;
      // Athletic ready stance: soft knees, staggered feet
      rHipX = -0.16; lHipX = -0.06; rKneeX = 0.27; lKneeX = 0.14;
      if (this.rig.activeWeapon === 'sword') {
        rShX = -0.22 + breath * 0.03;
        rShZ = -0.28;
        rElX = -0.42;
      } else {
        rShX = -0.68; lShX = -0.68;
        rElX = -0.42; lElX = -0.42;
      }
    } else if (this.state === 'walk' || this.state === 'run') {
      const isRun = this.state === 'run';
      this.walkPhase += dt * (isRun ? 11.2 : 7.4);
      const sw = Math.sin(this.walkPhase);
      const bob = Math.abs(Math.cos(this.walkPhase));
      hipsY = 1.0 + bob * (isRun ? 0.085 : 0.045);
      spineX = isRun ? 0.24 : 0.1;
      chestY = sw * (isRun ? 0.18 : 0.08);
      rHipX = sw * (isRun ? 0.72 : 0.44);
      lHipX = -sw * (isRun ? 0.72 : 0.44);
      rKneeX = Math.max(0, -sw) * (isRun ? 0.85 : 0.42);
      lKneeX = Math.max(0, sw) * (isRun ? 0.85 : 0.42);
      rShX = -sw * (isRun ? 0.52 : 0.3);
      lShX = sw * (isRun ? 0.52 : 0.3);
      rElX = -0.45;
      lElX = -0.45;

      // Subtle boot dust during run
      this.dustCooldown -= dt;
      if (isRun && this.dustCooldown <= 0) {
        this.vfx.spawnBootDust(this.rig.root.position);
        this.dustCooldown = 0.24;
      }
    } else if (this.state === 'sword_combo') {
      const k = Math.min(1, this.stateTimer / this.stateDuration);
      const swing = Math.sin(k * Math.PI);
      if (this.comboStep === 1) {
        chestY = -0.55 + k * 1.15;
        rShX = -1.65 + k * 1.8;
        rShZ = -0.55 + k * 0.4;
        rElX = -0.25;
      } else if (this.comboStep === 2) {
        chestY = 0.62 - k * 1.25;
        rShX = -0.75 + swing * 0.6;
        rShZ = 0.65 - k * 1.45;
        rElX = -0.18;
      } else if (this.comboStep === 3) {
        spineX = 0.28 * swing;
        chestY = -0.25;
        rShX = -1.48;
        rElX = -0.05;
        rHipX = -0.35 * swing;
        lHipX = 0.35 * swing;
      } else {
        // Overhead radiant arc slam!
        hipsY = 1.02 + Math.sin(k * Math.PI) * 0.28;
        spineX = k < 0.45 ? -0.22 : 0.36;
        rShX = k < 0.45 ? -2.75 : -0.32;
        lShX = k < 0.45 ? -2.35 : -0.38;
        rElX = -0.18;
        lElX = -0.25;
      }
    } else if (this.state === 'pistol_fire') {
      chestY = this.pistolHandToggle > 0 ? -0.18 : 0.18;
      rShX = -1.48 - this.recoilR * 0.32;
      lShX = -1.48 - this.recoilL * 0.32;
      rElX = -0.12 - this.recoilR * 0.22;
      lElX = -0.12 - this.recoilL * 0.22;
    } else if (this.state === 'pistol_reload') {
      chestY = Math.sin(this.stateTimer * 8) * 0.22;
      rShX = -1.05;
      lShX = -1.05;
      rElX = -1.15;
      lElX = -1.15;
    } else if (this.state === 'defence') {
      spineX = 0.08;
      rShX = -1.15;
      rShZ = 0.48;
      rElX = -0.92;
      lShX = -1.05;
      lShZ = -0.22;
      lElX = -0.78;
      rHipX = -0.18;
      lHipX = 0.22;
    } else if (this.state === 'support') {
      const k = Math.sin((this.stateTimer / this.stateDuration) * Math.PI);
      hipsY = 1.02 + k * 0.08;
      lShX = -1.45;
      lShZ = 0.42;
      lElX = -0.15;
      rShX = -0.95;
      rShZ = -0.45;
    } else if (this.state === 'divine_power') {
      const k = this.stateTimer / this.stateDuration;
      hipsY = 1.02 + (k < 0.65 ? Math.sin(k * Math.PI * 1.4) * 0.62 : 0.0);
      rShX = k < 0.58 ? -2.92 : -0.35;
      lShX = k < 0.58 ? -2.25 : -0.45;
      rElX = -0.1;
      lElX = -0.2;
      spineX = k < 0.58 ? -0.16 : 0.34;
    } else if (this.state === 'victory') {
      hipsY = 1.03;
      rShX = -0.72;
      rShZ = 0.22;
      rElX = -0.85;
      lShX = -0.35;
      lShZ = 0.55;
      spineX = -0.05;
    }

    // Head and upper chest follow the camera when looking up
    const look = THREE.MathUtils.clamp(this.lookPitch + 0.12, 0, 0.7);
    chestX -= Math.min(0.26, look * 0.4);
    if (this.rig.activeWeapon !== this._weapon) {
      this._weapon = this.rig.activeWeapon;
      this.vfx.spawnShockwaveRing(this.rig.root.position, 0x60a5fa, 2.2);
    }

    b.hips.position.y += (hipsY - b.hips.position.y) * alpha;
    this._lerpBone(b.spine, spineX, spineY, -this.bank, alpha);
    this._lerpBone(b.chest, chestX, chestY, 0, alpha);
    this._lerpBone(b.head, -look, 0, 0, alpha * 0.7);
    this._lerpBone(b.rightShoulder, rShX, rShY, rShZ, alpha);
    this._lerpBone(b.leftShoulder, lShX, lShY, lShZ, alpha);
    this._lerpBone(b.rightElbow, rElX, 0, 0, alpha);
    this._lerpBone(b.leftElbow, lElX, 0, 0, alpha);
    this._lerpBone(b.rightHip, rHipX, 0, 0, alpha);
    this._lerpBone(b.leftHip, lHipX, 0, 0, alpha);
    this._lerpBone(b.rightKnee, rKneeX, 0, 0, alpha);
    this._lerpBone(b.leftKnee, lKneeX, 0, 0, alpha);

    // Update dynamic flowing ivory-gold split cape physics
    this.rig.updateCapePhysics(elapsedSec, speedRatio, this.attackImpulse, turnBank);
  }
}
