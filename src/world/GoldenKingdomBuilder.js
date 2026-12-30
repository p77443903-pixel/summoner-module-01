import * as THREE from 'three';
import { getTerrainHeight } from './WorldTerrain.js';
import { buildRoyalDivineSword, buildArcaneStaff } from '../characters/WeaponForge.js';

/**
 * SUMMONER — Module 01: CENTER — Golden Kingdom, Royal NPCs & Economy Hubs (Figure 16)
 *
 * Articulated Royal NPCs with STRICT GUARDRAILS (DEC-009):
 *  - King Aldric Solvar: Warrior King (choice-based fate in worldState.kingAldricFate)
 *  - Queen Elara Solvar: Divine Healer (STRICTLY HEALING-ONLY — never frontline combat)
 *  - Seraphina: Royal Knight & Commander (NEVER overrides player control)
 *
 * Interactive Hubs (DEC-008 — 7 LOCKED Economy/Mercenary rules):
 *  - Crafting & Upgrade Forge
 *  - Mercenary Guild Hall (short-term & extended contracts, variable slots, permanent-risk)
 *  - Royal Council political standing board
 */

export class GoldenKingdomBuilder {
  constructor(scene, materialLib, charMat) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.group = new THREE.Group();
    this.group.name = 'Region_GoldenKingdom';
    this.scene.add(this.group);

    this.colliders = [];
    this.npcs = [];
    this.interactables = [];

    this._buildCitadelWallsAndPlaza();
    this._buildForgeAndGuild();
    this._buildRoyalNPCs();
    this._buildRoyalBanners();
  }

  _buildCitadelWallsAndPlaza() {
    const cx = -14;
    const cz = -2;
    const cy = getTerrainHeight(cx, cz);

    // Sunlit Gilded Cobblestone Citadel Courtyard
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 25.5, 0.45, 24),
      this.mat.citadelMasonry
    );
    plaza.position.set(cx, cy - 0.1, cz);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // Decorative Royal Gold Compass Emblem in Plaza Center
    const inlay = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.1, 32).rotateX(-Math.PI / 2), this.mat.goldTrim);
    inlay.position.set(cx, cy + 0.16, cz);
    this.group.add(inlay);

    // North & West Gilded Curtain Walls (with wide East/West road gates!)
    const wallSpecs = [
      [-14, -24, 34, 6.2, 2.2, 0],     // North citadel wall
      [-37, -14, 14, 5.6, 2.0, Math.PI / 2], // West-north wall
      [-37, 12, 14, 5.6, 2.0, Math.PI / 2],  // West-south wall
    ];
    for (const [wx, wz, w, h, d, ry] of wallSpecs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat.citadelMasonry);
      wall.position.set(wx, cy + h * 0.5, wz);
      wall.rotation.y = ry;
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
      this.colliders.push(wall);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.45, d + 0.2), this.mat.burnishedGold);
      trim.position.set(wx, cy + h + 0.15, wz);
      trim.rotation.y = ry;
      this.group.add(trim);
    }

    // Majestic Corner Citadel Spires (Figure 6 golden silhouette!)
    const spires = [[-32, -23, 20], [4, -23, 20], [-14, -26, 26], [-37, -4, 13], [-37, 4, 13]];
    for (const [sx, sz, sh] of spires) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, sh, 10), this.mat.citadelMasonry);
      tower.position.set(sx, cy + sh * 0.5, sz);
      tower.castShadow = true;
      this.group.add(tower);
      this.colliders.push(tower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 5.4, 10), this.mat.burnishedGold);
      roof.position.set(sx, cy + sh + 2.5, sz);
      this.group.add(roof);
    }
  }

  _buildForgeAndGuild() {
    // 1. Crafting & Upgrade Forge (-24, 10)
    const fx = -24, fz = 10, fy = getTerrainHeight(fx, fz);
    const forge = new THREE.Group();
    forge.position.set(fx, fy, fz);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 0.4, 8), this.mat.templeStone);
    plinth.position.y = 0.2;
    forge.add(plinth);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.62), this.charMat.vanguardSteel);
    anvil.position.set(0, 0.72, 0);
    forge.add(anvil);
    const hearth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 1.2, 8), this.mat.obsidianMagma);
    hearth.position.set(-1.3, 0.9, -0.8);
    forge.add(hearth);
    this.group.add(forge);
    this.interactables.push({
      id: 'kingdom_forge',
      type: 'forge',
      label: 'Royal Upgrade Forge',
      pos: new THREE.Vector3(fx, fy, fz),
      radius: 4.5,
    });

    // 2. Mercenary Guild Hall (-2, -14)
    const mx = -2, mz = -14, my = getTerrainHeight(mx, mz);
    const guild = new THREE.Group();
    guild.position.set(mx, my, mz);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 4.2), this.mat.citadelMasonry);
    hall.position.set(0, 1.9, -1.6);
    hall.castShadow = true;
    guild.add(hall);
    this.colliders.push(hall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.2, 4).rotateY(Math.PI / 4), this.mat.burnishedGold);
    roof.position.set(0, 4.8, -1.6);
    guild.add(roof);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 0.16), this.mat.burnishedGold);
    board.position.set(0, 1.35, 0.95);
    guild.add(board);
    this.group.add(guild);
    this.interactables.push({
      id: 'mercenary_guild',
      type: 'guild',
      label: 'Mercenary Guild & Council',
      pos: new THREE.Vector3(mx, my, mz + 1.4),
      radius: 4.8,
    });
  }

  _buildRoyalNPC(spec) {
    const root = new THREE.Group();
    const y = getTerrainHeight(spec.x, spec.z);
    root.position.set(spec.x, y, spec.z);
    root.rotation.y = spec.yaw;

    const hips = new THREE.Group();
    hips.position.y = 1.0;
    root.add(hips);

    const bodyMat =
      spec.id === 'elara' ? this.mat.ivoryEnamel :
      spec.id === 'seraphina' ? this.charMat.vanguardSteel :
      this.mat.ivoryEnamel;

    // Flowing royal gown for Queen Elara; armored cuirass & greaves for Aldric & Seraphina
    if (spec.id === 'elara') {
      const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.56, 1.06, 16), this.mat.royalFabric);
      gown.position.y = -0.45;
      gown.castShadow = true;
      hips.add(gown);
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.42), this.charMat.arcaneRobe);
      sash.position.set(0, -0.42, 0.08);
      hips.add(sash);
    } else {
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.92, 10), bodyMat);
        leg.position.set(s * 0.12, -0.48, 0);
        leg.castShadow = true;
        hips.add(leg);
      }
      const cape = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 1.25),
        spec.id === 'aldric' ? this.mat.obsidianMagma : this.charMat.arcaneRobe
      );
      cape.position.set(0, -0.1, -0.22);
      cape.material = spec.id === 'aldric'
        ? new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.78, side: THREE.DoubleSide })
        : this.charMat.arcaneRobe;
      hips.add(cape);
    }

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 12), bodyMat);
    chest.position.y = 0.3;
    chest.castShadow = true;
    hips.add(chest);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.038, 8, 20).rotateX(Math.PI / 2), this.mat.burnishedGold);
    trim.position.y = 0.52;
    hips.add(trim);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), this.charMat.skin);
    head.scale.set(0.92, 1.1, 0.96);
    head.position.y = 0.72;
    head.castShadow = true;
    hips.add(head);

    // Crown (Aldric & Elara) or braided hair (Seraphina)
    if (spec.id === 'aldric' || spec.id === 'elara') {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.11, 8, 1, true), this.mat.burnishedGold);
      crown.position.y = 0.85;
      hips.add(crown);
    } else {
      const hair = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.18, 12), this.charMat.silverHair);
      hair.position.set(0, 0.76, -0.02);
      hips.add(hair);
    }

    // Class Props matching Figure 16!
    if (spec.id === 'elara') {
      const staff = buildArcaneStaff(this.mat);
      staff.position.set(0.38, -0.45, 0.16);
      hips.add(staff);
    } else {
      const sword = buildRoyalDivineSword(this.mat, this.charMat);
      sword.scale.setScalar(spec.id === 'aldric' ? 0.92 : 0.86);
      sword.position.set(0.34, 0.05, 0.18);
      sword.rotation.set(Math.PI * 0.92, 0, 0.08);
      hips.add(sword);
    }

    // Subtle golden-sapphire ground halo marking interactive Royal NPC
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.08, 28).rotateX(-Math.PI / 2),
      spec.id === 'elara' ? this.charMat.emeraldGlow : this.mat.goldTrim
    );
    halo.position.y = 0.14;
    root.add(halo);

    this.group.add(root);
    this.npcs.push({ ...spec, root, hips, halo });
    this.interactables.push({
      id: `npc_${spec.id}`,
      type: 'npc',
      npcId: spec.id,
      label: spec.promptLabel,
      pos: new THREE.Vector3(spec.x, y, spec.z),
      radius: 4.5,
    });
  }

  _buildRoyalNPCs() {
    this._buildRoyalNPC({
      id: 'aldric',
      name: 'King Aldric Solvar',
      x: -14,
      z: -12,
      yaw: 0.1,
      promptLabel: 'Speak with King Aldric Solvar',
    });
    this._buildRoyalNPC({
      id: 'elara',
      name: 'Queen Elara Solvar',
      x: -24,
      z: -4,
      yaw: 0.85,
      promptLabel: 'Queen Elara · Sanctuary Heal',
    });
    this._buildRoyalNPC({
      id: 'seraphina',
      name: 'Seraphina',
      x: -4,
      z: 4,
      yaw: -0.95,
      promptLabel: 'Commander Seraphina · Briefing',
    });
  }

  _buildRoyalBanners() {
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 4.8, 6);
    poleGeo.translate(0, 2.4, 0);
    const clothGeo = new THREE.PlaneGeometry(0.9, 2.1);
    clothGeo.translate(0.48, 3.6, 0);
    const spots = [[-32, -5], [-32, 5], [-8, -19], [-20, -19], [6, -12], [6, 8]];
    const poles = new THREE.InstancedMesh(poleGeo, this.mat.burnishedGold, spots.length);
    const cloths = new THREE.InstancedMesh(clothGeo, this.mat.royalFabric, spots.length);
    const d = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      d.position.set(x, getTerrainHeight(x, z), z);
      d.rotation.y = Math.PI * 0.5;
      d.updateMatrix();
      poles.setMatrixAt(i, d.matrix);
      cloths.setMatrixAt(i, d.matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    cloths.instanceMatrix.needsUpdate = true;
    this.group.add(poles, cloths);
  }

  update(dt, elapsedSec) {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      n.hips.position.y = 1.0 + Math.sin(elapsedSec * 1.8 + i) * 0.02;
      n.halo.rotation.z += dt * 0.45;
    }
  }
}
