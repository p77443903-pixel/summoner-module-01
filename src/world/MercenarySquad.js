import * as THREE from 'three';
import { getTerrainHeight } from './WorldTerrain.js';
import { createContactShadowBlob } from '../engine/ProceduralPBRFactory.js';

/**
 * SUMMONER — Module 01: Hired Fantasy Mercenary 3D Followers (DEC-008 LOCKED)
 * Visually spawns hired mercenaries in the world and strictly obeys player
 * tactical commands: 'Follow' | 'Attack' | 'Hold' | 'Retreat'.
 */

export class MercenarySquad {
  constructor(scene, materialLib, charMat) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.group = new THREE.Group();
    this.group.name = 'Hired_Mercenaries';
    this.scene.add(this.group);
    this.actors = new Map();
  }

  _buildMercMesh(merc) {
    const root = new THREE.Group();
    const isArcher = merc.templateId === 'sun_archer';
    const isAcolyte = merc.templateId === 'rune_acolyte';
    const bodyMat = isAcolyte ? this.charMat.arcaneRobe : isArcher ? this.charMat.darkLeather : this.charMat.vanguardSteel;

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.72, 10), bodyMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), this.charMat.skin);
    head.position.y = 1.56;
    root.add(head);

    const helm = new THREE.Mesh(
      isAcolyte
        ? new THREE.ConeGeometry(0.13, 0.22, 8)
        : new THREE.CylinderGeometry(0.12, 0.11, 0.1, 8),
      this.mat.burnishedGold
    );
    helm.position.y = 1.66;
    root.add(helm);

    // Mercenary contract shoulder pennant
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.55),
      merc.contractType === 'extended' ? this.mat.sapphireGlowSoft : this.mat.goldTrim
    );
    banner.position.set(0, 1.52, -0.22);
    root.add(banner);

    // Simple leg pair
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.045, 0.72, 8), bodyMat);
      leg.position.set(s * 0.09, 0.36, 0);
      root.add(leg);
    }

    root.add(createContactShadowBlob(0.68, 0.44));
    const pos = new THREE.Vector3();
    return { merc, root, pos, holdPos: null };
  }

  syncWithWorldState(worldState, captainPos, getGroundY = getTerrainHeight) {
    const living = worldState.getLivingMercs();
    if (living.length === this.actors.size) {
      let same = true;
      for (let i = 0; i < living.length; i++) {
        if (!this.actors.has(living[i].id)) { same = false; break; }
      }
      if (same) return;
    }
    const ids = new Set(living.map((m) => m.id));

    for (const m of living) {
      if (!this.actors.has(m.id)) {
        const actor = this._buildMercMesh(m);
        actor.pos.set(captainPos.x - 2.2, getGroundY(captainPos.x - 2.2, captainPos.z + 2.4), captainPos.z + 2.4);
        actor.root.position.copy(actor.pos);
        this.group.add(actor.root);
        this.actors.set(m.id, actor);
      }
    }

    for (const [id, actor] of this.actors.entries()) {
      if (!ids.has(id)) {
        this.group.remove(actor.root);
        this.actors.delete(id);
      }
    }
  }

  update(dt, worldState, captainPos, captainYaw, wardStones = [], collisionWorld = null, getGroundY = getTerrainHeight) {
    this.syncWithWorldState(worldState, captainPos, getGroundY);
    if (this.actors.size === 0) return;
    const cmd = worldState.mercCommand;
    let idx = 0;

    for (const actor of this.actors.values()) {
      let tx = actor.pos.x;
      let tz = actor.pos.z;

      if (cmd === 'Hold') {
        if (!actor.holdPos) actor.holdPos = actor.pos.clone();
        tx = actor.holdPos.x;
        tz = actor.holdPos.z;
      } else {
        actor.holdPos = null;
        if (cmd === 'Retreat') {
          tx = -35 + (idx - 1) * 4.5;
          tz = 0 + idx * 3.0;
        } else if (cmd === 'Attack') {
          const liveStone = wardStones.find((w) => w.alive);
          if (liveStone) {
            tx = liveStone.pos.x - 3.5;
            tz = liveStone.pos.z + (idx - 1) * 2.0;
          } else {
            tx = captainPos.x + Math.sin(captainYaw) * 4.5 + (idx - 0.5) * 1.8;
            tz = captainPos.z + Math.cos(captainYaw) * 4.5;
          }
        } else {
          const ang = captainYaw + Math.PI + (idx - 0.5) * 0.65;
          tx = captainPos.x + Math.sin(ang) * 4.2;
          tz = captainPos.z + Math.cos(ang) * 4.2;
        }
      }

      const dx = tx - actor.pos.x;
      const dz = tz - actor.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        const speed = Math.min(7.5, dist * 2.2);
        actor.pos.x += (dx / dist) * speed * dt;
        actor.pos.z += (dz / dist) * speed * dt;
        actor.root.rotation.y = Math.atan2(dx, dz);
      }
      actor.pos.y = getGroundY(actor.pos.x, actor.pos.z);
      if (collisionWorld) collisionWorld.resolveCapsuleXZ(actor.pos, 0.36, 1.75);
      actor.root.position.copy(actor.pos);
      idx++;
    }
  }
}
