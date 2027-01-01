import { carvedMaterial } from '../graphics/CarvedTextures.js';
import * as THREE from 'three';
import { createRisingBubbles } from '../graphics/AmbientFX.js';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';
import { getProceduralPBRMaterial } from '../engine/ProceduralPBRFactory.js';

/**
 * SUMMONER — Module 01: Ashen Frontier (60u Wall!) & Demon Territory Exterior (1000x1000 Scale)
 *  - Colossal 60-unit tall fortified medieval stone wall stretching north-to-south
 *  - Towering Golden Gate with translucent shimmering sapphire hex energy barrier
 *  - Western Bastion, Eastern Watchtower, Ashen Battlefield, Demon Outpost (3 ward-stones)
 *  - Hidden Southern Canyon Flank tunnel bypassing choke point
 *  - Chained Obsidian Bridge crossing molten chasm into Corrupted Wilds & Demon Fortress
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
    this.wardStones = [];
    this.sporeVents = [];
    this.timeUniform = { value: 0 };
    this.lavaZones = [];
    this.caches = [];
    this.interactables = [];

    this._buildColossalFrontierWall();
    this._buildBastionAndWatchtower();
    this._buildBattlefieldAndOutpost();
    this._buildHiddenFlankCanyon();
    this._buildObsidianBridgeAndSeal();
    this._buildDemonWildsAndWastes();
    this._buildDemonFortressExterior();
  }

  _buildColossalFrontierWall() {
    const { x: gx, z: gz } = WORLD_LANDMARKS.goldenGate;
    const gy = getTerrainHeight(gx, gz);

    // Colossal 60-unit tall medieval stone wall stretching North <-> South!
    for (const [cz, len] of [[-132, 232], [116, 196]]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(8.5, 60, len), this.mat.citadelMasonry);
      w.position.set(gx, gy + 26, cz);
      w.castShadow = true; w.receiveShadow = true;
      this.group.add(w);
      this.colliders.push(w);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, len), this.mat.burnishedGold);
      trim.position.set(gx, gy + 56, cz);
      this.group.add(trim);
    }

    // Towering Golden Gate Archway + translucent shimmering sapphire hex energy barrier!
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(19, 2.6, 12, 32, Math.PI).rotateY(Math.PI / 2),
      this.mat.burnishedGold
    );
    arch.position.set(gx, gy + 16, gz);
    this.group.add(arch);

    // Translucent barrier (NOT opaque block!)
    const barrierMat = this.mat.hexBarrier.clone();
    barrierMat.opacity = 0.42;
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), barrierMat);
    barrier.rotation.y = Math.PI / 2;
    barrier.position.set(gx, gy + 18, gz);
    this.group.add(barrier);
  }

  _buildBastionAndWatchtower() {
    const b = WORLD_LANDMARKS.westernBastion;
    const by = getTerrainHeight(b.x, b.z);
    const keep = new THREE.Mesh(new THREE.BoxGeometry(22, 34, 22), this.mat.citadelMasonry);
    keep.position.set(b.x, by + 16, b.z); keep.castShadow = true;
    this.group.add(keep); this.colliders.push(keep);

    const wt = WORLD_LANDMARKS.easternWatchtower;
    const wy = getTerrainHeight(wt.x, wt.z);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7.6, 34, 12), this.mat.templeStone);
    tower.position.set(wt.x, wy + 17, wt.z); tower.castShadow = true;
    this.group.add(tower); this.colliders.push(tower);

    this.watchtowerBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), this.mat.obsidianMagma);
    this.watchtowerBeacon.position.set(wt.x, wy + 37, wt.z);
    this.group.add(this.watchtowerBeacon);

    this.interactables.push({
      id: 'eastern_watchtower', type: 'watchtower', label: 'Reclaim Eastern Watchtower',
      pos: new THREE.Vector3(wt.x, wy, wt.z + 10), radius: 14,
    });
  }

  _buildBattlefieldAndOutpost() {
    const palGeo = new THREE.BoxGeometry(0.9, 4.6, 12);
    const palMat = getProceduralPBRMaterial('ashen_barricade', 2, 1);
    for (const [px, pz, ry] of [[170, -14, 0.25], [176, 18, -0.35], [196, -6, 0.15], [202, 24, -0.2]]) {
      const p = new THREE.Mesh(palGeo, palMat);
      p.position.set(px, getTerrainHeight(px, pz) + 2.0, pz);
      p.rotation.y = ry; p.castShadow = true;
      this.group.add(p); this.colliders.push(p);
    }

    this._addSupplyCache('ashen_supply', 188, 12, 130, 'Contested Supply Cache');

    // 3 Destructible Crimson Ward-Stones at Demon Outpost
    [[224, -18], [224, 4], [224, 24]].forEach(([sx, sz], idx) => {
      const sy = getTerrainHeight(sx, sz);
      const stone = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.8, 0).scale(0.75, 2.2, 0.75),
        new THREE.MeshStandardMaterial({ color: 0x1a0d12, emissive: 0xdc2626, emissiveIntensity: 1.9, toneMapped: false })
      );
      stone.position.set(sx, sy + 4.2, sz);
      this.group.add(stone);
      this.wardStones.push({ idx, mesh: stone, pos: new THREE.Vector3(sx, sy + 3.2, sz), hp: 100, alive: true });
    });
  }

  _addSupplyCache(id, x, z, goldReward, label) {
    const y = getTerrainHeight(x, z);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.4, 1.5),
      carvedMaterial({ base: '#4a3a2c', accent: '#7d746a', metalness: 0.35, roughness: 0.75 })
    );
    box.position.set(x, y + 0.7, z); this.group.add(box);
    const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.mat.goldTrim);
    glow.position.set(x, y + 2.1, z); this.group.add(glow);
    this.caches.push({ id, mesh: box, glow, pos: new THREE.Vector3(x, y, z), goldReward, label });
    this.interactables.push({ id: `chest_${id}`, type: 'chest', label: `Claim ${label}`, pos: new THREE.Vector3(x, y, z), radius: 6.5, ref: { id, goldReward, label } });
  }

  _buildHiddenFlankCanyon() {
    for (let x = 165; x <= 258; x += 18) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6.8, 1.2, 8, 18, Math.PI).rotateY(Math.PI / 2), this.mat.templeStone);
      arch.position.set(x, getTerrainHeight(x, WORLD_LANDMARKS.flankLaneZ) + 2, WORLD_LANDMARKS.flankLaneZ);
      this.group.add(arch);
    }
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(44, 1.4, 10), this.mat.templeStone);
    bridgeDeck.position.set(248, 5.2, WORLD_LANDMARKS.flankLaneZ);
    this.group.add(bridgeDeck);
  }

  _buildObsidianBridgeAndSeal() {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(46, 1.8, 14), this.mat.obsidianMagma);
    deck.position.set(WORLD_LANDMARKS.chasmCenterX, 5.2, 0);
    deck.receiveShadow = true;
    this.group.add(deck);

    this.bridgeSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(14.5, 16),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.42, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.bridgeSeal.rotation.y = Math.PI / 2;
    this.bridgeSeal.position.set(234, 12.5, 0);
    this.group.add(this.bridgeSeal);
  }

  _buildDemonWildsAndWastes() {
    const spots = [];
    for (let i = 0; i < 42; i++) {
      const x = 266 + (i % 7) * 11;
      const z = -70 + Math.floor(i / 7) * 26;
      if (Math.hypot(x - 300, z) < 16) continue;
      spots.push([x, getTerrainHeight(x, z), z]);
    }
    const gGeo = new THREE.CylinderGeometry(0.45, 1.0, 11, 6);
    gGeo.translate(0, 5.5, 0);
    const charMat = new THREE.MeshStandardMaterial({ color: 0x1a1519, roughness: 0.96 });
    const inst = new THREE.InstancedMesh(gGeo, charMat, spots.length);
    const d = new THREE.Object3D();
    spots.forEach(([x, y, z], i) => {
      d.position.set(x, y - 0.3, z);
      d.rotation.set((i % 3 - 1) * 0.16, i * 0.8, (i % 2 === 0 ? 1 : -1) * 0.12);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);

    for (const [vx, vz] of [[276, -18], [292, 16], [304, -26]]) {
      const vy = getTerrainHeight(vx, vz);
      const vent = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.8, 12).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x2e1065, emissive: 0x9333ea, emissiveIntensity: 1.5, toneMapped: false })
      );
      vent.position.set(vx, vy + 0.35, vz);
      this.group.add(vent);
      this.sporeVents.push({ pos: new THREE.Vector3(vx, vy, vz), radius: 3.4 });
    }
    this.group.add(createRisingBubbles(this.sporeVents.map((v) => v.pos), this.timeUniform));

    for (const [fx, fz, w, h, ry] of [[312, 28, 38, 5, 0.3], [320, -24, 34, 4.5, -0.45]]) {
      const fy = getTerrainHeight(fx, fz);
      const fissure = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), this.mat.magmaFlow);
      fissure.position.set(fx, fy + 0.45, fz);
      fissure.rotation.y = ry;
      this.group.add(fissure);
      this.lavaZones.push({
        id: `infernal_fissure_${fx}_${fz}`,
        x: fx,
        y: fy + 0.45,
        z: fz,
        halfW: w * 0.5,
        halfD: h * 0.5,
        rotY: ry,
        maxAboveY: 2.2,
      });
    }

    this._addSupplyCache('infernal_ember', 312, 42, 250, 'Infernal Ember Cache');
  }

  _buildDemonFortressExterior() {
    const fx = WORLD_LANDMARKS.demonFortressGate.x, fz = 0, fy = WORLD_LANDMARKS.fortressFloorY;
    const fort = new THREE.Group();
    fort.position.set(fx, fy, fz);

    // Split exterior wall into North wing, South wing & overhead lintel so portal (z: -11..+11) is walkable!
    const northWing = new THREE.Mesh(new THREE.BoxGeometry(16, 42, 35), this.mat.obsidianMagma);
    northWing.position.set(2, 20, -28.5); northWing.castShadow = true;
    fort.add(northWing); this.colliders.push(northWing);

    const southWing = new THREE.Mesh(new THREE.BoxGeometry(16, 42, 35), this.mat.obsidianMagma);
    southWing.position.set(2, 20, 28.5); southWing.castShadow = true;
    fort.add(southWing); this.colliders.push(southWing);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(16, 20, 22), this.mat.obsidianMagma);
    lintel.position.set(2, 31, 0);
    fort.add(lintel); this.colliders.push(lintel);

    const gateArch = new THREE.Mesh(new THREE.TorusGeometry(13, 2.4, 10, 24, Math.PI).rotateY(Math.PI / 2), this.mat.obsidianMagma);
    gateArch.position.set(-6, 10, 0); fort.add(gateArch);

    for (const sz of [-11, 11]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(2.2, 18, 6), this.mat.obsidianMagma);
      horn.position.set(-6, 26, sz); horn.rotation.x = sz > 0 ? 0.52 : -0.52;
      fort.add(horn);
    }

    const violetMat = new THREE.MeshStandardMaterial({ color: 0x3b0764, emissive: 0xa855f7, emissiveIntensity: 1.85, toneMapped: false });
    for (const [sx, sz, h] of [[14, -32, 68], [14, 32, 68], [26, 0, 86]]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(8.5, h, 8), this.mat.obsidianMagma);
      spire.position.set(sx, h * 0.5, sz); fort.add(spire);
      if (sz !== 0) this.colliders.push(spire);
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), violetMat);
      beacon.position.set(sx, h + 3, sz); fort.add(beacon);
    }
    this.group.add(fort);
  }

  update(dt, elapsedSec, worldState) {
    this.timeUniform.value = elapsedSec;
    if (this.watchtowerBeacon) {
      this.watchtowerBeacon.rotation.y += dt * 1.4;
      if (worldState.watchtowerClaimed && this.watchtowerBeacon.material !== this.mat.sapphireCore) {
        this.watchtowerBeacon.material = this.mat.sapphireCore;
      }
    }
    for (const w of this.wardStones) {
      w.alive = worldState.wardStones[w.idx];
      w.mesh.visible = w.alive;
      if (w.alive) w.mesh.rotation.y += dt * 1.2;
    }
    if (this.bridgeSeal) this.bridgeSeal.visible = !worldState.demonBridgeOpen;
    for (const c of this.caches) {
      const open = worldState.openedChests.has(c.id);
      c.glow.visible = !open;
      if (!open) c.glow.rotation.y += dt * 2.2;
    }
  }
}
