import * as THREE from 'three';
import { getTerrainHeight } from './WorldTerrain.js';

/**
 * SUMMONER — Module 01: WEST — Sacred Lands & GOD Temple (Figure 7)
 * 5 Established Sub-Zones:
 *  1. Luminous Forest (InstancedMesh bioluminescent sapphire flora + pollen)
 *  2. Ancient Ruins (weathered columns + interactive 3-plate Runic Puzzle)
 *  3. Celestial Waterfalls (animated UV-scrolling curtains + Secret Waterfall Cave)
 *  4. Guardian Grounds (telegraphed floor traps + starter gear chest)
 *  5. GOD Temple (grand stairs, unsealing runic gate, glowing altar pillar — 6-Step Ritual!)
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

    this._buildGodTemple();
    this._buildLuminousForest();
    this._buildAncientRuinsPuzzle();
    this._buildCelestialWaterfallsAndCave();
    this._buildGuardianGrounds();
    this._buildWindingStonePath();
  }

  _addCollider(mesh) {
    this.colliders.push(mesh);
  }

  _buildSculptedColumn(h = 6.0) {
    const g = new THREE.Group();
    const basePts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(0.72, 0),
      new THREE.Vector2(0.56, 0.35), new THREE.Vector2(0.42, 0.8),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 16), this.mat.burnishedGold);
    base.castShadow = true;
    g.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, h - 1.5, 16), this.mat.ivoryEnamel);
    shaft.position.y = 0.78 + (h - 1.5) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    this._addCollider(shaft);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.38, 0.65, 16), this.mat.burnishedGold);
    cap.position.y = h - 0.35;
    g.add(cap);
    return g;
  }

  _buildLootChest(id, x, z, goldReward, label, hidden = false) {
    const y = getTerrainHeight(x, z);
    const chest = new THREE.Group();
    chest.position.set(x, y, z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.76), this.mat.darkBronze);
    body.position.y = 0.31;
    body.castShadow = true;
    chest.add(body);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.82), this.mat.burnishedGold);
    trim.position.y = 0.56;
    chest.add(trim);

    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 1.15, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
      this.mat.burnishedGold
    );
    lid.position.y = 0.62;
    chest.add(lid);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.mat.sapphireCore);
    gem.position.set(0, 0.58, 0.42);
    chest.add(gem);

    chest.visible = !hidden;
    this.group.add(chest);

    const rec = { id, mesh: chest, lid, pos: new THREE.Vector3(x, y, z), goldReward, label, unlocked: !hidden, opened: false };
    this.chests.push(rec);
    this.interactables.push({ id: `chest_${id}`, type: 'chest', label: `Open ${label}`, pos: rec.pos, radius: 3.2, ref: rec });
    return rec;
  }

  _buildGodTemple() {
    const tx = -92;
    const tz = -6;
    const ty = getTerrainHeight(tx, tz);
    const temple = new THREE.Group();
    temple.position.set(tx, ty, tz);
    temple.name = 'GOD_Temple';

    // Sculpted Octagonal Ivory-Marble Sanctuary Terrace
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.6, 0.9, 8), this.mat.runicFloor);
    deck.position.y = 0.05;
    deck.receiveShadow = true;
    temple.add(deck);
    this._addCollider(deck);

    // Grand East-facing Temple Stairs (players arrive from steps / terrace side)
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.28, 6.2 + i * 0.25),
        i % 2 === 0 ? this.mat.ivoryEnamel : this.mat.templeStone
      );
      s.position.set(10.8 + i * 0.72, 0.15 - i * 0.22, 0);
      s.receiveShadow = true;
      temple.add(s);
    }

    // Perimeter Fluted Columns
    const colAngles = [0.65, 1.35, 2.0, 2.65, 3.63, 4.28, 4.93, 5.63];
    for (const a of colAngles) {
      const col = this._buildSculptedColumn(6.6);
      col.position.set(Math.cos(a) * 9.8, 0.45, Math.sin(a) * 9.8);
      temple.add(col);
    }

    // Gilded Vaulted Arch & Unsealing Ancient Runic Double Gate (Step 2!)
    const gateArch = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.48, 12, 32, Math.PI),
      this.mat.ivoryEnamel
    );
    gateArch.rotation.y = Math.PI / 2;
    gateArch.position.set(6.4, 5.2, 0);
    gateArch.castShadow = true;
    temple.add(gateArch);
    this._addCollider(gateArch);

    const doorGeo = new THREE.BoxGeometry(0.28, 5.2, 2.35);
    this.templeGateL = new THREE.Mesh(doorGeo, this.mat.burnishedGold);
    this.templeGateL.position.set(6.4, 3.0, -1.2);
    temple.add(this.templeGateL);
    this.templeGateR = new THREE.Mesh(doorGeo, this.mat.burnishedGold);
    this.templeGateR.position.set(6.4, 3.0, 1.2);
    temple.add(this.templeGateR);

    // Central Sapphire Divine Altar (Step 3 Ignition!)
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 1.65, 16), this.mat.ivoryEnamel);
    ped.position.y = 1.25;
    ped.castShadow = true;
    temple.add(ped);
    this._addCollider(ped);

    this.altarCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.88, 0).scale(0.68, 1.5, 0.68),
      this.mat.sapphireCore
    );
    this.altarCrystal.position.y = 3.55;
    temple.add(this.altarCrystal);

    this.altarRing = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.06, 10, 40), this.mat.goldTrim);
    this.altarRing.position.y = 3.55;
    temple.add(this.altarRing);

    // Volumetric Sapphire Light Pillar (ignites on Ritual Step 3!)
    this.altarPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.8, 28, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.altarPillar.position.y = 14;
    temple.add(this.altarPillar);

    this.group.add(temple);

    // Temple Starter Supplies Chest (Step 6 reward)
    this._buildLootChest('temple_supplies', -84, 3.5, 95, 'Temple Starter Supplies', false);

    // Interactive Altar Trigger for 6-Step Ritual
    this.interactables.push({
      id: 'god_temple_altar',
      type: 'ritual',
      label: 'Advance GOD Temple Ritual',
      pos: new THREE.Vector3(tx, ty, tz),
      radius: 13.5,
    });
  }

  _buildLuminousForest() {
    // Instanced sculpted bioluminescent sapphire trees across Sacred Lands (ZERO sphere trees!)
    const spots = [];
    for (let i = 0; i < 42; i++) {
      const ang = i * 2.39996;
      const rad = 16 + (i % 7) * 5.8;
      const x = -108 + Math.cos(ang) * rad;
      const z = 8 + Math.sin(ang) * rad * 0.78;
      if (x > -52 || x < -144 || z < -46 || z > 36) continue;
      if (Math.hypot(x - -92, z - -6) < 15.5) continue;
      if (Math.hypot(x - -72, z - 24) < 11) continue;
      if (Math.hypot(x - -68, z - -26) < 11) continue;
      spots.push([x, getTerrainHeight(x, z), z, 0.85 + (i % 4) * 0.22]);
    }

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 6.2, 7);
    trunkGeo.translate(0, 3.1, 0);
    const frondGeo = new THREE.ConeGeometry(2.1, 3.6, 7);
    frondGeo.translate(0, 6.2, 0);

    const trunks = new THREE.InstancedMesh(trunkGeo, this.mat.luminousBark, spots.length);
    const frondsA = new THREE.InstancedMesh(frondGeo, this.mat.biolumLeaf, spots.length);
    const frondsB = new THREE.InstancedMesh(frondGeo, this.mat.biolumLeaf, spots.length);
    trunks.castShadow = true;
    frondsA.castShadow = true;

    const dummy = new THREE.Object3D();
    spots.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y - 0.2, z);
      dummy.rotation.set((i % 3 - 1) * 0.06, i * 1.1, (i % 2 === 0 ? 1 : -1) * 0.05);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      frondsA.setMatrixAt(i, dummy.matrix);

      dummy.position.y += 1.9 * s;
      dummy.scale.setScalar(s * 0.72);
      dummy.updateMatrix();
      frondsB.setMatrixAt(i, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    frondsA.instanceMatrix.needsUpdate = true;
    frondsB.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, frondsA, frondsB);

    // Floating golden-sapphire pollen particles
    const count = 90;
    const pArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pArr[i * 3] = -132 + Math.random() * 76;
      pArr[i * 3 + 1] = 1.5 + Math.random() * 8.5;
      pArr[i * 3 + 2] = -36 + Math.random() * 68;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    this.pollenMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.28,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.group.add(new THREE.Points(pGeo, this.pollenMat));
  }

  _buildAncientRuinsPuzzle() {
    const rx = -72;
    const rz = 24;
    const ry = getTerrainHeight(rx, rz);
    const ruins = new THREE.Group();
    ruins.position.set(rx, ry, rz);

    // Weathered ivory-gold broken columns & arch framing puzzle courtyard
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = this._buildSculptedColumn(i % 2 === 0 ? 5.2 : 3.2);
      col.position.set(Math.cos(a) * 8.2, 0, Math.sin(a) * 8.2);
      ruins.add(col);
    }

    // 3 Interactive Runic Pressure Plates
    const plateOffsets = [[-4, -2], [4, -2], [0, 4.5]];
    plateOffsets.forEach(([ox, oz], idx) => {
      const px = rx + ox;
      const pz = rz + oz;
      const pMat = this.mat.sapphireGlowSoft.clone();
      pMat.emissiveIntensity = 0.25;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.22, 6), pMat);
      plate.position.set(ox, 0.12, oz);
      ruins.add(plate);
      this.plates.push({ idx, mesh: plate, mat: pMat, pos: new THREE.Vector3(px, ry, pz), active: false });
    });

    this.group.add(ruins);
    this.ruinsChest = this._buildLootChest('ruins_relic', rx, rz, 200, 'Ancient Relic Chest', true);
  }

  _buildCelestialWaterfallsAndCave() {
    const wx = -120;
    const wz = -34;
    const wfGroup = new THREE.Group();
    wfGroup.position.set(wx, 0, wz);

    // Twin cascading UV-scrolling waterfall curtains
    for (const ox of [-3.6, 3.6]) {
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 14.5, 10, 18), this.mat.celestialWaterfall);
      wf.position.set(ox, 6.2, -3.5);
      wfGroup.add(wf);
    }

    // Plunge pool shader surface
    const pool = new THREE.Mesh(new THREE.CircleGeometry(10.5, 32).rotateX(-Math.PI / 2), this.mat.celestialPool);
    pool.position.set(0, -1.15, 4.5);
    wfGroup.add(pool);

    // Secret Waterfall Cave arch concealed directly behind the cascades!
    const caveArch = new THREE.Mesh(
      new THREE.TorusGeometry(3.1, 1.05, 10, 20, Math.PI),
      this.mat.templeStone
    );
    caveArch.position.set(0, 1.8, -5.6);
    wfGroup.add(caveArch);

    this.group.add(wfGroup);
    this._buildLootChest('waterfall_cave', wx, wz - 5.2, 160, 'Waterfall Cave Relic', false);
  }

  _buildGuardianGrounds() {
    const gx = -68;
    const gz = -26;
    const gy = getTerrainHeight(gx, gz);
    const gg = new THREE.Group();
    gg.position.set(gx, gy, gz);

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 0.35, 8), this.mat.templeStone);
    floor.position.y = 0.08;
    floor.receiveShadow = true;
    gg.add(floor);

    // 4 Telegraphed Floor Dart/Rune Traps (pulse crimson before firing!)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const tMat = new THREE.MeshStandardMaterial({
        color: 0x3b1f1f,
        emissive: 0xdc2626,
        emissiveIntensity: 0.2,
      });
      const trap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.16, 6), tMat);
      trap.position.set(Math.cos(a) * 4.4, 0.26, Math.sin(a) * 4.4);
      gg.add(trap);
      this.traps.push({
        mesh: trap,
        mat: tMat,
        pos: new THREE.Vector3(gx + Math.cos(a) * 4.4, gy, gz + Math.sin(a) * 4.4),
        phaseOffset: i * 1.4,
        armed: false,
      });
    }

    this.group.add(gg);
    this._buildLootChest('guardian_cache', gx, gz, 120, 'Guardian Trial Cache', false);
  }

  _buildWindingStonePath() {
    // Stepped gilded flagstones guiding players cleanly from GOD Temple East to Golden Kingdom
    const stoneGeo = new THREE.CylinderGeometry(1.85, 2.05, 0.16, 7);
    const count = 18;
    const inst = new THREE.InstancedMesh(stoneGeo, this.mat.templeStone, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = THREE.MathUtils.lerp(-80, -34, t);
      const z = Math.sin(t * Math.PI * 1.5) * 4.2;
      dummy.position.set(x, getTerrainHeight(x, z) + 0.04, z);
      dummy.rotation.y = i * 0.5;
      dummy.scale.set(1.15, 1, 1.35);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    this.group.add(inst);
  }

  update(dt, elapsedSec, worldState) {
    // Animate temple altar crystal & spinning ring
    if (this.altarCrystal) {
      this.altarCrystal.rotation.y += dt * (worldState.altarIgnited ? 1.8 : 0.65);
      this.altarCrystal.position.y = 3.55 + Math.sin(elapsedSec * 2) * 0.22;
    }
    if (this.altarRing) {
      this.altarRing.rotation.y -= dt * (worldState.altarIgnited ? 1.4 : 0.5);
    }
    // Step 2: Slide ancient runic double gate open!
    const targetOpen = worldState.templeGateOpen ? 3.2 : 1.2;
    if (this.templeGateL && this.templeGateR) {
      this.templeGateL.position.z += (-targetOpen - this.templeGateL.position.z) * Math.min(1, dt * 3.5);
      this.templeGateR.position.z += (targetOpen - this.templeGateR.position.z) * Math.min(1, dt * 3.5);
    }
    // Step 3: Ignite volumetric sapphire altar light pillar!
    if (this.altarPillar) {
      const wantOp = worldState.altarIgnited ? 0.42 + Math.sin(elapsedSec * 3.2) * 0.08 : 0.0;
      this.altarPillar.material.opacity += (wantOp - this.altarPillar.material.opacity) * Math.min(1, dt * 3);
    }

    // Unlock hidden Ancient Ruins relic chest once all 3 plates pressed
    if (worldState.ruinsPuzzleSolved && this.ruinsChest && !this.ruinsChest.unlocked) {
      this.ruinsChest.unlocked = true;
      this.ruinsChest.mesh.visible = true;
    }

    // Animate telegraphed Guardian Grounds traps
    for (const tr of this.traps) {
      const wave = Math.sin(elapsedSec * 2.1 + tr.phaseOffset);
      tr.armed = wave > 0.72;
      tr.mat.emissiveIntensity = tr.armed ? 2.4 : Math.max(0.15, (wave + 0.5) * 0.65);
    }

    // Open chest lid visuals
    for (const c of this.chests) {
      if (worldState.openedChests.has(c.id) && !c.opened) {
        c.opened = true;
        c.lid.rotation.x = -1.25;
        c.lid.position.z = -0.32;
        c.lid.position.y = 0.85;
      }
    }
  }
}
