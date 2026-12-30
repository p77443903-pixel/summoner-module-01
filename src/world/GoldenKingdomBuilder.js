import * as THREE from 'three';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';
import { buildRoyalDivineSword, buildArcaneStaff } from '../characters/WeaponForge.js';

/**
 * SUMMONER — Module 01: CENTER — Golden Kingdom Citadel (1000x1000 Scale, Figure 16)
 * Layered castle crenellations, arched gatehouses, gothic buttresses, stained windows,
 * hanging banners, flickering torch braziers, Forge, Mercenary Hall, and 3 Royal NPCs.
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

    this._buildCitadelArchitecture();
    this._buildForgeAndGuild();
    this._buildRoyalNPCs();
  }

  _buildCrenellatedWall(x, z, w, h, d, ry = 0) {
    const cy = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, cy, z);
    g.rotation.y = ry;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat.citadelMasonry);
    wall.position.y = h * 0.5;
    wall.castShadow = true; wall.receiveShadow = true;
    g.add(wall);
    this.colliders.push(wall);

    // Gilded cornice & stone crenellation merlons
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.9, d + 0.8), this.mat.burnishedGold);
    cornice.position.y = h;
    g.add(cornice);

    const merlonCount = Math.floor(w / 5.5);
    const merlonGeo = new THREE.BoxGeometry(2.4, 2.2, d * 0.45);
    for (let i = 0; i < merlonCount; i++) {
      const m = new THREE.Mesh(merlonGeo, this.mat.templeStone);
      m.position.set(-w * 0.5 + 2.8 + i * 5.5, h + 1.4, d * 0.25);
      g.add(m);
    }
    this.group.add(g);
  }

  _buildGothicSpire(x, z, r, h) {
    const cy = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, cy, z);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, h, 12), this.mat.citadelMasonry);
    shaft.position.y = h * 0.5; shaft.castShadow = true; g.add(shaft);
    this.colliders.push(shaft);

    // Glowing stained-glass sapphire arched window slit
    const win = new THREE.Mesh(new THREE.BoxGeometry(r * 0.35, h * 0.24, r * 0.16), this.mat.sapphireGlowSoft);
    win.position.set(0, h * 0.65, r * 0.92);
    g.add(win);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.18, h * 0.42, 12), this.mat.burnishedGold);
    roof.position.y = h + h * 0.2;
    g.add(roof);
    this.group.add(g);
  }

  _buildCitadelArchitecture() {
    const { x: cx, z: cz } = WORLD_LANDMARKS.goldenKingdom;
    const cy = getTerrainHeight(cx, cz);

    // Dark slate & sandstone royal courtyard plaza with inlaid burnished gold rings
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(64, 68, 0.8, 32), this.mat.citadelMasonry);
    plaza.position.set(cx, cy - 0.2, cz);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    for (const r of [14, 34, 58]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 1.2, 48).rotateX(-Math.PI / 2), this.mat.burnishedGold);
      ring.position.set(cx, cy + 0.26, cz);
      this.group.add(ring);
    }

    // Layered crenellated curtain walls surrounding royal citadel
    this._buildCrenellatedWall(cx, cz - 62, 108, 16, 4.5, 0);
    this._buildCrenellatedWall(cx - 64, cz - 36, 48, 14, 4.2, Math.PI / 2);
    this._buildCrenellatedWall(cx - 64, cz + 36, 48, 14, 4.2, Math.PI / 2);

    // Towering Golden Spires matching Figure 6 skyline!
    this._buildGothicSpire(cx - 58, cz - 60, 6.2, 44);
    this._buildGothicSpire(cx + 22, cz - 60, 6.2, 44);
    this._buildGothicSpire(cx, cz - 66, 8.5, 62);
    this._buildGothicSpire(cx - 64, cz - 14, 4.6, 28);
    this._buildGothicSpire(cx - 64, cz + 14, 4.6, 28);

    // Warm flickering royal torch braziers along central avenue
    for (const [bx, bz] of [[-52, -10], [-52, 10], [-18, -10], [-18, 10]]) {
      const by = getTerrainHeight(bx, bz);
      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.5, 2.2, 8), this.mat.darkBronze);
      brazier.position.set(bx, by + 1.1, bz);
      this.group.add(brazier);
      const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({
        color: 0xf97316, emissive: 0xf59e0b, emissiveIntensity: 2.0, toneMapped: false,
      }));
      flame.position.set(bx, by + 2.6, bz);
      this.group.add(flame);
      const pl = new THREE.PointLight(0xffa84c, 8, 28, 2);
      pl.position.set(bx, by + 3.2, bz);
      this.group.add(pl);
    }
  }

  _buildForgeAndGuild() {
    const f = WORLD_LANDMARKS.forge;
    const fy = getTerrainHeight(f.x, f.z);
    const forge = new THREE.Group();
    forge.position.set(f.x, fy, f.z);
    forge.add(new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.2, 0.6, 8), this.mat.templeStone).translateY(0.3));
    forge.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.2), this.charMat.vanguardSteel).translateY(1.2));
    forge.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 2.4, 8), this.mat.obsidianMagma).translateX(-2.2).translateY(1.4));
    this.group.add(forge);
    this.interactables.push({ id: 'kingdom_forge', type: 'forge', label: 'Royal Upgrade Forge', pos: new THREE.Vector3(f.x, fy, f.z), radius: 7.0 });

    const g = WORLD_LANDMARKS.guild;
    const gy = getTerrainHeight(g.x, g.z);
    const guild = new THREE.Group();
    guild.position.set(g.x, gy, g.z);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(10, 7.2, 7.5), this.mat.citadelMasonry);
    hall.position.set(0, 3.6, -2.5); hall.castShadow = true; guild.add(hall);
    this.colliders.push(hall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 4.2, 4).rotateY(Math.PI / 4), this.mat.burnishedGold);
    roof.position.set(0, 9.2, -2.5); guild.add(roof);
    this.group.add(guild);
    this.interactables.push({ id: 'mercenary_guild', type: 'guild', label: 'Mercenary Guild & Council', pos: new THREE.Vector3(g.x, gy, g.z + 2.5), radius: 8.5 });
  }

  _buildRoyalNPC(spec) {
    const root = new THREE.Group();
    const y = getTerrainHeight(spec.x, spec.z);
    root.position.set(spec.x, y, spec.z);
    root.rotation.y = spec.yaw;
    const hips = new THREE.Group(); hips.position.y = 1.05; root.add(hips);
    const plate = spec.id === 'seraphina' ? this.charMat.vanguardSteel : this.mat.ivoryEnamel;

    if (spec.id === 'elara') {
      hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 1.15, 16), this.mat.royalFabric).translateY(-0.48));
      hips.add(buildArcaneStaff(this.mat).translateX(0.42).translateY(-0.45));
    } else {
      for (const s of [-1, 1]) {
        hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.96, 10), plate).translateX(s * 0.13).translateY(-0.48));
      }
      hips.add(buildRoyalDivineSword(this.mat, this.charMat).translateX(0.38).translateY(0.1).rotateX(Math.PI * 0.9));
    }
    hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.19, 0.52, 12), plate).translateY(0.32));
    hips.add(new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), this.charMat.skin).translateY(0.76));
    if (spec.id !== 'seraphina') {
      hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.13, 8, 1, true), this.mat.burnishedGold).translateY(0.9));
    }

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.7, 28).rotateX(-Math.PI / 2),
      spec.id === 'elara' ? this.charMat.emeraldGlow : this.mat.goldTrim
    );
    halo.position.y = 0.2;
    root.add(halo);
    this.group.add(root);
    this.npcs.push({ ...spec, root, hips, halo });
    this.interactables.push({ id: `npc_${spec.id}`, type: 'npc', npcId: spec.id, label: spec.promptLabel, pos: new THREE.Vector3(spec.x, y, spec.z), radius: 7.5 });
  }

  _buildRoyalNPCs() {
    this._buildRoyalNPC({ id: 'aldric', name: 'King Aldric Solvar', ...WORLD_LANDMARKS.kingAldric, yaw: 0.1, promptLabel: 'Speak with King Aldric Solvar' });
    this._buildRoyalNPC({ id: 'elara', name: 'Queen Elara Solvar', ...WORLD_LANDMARKS.queenElara, yaw: 0.85, promptLabel: 'Queen Elara · Sanctuary Heal' });
    this._buildRoyalNPC({ id: 'seraphina', name: 'Seraphina', ...WORLD_LANDMARKS.seraphina, yaw: -0.95, promptLabel: 'Commander Seraphina · Briefing' });
  }

  update(dt, elapsedSec) {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      n.hips.position.y = 1.05 + Math.sin(elapsedSec * 1.8 + i) * 0.025;
      n.halo.rotation.z += dt * 0.45;
    }
  }
}
