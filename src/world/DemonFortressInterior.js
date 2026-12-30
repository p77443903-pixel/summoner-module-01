import * as THREE from 'three';

/**
 * SUMMONER — Module 01: 6-Zone Walkable Demon Fortress Interior (Figure 13 Floorplan)
 * Built seamlessly east of the horned Demon King's Gate (X: +138..+268, Z: -34..+34)
 *
 *  1. Demon King's Gate       (X: 138..164, Z: -14..+14) + Hidden Flank Wall -> Soul Prison
 *  2. Bloodstone Courtyard    (X: 164..198, Z: -4..+28)  — Boss 1: The Dread Marshal
 *  3. Soul Prison             (X: 164..198, Z: -30..-4)  — Boss 2: The Soul Matriarch
 *  4. Ritual Chamber          (X: 198..226, Z: -26..-4)  — Boss 3: The Abyssal Dragon
 *  5. Royal Treasure Vault    (X: 198..226, Z: +6..+28)  — Hidden lever + Mythic Gold Hoard
 *  6. Throne Hall             (X: 226..266, Z: -24..+24) — 4 Pillars + Shattering Throne + Final Demon Lord
 */

import { WORLD_LANDMARKS } from './WorldTerrain.js';

export class DemonFortressInterior {
  constructor(scene, materialLib) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.group = new THREE.Group();
    this.group.name = 'DemonFortress_6Zones';
    this.group.position.set(204, 0, 0); // Seamlessly joins X=342 Demon King's Gate!
    this.scene.add(this.group);

    this.floorY = WORLD_LANDMARKS.fortressFloorY;
    this.xOffset = 204;
    this.colliders = [];
    this.traps = [];
    this.destructiblePillars = [];
    this.secretWalls = [];
    this.interactables = [];
    this.throneIntact = true;

    this._buildFloorZones();
    this._buildWallsAndHiddenPassages();
    this._buildHazardsAndProps();
    this._buildThroneHall();
    this._buildRoyalTreasureVault();

    // Offset interactables & traps to world space!
    this.interactables.forEach((it) => { it.pos.x += this.xOffset; });
    this.traps.forEach((tr) => { tr.pos.x += this.xOffset; });
    this.secretWalls.forEach((sw) => { sw.pos.x += this.xOffset; });
  }

  _addSlab(x, z, w, d, mat = this.mat.obsidianMagma) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), mat);
    slab.position.set(x, this.floorY - 0.4, z);
    slab.receiveShadow = true;
    this.group.add(slab);
    return slab;
  }

  _addWall(x, z, w, h, d, secret = false) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), secret ? this.mat.sapphireGlowSoft : this.mat.obsidianMagma);
    wall.position.set(x, this.floorY + h * 0.5, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    this.group.add(wall);
    this.colliders.push(wall);
    return wall;
  }

  _buildFloorZones() {
    this._addSlab(151, 0, 26, 26);   // 1. Demon King's Gate
    this._addSlab(181, 12, 34, 30);  // 2. Bloodstone Courtyard
    this._addSlab(181, -17, 34, 24); // 3. Soul Prison
    this._addSlab(212, -15, 28, 22); // 4. Ritual Chamber
    this._addSlab(212, 17, 28, 22);  // 5. Royal Treasure Vault
    this._addSlab(246, 0, 40, 44);   // 6. Throne Hall

    // Connecting archway stone strips
    this._addSlab(164, 4, 6, 10, this.mat.darkBronze);
    this._addSlab(181, -3, 10, 6, this.mat.darkBronze);
    this._addSlab(198, -15, 6, 10, this.mat.darkBronze);
    this._addSlab(198, 17, 6, 10, this.mat.burnishedGold);
    this._addSlab(226, -8, 6, 10, this.mat.darkBronze);
    this._addSlab(226, 12, 6, 10, this.mat.burnishedGold);
  }

  _buildWallsAndHiddenPassages() {
    // Outer fortress perimeter walls
    this._addWall(181, -30, 36, 9, 2);
    this._addWall(212, -27, 28, 9, 2);
    this._addWall(181, 28, 36, 9, 2);
    this._addWall(212, 29, 28, 9, 2);
    this._addWall(246, -23, 40, 14, 2);
    this._addWall(246, 23, 40, 14, 2);
    this._addWall(266, 0, 2, 16, 46);

    // Concealed Cracked Obsidian Flank Wall (Gate -> Soul Prison shortcut, Figure 13!)
    const flankWall = this._addWall(164, -15, 1.8, 7.2, 8, true);
    flankWall.material = new THREE.MeshStandardMaterial({
      color: 0x1e293b, emissive: 0x3b82f6, emissiveIntensity: 0.75, roughness: 0.6,
    });
    this.secretWalls.push({ id: 'gate_flank', mesh: flankWall, pos: new THREE.Vector3(164, this.floorY + 2, -15), open: false });
    this.interactables.push({
      id: 'flank_gate_lever',
      type: 'secret_wall',
      label: 'Break Sapphire-Marked Flank Wall',
      pos: new THREE.Vector3(161, this.floorY, -15),
      radius: 4.5,
      ref: this.secretWalls[0],
    });
  }

  _buildHazardsAndProps() {
    // Bloodstone Courtyard magma trenches
    const magma = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.4).rotateX(-Math.PI / 2), this.mat.magmaFlow);
    magma.position.set(181, this.floorY + 0.08, 22);
    this.group.add(magma);
    this.traps.push({ pos: new THREE.Vector3(181, this.floorY, 22), radius: 2.2, type: 'magma' });

    // Soul Prison glowing violet soul-snare floor runes
    const snareMat = new THREE.MeshStandardMaterial({
      color: 0x3b0764, emissive: 0xa855f7, emissiveIntensity: 1.8, toneMapped: false,
    });
    for (const [sx, sz] of [[176, -18], [186, -14], [210, -14]]) {
      const rune = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.65, 6).rotateX(-Math.PI / 2), snareMat);
      rune.position.set(sx, this.floorY + 0.08, sz);
      this.group.add(rune);
      this.traps.push({ pos: new THREE.Vector3(sx, this.floorY, sz), radius: 1.9, type: 'snare' });
    }
  }

  _buildRoyalTreasureVault() {
    const vx = 212, vz = 17;
    // Hidden seal door between Courtyard and Treasure Vault
    const sealDoor = this._addWall(198, 17, 1.8, 7.5, 9, true);
    sealDoor.material = new THREE.MeshStandardMaterial({
      color: 0x1e293b, emissive: 0xd4a446, emissiveIntensity: 0.9,
    });
    this.secretWalls.push({ id: 'vault_seal', mesh: sealDoor, pos: new THREE.Vector3(198, this.floorY + 2, 17), open: false });
    this.interactables.push({
      id: 'vault_lever',
      type: 'secret_wall',
      label: 'Unseal Royal Treasure Vault',
      pos: new THREE.Vector3(194, this.floorY, 17),
      radius: 4.8,
      ref: this.secretWalls[1],
    });

    // Mythic Gold Hoard Chest inside Vault
    const hoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.4), this.mat.burnishedGold);
    hoard.position.set(vx, this.floorY + 0.6, vz);
    hoard.castShadow = true;
    this.group.add(hoard);
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), this.mat.sapphireCore);
    crownGem.position.set(vx, this.floorY + 1.65, vz);
    this.group.add(crownGem);
    this.vaultGem = crownGem;

    this.interactables.push({
      id: 'vault_hoard',
      type: 'vault_loot',
      label: 'Claim Royal Treasure Vault (+450g)',
      pos: new THREE.Vector3(vx, this.floorY, vz),
      radius: 4.8,
    });
  }

  _buildThroneHall() {
    // 4 Destructible Obsidian Pillars (registered with Raycast Camera!)
    for (const [px, pz] of [[236, -12], [236, 12], [254, -12], [254, 12]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.55, 13, 8), this.mat.obsidianMagma);
      p.position.set(px, this.floorY + 6.5, pz);
      p.castShadow = true;
      this.group.add(p);
      this.colliders.push(p);
      this.destructiblePillars.push(p);
    }

    // Raised Obsidian Throne (shatters into debris in Final Demon Lord Phase 3!)
    const throneGroup = new THREE.Group();
    throneGroup.position.set(259, this.floorY, 0);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 1.2, 8), this.mat.obsidianMagma);
    dais.position.y = 0.6;
    throneGroup.add(dais);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.8, 3.6), this.mat.obsidianMagma);
    back.position.set(1.2, 3.4, 0);
    throneGroup.add(back);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 3.8), this.mat.burnishedGold);
    trim.position.set(1.2, 6.2, 0);
    throneGroup.add(trim);
    this.group.add(throneGroup);
    this.obsidianThrone = throneGroup;

    // Crimson Abyssal Barrier indicator ring at Throne Hall entrance
    this.throneBarrier = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.6, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    this.throneBarrier.position.set(230, this.floorY + 0.12, 0);
    this.group.add(this.throneBarrier);
  }

  shatterThrone() {
    if (!this.throneIntact || !this.obsidianThrone) return;
    this.throneIntact = false;
    // Scatter throne into dramatic angled debris slabs (Phase 3 — The Fallen Throne!)
    this.obsidianThrone.children.forEach((c, i) => {
      c.position.x -= 2.2 + i * 1.1;
      c.position.y = 0.5;
      c.rotation.set(0.35 + i * 0.25, i * 0.9, 0.48);
    });
  }

  openSecretWall(wallEntry) {
    if (!wallEntry || wallEntry.open) return false;
    wallEntry.open = true;
    wallEntry.mesh.visible = false;
    const idx = this.colliders.indexOf(wallEntry.mesh);
    if (idx !== -1) this.colliders.splice(idx, 1);
    return true;
  }

  update(dt, elapsedSec) {
    if (this.vaultGem) {
      this.vaultGem.rotation.y += dt * 1.6;
      this.vaultGem.position.y = this.floorY + 1.65 + Math.sin(elapsedSec * 2.5) * 0.18;
    }
    if (this.throneBarrier) {
      this.throneBarrier.rotation.z += dt * 0.6;
    }
  }
}
