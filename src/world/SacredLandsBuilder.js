import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';
import { buildWaterNormalTexture } from '../graphics/PBRMaterialLibrary.js';
import { IS_MOBILE_GPU } from '../graphics/EnginePipeline.js';
import { getProceduralPBRMaterial } from '../engine/ProceduralPBRFactory.js';
import { createLuminousForestInstanced } from '../engine/WorldFoliageAndAtmosphere.js';

/**
 * SUMMONER — Module 01: WEST — Sacred Lands & Acropolis GOD Temple (Pass B Upgrade)
 *  - Luminous Forest: multi-branch tapered trunks (treeBark normal/roughness) + layered
 *    organic drooping frond canopies (InstancedMesh + CSM wind sway & sapphire-teal rim glow,
 *    ZERO blue blob spheres on sticks!) + hanging vines + glowing ground flora + quarks fireflies.
 *  - Tiered Celestial Waterfalls: sculpted cliff rock buttresses, upper & lower scrolling ribbons,
 *    Three.js Water splash pool, framed Secret Waterfall Cave, and quarks mist plumes.
 *  - Ancient Ruins: weathered mossy ivory arches, intact & tumbled broken fluted columns,
 *    glowing sapphire rune obelisks, stepped puzzle pedestals, and secret cave entrance.
 *  - Guardian Grounds: carved stone trial ring, rune obelisks, braziers & telegraphed traps.
 *  - Elevated Acropolis GOD Temple: grand marble staircase (smooth walk-up elevation), fluted
 *    ivoryMarble columns, gilded dome, sapphire braziers, and intact 6-step opening ritual refs.
 */

function buildMultiBranchTrunkGeometry() {
  const parts = [];
  // Main flared & gently curved tapered trunk
  const main = new THREE.CylinderGeometry(0.28, 0.78, 10.6, 9, 5);
  const mp = main.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const y = mp.getY(i);
    const t = (y + 5.3) / 10.6;
    const flare = t < 0.2 ? 1.0 + (0.2 - t) * 2.4 : 1.0;
    const bendX = Math.sin(t * Math.PI * 0.8) * 0.55;
    const bendZ = Math.cos(t * Math.PI * 0.65) * 0.25 - 0.12;
    mp.setXYZ(i, mp.getX(i) * flare + bendX, y + 5.3, mp.getZ(i) * flare + bendZ);
  }
  main.computeVertexNormals();
  parts.push(main);

  // 3 asymmetric organic limbs branching outward from upper trunk
  const limbs = [
    { pos: [0.3, 6.2, 0.1], rot: [0.42, 0.2, -0.58], len: 4.8, rTop: 0.11, rBot: 0.28 },
    { pos: [0.1, 7.1, -0.1], rot: [-0.48, 2.2, -0.52], len: 4.3, rTop: 0.1, rBot: 0.24 },
    { pos: [-0.15, 7.8, 0.2], rot: [0.22, -2.0, 0.62], len: 3.9, rTop: 0.09, rBot: 0.22 },
  ];
  for (const l of limbs) {
    const b = new THREE.CylinderGeometry(l.rTop, l.rBot, l.len, 6, 2);
    b.translate(0, l.len * 0.5, 0);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...l.pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...l.rot)),
      new THREE.Vector3(1, 1, 1)
    );
    b.applyMatrix4(m);
    b.computeVertexNormals();
    parts.push(b);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds an organic layered bough-cluster canopy (flattened drooping fronds with ruffled rims —
 * replaces blocky icosahedron/sphere blobs completely!)
 */
function buildOrganicFrondCanopyGeometry() {
  const clusters = [];
  const discs = [
    { x: 0, y: 0.0, z: 0, r: 4.1, h: 0.72, sag: 0.55 },
    { x: 2.35, y: 1.05, z: 0.85, r: 2.85, h: 0.62, sag: 0.42 },
    { x: -2.1, y: 1.35, z: -1.15, r: 2.7, h: 0.58, sag: 0.42 },
    { x: 0.35, y: 2.35, z: -0.35, r: 2.45, h: 0.64, sag: 0.35 },
    { x: -0.8, y: 0.55, z: 2.1, r: 2.25, h: 0.52, sag: 0.38 },
  ];
  for (let dIdx = 0; dIdx < discs.length; dIdx++) {
    const d = discs[dIdx];
    const disc = new THREE.CylinderGeometry(d.r * 0.28, d.r, d.h, 13, 3, false);
    const p = disc.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const rad = Math.hypot(vx, vz);
      const ang = Math.atan2(vz, vx);
      // Ruffled organic foliage edge + drooping bough profile
      const ruffle = 1.0 + 0.18 * Math.sin(ang * 5.0 + dIdx * 1.7) + 0.1 * Math.cos(ang * 8.0 - dIdx);
      const normR = rad / Math.max(0.01, d.r);
      const droop = -normR * normR * d.sag;
      p.setXYZ(i, vx * ruffle + d.x, vy + droop + d.y, vz * ruffle + d.z);
    }
    disc.computeVertexNormals();
    clusters.push(disc);
  }
  const merged = mergeGeometries(clusters, false);
  clusters.forEach((c) => c.dispose());
  return merged;
}

export class SacredLandsBuilder {
  constructor(scene, materialLib, charMat, quarksVfx = null) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.quarksVfx = quarksVfx;
    this.group = new THREE.Group();
    this.group.name = 'Region_SacredLands';
    this.scene.add(this.group);

    this.colliders = [];
    this.dynamicColliders = [];
    this.onDynamicColliderRemoved = null;
    this._templeGatesDetached = false;
    this.chests = [];
    this.plates = [];
    this.traps = [];
    this.interactables = [];
    this.waterMeshes = [];

    this._buildAcropolisGodTemple();
    this._buildOrganicLuminousForest();
    this._buildAncientRuinsAmphitheater();
    this._buildCelestialWaterfallsAndCave();
    this._buildGuardianGrounds();
    this._buildStoneRoadToKingdom();
  }

  /**
   * Smooth walk-up floor height for the elevated GOD Temple stylobate (tiers 0-2),
   * East grand staircase, Ancient Ruins terrace, and Guardian Grounds deck.
   */
  getElevatedFloorY(x, z, baseTerrainY) {
    const { x: tx, z: tz } = WORLD_LANDMARKS.godTemple;
    const ty = getTerrainHeight(tx, tz);
    // Tier top heights match CylinderGeometry(h=1.15) placed at t * 1.05 - 0.5
    const tier0TopY = ty + 0.075;
    const tier1TopY = ty + 1.125;
    const topY = ty + 2.175;
    const dist = Math.hypot(x - tx, z - tz);
    if (dist <= 20.1) return Math.max(baseTerrainY, topY);
    // East grand staircase: x in [tx + 19.6, tx + 34.0], z in [tz - 7.8, tz + 7.8]
    if (x > tx + 19.6 && x <= tx + 34.0 && Math.abs(z - tz) <= 7.8) {
      const t = THREE.MathUtils.clamp((tx + 34.0 - x) / 14.4, 0, 1);
      return THREE.MathUtils.lerp(baseTerrainY, topY, t);
    }
    // Lower stylobate tiers 1 and 0 around the temple perimeter
    if (dist <= 22.3) return Math.max(baseTerrainY, tier1TopY);
    if (dist <= 24.5) return Math.max(baseTerrainY, tier0TopY);

    // Ancient Ruins amphitheater terrace (CylinderGeometry r=22.5, h=0.7 at y=0.05 -> top=+0.40)
    const { x: rx, z: rz } = WORLD_LANDMARKS.ancientRuins;
    if (Math.hypot(x - rx, z - rz) <= 22.5) {
      const ry = getTerrainHeight(rx, rz);
      return Math.max(baseTerrainY, ry + 0.40);
    }

    // Guardian Grounds stone deck (CylinderGeometry r=18.0, h=0.85 at y=0 -> top=+0.425)
    const { x: gx, z: gz } = WORLD_LANDMARKS.guardianGrounds;
    if (Math.hypot(x - gx, z - gz) <= 18.0) {
      const gy = getTerrainHeight(gx, gz);
      return Math.max(baseTerrainY, gy + 0.425);
    }

    return baseTerrainY;
  }

  _buildFlutedColumn(h = 12.0, r = 0.85, useMarble = true) {
    const g = new THREE.Group();
    const basePts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(r * 1.65, 0),
      new THREE.Vector2(r * 1.55, 0.45), new THREE.Vector2(r * 1.25, 0.9),
      new THREE.Vector2(r * 1.05, 1.35),
    ];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(basePts, 16), this.mat.burnishedGold));

    const shaftGeo = new THREE.CylinderGeometry(r * 0.86, r, Math.max(1.2, h - 2.6), 16);
    const sp = shaftGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), z = sp.getZ(i);
      const fl = 1 - Math.abs(Math.sin(Math.atan2(z, x) * 6)) * 0.08;
      sp.setX(i, x * fl);
      sp.setZ(i, z * fl);
    }
    shaftGeo.computeVertexNormals();
    const shaft = new THREE.Mesh(shaftGeo, useMarble ? this.mat.ivoryMarble : this.mat.templeStone);
    shaft.position.y = 1.3 + Math.max(1.2, h - 2.6) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    this.colliders.push(shaft);

    const capPts = [
      new THREE.Vector2(r * 0.86, 0), new THREE.Vector2(r * 1.25, 0.7),
      new THREE.Vector2(r * 1.6, 1.25), new THREE.Vector2(0, 1.25),
    ];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 16), this.mat.burnishedGold);
    cap.position.y = h - 1.3;
    g.add(cap);
    return g;
  }

  _buildRuneObelisk(x, y, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.8), this.mat.templeStone);
    base.position.y = 0.45; base.castShadow = true; g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 5.2, 4).rotateY(Math.PI / 4), this.mat.ivoryMarble);
    shaft.position.y = 3.4; shaft.castShadow = true; g.add(shaft);
    this.colliders.push(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.3, 4).rotateY(Math.PI / 4), this.mat.burnishedGold);
    tip.position.y = 6.6; g.add(tip);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 0.85), this.mat.sapphireGlowSoft);
    rune.position.y = 3.4; g.add(rune);
    this.group.add(g);
  }

  _buildSapphireBrazier(x, y, z, _addLight = false) {
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 0.52, 2.1, 10),
      this.mat.darkBronze
    );
    stand.position.set(x, y + 1.05, z);
    this.group.add(stand);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), this.mat.sapphireCore);
    gem.position.set(x, y + 2.38, z);
    this.group.add(gem);
    if (this.quarksVfx) {
      this.quarksVfx.addBrazierFlame(new THREE.Vector3(x, y + 2.2, z), 'sapphire', 0.95);
    }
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

    // Elevated ceremonial 3-tier marble & carved stone stylobate
    for (let t = 0; t < 3; t++) {
      const tier = new THREE.Mesh(
        new THREE.CylinderGeometry(24.5 - t * 2.2, 25.8 - t * 2.2, 1.15, 24),
        t === 2 ? this.mat.runicFloor : t === 1 ? this.mat.ivoryMarble : this.mat.templeStone
      );
      tier.position.y = t * 1.05 - 0.5;
      tier.receiveShadow = true;
      temple.add(tier);
    }

    // Grand East-facing wide marble staircase + carved balusters (matched to getElevatedFloorY)
    for (let i = 0; i < 12; i++) {
      const lx = 20.2 + i * 1.25;
      const wx = tx + lx;
      const baseH = getTerrainHeight(wx, tz);
      const topY = this.getElevatedFloorY(wx, tz, baseH);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.55, 11.8 + i * 0.35),
        i % 2 === 0 ? this.mat.ivoryMarble : this.mat.templeStone
      );
      step.position.set(lx, (topY - ty) - 0.275, 0);
      step.receiveShadow = true;
      temple.add(step);
    }
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.6, 0.9), this.mat.ivoryMarble);
      rail.position.set(26.8, 0.85, s * 6.9);
      rail.rotation.z = -0.25;
      rail.castShadow = true;
      temple.add(rail);
      this.colliders.push(rail);
      this._buildSapphireBrazier(tx + 33.8, getTerrainHeight(tx + 33.8, tz + s * 6.8), tz + s * 6.8, true);
      this._buildSapphireBrazier(tx + 19.8, ty + 2.1, tz + s * 6.4, true);
    }

    // Peristyle tall fluted marble colonnade (12 sculpted columns!)
    const colCount = 12;
    const colR = 17.8;
    for (let i = 0; i < colCount; i++) {
      const a = (i / colCount) * Math.PI * 2;
      if (Math.cos(a) > 0.88 && Math.abs(Math.sin(a)) < 0.38) continue;
      const col = this._buildFlutedColumn(14.5, 0.95, true);
      col.position.set(Math.cos(a) * colR, 2.1, Math.sin(a) * colR);
      temple.add(col);
    }

    const ringBeam = new THREE.Mesh(
      new THREE.TorusGeometry(colR, 1.18, 12, 48).rotateX(Math.PI / 2),
      this.mat.ivoryMarble
    );
    ringBeam.position.y = 16.8;
    temple.add(ringBeam);
    const goldCornice = new THREE.Mesh(
      new THREE.TorusGeometry(colR + 0.65, 0.36, 10, 48).rotateX(Math.PI / 2),
      this.mat.burnishedGold
    );
    goldCornice.position.y = 17.95;
    temple.add(goldCornice);

    // Gilded Ribbed Acropolis Dome Roof (open oculus letting sapphire beam shoot skyward)
    const domeGeo = new THREE.SphereGeometry(16.8, 32, 16, 0, Math.PI * 2, 0.22, Math.PI * 0.38);
    const dome = new THREE.Mesh(domeGeo, this.mat.sapphireRoof);
    dome.position.y = 13.0;
    dome.castShadow = true;
    temple.add(dome);
    for (let r = 0; r < 8; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(16.95, 0.28, 6, 20, Math.PI * 0.42),
        this.mat.burnishedGold
      );
      rib.position.y = 13.0;
      rib.rotation.y = (r / 8) * Math.PI * 2;
      rib.rotation.z = Math.PI * 0.28;
      temple.add(rib);
    }
    const oculusRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.45, 10, 32).rotateX(Math.PI / 2),
      this.mat.burnishedGold
    );
    oculusRim.position.y = 29.2;
    temple.add(oculusRim);

    // Unsealing Ancient Runic Double Gate (east bay — preserves ritual refs!)
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.68, 12, 32, Math.PI).rotateY(Math.PI / 2),
      this.mat.burnishedGold
    );
    arch.position.set(17.5, 7.6, 0);
    temple.add(arch);

    const doorGeo = new THREE.BoxGeometry(0.45, 7.4, 3.2);
    const doorMat = getProceduralPBRMaterial('temple_wood', 1, 2);
    this.templeGateL = new THREE.Mesh(doorGeo, doorMat);
    this.templeGateL.position.set(17.5, 5.8, -1.65);
    temple.add(this.templeGateL);
    this.templeGateR = new THREE.Mesh(doorGeo, doorMat);
    this.templeGateR.position.set(17.5, 5.8, 1.65);
    temple.add(this.templeGateR);

    // Central Floating Sapphire Crystal Divine Altar (preserves altar refs!)
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 2.4, 16), this.mat.ivoryMarble);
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

    // Interior sapphire temple braziers
    for (const [lx, lz] of [[11, -8], [11, 8], [-11, -8], [-11, 8]]) {
      this._buildSapphireBrazier(tx + lx, ty + 2.1, tz + lz, false);
    }

    this.group.add(temple);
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
    // Multi-branch tapered trunks (treeBark normal/roughness) + layered organic drooping fronds!
    const spots = [];
    for (let i = 0; i < 145; i++) {
      const ang = i * 2.39996;
      const rad = 38 + (i % 15) * 15.2;
      const x = -322 + Math.cos(ang) * rad;
      const z = 8 + Math.sin(ang) * rad * 0.88;
      if (x > -168 || x < -448 || z < -202 || z > 190) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.godTemple.x, z - WORLD_LANDMARKS.godTemple.z) < 42) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.ancientRuins.x, z - WORLD_LANDMARKS.ancientRuins.z) < 34) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.guardianGrounds.x, z - WORLD_LANDMARKS.guardianGrounds.z) < 32) continue;
      if (Math.hypot(x - WORLD_LANDMARKS.celestialWaterfalls.x, z - WORLD_LANDMARKS.celestialWaterfalls.z) < 40) continue;
      // Keep main highway clear
      if (Math.abs(z - Math.sin(x * 0.008) * 18) < 12 && x > -265) continue;
      spots.push([x, getTerrainHeight(x, z), z, 0.88 + (i % 5) * 0.24]);
    }

    const treePositions = spots.map(([x, y, z, s]) => ({ x, y: y - 0.35, z, scale: s * 1.45 }));
    this.luminousForest = createLuminousForestInstanced(this.group, treePositions);
    this.canopyRef = this.luminousForest.group;

    const fernGeo = new THREE.ConeGeometry(0.9, 1.35, 5, 1, true);
    fernGeo.translate(0, 0.65, 0);
    const ferns = new THREE.InstancedMesh(fernGeo, this.mat.biolumLeaf, spots.length);

    const d = new THREE.Object3D();
    spots.forEach(([x, y, z], i) => {
      // Ground bioluminescent fern clump near trunk base
      d.position.set(x + Math.cos(i) * 2.2, y - 0.08, z + Math.sin(i) * 2.2);
      d.rotation.set(0.08, i * 0.8, 0.06);
      d.scale.setScalar(0.85 + (i % 4) * 0.25);
      d.updateMatrix();
      ferns.setMatrixAt(i, d.matrix);
    });
    ferns.instanceMatrix.needsUpdate = true;
    this.group.add(ferns);

    // GPU-batched bioluminescent fireflies drifting through the Luminous Forest
    if (this.quarksVfx) {
      this.quarksVfx.addFireflies(new THREE.Vector3(-345, 14, 48), 88, 22);
      this.quarksVfx.addFireflies(new THREE.Vector3(-250, 12, -62), 62, 14);
    }
  }

  _buildAncientRuinsAmphitheater() {
    const { x: rx, z: rz } = WORLD_LANDMARKS.ancientRuins;
    const ry = getTerrainHeight(rx, rz);
    const ruins = new THREE.Group();
    ruins.position.set(rx, ry, rz);

    // Mossy stone amphitheater terrace floor
    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(22.5, 24.5, 0.7, 24), this.mat.templeStone);
    terrace.position.y = 0.05; terrace.receiveShadow = true; ruins.add(terrace);

    // Weathered ivory arches & broken fluted columns (including tumbled fragments!)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const isIntact = i % 2 === 0;
      const col = this._buildFlutedColumn(isIntact ? 10.6 : 5.2 + (i % 3) * 0.9, 0.78, true);
      col.position.set(Math.cos(a) * 18.2, 0.2, Math.sin(a) * 18.2);
      ruins.add(col);
      if (i % 2 === 1) {
        // Fallen broken column drum resting beside its stump
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 3.8, 12), this.mat.templeStone);
        drum.rotation.z = Math.PI * 0.48;
        drum.rotation.y = a + 0.6;
        drum.position.set(Math.cos(a) * 15.2, 0.85, Math.sin(a) * 15.2);
        drum.castShadow = true; drum.receiveShadow = true;
        ruins.add(drum);
      }
    }
    // Grand ruined stone arch spanning the south-east entry
    const ruinsArch = new THREE.Mesh(new THREE.TorusGeometry(8.5, 1.05, 10, 24, Math.PI), this.mat.ivoryMarble);
    ruinsArch.position.set(12.5, 9.8, 12.5);
    ruinsArch.rotation.y = -Math.PI * 0.25;
    ruinsArch.castShadow = true; ruins.add(ruinsArch);

    // Glowing sapphire rune obelisks framing the amphitheater
    this._buildRuneObelisk(rx - 15, ry, rz - 15, 0.95);
    this._buildRuneObelisk(rx + 15, ry, rz - 15, 0.95);

    // Visible Secret Cave Entrance on the north-west flank
    const cave = new THREE.Mesh(new THREE.TorusGeometry(4.4, 1.45, 8, 18, Math.PI), this.mat.obsidianRock);
    cave.position.set(-20, 0.8, -8); cave.rotation.y = Math.PI * 0.35; ruins.add(cave);
    const caveVoid = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 14),
      new THREE.MeshStandardMaterial({ color: 0x050811, roughness: 1.0 })
    );
    caveVoid.position.set(-20.4, 1.4, -8.3); caveVoid.rotation.y = Math.PI * 0.35; ruins.add(caveVoid);
    const caveGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this.mat.sapphireCore);
    caveGlow.position.set(-18.8, 5.2, -7.2); ruins.add(caveGlow);

    // 3 Interactive Runic Pressure Plates mounted on stepped puzzle pedestals
    [[-8, -4], [8, -4], [0, 9]].forEach(([ox, oz], idx) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.1, 0.42, 6), this.mat.ivoryMarble);
      ped.position.set(ox, 0.22, oz); ped.receiveShadow = true; ruins.add(ped);
      const pMat = this.mat.sapphireGlowSoft.clone();
      pMat.emissiveIntensity = 0.25;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.35, 0.35, 6), pMat);
      plate.position.set(ox, 0.45, oz);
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

    // Tiered sculpted mossy cliffside rock formations framing cascades
    const rockGeo = new THREE.DodecahedronGeometry(9.5, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i);
      const k = 1 + 0.16 * Math.sin(vx * 0.45) * Math.cos(vy * 0.35);
      rp.setXYZ(i, vx * k * 1.15, vy * k * 1.35, vz * k * 0.9);
    }
    rockGeo.computeVertexNormals();
    const rockCoords = [
      [-26, 22, -26, 1.8], [26, 22, -26, 1.8], [-18, 44, -36, 1.6],
      [18, 44, -36, 1.6], [0, 32, -32, 1.4], [-22, 8, -4, 1.2], [22, 8, -4, 1.2],
    ];
    const rocks = new THREE.InstancedMesh(rockGeo, this.mat.obsidianRock, rockCoords.length);
    const d = new THREE.Object3D();
    rockCoords.forEach(([rx, ry, rz, s], i) => {
      d.position.set(rx, ry, rz);
      d.rotation.set(i * 0.2, i * 1.3, 0.1);
      d.scale.setScalar(s);
      d.updateMatrix();
      rocks.setMatrixAt(i, d.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = false; rocks.receiveShadow = false;
    g.add(rocks);

    // Register cliff rock collider boxes so player cannot clip through waterfall boulders
    for (const [rx, ry, rz, s] of rockCoords) {
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(15 * s, 26 * s, 14 * s));
      proxy.position.set(wx + rx, ry, wz + rz);
      proxy.visible = false;
      this.colliders.push(proxy);
    }

    // Upper & lower multi-tier scrolling waterfall ribbons
    for (const ox of [-10, 0, 10]) {
      const upper = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 28, 10, 16), this.mat.celestialWaterfall);
      upper.position.set(ox, 46, -32 + Math.abs(ox) * 0.25);
      g.add(upper);
      const lower = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 34, 10, 18), this.mat.celestialWaterfall);
      lower.position.set(ox, 17, -21 + Math.abs(ox) * 0.25);
      g.add(lower);
    }

    // Upper terrace pool + broad lower shimmering splash pool (zero reflection pass on mobile!)
    let splashPool;
    if (IS_MOBILE_GPU) {
      splashPool = new THREE.Mesh(new THREE.CircleGeometry(33, 28), this.mat.celestialPool);
      splashPool.rotation.x = -Math.PI / 2;
      splashPool.position.set(0, 1.55, 16);
      splashPool.name = 'CelestialWaterfalls_SplashPool_Mobile';
    } else {
      splashPool = new Water(new THREE.CircleGeometry(33, 36), {
        textureWidth: 128,
        textureHeight: 128,
        waterNormals: buildWaterNormalTexture(128),
        sunDirection: new THREE.Vector3(0.45, 0.55, 0.42).normalize(),
        sunColor: 0xdff2ff,
        waterColor: 0x16558f,
        distortionScale: 2.2,
        fog: true,
      });
      splashPool.rotation.x = -Math.PI / 2;
      splashPool.position.set(0, 1.55, 16);
      splashPool.name = 'CelestialWaterfalls_SplashPool';
      const origPoolRender = splashPool.onBeforeRender;
      const wfX = wx, wfZ = wz + 16;
      splashPool.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
        const dSq = (camera.position.x - wfX) ** 2 + (camera.position.z - wfZ) ** 2;
        if (dSq > 135 * 135) return;
        origPoolRender.call(this, renderer, scene, camera, geometry, material, group);
      };
    }
    g.add(splashPool);
    this.waterMeshes.push(splashPool);

    // Framed Secret Waterfall Cave archway with sapphire beacon runes
    const caveArch = new THREE.Mesh(new THREE.TorusGeometry(6.4, 2.0, 10, 24, Math.PI), this.mat.templeStone);
    caveArch.position.set(0, 4.5, -24);
    g.add(caveArch);
    const caveLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), this.mat.sapphireCore);
    caveLantern.position.set(0, 11.4, -22.8);
    g.add(caveLantern);

    if (this.quarksVfx) {
      this.quarksVfx.addWaterfallMist(new THREE.Vector3(wx, 31, wz - 26), 14, 10);
      this.quarksVfx.addWaterfallMist(new THREE.Vector3(wx - 8, 4.2, wz - 10), 10, 8);
    }

    this.group.add(g);
    this._buildLootChest('waterfall_cave', wx, wz - 22, 160, 'Waterfall Cave Relic', false);
  }

  _buildGuardianGrounds() {
    const { x: gx, z: gz } = WORLD_LANDMARKS.guardianGrounds;
    const gy = getTerrainHeight(gx, gz);
    const gg = new THREE.Group();
    gg.position.set(gx, gy, gz);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(18, 19.5, 0.85, 16), this.mat.templeStone);
    deck.receiveShadow = true; gg.add(deck);
    const inlay = new THREE.Mesh(new THREE.RingGeometry(15.2, 16.0, 32).rotateX(-Math.PI / 2), this.mat.burnishedGold);
    inlay.position.y = 0.45; gg.add(inlay);

    // Carved trial border obelisks & sapphire braziers
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      this._buildRuneObelisk(gx + Math.cos(a) * 16.5, gy, gz + Math.sin(a) * 16.5, 0.72);
      const tMat = new THREE.MeshStandardMaterial({ color: 0x3b1f1f, emissive: 0xdc2626, emissiveIntensity: 0.2 });
      const trap = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.4, 16).rotateX(-Math.PI / 2), tMat);
      trap.position.set(Math.cos(a) * 9, 0.48, Math.sin(a) * 9);
      gg.add(trap);
      this.traps.push({ mesh: trap, mat: tMat, pos: new THREE.Vector3(gx + Math.cos(a) * 9, gy, gz + Math.sin(a) * 9), phaseOffset: i * 1.4, armed: false });
    }
    this._buildSapphireBrazier(gx - 12, gy + 0.4, gz + 12, false);
    this._buildSapphireBrazier(gx + 12, gy + 0.4, gz + 12, false);
    this.group.add(gg);
    this._buildLootChest('guardian_cache', gx, gz, 120, 'Guardian Trial Cache', false);
  }

  _buildStoneRoadToKingdom() {
    const geo = new THREE.CylinderGeometry(4.2, 4.6, 0.28, 8);
    const count = 30;
    const inst = new THREE.InstancedMesh(geo, this.mat.cobblestoneGold, count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = THREE.MathUtils.lerp(-258, -102, t);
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

  updateWater(dt) {
    for (const w of this.waterMeshes) {
      if (w?.material?.uniforms?.time) {
        w.material.uniforms.time.value += dt * 0.55;
      }
    }
  }

  update(dt, elapsedSec, worldState) {
    this.luminousForest?.update(elapsedSec);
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
