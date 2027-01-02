import * as THREE from 'three';
import { createContactShadowBlob } from '../engine/ProceduralPBRFactory.js';
import {
  buildVanguardHammer,
  buildVanguardShield,
  buildArcaneStaff,
  buildTwinDagger,
} from '../characters/WeaponForge.js';

/**
 * SUMMONER — Module 01: 4-Player Divine Covenant Squad & Energy Tethers (Figure 3 — LOCKED)
 *
 * 1 Captain (GOD Player) + 3 Distinct Articulated AI Squadmates:
 *  - Ally 2: Vanguard Warden (Warhammer + Shield)
 *  - Ally 3: Arcane Weaver (Crystal Staff + Robes)
 *  - Ally 4: Blade Runner (Twin Curved Daggers)
 *
 * Features animated golden-sapphire curved tether beams connecting GOD's chest core
 * to every ally, plus bidirectional sharing pulse orbs:
 *  - Captain → Allies: HP Share (emerald-gold) & XP Share (sapphire-gold)
 *  - Allies → Captain: Potion/Mana/Loot Return (cyan-sapphire)
 */

export class DivineCovenantSystem {
  constructor(scene, captainRig, materialLib, charMat) {
    this.scene = scene;
    this.captain = captainRig;
    this.mat = materialLib.materials;
    this.charMat = charMat;

    this.allies = [];
    this.tethers = [];
    this.orbs = [];
    this.linkFlare = 0;

    this._buildTetherShader();
    this._spawnSquadmates();
    this._buildTethers();
  }

  _buildTetherShader() {
    this.tetherUniforms = {
      uTime: { value: 0 },
      uFlare: { value: 0 },
    };
    this.tetherMat = new THREE.ShaderMaterial({
      uniforms: this.tetherUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uFlare;
        varying vec2 vUv;
        void main() {
          float wave = 0.5 + 0.5 * sin(vUv.x * 22.0 - uTime * 5.2);
          float pulse = smoothstep(0.55, 0.98, wave);
          float edgeFade = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
          vec3 gold = vec3(0.95, 0.78, 0.34);
          vec3 sapphire = vec3(0.28, 0.62, 1.0);
          vec3 col = mix(sapphire, gold, pulse * 0.8 + 0.15);
          float alpha = (0.34 + pulse * 0.55 + uFlare * 0.35) * edgeFade;
          gl_FragColor = vec4(col * (1.35 + uFlare * 0.9), clamp(alpha, 0.0, 0.95));
        }
      `,
    });
  }

  _buildArticulatedAlly(spec) {
    const root = new THREE.Group();
    root.name = `CovenantAlly_${spec.id}`;

    const hips = new THREE.Group();
    hips.position.y = 0.96;
    root.add(hips);

    const torsoMat =
      spec.id === 'vanguard' ? this.charMat.vanguardSteel :
      spec.id === 'arcane' ? this.charMat.arcaneRobe :
      this.charMat.runnerPlate;

    // Armored Waist / Robe Skirt
    if (spec.id === 'arcane') {
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.36, 0.92, 14, 1, true),
        this.charMat.arcaneRobe
      );
      skirt.position.y = -0.44;
      skirt.castShadow = true;
      hips.add(skirt);
    } else {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.22), this.mat.burnishedGold);
      hips.add(belt);
    }

    // Chest Armor / Tunic
    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.15, 0.44, 12),
      torsoMat
    );
    chest.scale.set(1.06, 1.0, 0.76);
    chest.position.y = 0.3;
    chest.castShadow = true;
    hips.add(chest);

    // Glowing Covenant Chest Emblem Node (anchor for tether beam!)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), this.mat.sapphireCore);
    core.position.set(0, 0.34, 0.16);
    hips.add(core);

    // Pauldrons
    for (const side of [-1, 1]) {
      const pScale = spec.id === 'vanguard' ? 1.3 : spec.id === 'arcane' ? 0.78 : 0.92;
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 0.14, 10),
        spec.id === 'arcane' ? this.mat.burnishedGold : torsoMat
      );
      p.scale.setScalar(pScale);
      p.position.set(side * 0.26, 0.46, 0);
      p.rotation.z = side * -0.45;
      hips.add(p);
    }

    // Sculpted Head & Hair
    const headPts = [
      new THREE.Vector2(0, -0.1),
      new THREE.Vector2(0.05, -0.075),
      new THREE.Vector2(0.082, 0.01),
      new THREE.Vector2(0.078, 0.085),
      new THREE.Vector2(0, 0.12),
    ];
    const head = new THREE.Mesh(new THREE.LatheGeometry(headPts, 16), this.charMat.skin);
    head.position.y = 0.68;
    head.castShadow = true;
    hips.add(head);

    const hairMat =
      spec.id === 'vanguard' ? this.charMat.auburnHair :
      spec.id === 'arcane' ? this.charMat.silverHair :
      this.charMat.blondeHair;
    const hair = new THREE.Mesh(
      spec.id === 'arcane'
        ? new THREE.ConeGeometry(0.135, 0.24, 12)
        : new THREE.CylinderGeometry(0.088, 0.092, 0.11, 12),
      spec.id === 'arcane' ? this.charMat.arcaneRobe : hairMat
    );
    hair.position.set(0, spec.id === 'arcane' ? 0.76 : 0.74, -0.012);
    hips.add(hair);

    // Arms
    const armR = new THREE.Group();
    armR.position.set(0.26, 0.42, 0);
    hips.add(armR);
    const armRM = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.46, 10), torsoMat);
    armRM.position.y = -0.22;
    armR.add(armRM);

    const armL = new THREE.Group();
    armL.position.set(-0.26, 0.42, 0);
    hips.add(armL);
    const armLM = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.46, 10), torsoMat);
    armLM.position.y = -0.22;
    armL.add(armLM);

    // Class-specific high-fantasy weapons (Figure 3!)
    if (spec.id === 'vanguard') {
      const hammer = buildVanguardHammer(this.mat, this.charMat);
      hammer.position.set(0, -0.42, 0.08);
      hammer.rotation.x = Math.PI * 0.35;
      armR.add(hammer);
      const shield = buildVanguardShield(this.mat, this.charMat);
      shield.position.set(-0.08, -0.26, 0.14);
      shield.rotation.y = -0.5;
      armL.add(shield);
    } else if (spec.id === 'arcane') {
      const staff = buildArcaneStaff(this.mat);
      staff.position.set(0, -0.45, 0.06);
      staff.rotation.x = 0.22;
      armR.add(staff);
      root.userData.staffCrystal = staff.userData.crystal;
    } else {
      const dR = buildTwinDagger(this.mat, this.charMat);
      dR.position.set(0, -0.44, 0.04);
      dR.rotation.x = Math.PI * 0.46;
      armR.add(dR);
      const dL = buildTwinDagger(this.mat, this.charMat);
      dL.position.set(0, -0.44, 0.04);
      dL.rotation.x = Math.PI * 0.46;
      armL.add(dL);
    }

    // Legs (skip separate thighs under arcane robe, keep armored sabatons visible)
    const legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.115, -0.04, 0);
      hips.add(leg);
      if (spec.id !== 'arcane') {
        const legM = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.84, 10), torsoMat);
        legM.position.y = -0.42;
        legM.castShadow = true;
        leg.add(legM);
      }
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.2), this.mat.darkBronze);
      boot.position.set(0, -0.88, 0.05);
      leg.add(boot);
      legs.push(leg);
    }

    return {
      ...spec,
      root,
      hips,
      core,
      armR,
      armL,
      legs,
      hp: spec.maxHp,
      xp: 40,
      phase: Math.random() * Math.PI * 2,
      pos: new THREE.Vector3(),
      yaw: 0,
    };
  }

  _spawnSquadmates() {
    const specs = [
      { id: 'vanguard', name: 'Vanguard Warden', maxHp: 1100, offset: new THREE.Vector3(-2.55, 0, -1.25) },
      { id: 'arcane', name: 'Arcane Weaver', maxHp: 820, offset: new THREE.Vector3(2.85, 0, -2.05) },
      { id: 'runner', name: 'Blade Runner', maxHp: 900, offset: new THREE.Vector3(2.25, 0, 0.85) },
    ];
    for (const s of specs) {
      const ally = this._buildArticulatedAlly(s);
      const start = this.captain.root.position.clone().add(s.offset);
      ally.root.position.copy(start);
      ally.root.add(createContactShadowBlob(0.72, 0.44));
      ally.pos.copy(start);
      this.scene.add(ally.root);
      this.allies.push(ally);
    }
  }

  _buildTethers() {
    this._tetherSegs = 18;
    for (let i = 0; i < this.allies.length; i++) {
      const segs = this._tetherSegs;
      const vertCount = (segs + 1) * 2;
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);
      const indices = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        uvs[s * 4] = u; uvs[s * 4 + 1] = 0;
        uvs[s * 4 + 2] = u; uvs[s * 4 + 3] = 1;
        if (s < segs) {
          const a = s * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, this.tetherMat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.scene.add(mesh);
      this.tethers.push({ mesh, geo, positions, ally: this.allies[i] });
    }
  }

  _spawnPulseOrb(fromAllyIndex, reverseToCaptain, colorMat, kind) {
    const ally = this.allies[fromAllyIndex];
    if (!ally) return;
    if (!this._orbGeo) this._orbGeo = new THREE.OctahedronGeometry(0.13, 1);
    const orb = new THREE.Mesh(this._orbGeo, colorMat);
    this.scene.add(orb);
    this.orbs.push({
      mesh: orb,
      ally,
      reverse: reverseToCaptain,
      t: 0,
      speed: 1.55,
      kind,
    });
  }

  shareHP() {
    this.linkFlare = 1.0;
    this.allies.forEach((a, i) => {
      this._spawnPulseOrb(i, false, this.charMat.emeraldGlow, 'hp');
      a.hp = Math.min(a.maxHp, a.hp + 165);
    });
    // Reciprocal ally resource return pulse back to Captain (delta-driven, no setTimeout leak)
    if (!this._pendingReturns) this._pendingReturns = [];
    this._pendingReturns.push({ timer: 0.42, allyIndex: 1, colorMat: this.mat.sapphireCore, kind: 'return' });
  }

  shareXP() {
    this.linkFlare = 1.0;
    this.allies.forEach((a, i) => {
      this._spawnPulseOrb(i, false, this.charMat.goldGlow, 'xp');
      a.xp = Math.min(100, a.xp + 22);
    });
    if (!this._pendingReturns) this._pendingReturns = [];
    this._pendingReturns.push({ timer: 0.42, allyIndex: 2, colorMat: this.mat.sapphireCore, kind: 'return' });
  }

  reinforceLink() {
    this.linkFlare = 1.45;
  }

  requestAllyReturn() {
    this.linkFlare = 1.15;
    this.allies.forEach((_, i) => {
      this._spawnPulseOrb(i, true, this.mat.sapphireCore, 'return');
    });
    // Also spawn a direct ally-to-ally potion/mana exchange orb (Figure 4)
    if (this.allies.length >= 2) {
      if (!this._orbGeo) this._orbGeo = new THREE.OctahedronGeometry(0.13, 1);
      const orb = new THREE.Mesh(this._orbGeo, this.charMat.emeraldGlow);
      orb.scale.setScalar(0.85);
      this.scene.add(orb);
      this.orbs.push({
        mesh: orb,
        ally: this.allies[0],
        targetAlly: this.allies[1],
        reverse: false,
        t: 0,
        speed: 1.35,
        kind: 'ally_exchange',
      });
    }
  }

  getSquadSummary() {
    if (!this._squadSummary) {
      this._squadSummary = this.allies.map((a) => ({ id: a.id, hpRatio: 1 }));
    }
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i];
      this._squadSummary[i].hpRatio = Math.max(0.1, a.hp / a.maxHp);
    }
    return this._squadSummary;
  }

  update(dt, elapsedSec, captainYaw, heightSampler = null, collisionWorld = null, activeTelegraphs = null) {
    if (!this._capCore) {
      this._capCore = new THREE.Vector3();
      this._allyCore = new THREE.Vector3();
      this._mid = new THREE.Vector3();
      this._peerA = new THREE.Vector3();
      this._peerB = new THREE.Vector3();
    }
    this.tetherUniforms.uTime.value = elapsedSec;
    this.linkFlare = Math.max(0, this.linkFlare - dt * 1.4);
    this.tetherUniforms.uFlare.value = this.linkFlare;

    if (this._pendingReturns && this._pendingReturns.length > 0) {
      for (let i = this._pendingReturns.length - 1; i >= 0; i--) {
        const pr = this._pendingReturns[i];
        pr.timer -= dt;
        if (pr.timer <= 0) {
          this._spawnPulseOrb(pr.allyIndex, true, pr.colorMat, pr.kind);
          this._pendingReturns.splice(i, 1);
        }
      }
    }

    const capCore = this.captain.getChestCoreWorldPos(this._capCore);
    const cosY = Math.cos(captainYaw);
    const sinY = Math.sin(captainYaw);

    const allyCore = this._allyCore;
    const mid = this._mid;

    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i];

      // Subtle simulated ambient wear on ally HP so HP Share feels meaningful
      a.hp = Math.max(a.maxHp * 0.62, a.hp - dt * (i === 0 ? 4.5 : 2.8));

      // Rotate wedge formation offset around Captain's facing yaw
      const ox = a.offset.x * cosY + a.offset.z * sinY;
      const oz = -a.offset.x * sinY + a.offset.z * cosY;
      let tx = this.captain.root.position.x + ox;
      let tz = this.captain.root.position.z + oz;

      // Smart Squad AI: dodge smoothly OUT of active red boss/enemy telegraph circles!
      if (activeTelegraphs && activeTelegraphs.length > 0) {
        for (let t = 0; t < activeTelegraphs.length; t++) {
          const tg = activeTelegraphs[t];
          if (tg.shape !== 'circle') continue;
          const ex = a.pos.x - tg.posX;
          const ez = a.pos.z - tg.posZ;
          const d = Math.hypot(ex, ez);
          const safeR = tg.radius + 1.8;
          if (d < safeR) {
            const inv = d > 0.05 ? 1 / d : 1;
            const nx = d > 0.05 ? ex * inv : (i % 2 === 0 ? 1 : -1);
            const nz = d > 0.05 ? ez * inv : 0;
            tx = tg.posX + nx * (safeR + 1.5);
            tz = tg.posZ + nz * (safeR + 1.5);
            break;
          }
        }
      }

      const dx = tx - a.pos.x;
      const dz = tz - a.pos.z;
      const moveDist = Math.hypot(dx, dz);
      const speed = Math.min(1, moveDist * 1.8);

      a.pos.x += dx * Math.min(1, dt * 4.8);
      a.pos.z += dz * Math.min(1, dt * 4.8);
      const groundY = heightSampler ? heightSampler(a.pos.x, a.pos.z) : this.captain.root.position.y;
      a.pos.y = groundY;
      // Prevent squadmates from clipping through walls/pillars!
      if (collisionWorld) {
        collisionWorld.resolveCapsuleXZ(a.pos, 0.36, 1.75);
      }
      a.root.position.copy(a.pos);

      const targetYaw = moveDist > 0.25 ? Math.atan2(dx, dz) : captainYaw;
      let diff = targetYaw - a.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.yaw += diff * Math.min(1, dt * 7);
      a.root.rotation.y = a.yaw;

      // Natural ally gait & floating Arcane Weaver crystal
      a.phase += dt * (2.2 + speed * 6.5);
      a.hips.position.y = 0.96 + Math.abs(Math.sin(a.phase)) * (0.025 + speed * 0.045);
      if (a.legs.length === 2) {
        a.legs[0].rotation.x = Math.sin(a.phase) * speed * 0.48;
        a.legs[1].rotation.x = -Math.sin(a.phase) * speed * 0.48;
      }
      a.armR.rotation.x = -0.18 + Math.cos(a.phase) * 0.14;
      a.armL.rotation.x = -0.12 - Math.cos(a.phase) * 0.12;
      if (a.root.userData.staffCrystal) {
        a.root.userData.staffCrystal.rotation.y += dt * 1.6;
      }

      // Zero-GC update of curved golden-sapphire energy tether ribbon
      a.core.getWorldPosition(allyCore);
      mid.addVectors(capCore, allyCore).multiplyScalar(0.5);
      mid.y += 0.45 + Math.sin(elapsedSec * 2.8 + i) * 0.14;
      const tEntry = this.tethers[i];
      // Locked rule: tethers stay hidden until SHARE / heal / link is activated.
      tEntry.mesh.visible = this.linkFlare > 0.02;
      const arr = tEntry.positions;
      const segs = this._tetherSegs;
      const halfW = 0.048 + this.linkFlare * 0.032;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const inv = 1 - u;
        const px = inv * inv * capCore.x + 2 * inv * u * mid.x + u * u * allyCore.x;
        const py = inv * inv * capCore.y + 2 * inv * u * mid.y + u * u * allyCore.y + Math.sin(u * Math.PI * 3 - elapsedSec * 5 + i) * 0.035;
        const pz = inv * inv * capCore.z + 2 * inv * u * mid.z + u * u * allyCore.z;
        const w = halfW * (0.65 + 0.55 * Math.sin(u * Math.PI));
        const idx = s * 6;
        arr[idx] = px; arr[idx + 1] = py - w; arr[idx + 2] = pz;
        arr[idx + 3] = px; arr[idx + 4] = py + w; arr[idx + 5] = pz;
      }
      tEntry.geo.attributes.position.needsUpdate = true;
    }

    // Animate travelling sharing pulse orbs along tethers (zero allocations!)
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt * o.speed;
      if (o.t >= 1) {
        this.scene.remove(o.mesh);
        this.orbs.splice(i, 1);
        continue;
      }
      if (o.targetAlly) {
        const peerA = this._peerA;
        const peerB = this._peerB;
        o.ally.core.getWorldPosition(peerA);
        o.targetAlly.core.getWorldPosition(peerB);
        mid.addVectors(peerA, peerB).multiplyScalar(0.5);
        mid.y += 0.52;
        const u = o.t;
        const inv = 1 - u;
        o.mesh.position.set(
          inv * inv * peerA.x + 2 * inv * u * mid.x + u * u * peerB.x,
          inv * inv * peerA.y + 2 * inv * u * mid.y + u * u * peerB.y,
          inv * inv * peerA.z + 2 * inv * u * mid.z + u * u * peerB.z
        );
        o.mesh.rotation.y += dt * 6;
        continue;
      }
      o.ally.core.getWorldPosition(allyCore);
      mid.addVectors(capCore, allyCore).multiplyScalar(0.5);
      mid.y += 0.45;
      const u = o.reverse ? 1 - o.t : o.t;
      const p0 = capCore;
      const p1 = mid;
      const p2 = allyCore;
      const inv = 1 - u;
      o.mesh.position.set(
        inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
        inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
        inv * inv * p0.z + 2 * inv * u * p1.z + u * u * p2.z
      );
      o.mesh.rotation.y += dt * 6;
    }
  }
}
