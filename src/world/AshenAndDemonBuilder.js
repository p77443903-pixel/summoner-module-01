import * as THREE from 'three';
import { getTerrainHeight } from './WorldTerrain.js';

/**
 * SUMMONER — Module 01: Ashen Frontier & Demon Territory Exterior (Figures 8 & 9)
 *
 * Border — Ashen Frontier (5 established landmarks):
 *  1. Golden Gate (shimmering Hexagonal Sapphire Barrier shader)
 *  2. Western Bastion (signal braziers & field camp)
 *  3. Eastern Watchtower (interactive reclaim expands minimap!)
 *  4. Ashen Battlefield (palisades, drifting ash, contested caches)
 *  5. Demon Outpost (3 destructible crimson ward-stones sealing Demon Bridge!)
 *  + Hidden Southern Flank Aqueduct Tunnel (bypasses main choke point!)
 *
 * East (Separated) — Demon Territory Approach:
 *  1. Corrupted Wilds (gnarled InstancedMesh trees, violet spore vents)
 *  2. Infernal Wastes (glowing #DC2626 magma fissures, ember cache)
 *  3. Demon Fortress Exterior & Obsidian Bridge (horned Demon King's Gate & violet spires!)
 */

export class AshenAndDemonBuilder {
  constructor(scene, materialLib, charMat) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.group = new THREE.Group();
    this.group.name = 'Region_AshenAndDemon';
    this.scene.add(this.group);

    this.colliders = [];
    this.wardStones = []; // Destructible crimson ward-stones
    this.sporeVents = []; // Environmental hazard ticks
    this.caches = [];
    this.interactables = [];

    this._buildGoldenGateAndBastion();
    this._buildEasternWatchtower();
    this._buildAshenBattlefieldAndOutpost();
    this._buildHiddenFlankAqueduct();
    this._buildObsidianBridgeAndSeal();
    this._buildCorruptedWildsAndInfernalWastes();
    this._buildDemonFortressExterior();
    this._buildAshAndEmberParticles();
  }

  _buildGoldenGateAndBastion() {
    const gx = 26, gz = 0, gy = getTerrainHeight(gx, gz);
    // Flanking Golden Gate fortified curtain walls
    for (const sz of [-15, 15]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.2, 20), this.mat.citadelMasonry);
      wall.position.set(gx, gy + 3.6, sz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
      this.colliders.push(wall);
    }

    // Monumental Golden Gate Arch + Hexagonal Sapphire Magical Barrier (Figure 8)
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.72, 12, 32, Math.PI).rotateY(Math.PI / 2),
      this.mat.burnishedGold
    );
    arch.position.set(gx, gy + 5.2, gz);
    this.group.add(arch);

    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 10.6), this.mat.hexBarrier);
    barrier.rotation.y = Math.PI / 2;
    barrier.position.set(gx, gy + 5.2, gz);
    this.group.add(barrier);

    // Western Bastion Keep (24, -22)
    const bx = 24, bz = -22, by = getTerrainHeight(bx, bz);
    const keep = new THREE.Mesh(new THREE.BoxGeometry(8.5, 10.2, 8.5), this.mat.citadelMasonry);
    keep.position.set(bx, by + 5.0, bz);
    keep.castShadow = true;
    this.group.add(keep);
    this.colliders.push(keep);

    const battlement = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.9, 9.2), this.mat.burnishedGold);
    battlement.position.set(bx, by + 10.2, bz);
    this.group.add(battlement);
  }

  _buildEasternWatchtower() {
    const wx = 48, wz = -24, wy = getTerrainHeight(wx, wz);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 12.5, 10), this.mat.templeStone);
    tower.position.set(wx, wy + 6.2, wz);
    tower.castShadow = true;
    this.group.add(tower);
    this.colliders.push(tower);

    this.watchtowerBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      this.mat.obsidianMagma
    );
    this.watchtowerBeacon.position.set(wx, wy + 13.8, wz);
    this.group.add(this.watchtowerBeacon);

    this.interactables.push({
      id: 'eastern_watchtower',
      type: 'watchtower',
      label: 'Reclaim Eastern Watchtower',
      pos: new THREE.Vector3(wx, wy, wz + 4.0),
      radius: 6.5,
    });
  }

  _buildAshenBattlefieldAndOutpost() {
    // Medieval wooden palisades scarring Ashen Battlefield
    const palGeo = new THREE.BoxGeometry(0.38, 2.2, 4.8);
    const palMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.92 });
    const spots = [[36, -6, 0.25], [38, 8, -0.35], [46, -2, 0.15], [50, 10, -0.2]];
    for (const [px, pz, rz] of spots) {
      const p = new THREE.Mesh(palGeo, palMat);
      p.position.set(px, getTerrainHeight(px, pz) + 0.9, pz);
      p.rotation.y = rz;
      p.castShadow = true;
      this.group.add(p);
      this.colliders.push(p);
    }

    // Contested Supply Cache on Battlefield
    this._addSupplyCache('ashen_supply', 44, 6, 130, 'Contested Supply Cache');

    // Demon Outpost: 3 Destructible Crimson Ward-Stones sealing Demon Bridge!
    const stoneOffsets = [[62, -6], [62, 2], [62, 10]];
    stoneOffsets.forEach(([sx, sz], idx) => {
      const sy = getTerrainHeight(sx, sz);
      const stone = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.95, 0).scale(0.75, 2.1, 0.75),
        new THREE.MeshStandardMaterial({
          color: 0x1a0d12,
          emissive: 0xdc2626,
          emissiveIntensity: 2.2,
          roughness: 0.35,
          metalness: 0.55,
          toneMapped: false,
        })
      );
      stone.position.set(sx, sy + 2.0, sz);
      stone.castShadow = true;
      this.group.add(stone);
      this.wardStones.push({ idx, mesh: stone, pos: new THREE.Vector3(sx, sy + 1.5, sz), hp: 100, alive: true });
    });
  }

  _addSupplyCache(id, x, z, goldReward, label) {
    const y = getTerrainHeight(x, z);
    const cache = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0), this.mat.darkBronze);
    cache.position.set(x, y + 0.45, z);
    cache.castShadow = true;
    this.group.add(cache);
    const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.mat.goldTrim);
    glow.position.set(x, y + 1.35, z);
    this.group.add(glow);
    this.caches.push({ id, mesh: cache, glow, pos: new THREE.Vector3(x, y, z), goldReward, label });
    this.interactables.push({ id: `chest_${id}`, type: 'chest', label: `Claim ${label}`, pos: new THREE.Vector3(x, y, z), radius: 3.6, ref: { id, goldReward, label } });
  }

  _buildHiddenFlankAqueduct() {
    // Concealed rocky ruined-aqueduct canyon bypassing the main Demon Outpost (Z ≈ 30)
    const flankMat = this.mat.templeStone;
    for (let x = 32; x <= 74; x += 10) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.55, 8, 18, Math.PI), flankMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(x, getTerrainHeight(x, 30) + 1.2, 30);
      this.group.add(arch);
    }
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 5.2), flankMat);
    bridgeDeck.position.set(70, getTerrainHeight(64, 30) + 0.1, 30);
    bridgeDeck.receiveShadow = true;
    this.group.add(bridgeDeck);
  }

  _buildObsidianBridgeAndSeal() {
    // Chained jagged obsidian bridge spanning the Molten Chasm (X: 64..80, Z: 0)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 0.9, 6.4), this.mat.obsidianMagma);
    deck.position.set(72, 1.4, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.group.add(deck);

    // Physical Crimson Seal Gate blocking Demon Territory until 3 ward-stones break!
    this.bridgeSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(7.0, 8.0),
      new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bridgeSeal.rotation.y = Math.PI / 2;
    this.bridgeSeal.position.set(66, 5.2, 0);
    this.group.add(this.bridgeSeal);
  }

  _buildCorruptedWildsAndInfernalWastes() {
    // Gnarled charcoal trees across Corrupted Wilds (InstancedMesh)
    const spots = [];
    for (let i = 0; i < 24; i++) {
      const x = 82 + (i % 6) * 5.2;
      const z = -26 + Math.floor(i / 6) * 14 + (i % 2 === 0 ? -3 : 3);
      if (Math.hypot(x - 102, z) < 5) continue;
      spots.push([x, getTerrainHeight(x, z), z]);
    }
    const trunkGeo = new THREE.ConeGeometry(0.45, 7.2, 6);
    trunkGeo.translate(0, 3.6, 0);
    const charMat = new THREE.MeshStandardMaterial({ color: 0x1b161a, roughness: 0.95 });
    const inst = new THREE.InstancedMesh(trunkGeo, charMat, spots.length);
    const d = new THREE.Object3D();
    spots.forEach(([x, y, z], i) => {
      d.position.set(x, y - 0.2, z);
      d.rotation.set((i % 3 - 1) * 0.14, i * 0.9, (i % 2 === 0 ? 1 : -1) * 0.1);
      d.scale.setScalar(0.85 + (i % 3) * 0.22);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);

    // Violet Toxic Spore Vents (Corrupted Wilds environmental hazards)
    for (const [vx, vz] of [[86, -8], [92, 6], [96, -16]]) {
      const vy = getTerrainHeight(vx, vz);
      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.5, 0.35, 8),
        new THREE.MeshStandardMaterial({
          color: 0x2e1065,
          emissive: 0x9333ea,
          emissiveIntensity: 1.75,
          toneMapped: false,
        })
      );
      vent.position.set(vx, vy + 0.15, vz);
      this.group.add(vent);
      this.sporeVents.push({ pos: new THREE.Vector3(vx, vy, vz), radius: 2.2 });
    }

    // Glowing Molten Lava Fissures in Infernal Wastes (#DC2626 bloom-enabled!)
    for (const [fx, fz, w, h, ry] of [[108, 12, 18, 2.2, 0.3], [116, -10, 16, 2.0, -0.45]]) {
      const fissure = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), this.mat.magmaFlow);
      fissure.position.set(fx, getTerrainHeight(fx, fz) + 0.25, fz);
      fissure.rotation.y = ry;
      this.group.add(fissure);
    }

    // High-tier Ember Loot Cache
    this._addSupplyCache('infernal_ember', 112, 14, 250, 'Infernal Ember Cache');
  }

  _buildDemonFortressExterior() {
    // Towering Gothic Obsidian Demon Fortress & Horned Demon King's Gate (Figure 9)
    const fx = 138, fz = 0, fy = getTerrainHeight(fx, fz);
    const fort = new THREE.Group();
    fort.position.set(fx, fy, fz);
    fort.name = 'DemonFortress_Exterior';

    // Massive dark obsidian curtain walls
    const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 18, 42), this.mat.obsidianMagma);
    wall.position.set(4, 9, 0);
    wall.castShadow = true;
    fort.add(wall);
    this.colliders.push(wall);

    // Horned Demon King's Gate framing fortress entrance
    const gateArch = new THREE.Mesh(
      new THREE.TorusGeometry(6.2, 1.05, 10, 24, Math.PI).rotateY(Math.PI / 2),
      this.mat.obsidianMagma
    );
    gateArch.position.set(-1.5, 5.8, 0);
    fort.add(gateArch);

    // Swept jagged demon horns crowning the gate!
    for (const sz of [-5.2, 5.2]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(1.1, 7.6, 6), this.mat.obsidianMagma);
      horn.position.set(-1.5, 12.2, sz);
      horn.rotation.x = sz > 0 ? 0.52 : -0.52;
      fort.add(horn);
    }

    // Glowing Violet Soul Prison Spires rising overhead (exact Figure 9 look!)
    const violetMat = new THREE.MeshStandardMaterial({
      color: 0x3b0764,
      emissive: 0xa855f7,
      emissiveIntensity: 2.0,
      toneMapped: false,
    });
    for (const [sx, sz, h] of [[8, -14, 30], [8, 14, 30], [14, 0, 38]]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, h, 7), this.mat.obsidianMagma);
      spire.position.set(sx, h * 0.5, sz);
      fort.add(spire);
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), violetMat);
      beacon.position.set(sx, h + 1.5, sz);
      fort.add(beacon);
    }

    this.group.add(fort);
  }

  _buildAshAndEmberParticles() {
    const count = 130;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = 26 + Math.random() * 116;
      pos[i * 3 + 1] = 1.5 + Math.random() * 16;
      pos[i * 3 + 2] = -32 + Math.random() * 64;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.emberPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xf97316,
        size: 0.34,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.group.add(this.emberPoints);
  }

  update(dt, elapsedSec, worldState) {
    // Watchtower beacon shifts crimson -> divine sapphire when claimed!
    if (this.watchtowerBeacon) {
      this.watchtowerBeacon.rotation.y += dt * 1.4;
      if (worldState.watchtowerClaimed && this.watchtowerBeacon.material !== this.mat.sapphireCore) {
        this.watchtowerBeacon.material = this.mat.sapphireCore;
      }
    }

    // Ward-stones float & rotate until shattered
    for (const w of this.wardStones) {
      const alive = worldState.wardStones[w.idx];
      w.alive = alive;
      w.mesh.visible = alive;
      if (alive) {
        w.mesh.rotation.y += dt * 1.2;
      }
    }

    // Open physical Demon Bridge seal once all 3 ward-stones break!
    if (this.bridgeSeal) {
      this.bridgeSeal.visible = !worldState.demonBridgeOpen;
    }

    // Hide claimed caches
    for (const c of this.caches) {
      const opened = worldState.openedChests.has(c.id);
      c.glow.visible = !opened;
      if (!opened) c.glow.rotation.y += dt * 2.2;
    }

    // Gentle rising embers/ash
    if (this.emberPoints) {
      this.emberPoints.position.y = (elapsedSec * 0.9) % 4.5;
    }
  }
}
