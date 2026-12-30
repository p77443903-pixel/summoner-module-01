import * as THREE from 'three';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';

/**
 * SUMMONER — Module 01: WEST — Sacred Lands & Acropolis GOD Temple (1000x1000 Scale)
 *  - Grand multi-tiered Acropolis GOD Temple: wide stepped staircase, fluted columns
 *    with Lathe capitals, arched colonnades, gilded ribbed domed roof, floating sapphire altar.
 *  - Luminous Forest: multi-branching sculpted trunks + 3-tier irregular organic leaf
 *    canopies (InstancedMesh) + glowing hanging sapphire vines (ZERO cones-on-sticks!).
 *  - Ancient Ruins amphitheater + interactive 3-plate Runic Puzzle.
 *  - Multi-tier Celestial Waterfalls + mist particles + Secret Waterfall Cave.
 *  - Guardian Grounds trial courtyard + telegraphed crimson floor traps.
 */

export class SacredLandsBuilder {
  constructor(scene, materialLib, charMat) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.group = new THREE.Group();
    this.group.name = 'Region_SacredLands';
    this.scene.add(this.group);

    this.colliders = [];
    this.chests = [];
    this.plates = [];
    this.traps = [];
    this.interactables = [];

    this._buildAcropolisGodTemple();
    this._buildOrganicLuminousForest();
    this._buildAncientRuinsAmphitheater();
    this._buildCelestialWaterfallsAndCave();
    this._buildGuardianGrounds();
    this._buildStoneRoadToKingdom();
  }

  _buildFlutedColumn(h = 12.0, r = 0.85) {
    const g = new THREE.Group();
    const basePts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(r * 1.65, 0),
      new THREE.Vector2(r * 1.55, 0.45), new THREE.Vector2(r * 1.25, 0.9),
      new THREE.Vector2(r * 1.05, 1.35),
    ];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(basePts, 18), this.mat.burnishedGold));

    const shaftGeo = new THREE.CylinderGeometry(r * 0.86, r, h - 2.6, 18);
    const sp = shaftGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), z = sp.getZ(i);
      const fl = 1 - Math.abs(Math.sin(Math.atan2(z, x) * 6)) * 0.08;
      sp.setX(i, x * fl);
      sp.setZ(i, z * fl);
    }
    shaftGeo.computeVertexNormals();
    const shaft = new THREE.Mesh(shaftGeo, this.mat.templeStone);
    shaft.position.y = 1.3 + (h - 2.6) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    this.colliders.push(shaft);

    const capPts = [
      new THREE.Vector2(r * 0.86, 0), new THREE.Vector2(r * 1.25, 0.7),
      new THREE.Vector2(r * 1.6, 1.25), new THREE.Vector2(0, 1.25),
    ];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 18), this.mat.burnishedGold);
    cap.position.y = h - 1.3;
    g.add(cap);
    return g;
  }

  _buildLootChest(id, x, z, goldReward, label, hidden = false) {
    const y = getTerrainHeight(x, z);
    const chest = new THREE.Group();
    chest.position.set(x, y, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.78, 0.92), this.mat.darkBronze);
    body.position.y = 0.39; body.castShadow = true; chest.add(body);
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 1.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
      this.mat.burnishedGold
    );
    lid.position.y = 0.78; chest.add(lid);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.mat.sapphireCore);
    gem.position.set(0, 0.75, 0.52); chest.add(gem);
    chest.visible = !hidden;
    this.group.add(chest);
    const rec = { id, mesh: chest, lid, pos: new THREE.Vector3(x, y, z), goldReward, label, unlocked: !hidden, opened: false };
    this.chests.push(rec);
    this.interactables.push({ id: `chest_${id}`, type: 'chest', label: `Open ${label}`, pos: rec.pos, radius: 4.5, ref: rec });
    return rec;
  }

  _buildAcropolisGodTemple() {
    const { x: tx, z: tz } = WORLD_LANDMARKS.godTemple;
    const ty = getTerrainHeight(tx, tz);
    const temple = new THREE.Group();
    temple.position.set(tx, ty, tz);
    temple.name = 'Acropolis_GOD_Temple';

    // Tiered Acropolis foundation stylobate (3 sculpted stepped tiers!)
    for (let t = 0; t < 3; t++) {
      const tier = new THREE.Mesh(
        new THREE.CylinderGeometry(24 - t * 2.2, 25.2 - t * 2.2, 1.15, 16),
        t === 2 ? this.mat.runicFloor : this.mat.templeStone
      );
      tier.position.y = t * 1.05 - 0.5;
      tier.receiveShadow = true;
      temple.add(tier);
    }

    // Grand East-facing wide stepped staircase
    for (let i = 0; i < 10; i++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.45, 11.5 + i * 0.45),
        i % 2 === 0 ? this.mat.templeStone : this.mat.citadelMasonry
      );
      step.position.set(20.5 + i * 1.35, 1.9 - i * 0.36, 0);
      step.receiveShadow = true;
      temple.add(step);
    }

    // Peristyle fluted colonnade (12 sculpted columns!) + circular arched entablature
    const colCount = 12;
    const colR = 17.8;
    for (let i = 0; i < colCount; i++) {
      const a = (i / colCount) * Math.PI * 2;
      // Leave grand east entry bay open for the stairs & runic gate
      if (Math.cos(a) > 0.88 && Math.abs(Math.sin(a)) < 0.38) continue;
      const col = this._buildFlutedColumn(13.5, 0.92);
      col.position.set(Math.cos(a) * colR, 2.1, Math.sin(a) * colR);
      temple.add(col);
    }

    const ringBeam = new THREE.Mesh(
      new THREE.TorusGeometry(colR, 1.15, 12, 48).rotateX(Math.PI / 2),
      this.mat.templeStone
    );
    ringBeam.position.y = 15.8;
    temple.add(ringBeam);
    const goldCornice = new THREE.Mesh(
      new THREE.TorusGeometry(colR + 0.65, 0.35, 10, 48).rotateX(Math.PI / 2),
      this.mat.burnishedGold
    );
    goldCornice.position.y = 16.95;
    temple.add(goldCornice);

    // Gilded Ribbed Acropolis Dome Roof (open oculus letting sapphire beam shoot skyward!)
    const domeGeo = new THREE.SphereGeometry(16.8, 32, 16, 0, Math.PI * 2, 0.22, Math.PI * 0.38);
    const dome = new THREE.Mesh(domeGeo, this.mat.citadelMasonry);
    dome.position.y = 12.2;
    dome.castShadow = true;
    temple.add(dome);
    for (let r = 0; r < 8; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(16.95, 0.28, 6, 20, Math.PI * 0.42),
        this.mat.burnishedGold
      );
      rib.position.y = 12.2;
      rib.rotation.y = (r / 8) * Math.PI * 2;
      rib.rotation.z = Math.PI * 0.28;
      temple.add(rib);
    }
    const oculusRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.45, 10, 32).rotateX(Math.PI / 2),
      this.mat.burnishedGold
    );
    oculusRim.position.y = 28.4;
    temple.add(oculusRim);

    // Unsealing Ancient Runic Double Gate (east bay)
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.65, 12, 32, Math.PI).rotateY(Math.PI / 2),
      this.mat.burnishedGold
    );
    arch.position.set(17.5, 7.6, 0);
    temple.add(arch);

    const doorGeo = new THREE.BoxGeometry(0.45, 7.4, 3.2);
    this.templeGateL = new THREE.Mesh(doorGeo, this.mat.burnishedGold);
    this.templeGateL.position.set(17.5, 5.8, -1.65);
    temple.add(this.templeGateL);
    this.templeGateR = new THREE.Mesh(doorGeo, this.mat.burnishedGold);
    this.templeGateR.position.set(17.5, 5.8, 1.65);
    temple.add(this.templeGateR);

    // Central Floating Sapphire Crystal Divine Altar + glowing floor rune ring
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 2.4, 16), this.mat.templeStone);
    ped.position.y = 3.3;
    temple.add(ped);
    this.colliders.push(ped);

    this.altarCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.25, 0).scale(0.68, 1.6, 0.68),
      this.mat.sapphireCore
    );
    this.altarCrystal.position.y = 6.5;
    temple.add(this.altarCrystal);

    this.altarRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.08, 10, 48), this.mat.goldTrim);
    this.altarRing.position.y = 6.5;
    temple.add(this.altarRing);

    this.altarPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 2.9, 95, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6, transparent: true, opacity: 0.0,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.altarPillar.position.y = 48;
    temple.add(this.altarPillar);

    // Warm sanctuary torch pointlights inside colonnade
    for (const [lx, lz] of [[12, -8], [12, 8], [-12, -8], [-12, 8]]) {
      const torch = new THREE.PointLight(0xd99b42, 6, 26, 2);
      torch.position.set(lx, 5.2, lz);
      temple.add(torch);
    }

    this.group.add(temple);

    // Starter supplies chest on temple steps
    this._buildLootChest('temple_supplies', tx + 16, tz + 9, 95, 'Temple Starter Supplies', false);

    this.interactables.push({
      id: 'god_temple_altar',
      type: 'ritual',
      label: 'Activate Divine Altar',
      pos: new THREE.Vector3(tx + 12, ty + 2, tz),
      radius: 26,
    });
  }

  _buildOrganicLuminousForest() {
    // Multi-branching sculpted trunks + 3-tier irregular organic leaf canopies + hanging sapphire vines!
    const spots = [];
    for (let i = 0; i < 120; i++) {
      const ang = i * 2.39996;
      const rad = 45 + (i % 13) * 16.5;
      const x = -320 + Math.cos(ang) * rad;
      const z = 12 + Math.sin(ang) * rad * 0.85;
      if (x > -170 || x < -445 || z < -200 || z > 185) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.godTemple.x, z - WORLD_LANDMARKS.godTemple.z) < 42) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.ancientRuins.x, z - WORLD_LANDMARKS.ancientRuins.z) < 34) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.guardianGrounds.x, z - WORLD_LANDMARKS.guardianGrounds.z) < 32) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.celestialWaterfalls.x, z - WORLD_LANDMARKS.celestialWaterfalls.z) < 38) continue;
      spots.push([x, getTerrainHeight(x, z), z, 0.85 + (i % 5) * 0.25]);
    }

    // Organic tapered trunk & curved limb
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.72, 10.5, 8);
    trunkGeo.translate(0, 5.2, 0);
    // Multi-cluster irregular leaf crown (distorted icosahedron — ZERO cones-on-sticks!)
    const clusterGeo = new THREE.IcosahedronGeometry(3.4, 1);
    const cp = clusterGeo.attributes.position;
    for (let v = 0; v < cp.count; v++) {
      const vx = cp.getX(v), vy = cp.getY(v), vz = cp.getZ(v);
      const n = 1 + 0.24 * Math.sin(vx * 1.4 + vz * 1.1) * Math.cos(vy * 1.3);
      cp.setXYZ(v, vx * n * 1.25, vy * n * 0.72, vz * n * 1.15);
    }
    clusterGeo.computeVertexNormals();

    const vineGeo = new THREE.CylinderGeometry(0.05, 0.03, 3.6, 4);
    vineGeo.translate(0, -1.8, 0);

    const trunks = new THREE.InstancedMesh(trunkGeo, this.mat.luminousBark, spots.length);
    const branchInst = new THREE.InstancedMesh(trunkGeo, this.mat.luminousBark, spots.length);
    const tier1 = new THREE.InstancedMesh(clusterGeo, this.mat.biolumLeaf, spots.length);
    const tier2 = new THREE.InstancedMesh(clusterGeo, this.mat.biolumLeaf, spots.length);
    const tier3 = new THREE.InstancedMesh(clusterGeo, this.mat.biolumLeaf, spots.length);
    const vines = new THREE.InstancedMesh(vineGeo, this.mat.sapphireGlowSoft, spots.length);
    trunks.castShadow = true;
    tier1.castShadow = true;

    const d = new THREE.Object3D();
    spots.forEach(([x, y, z, s], i) => {
      d.position.set(x, y - 0.5, z);
      d.rotation.set((i % 3 - 1) * 0.05, i * 1.7, (i % 2 === 0 ? 1 : -1) * 0.06);
      d.scale.setScalar(s);
      d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);

      // Forking side branch
      d.position.set(x, y + 4.8 * s, z);
      d.rotation.set(0.35, i * 2.1, 0.42);
      d.scale.set(s * 0.42, s * 0.46, s * 0.42);
      d.updateMatrix();
      branchInst.setMatrixAt(i, d.matrix);

      // 3-tier irregular layered foliage canopy
      d.position.set(x, y + 9.2 * s, z);
      d.rotation.set(0, i * 0.9, 0);
      d.scale.set(s * 1.35, s * 0.95, s * 1.2);
      d.updateMatrix();
      tier1.setMatrixAt(i, d.matrix);

      d.position.set(x + Math.cos(i) * 2.1 * s, y + 11.4 * s, z + Math.sin(i) * 2.1 * s);
      d.scale.set(s * 0.98, s * 0.85, s * 0.95);
      d.updateMatrix();
      tier2.setMatrixAt(i, d.matrix);

      d.position.set(x - Math.cos(i) * 1.8 * s, y + 13.0 * s, z - Math.sin(i) * 1.8 * s);
      d.scale.set(s * 0.72, s * 0.78, s * 0.75);
      d.updateMatrix();
      tier3.setMatrixAt(i, d.matrix);

      // Hanging bioluminescent sapphire vine accent
      d.position.set(x + Math.sin(i) * 2.4 * s, y + 8.6 * s, z + Math.cos(i) * 2.2 * s);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      vines.setMatrixAt(i, d.matrix);
    });
    [trunks, branchInst, tier1, tier2, tier3, vines].forEach((m) => (m.instanceMatrix.needsUpdate = true));
    this.group.add(trunks, branchInst, tier1, tier2, tier3, vines);
    this.canopyRef = tier2;
  }

  _buildAncientRuinsAmphitheater() {
    const { x: rx, z: rz } = WORLD_LANDMARKS.ancientRuins;
    const ry = getTerrainHeight(rx, rz);
    const ruins = new THREE.Group();
    ruins.position.set(rx, ry, rz);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = this._buildFlutedColumn(i % 2 === 0 ? 10.5 : 6.4, 0.78);
      col.position.set(Math.cos(a) * 18, 0, Math.sin(a) * 18);
      ruins.add(col);
    }

    // 3 Interactive Runic Pressure Plates
    [[-8, -4], [8, -4], [0, 9]].forEach(([ox, oz], idx) => {
      const pMat = this.mat.sapphireGlowSoft.clone();
      pMat.emissiveIntensity = 0.25;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.35, 6), pMat);
      plate.position.set(ox, 0.18, oz);
      ruins.add(plate);
      this.plates.push({ idx, mesh: plate, mat: pMat, pos: new THREE.Vector3(rx + ox, ry, rz + oz), active: false });
    });
    this.group.add(ruins);
    this.ruinsChest = this._buildLootChest('ruins_relic', rx, rz, 200, 'Ancient Relic Chest', true);
  }

  _buildCelestialWaterfallsAndCave() {
    const { x: wx, z: wz } = WORLD_LANDMARKS.celestialWaterfalls;
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    for (const ox of [-10, 0, 10]) {
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(11, 52, 10, 22), this.mat.celestialWaterfall);
      wf.position.set(ox, 28, -22 + Math.abs(ox) * 0.25);
      g.add(wf);
    }
    const pool = new THREE.Mesh(new THREE.CircleGeometry(32, 36).rotateX(-Math.PI / 2), this.mat.celestialPool);
    pool.position.set(0, 1.5, 16);
    g.add(pool);
    const caveArch = new THREE.Mesh(new THREE.TorusGeometry(6.2, 2.0, 10, 24, Math.PI), this.mat.templeStone);
    caveArch.position.set(0, 4.5, -24);
    g.add(caveArch);
    this.group.add(g);
    this._buildLootChest('waterfall_cave', wx, wz - 22, 160, 'Waterfall Cave Relic', false);
  }

  _buildGuardianGrounds() {
    const { x: gx, z: gz } = WORLD_LANDMARKS.guardianGrounds;
    const gy = getTerrainHeight(gx, gz);
    const gg = new THREE.Group();
    gg.position.set(gx, gy, gz);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(18, 19.5, 0.8, 12), this.mat.templeStone);
    deck.receiveShadow = true; gg.add(deck);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const tMat = new THREE.MeshStandardMaterial({ color: 0x3b1f1f, emissive: 0xdc2626, emissiveIntensity: 0.2 });
      const trap = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.4, 16).rotateX(-Math.PI / 2), tMat);
      trap.position.set(Math.cos(a) * 9, 0.48, Math.sin(a) * 9);
      gg.add(trap);
      this.traps.push({ mesh: trap, mat: tMat, pos: new THREE.Vector3(gx + Math.cos(a) * 9, gy, gz + Math.sin(a) * 9), phaseOffset: i * 1.4, armed: false });
    }
    this.group.add(gg);
    this._buildLootChest('guardian_cache', gx, gz, 120, 'Guardian Trial Cache', false);
  }

  _buildStoneRoadToKingdom() {
    const geo = new THREE.CylinderGeometry(4.2, 4.6, 0.28, 8);
    const count = 28;
    const inst = new THREE.InstancedMesh(geo, this.mat.templeStone, count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = THREE.MathUtils.lerp(-258, -95, t);
      const z = Math.sin(x * 0.008) * 18;
      d.position.set(x, getTerrainHeight(x, z) + 0.08, z);
      d.rotation.y = i * 0.4;
      d.scale.set(1.3, 1, 1.4);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    this.group.add(inst);
  }

  update(dt, elapsedSec, worldState) {
    if (this.altarCrystal) {
      this.altarCrystal.rotation.y += dt * (worldState.altarIgnited ? 2.1 : 0.7);
      this.altarCrystal.position.y = 6.5 + Math.sin(elapsedSec * 2) * 0.3;
    }
    if (this.altarRing) this.altarRing.rotation.y -= dt * (worldState.altarIgnited ? 1.5 : 0.5);
    const openZ = worldState.templeGateOpen ? 5.8 : 1.65;
    if (this.templeGateL && this.templeGateR) {
      this.templeGateL.position.z += (-openZ - this.templeGateL.position.z) * Math.min(1, dt * 2.4);
      this.templeGateR.position.z += (openZ - this.templeGateR.position.z) * Math.min(1, dt * 2.4);
    }
    if (this.altarPillar) {
      const want = worldState.altarIgnited ? 0.36 + Math.sin(elapsedSec * 3.0) * 0.07 : 0;
      this.altarPillar.material.opacity += (want - this.altarPillar.material.opacity) * Math.min(1, dt * 2.6);
    }
    if (worldState.ruinsPuzzleSolved && this.ruinsChest && !this.ruinsChest.unlocked) {
      this.ruinsChest.unlocked = true;
      this.ruinsChest.mesh.visible = true;
    }
    for (const tr of this.traps) {
      const w = Math.sin(elapsedSec * 2.1 + tr.phaseOffset);
      tr.armed = w > 0.72;
      tr.mat.emissiveIntensity = tr.armed ? 2.0 : Math.max(0.15, (w + 0.5) * 0.45);
    }
    for (const c of this.chests) {
      if (worldState.openedChests.has(c.id) && !c.opened) {
        c.opened = true;
        c.lid.rotation.x = -1.2;
      }
    }
  }
}
