import { carvedMaterial } from '../graphics/CarvedTextures.js';
import { buildNpcFace, animateNpcFace } from '../characters/NpcFace.js';
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';
import { buildWaterNormalTexture } from '../graphics/PBRMaterialLibrary.js';
import { IS_MOBILE_GPU } from '../graphics/EnginePipeline.js';
import { buildRoyalDivineSword, buildArcaneStaff } from '../characters/WeaponForge.js';
import { getProceduralPBRMaterial, createContactShadowBlob } from '../engine/ProceduralPBRFactory.js';

/**
 * SUMMONER — Module 01: CENTER — Golden Kingdom Royal Citadel (Pass B Upgrade)
 * Multi-tiered Ivory-Marble & Gold-Trimmed High-Fantasy Citadel ("Kila"):
 *  - Monumental outer curtain walls with InstancedMesh crenellations & buttresses
 *  - West & East arched grand gateways + 4 cylindrical corner watchtowers (sapphire-gold roofs)
 *  - Animated CSM wind-sway royal sapphire-and-gold heraldic banners
 *  - Gold-inlaid cobblestone plaza & avenues connecting every landmark
 *  - Central Sovereign Keep with grand marble staircase, golden dome & King Aldric Solvar
 *  - Queen Elara Solvar's Divine Healing Sanctuary (curved colonnade, flowering trees, Water fountain, healing motes)
 *    [HARD LORE RULE: strictly healing-only & civilian protection, never frontline combat]
 *  - Commander Seraphina's Royal Barracks & glowing Arcane Tactical War Table
 *    [HARD LORE RULE: supports & briefs the squad, never overrides player control]
 *  - Upgraded Royal Forge (furnace, anvil, sparks), Fantasy Market Square, Mercenary Hiring Post & Royal Council facade
 *  - Living population: 6 patrolling Royal Guards + 8 idle Citizens/Merchants
 */

export class GoldenKingdomBuilder {
  constructor(scene, materialLib, charMat, quarksVfx = null) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.quarksVfx = quarksVfx;
    this.group = new THREE.Group();
    this.group.name = 'Region_GoldenKingdom';
    this.scene.add(this.group);

    this.colliders = [];
    this.npcs = [];
    this.guards = [];
    this.citizens = [];
    this.interactables = [];
    this.waterMeshes = [];

    const { x: cx, z: cz } = WORLD_LANDMARKS.goldenKingdom;
    this.cx = cx;
    this.cz = cz;
    this.cy = getTerrainHeight(cx, cz);
    this.keepElevation = 3.6;

    // Shared instancing queues for ultra-low draw calls (60 FPS mobile friendly)
    this._merlonMatrices = [];
    this._buttressMatrices = [];
    this._bannerMatrices = [];
    this._crateMatrices = [];
    this._barrelMatrices = [];
    this._lanternPositions = [];
    this._tmpObj = new THREE.Object3D();

    this._buildPlazaAndRoads();
    this._buildOuterCurtainWallsAndGates();
    this._buildCentralSovereignKeep();
    this._buildQueenElaraSanctuary();
    this._buildSeraphinaBarracksAndWarTable();
    this._buildRoyalForge();
    this._buildMarketSquare();
    this._buildMercenaryGuildAndCouncil();
    this._buildAvenueBraziers();
    this._flushInstancedProps();
    this._buildRoyalNPCs();
    this._buildLivingPopulation();
  }

  /**
   * Analytic elevated floor height for Sovereign Keep grand marble staircase & dais
   * so meshwalk / CharacterPhysics walks cleanly UP and DOWN without clipping.
   */
  getElevatedFloorY(x, z, baseTerrainY) {
    // Dais top platform: x in [-54, -16], z in [-56, -26]
    if (x >= this.cx - 19 && x <= this.cx + 19 && z >= this.cz - 56 && z <= this.cz - 26) {
      return this.cy + this.keepElevation;
    }
    // Wide grand marble staircase: x in [-42, -28], z in [-26, -14]
    if (x >= this.cx - 7.5 && x <= this.cx + 7.5 && z > this.cz - 26 && z <= this.cz - 14) {
      const t = THREE.MathUtils.clamp((this.cz - 14 - z) / 12, 0, 1);
      return THREE.MathUtils.lerp(this.cy + 0.15, this.cy + this.keepElevation, t);
    }
    // Slight smooth cobblestone plaza deck
    if (Math.hypot(x - this.cx, z - this.cz) <= 66) {
      return Math.max(baseTerrainY, this.cy + 0.15);
    }
    return baseTerrainY;
  }

  _queueMerlon(x, y, z, ry = 0, scale = 1) {
    this._tmpObj.position.set(x, y, z);
    this._tmpObj.rotation.set(0, ry, 0);
    this._tmpObj.scale.setScalar(scale);
    this._tmpObj.updateMatrix();
    this._merlonMatrices.push(this._tmpObj.matrix.clone());
  }

  _queueButtress(x, y, z, ry = 0, sy = 1) {
    this._tmpObj.position.set(x, y, z);
    this._tmpObj.rotation.set(0, ry, 0);
    this._tmpObj.scale.set(1, sy, 1);
    this._tmpObj.updateMatrix();
    this._buttressMatrices.push(this._tmpObj.matrix.clone());
  }

  _queueBanner(x, y, z, ry = 0, scaleX = 1, scaleY = 1) {
    this._tmpObj.position.set(x, y, z);
    this._tmpObj.rotation.set(0, ry, 0);
    this._tmpObj.scale.set(scaleX, scaleY, 1);
    this._tmpObj.updateMatrix();
    this._bannerMatrices.push(this._tmpObj.matrix.clone());
  }

  _buildFlutedMarbleColumn(h = 10.5, r = 0.72) {
    const g = new THREE.Group();
    const basePts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(r * 1.55, 0),
      new THREE.Vector2(r * 1.48, 0.35), new THREE.Vector2(r * 1.15, 0.72),
      new THREE.Vector2(r * 1.0, 1.05),
    ];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(basePts, 14), this.mat.burnishedGold));

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.88, r, h - 2.1, 14),
      this.mat.ivoryMarble
    );
    shaft.position.y = 1.05 + (h - 2.1) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    this.colliders.push(shaft);

    const capPts = [
      new THREE.Vector2(r * 0.86, 0), new THREE.Vector2(r * 1.24, 0.55),
      new THREE.Vector2(r * 1.52, 1.05), new THREE.Vector2(0, 1.05),
    ];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 14), this.mat.burnishedGold);
    cap.position.y = h - 1.05;
    g.add(cap);
    return g;
  }

  _addBrazierAt(x, y, z, colorType = 'gold', _addLight = false, scale = 1.0) {
    const stand = new THREE.Mesh(
      new THREE.LatheGeometry([
        new THREE.Vector2(0, 0), new THREE.Vector2(0.8 * scale, 0),
        new THREE.Vector2(0.45 * scale, 0.5 * scale), new THREE.Vector2(0.32 * scale, 1.4 * scale),
        new THREE.Vector2(0.85 * scale, 1.9 * scale), new THREE.Vector2(0.96 * scale, 2.25 * scale),
        new THREE.Vector2(0.75 * scale, 2.25 * scale), new THREE.Vector2(0.2 * scale, 1.75 * scale),
      ], 10),
      this.mat.darkBronze
    );
    stand.position.set(x, y, z);
    this.group.add(stand);

    const coalMat = colorType === 'sapphire'
      ? this.mat.sapphireCore
      : new THREE.MeshStandardMaterial({
          color: 0xf97316, emissive: 0xf59e0b, emissiveIntensity: 1.65, toneMapped: false,
        });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26 * scale, 0), coalMat);
    core.position.set(x, y + 2.35 * scale, z);
    this.group.add(core);

    if (this.quarksVfx) {
      this.quarksVfx.addBrazierFlame(new THREE.Vector3(x, y + 2.25 * scale, z), colorType, scale);
    }
  }

  _buildPlazaAndRoads() {
    const { cx, cz, cy } = this;

    // Grounded cobblestone citadel floor deck with inlaid gold rings
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(68, 74, 0.75, 48),
      getProceduralPBRMaterial('cobblestone', 10, 10)
    );
    deck.position.set(cx, cy - 0.22, cz);
    deck.receiveShadow = true;
    this.group.add(deck);

    // Ornate concentric burnished-gold & ivory marble plaza medallions
    for (const [r, w, mat] of [
      [13.5, 0.9, this.mat.burnishedGold],
      [28, 0.75, this.mat.ivoryMarble],
      [29.1, 0.45, this.mat.burnishedGold],
      [58, 1.0, this.mat.burnishedGold],
    ]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 56).rotateX(-Math.PI / 2), mat);
      ring.position.set(cx, cy + 0.19, cz);
      ring.receiveShadow = true;
      this.group.add(ring);
    }

    // Center royal sun-compass star medallion
    const compass = new THREE.Mesh(new THREE.CircleGeometry(7.5, 24).rotateX(-Math.PI / 2), this.mat.runicFloor);
    compass.position.set(cx, cy + 0.2, cz);
    this.group.add(compass);

    // Gold-bordered paved West-East main royal avenue & North-South axis
    const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(156, 0.14, 11.5), this.mat.ivoryMarble);
    ewRoad.position.set(cx, cy + 0.11, cz);
    ewRoad.receiveShadow = true;
    this.group.add(ewRoad);
    for (const s of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(156, 0.16, 0.75), this.mat.burnishedGold);
      trim.position.set(cx, cy + 0.12, cz + s * 6.0);
      this.group.add(trim);
    }

    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.14, 118), this.mat.ivoryMarble);
    nsRoad.position.set(cx, cy + 0.11, cz + 2);
    nsRoad.receiveShadow = true;
    this.group.add(nsRoad);
    for (const s of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 118), this.mat.burnishedGold);
      trim.position.set(cx + s * 5.6, cy + 0.12, cz + 2);
      this.group.add(trim);
    }
  }

  _buildWallSegment(x, z, length, height, thickness, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, this.cy, z);
    g.rotation.y = ry;

    const base = new THREE.Mesh(new THREE.BoxGeometry(length, 2.2, thickness + 1.0), this.mat.templeStone);
    base.position.y = 1.1;
    base.receiveShadow = true;
    g.add(base);

    const body = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), this.mat.citadelMasonry);
    body.position.y = height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    this.colliders.push(body);

    const ivoryBand = new THREE.Mesh(new THREE.BoxGeometry(length + 0.3, 1.35, thickness + 0.45), this.mat.ivoryMarble);
    ivoryBand.position.y = height - 1.2;
    g.add(ivoryBand);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(length + 0.6, 0.65, thickness + 0.9), this.mat.burnishedGold);
    cornice.position.y = height + 0.2;
    g.add(cornice);

    // Queue instanced merlons & buttresses in world coordinates
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const toWorld = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];

    const merlonCount = Math.max(2, Math.floor(length / 5.2));
    for (let i = 0; i < merlonCount; i++) {
      const lx = -length * 0.5 + 2.6 + i * (length - 5.2) / Math.max(1, merlonCount - 1);
      const [wx, wz] = toWorld(lx, thickness * 0.32);
      this._queueMerlon(wx, this.cy + height + 1.65, wz, ry, 1.0);
    }

    const buttCount = Math.max(2, Math.floor(length / 16));
    for (let i = 0; i < buttCount; i++) {
      const lx = -length * 0.4 + i * (length * 0.8) / Math.max(1, buttCount - 1);
      const [wx, wz] = toWorld(lx, thickness * 0.5 + 0.7);
      this._queueButtress(wx, this.cy + height * 0.42, wz, ry, height / 14);
      if (i % 2 === 0) {
        const [bx, bz] = toWorld(lx, thickness * 0.5 + 1.15);
        this._queueBanner(bx, this.cy + height - 3.6, bz, ry, 0.85, 1.25);
      }
    }

    this.group.add(g);
  }

  _buildCornerWatchtower(x, z, r = 6.2, h = 34, withBanner = true) {
    const g = new THREE.Group();
    g.position.set(x, this.cy, z);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.16, r * 1.26, 4.2, 16), this.mat.templeStone);
    plinth.position.y = 2.1; plinth.castShadow = true; plinth.receiveShadow = true; g.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 16), this.mat.ivoryMarble);
    shaft.position.y = h * 0.5; shaft.castShadow = true; shaft.receiveShadow = true; g.add(shaft);
    this.colliders.push(shaft);

    const stoneBand = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 1.4, 16), this.mat.citadelMasonry);
    stoneBand.position.y = h * 0.55; g.add(stoneBand);

    const belfry = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.12, r * 0.96, 4.2, 16), this.mat.citadelMasonry);
    belfry.position.y = h + 1.5; belfry.castShadow = true; g.add(belfry);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.14, 0.35, 8, 24).rotateX(Math.PI / 2), this.mat.burnishedGold);
    rim.position.y = h + 3.6; g.add(rim);

    // Pointed royal sapphire-blue tiled roof with burnished gold finial spire
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.38, h * 0.52, 16), this.mat.sapphireRoof);
    roof.position.y = h + 3.5 + h * 0.26;
    roof.castShadow = true;
    g.add(roof);

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 6.2, 8), this.mat.burnishedGold);
    finial.position.y = h + 3.5 + h * 0.52 + 2.4; g.add(finial);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), this.mat.sapphireCore);
    orb.position.y = h + 3.5 + h * 0.52 + 5.6; g.add(orb);

    // Arched sapphire window slits on 4 cardinal sides
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.2, 0.35), this.mat.sapphireGlowSoft);
      win.position.set(Math.sin(a) * (r * 0.92), h * 0.72, Math.cos(a) * (r * 0.92));
      win.rotation.y = a;
      g.add(win);
    }

    if (withBanner) {
      this._queueBanner(x, this.cy + h * 0.56, z + r * 1.05, 0, 1.0, 1.6);
    }
    this.group.add(g);
  }

  _buildArchedGateway(x, z, ry = Math.PI / 2) {
    const g = new THREE.Group();
    g.position.set(x, this.cy, z);
    g.rotation.y = ry;

    // Twin gate piers flanking an unobstructed 16-unit arched portal!
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 19, 6.5), this.mat.ivoryMarble);
      pier.position.set(side * 10.6, 9.5, 0);
      pier.castShadow = true; pier.receiveShadow = true; g.add(pier);
      this.colliders.push(pier);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.1, 7.0), this.mat.burnishedGold);
      trim.position.set(side * 10.6, 18.8, 0); g.add(trim);

      const capRoof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 8.2, 4).rotateY(Math.PI / 4), this.mat.sapphireRoof);
      capRoof.position.set(side * 10.6, 23.2, 0); capRoof.castShadow = true; g.add(capRoof);
    }

    // Overhead bridge arch & golden crest
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(24, 4.8, 6.2), this.mat.citadelMasonry);
    bridge.position.set(0, 18.6, 0); bridge.castShadow = true; g.add(bridge);

    const arch = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.95, 10, 28, Math.PI), this.mat.burnishedGold);
    arch.position.set(0, 8.4, 2.7); g.add(arch);
    const archBack = arch.clone(); archBack.position.z = -2.7; g.add(archBack);

    // Royal crest diamond above arch
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), this.mat.sapphireCore);
    crest.position.set(0, 18.8, 3.35); g.add(crest);

    // Banners & gate braziers in world coordinates
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const toWorld = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
    for (const side of [-1, 1]) {
      const [bx, bz] = toWorld(side * 10.6, 3.7);
      this._queueBanner(bx, this.cy + 13.5, bz, ry, 0.95, 1.55);
      const [fx, fz] = toWorld(side * 7.8, 5.2);
      this._addBrazierAt(fx, this.cy, fz, 'gold', false, 1.0);
    }

    this.group.add(g);
  }

  _buildOuterCurtainWallsAndGates() {
    const { cx, cz } = this;
    // West wall split for wide West Arched Gateway facing Sacred Lands (-101, 0)
    this._buildWallSegment(cx - 66, cz - 38, 48, 15, 4.2, Math.PI / 2);
    this._buildWallSegment(cx - 66, cz + 38, 48, 15, 4.2, Math.PI / 2);
    this._buildArchedGateway(cx - 66, cz, Math.PI / 2);

    // East wall split for wide East Arched Gateway facing Ashen Frontier / Golden Gate (+31, 0)
    this._buildWallSegment(cx + 66, cz - 38, 48, 15, 4.2, -Math.PI / 2);
    this._buildWallSegment(cx + 66, cz + 38, 48, 15, 4.2, -Math.PI / 2);
    this._buildArchedGateway(cx + 66, cz, -Math.PI / 2);

    // North wall behind Central Sovereign Keep
    this._buildWallSegment(cx, cz - 64, 132, 16, 4.6, 0);

    // South low scenic parapet with wide overlook toward Grand Sea
    this._buildWallSegment(cx - 41, cz + 64, 50, 9.5, 3.8, Math.PI);
    this._buildWallSegment(cx + 41, cz + 64, 50, 9.5, 3.8, Math.PI);

    // 4 Monumental Corner Watchtowers with Sapphire-Blue & Gold Pointed Roofs
    this._buildCornerWatchtower(cx - 66, cz - 64, 6.4, 38);
    this._buildCornerWatchtower(cx + 66, cz - 64, 6.4, 38);
    this._buildCornerWatchtower(cx - 66, cz + 64, 5.6, 30);
    this._buildCornerWatchtower(cx + 66, cz + 64, 5.6, 30);
  }

  _buildCentralSovereignKeep() {
    const { cx, cz, cy, keepElevation } = this;
    const dais = new THREE.Group();
    dais.position.set(cx, cy, cz);

    // Multi-tiered ivory-marble elevated Throne Pavilion terrace
    const baseDais = new THREE.Mesh(new THREE.BoxGeometry(38, keepElevation, 30), this.mat.citadelMasonry);
    baseDais.position.set(0, keepElevation * 0.5, -41);
    baseDais.receiveShadow = true; baseDais.castShadow = true;
    dais.add(baseDais);

    // Dais side & south-flank wall colliders (leaves open grand staircase x in [-7.6, +7.6]!)
    const flankSpecs = [
      [-19.2, -41, 0.8, 30], [19.2, -41, 0.8, 30],
      [-13.5, -26.2, 11.4, 0.8], [13.5, -26.2, 11.4, 0.8],
    ];
    for (const [fx, fz, fw, fd] of flankSpecs) {
      const fBox = new THREE.Mesh(new THREE.BoxGeometry(fw, keepElevation, fd));
      fBox.position.set(fx, keepElevation * 0.5, fz);
      fBox.visible = false;
      dais.add(fBox);
      this.colliders.push(fBox);
    }

    const floorCap = new THREE.Mesh(new THREE.BoxGeometry(38.6, 0.35, 30.6), this.mat.ivoryMarble);
    floorCap.position.set(0, keepElevation - 0.1, -41);
    floorCap.receiveShadow = true;
    dais.add(floorCap);

    // Gold-inlaid sapphire throne medallion right under King Aldric
    const royalSeal = new THREE.Mesh(new THREE.CircleGeometry(5.6, 32).rotateX(-Math.PI / 2), this.mat.runicFloor);
    royalSeal.position.set(0, keepElevation + 0.1, -36);
    dais.add(royalSeal);

    // Wide Grand Marble Staircase facing south toward plaza (z = -14 -> -26)
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const sh = (i + 1) * (keepElevation / steps);
      const sz = -14.5 - i * (12 / steps);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(15.2, sh, 1.18),
        i % 2 === 0 ? this.mat.ivoryMarble : this.mat.templeStone
      );
      step.position.set(0, sh * 0.5, sz);
      step.receiveShadow = true; step.castShadow = true;
      dais.add(step);
    }
    // Carved stair balustrades + royal sapphire braziers at foot & head
    for (const s of [-1, 1]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(1.1, keepElevation + 1.2, 13.5), this.mat.ivoryMarble);
      bal.position.set(s * 8.1, keepElevation * 0.5, -20.5);
      bal.rotation.x = 0.28;
      bal.castShadow = true; dais.add(bal);
      this._addBrazierAt(cx + s * 8.2, cy, cz - 13.8, 'gold', true, 1.05);
      this._addBrazierAt(cx + s * 8.2, cy + keepElevation, cz - 27.5, 'sapphire', true, 0.95);
    }

    // Towering Royal Palace Keep Facade behind King Aldric (z = -52)
    const keepBody = new THREE.Mesh(new THREE.BoxGeometry(30, 26, 13), this.mat.ivoryMarble);
    keepBody.position.set(0, keepElevation + 13, -52);
    keepBody.castShadow = true; keepBody.receiveShadow = true;
    dais.add(keepBody);
    this.colliders.push(keepBody);

    // Fluted colonnade arcade framing the throne pavilion
    for (const ox of [-12, -6, 6, 12]) {
      const col = this._buildFlutedMarbleColumn(12.5, 0.85);
      col.position.set(ox, keepElevation, -44);
      dais.add(col);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(32, 1.6, 4.2), this.mat.burnishedGold);
    lintel.position.set(0, keepElevation + 12.8, -44);
    dais.add(lintel);

    // Towering Golden Ribbed Sovereign Dome visible from Sacred Lands & Ashen Frontier!
    const domeDrum = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.4, 9, 24), this.mat.citadelMasonry);
    domeDrum.position.set(0, keepElevation + 30, -52);
    domeDrum.castShadow = true; dais.add(domeDrum);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(9.2, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), this.mat.burnishedGold);
    dome.position.set(0, keepElevation + 34, -52);
    dome.castShadow = true; dais.add(dome);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.72, 14, 10), this.mat.burnishedGold);
    spire.position.set(0, keepElevation + 48, -52); dais.add(spire);
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.mat.sapphireCore);
    crownGem.position.set(0, keepElevation + 55.2, -52); dais.add(crownGem);

    // Twin flanking sapphire-roofed palace spires
    for (const s of [-1, 1]) {
      const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 36, 14), this.mat.ivoryMarble);
      tShaft.position.set(s * 16.5, keepElevation + 18, -52);
      tShaft.castShadow = true; dais.add(tShaft);
      this.colliders.push(tShaft);
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 14, 14), this.mat.sapphireRoof);
      tRoof.position.set(s * 16.5, keepElevation + 43, -52);
      tRoof.castShadow = true; dais.add(tRoof);
      this._queueBanner(cx + s * 10.5, cy + keepElevation + 21, cz - 45.2, 0, 1.15, 1.85);
    }

    // Ornate carved Sovereign Throne seat behind King Aldric
    const throneMat = carvedMaterial({ base: '#7a1f2b', accent: '#e0bd62', metalness: 0.4 });
    const throne = new THREE.Group();
    throne.position.set(0, keepElevation, -41.5);
    const part = (w, h, d, x, y, z, m = throneMat) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      throne.add(mesh);
    };
    part(3.0, 1.2, 2.0, 0, 0.6, 0);
    part(3.0, 3.6, 0.45, 0, 3.0, -0.8);
    for (const s of [-1, 1]) {
      part(0.45, 0.8, 2.0, s * 1.45, 1.6, 0);
      part(0.36, 5.4, 0.36, s * 1.6, 2.7, -0.8, this.mat.burnishedGold);
    }
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.mat.sapphireCore);
    jewel.position.set(0, 5.25, -0.75);
    throne.add(jewel);
    dais.add(throne);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 1.2), this.mat.marketClothBlue);
    cushion.position.set(0, keepElevation + 2.2, -40.8); dais.add(cushion);

    this.group.add(dais);
  }

  _buildQueenElaraSanctuary() {
    // STRICT LORE RULE: Queen Elara's Sanctuary is strictly healing-only & civilian protection!
    const { x: ex, z: ez } = WORLD_LANDMARKS.queenElara; // (-68, -12)
    const fx = ex - 8.5;
    const fz = ez - 2.0;
    const g = new THREE.Group();
    g.position.set(fx, this.cy, fz);

    // Sunlit white-marble sanctuary garden disc
    const gardenFloor = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 0.36, 32), this.mat.ivoryMarble);
    gardenFloor.position.y = 0.08;
    gardenFloor.receiveShadow = true;
    g.add(gardenFloor);

    // Curved semicircular white-marble colonnade (open east facing plaza!)
    const colR = 11.8;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * 0.58 + (i / 6) * Math.PI * 0.84;
      const col = this._buildFlutedMarbleColumn(7.8, 0.56);
      col.position.set(Math.cos(a) * colR, 0.2, Math.sin(a) * colR);
      g.add(col);
    }
    const arcBeam = new THREE.Mesh(
      new THREE.TorusGeometry(colR, 0.62, 10, 28, Math.PI * 0.92).rotateX(Math.PI / 2),
      this.mat.ivoryMarble
    );
    arcBeam.position.y = 8.1;
    arcBeam.rotation.y = -Math.PI * 0.54;
    g.add(arcBeam);
    const arcGold = new THREE.Mesh(
      new THREE.TorusGeometry(colR, 0.22, 8, 28, Math.PI * 0.92).rotateX(Math.PI / 2),
      this.mat.burnishedGold
    );
    arcGold.position.y = 8.72;
    arcGold.rotation.y = -Math.PI * 0.54;
    g.add(arcGold);

    // Octagonal Sapphire Healing Fountain using Three.js Water addon!
    const basinOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.5, 1.05, 8),
      this.mat.ivoryMarble
    );
    basinOuter.position.y = 0.58; basinOuter.castShadow = true; basinOuter.receiveShadow = true;
    g.add(basinOuter);
    this.colliders.push(basinOuter);

    let fountainWater;
    if (IS_MOBILE_GPU) {
      fountainWater = new THREE.Mesh(new THREE.CircleGeometry(3.55, 20), this.mat.celestialPool);
      fountainWater.rotation.x = -Math.PI / 2;
      fountainWater.position.y = 1.06;
      fountainWater.name = 'ElaraSanctuary_HealingFountain_Mobile';
    } else {
      fountainWater = new Water(new THREE.CircleGeometry(3.55, 24), {
        textureWidth: 128,
        textureHeight: 128,
        waterNormals: buildWaterNormalTexture(128),
        sunDirection: new THREE.Vector3(0.45, 0.55, 0.42).normalize(),
        sunColor: 0xdff2ff,
        waterColor: 0x1d4ed8,
        distortionScale: 1.4,
        fog: true,
      });
      fountainWater.rotation.x = -Math.PI / 2;
      fountainWater.position.y = 1.06;
      fountainWater.name = 'ElaraSanctuary_HealingFountain';
      const origFountainRender = fountainWater.onBeforeRender;
      const fxRef = fx, fzRef = fz;
      fountainWater.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
        const dSq = (camera.position.x - fxRef) ** 2 + (camera.position.z - fzRef) ** 2;
        if (dSq > 105 * 105) return;
        origFountainRender.call(this, renderer, scene, camera, geometry, material, group);
      };
    }
    g.add(fountainWater);
    this.waterMeshes.push(fountainWater);

    // Central carved sapphire healing spout pedestal
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 2.8, 12), this.mat.ivoryMarble);
    spout.position.y = 1.8; g.add(spout);
    const lotusCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0).scale(0.8, 1.5, 0.8), this.mat.sapphireCore);
    lotusCrystal.position.y = 3.85; g.add(lotusCrystal);

    if (this.quarksVfx) {
      this.quarksVfx.addHealingMotes(new THREE.Vector3(fx, this.cy + 1.5, fz), 3.6);
    }

    // Two graceful flowering sanctuary trees framing the colonnade
    for (const [tx, tz] of [[-7.2, -9.8], [-7.2, 9.8]]) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0.1, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 5.2, 8), this.mat.treeBark);
      trunk.position.y = 2.6; trunk.castShadow = true; tree.add(trunk);
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1).scale(1.25, 0.72, 1.15), this.mat.blossomLeaf);
      canopy.position.y = 5.4; canopy.castShadow = true; tree.add(canopy);
      const canopyTop = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1).scale(1.15, 0.7, 1.1), this.mat.blossomLeaf);
      canopyTop.position.set(0.8, 6.7, -0.5); tree.add(canopyTop);
      g.add(tree);
    }

    this.group.add(g);
  }

  _buildSeraphinaBarracksAndWarTable() {
    // STRICT LORE RULE: Seraphina supports & briefs the squad, never overrides player control!
    const { x: sx, z: sz } = WORLD_LANDMARKS.seraphina; // (-4, 14)
    const g = new THREE.Group();
    g.position.set(sx + 5, this.cy, sz + 4);

    // Garrison stone floor slab
    const floor = new THREE.Mesh(new THREE.BoxGeometry(19, 0.42, 15), this.mat.citadelMasonry);
    floor.position.y = 0.18; floor.receiveShadow = true; g.add(floor);

    // Back fortified wall + peaked sapphire-and-gold garrison roof
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18.6, 7.6, 1.8), this.mat.citadelMasonry);
    backWall.position.set(0, 3.8, 6.6); backWall.castShadow = true; g.add(backWall);
    this.colliders.push(backWall);

    for (const px of [-8, -2.5, 2.5, 8]) {
      const p = this._buildFlutedMarbleColumn(7.4, 0.44);
      p.position.set(px, 0.35, -6.2);
      g.add(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(13.8, 4.6, 4).rotateY(Math.PI / 4), this.mat.sapphireRoof);
    roof.position.set(0, 9.6, 0); roof.scale.set(1.08, 1.0, 0.92); roof.castShadow = true; g.add(roof);

    // Weapon racks (spears & royal blades) + mounted shields along back wall
    for (const rx of [-5.8, 5.8]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 0.8), this.mat.warmTimber);
      rack.position.set(rx, 1.5, 5.2); g.add(rack);
      for (const s of [-1.0, -0.35, 0.35, 1.0]) {
        const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.6, 6), this.mat.warmTimber);
        spear.position.set(rx + s, 2.0, 5.2); g.add(spear);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 6), this.charMat.vanguardSteel);
        tip.position.set(rx + s, 3.9, 5.2); g.add(tip);
      }
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 0.14, 6).rotateX(Math.PI / 2), this.mat.burnishedGold);
      shield.position.set(rx, 4.8, 5.55); g.add(shield);
    }

    // Glowing Arcane Tactical War Table displaying Gold Arena relief!
    const tableBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 2.8), this.mat.darkBronze);
    tableBase.position.set(-1.5, 0.95, -0.6); tableBase.castShadow = true; g.add(tableBase);
    const mapSlab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 2.4), this.mat.runicFloor);
    mapSlab.position.set(-1.5, 1.6, -0.6); g.add(mapSlab);
    // Miniature terrain relief blocks: Sacred West (emerald), Gold Center, Demon East (crimson)
    const west = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 1.8), new THREE.MeshStandardMaterial({ color: 0x1f6e49, roughness: 0.7 }));
    west.position.set(-2.9, 1.72, -0.6); g.add(west);
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.35, 8), this.mat.burnishedGold);
    mid.position.set(-1.5, 1.84, -0.6); g.add(mid);
    const gateBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.mat.sapphireCore);
    gateBeacon.position.set(-0.6, 2.0, -0.6); g.add(gateBeacon);
    const east = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.28, 1.7), this.mat.obsidianMagma);
    east.position.set(0.0, 1.8, -0.6); g.add(east);

    this._queueBanner(sx + 5, this.cy + 6.8, sz + 9.2, Math.PI, 0.9, 1.3);
    this.group.add(g);
  }

  _buildRoyalForge() {
    const f = WORLD_LANDMARKS.forge; // (-68, 32)
    const g = new THREE.Group();
    g.position.set(f.x, this.cy, f.z);

    // Stone smithy platform & timber-and-gold open pavilion
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.8, 0.52, 8), this.mat.templeStone);
    floor.position.y = 0.22; floor.receiveShadow = true; g.add(floor);

    for (const [px, pz] of [[-4.8, -4.2], [4.8, -4.2], [-4.8, 4.2], [4.8, 4.2]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 8), this.mat.warmTimber);
      post.position.set(px, 3.1, pz); g.add(post);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 3.4, 4).rotateY(Math.PI / 4), this.mat.marketClothCrimson);
    roof.position.set(0, 7.8, 0); g.add(roof);

    // Glowing molten stone furnace + chimney
    const furnace = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 2.8), this.mat.ashRock);
    furnace.position.set(-2.8, 1.9, -1.6); g.add(furnace);
    this.colliders.push(furnace);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.25, 6.8, 8), this.mat.ashRock);
    chimney.position.set(-2.8, 6.6, -1.6); g.add(chimney);
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.25, 0.4), this.mat.obsidianMagma);
    hearth.position.set(-2.8, 1.45, -0.1); g.add(hearth);

    if (this.quarksVfx) {
      this.quarksVfx.addForgeSparks(new THREE.Vector3(f.x - 2.8, this.cy + 2.2, f.z - 0.1));
    }

    // Iron anvil & quenching trough
    const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.9), this.mat.warmTimber);
    anvilBase.position.set(0.8, 0.72, 0.8); g.add(anvilBase);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 0.95), this.mat.darkIron);
    anvil.position.set(0.8, 1.42, 0.8); anvil.castShadow = true; g.add(anvil);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.0), this.mat.warmTimber);
    trough.position.set(3.2, 0.75, -1.2); g.add(trough);

    this._barrelMatrices.push(new THREE.Matrix4().makeTranslation(f.x + 4.4, this.cy + 0.65, f.z + 2.8));
    this.group.add(g);
    this.interactables.push({
      id: 'kingdom_forge', type: 'forge', label: 'Royal Upgrade Forge',
      pos: new THREE.Vector3(f.x, this.cy, f.z), radius: 7.5,
    });
  }

  _buildMarketSquare() {
    // Living Fantasy Market Square in south plaza with cloth canopies, crates, barrels & lanterns
    const stalls = [
      { x: -45, z: 30, ry: 0.2, mat: this.mat.marketClothBlue },
      { x: -24, z: 31, ry: -0.25, mat: this.mat.marketClothCrimson },
      { x: -46, z: 46, ry: 0.45, mat: this.mat.royalFabric },
      { x: -22, z: 46, ry: -0.4, mat: this.mat.marketClothBlue },
    ];
    for (const st of stalls) {
      const sg = new THREE.Group();
      sg.position.set(st.x, this.cy, st.z);
      sg.rotation.y = st.ry;

      const counter = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.15, 2.0), this.mat.warmTimber);
      counter.position.y = 0.62; counter.castShadow = true; counter.receiveShadow = true;
      sg.add(counter);
      this.colliders.push(counter);

      for (const px of [-2.2, 2.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 6), this.mat.warmTimber);
        post.position.set(px, 1.85, -0.8); sg.add(post);
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 3.2), st.mat);
      canopy.position.set(0, 3.5, 0.15);
      canopy.rotation.x = 0.26;
      canopy.castShadow = true;
      sg.add(canopy);
      this.group.add(sg);

      this._crateMatrices.push(new THREE.Matrix4().makeTranslation(st.x + 3.2, this.cy + 0.55, st.z + 0.6));
      this._barrelMatrices.push(new THREE.Matrix4().makeTranslation(st.x - 3.0, this.cy + 0.62, st.z + 0.4));
    }

    // Warm wrought-iron lantern posts lighting plaza corners
    this._lanternPositions.push(
      [-54, 24], [-16, 24], [-54, 52], [-16, 52], [-56, -24], [-14, -24], [12, -8], [-82, 8]
    );
  }

  _buildMercenaryGuildAndCouncil() {
    // Mercenary Hiring Post & Guild Hall (WORLD_LANDMARKS.guild: +6, -42)
    const gPos = WORLD_LANDMARKS.guild;
    const guild = new THREE.Group();
    guild.position.set(gPos.x, this.cy, gPos.z);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(12.5, 8.2, 8.5), this.mat.citadelMasonry);
    hall.position.set(0, 4.1, -3.2); hall.castShadow = true; hall.receiveShadow = true;
    guild.add(hall);
    this.colliders.push(hall);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.8, 5.2, 4).rotateY(Math.PI / 4), this.mat.sapphireRoof);
    roof.position.set(0, 10.6, -3.2); roof.castShadow = true; guild.add(roof);

    const door = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.4, 0.35), getProceduralPBRMaterial('temple_wood', 1, 2));
    door.position.set(0, 2.2, 1.15); guild.add(door);
    const doorGold = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.2, 8, 20, Math.PI), this.mat.burnishedGold);
    doorGold.position.set(0, 4.0, 1.25); guild.add(doorGold);

    // Outdoor Mercenary Hiring Post / Bounty Noticeboard
    const post = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.25), this.mat.warmTimber);
    post.position.set(-4.6, 2.0, 3.2); guild.add(post);
    const signTrim = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.25, 0.38), this.mat.burnishedGold);
    signTrim.position.set(-4.6, 3.25, 3.2); guild.add(signTrim);

    this._queueBanner(gPos.x + 4.4, this.cy + 5.8, gPos.z + 1.35, 0, 0.85, 1.25);
    this.group.add(guild);

    this.interactables.push({
      id: 'mercenary_guild', type: 'guild', label: 'Mercenary Hiring Post & Council',
      pos: new THREE.Vector3(gPos.x, this.cy, gPos.z + 2.8), radius: 8.8,
    });

    // Royal Council Steps / Hall Facade (secondary political system landmark on NW terrace)
    const cg = new THREE.Group();
    cg.position.set(-78, this.cy, -46);
    const cSteps = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 8), this.mat.ivoryMarble);
    cSteps.position.set(0, 0.7, 0); cSteps.receiveShadow = true; cg.add(cSteps);
    const cFacade = new THREE.Mesh(new THREE.BoxGeometry(15, 10.5, 5), this.mat.ivoryMarble);
    cFacade.position.set(0, 6.2, -5.5); cFacade.castShadow = true; cg.add(cFacade);
    this.colliders.push(cFacade);
    for (const ox of [-5.5, -1.8, 1.8, 5.5]) {
      const col = this._buildFlutedMarbleColumn(9.2, 0.54);
      col.position.set(ox, 1.4, -2.2); cg.add(col);
    }
    const pediment = new THREE.Mesh(new THREE.ConeGeometry(10.5, 3.6, 3).scale(1.05, 1, 0.55), this.mat.burnishedGold);
    pediment.position.set(0, 12.6, -4.0); cg.add(pediment);
    this.group.add(cg);
  }

  _buildAvenueBraziers() {
    for (const [bx, bz] of [[-58, -9], [-58, 9], [-12, -9], [-12, 9]]) {
      this._addBrazierAt(bx, this.cy, bz, 'gold', true, 1.0);
    }
  }

  _flushInstancedProps() {
    const addInst = (geo, mat, matrices, castShadow = false) => {
      if (!matrices.length) return;
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
      matrices.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = castShadow;
      inst.receiveShadow = true;
      this.group.add(inst);
    };

    addInst(new THREE.BoxGeometry(2.3, 2.2, 1.6), this.mat.ivoryMarble, this._merlonMatrices, false);
    addInst(new THREE.BoxGeometry(1.4, 12.0, 1.8), this.mat.templeStone, this._buttressMatrices, false);

    // CSM wind-sway royal heraldic banners pinned from top edge
    const bannerGeo = new THREE.PlaneGeometry(2.8, 6.2, 1, 8);
    addInst(bannerGeo, this.mat.royalBanner, this._bannerMatrices, false);

    addInst(new THREE.BoxGeometry(1.1, 1.1, 1.1), this.mat.warmTimber, this._crateMatrices, false);
    addInst(new THREE.CylinderGeometry(0.46, 0.42, 1.24, 10), this.mat.warmTimber, this._barrelMatrices, false);

    // Warm wrought-iron lantern posts
    if (this._lanternPositions.length) {
      const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 4.4, 6);
      poleGeo.translate(0, 2.2, 0);
      const bulbGeo = new THREE.OctahedronGeometry(0.32, 0);
      const poles = new THREE.InstancedMesh(poleGeo, this.mat.darkIron, this._lanternPositions.length);
      const bulbs = new THREE.InstancedMesh(
        bulbGeo,
        new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xf59e0b, emissiveIntensity: 1.5, toneMapped: false }),
        this._lanternPositions.length
      );
      this._lanternPositions.forEach(([lx, lz], i) => {
        this._tmpObj.position.set(lx, this.cy, lz);
        this._tmpObj.rotation.set(0, 0, 0);
        this._tmpObj.scale.setScalar(1);
        this._tmpObj.updateMatrix();
        poles.setMatrixAt(i, this._tmpObj.matrix);
        this._tmpObj.position.set(lx, this.cy + 4.55, lz);
        this._tmpObj.updateMatrix();
        bulbs.setMatrixAt(i, this._tmpObj.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      this.group.add(poles, bulbs);
    }
  }

  _buildRoyalNPC(spec) {
    const root = new THREE.Group();
    const y = spec.yOverride !== undefined ? spec.yOverride : this.cy + 0.18;
    root.position.set(spec.x, y, spec.z);
    root.rotation.y = spec.yaw;
    const hips = new THREE.Group();
    hips.position.y = 1.05;
    root.add(hips);
    const plate = spec.id === 'seraphina' ? this.charMat.vanguardSteel : this.mat.ivoryEnamel;

    if (spec.id === 'elara') {
      hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 1.15, 16), this.mat.marketClothBlue).translateY(-0.48));
      hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.56, 12), this.mat.ivoryEnamel).translateY(0.28));
      hips.add(buildArcaneStaff(this.mat).translateX(0.42).translateY(-0.45));
    } else {
      for (const s of [-1, 1]) {
        hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.98, 10), plate).translateX(s * 0.13).translateY(-0.48));
      }
      hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.54, 12), plate).translateY(0.32));
      const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.15), spec.id === 'aldric' ? this.mat.marketClothCrimson : this.mat.royalFabric);
      cape.position.set(0, 0.0, -0.24); cape.rotation.x = 0.12; hips.add(cape);
      hips.add(buildRoyalDivineSword(this.mat, this.charMat).translateX(0.4).translateY(0.12).rotateX(Math.PI * 0.9));
    }
    hips.add(new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 10), this.charMat.skin).translateY(0.78));
    const face = buildNpcFace(spec.id);
    face.group.position.y = 0.78;
    hips.add(face.group);
    if (spec.id !== 'seraphina') {
      hips.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.14, 8, 1, true), this.mat.burnishedGold).translateY(0.92));
    }

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.7, 28).rotateX(-Math.PI / 2),
      spec.id === 'elara' ? this.charMat.emeraldGlow : this.mat.goldTrim
    );
    halo.position.y = 0.2;
    root.add(halo);
    root.add(createContactShadowBlob(0.75, 0.45));
    this.group.add(root);
    this.npcs.push({ ...spec, root, hips, halo, face, talk: 0 });
    this.interactables.push({
      id: `npc_${spec.id}`, type: 'npc', npcId: spec.id,
      label: spec.promptLabel, pos: new THREE.Vector3(spec.x, y, spec.z), radius: 8.0,
    });
  }

  _buildRoyalNPCs() {
    this._buildRoyalNPC({
      id: 'aldric', name: 'King Aldric Solvar', ...WORLD_LANDMARKS.kingAldric,
      yOverride: this.cy + this.keepElevation + 0.12, yaw: 0.0,
      promptLabel: 'Speak with King Aldric Solvar',
    });
    this._buildRoyalNPC({
      id: 'elara', name: 'Queen Elara Solvar', ...WORLD_LANDMARKS.queenElara,
      yaw: 0.95, promptLabel: 'Queen Elara · Sanctuary Heal',
    });
    this._buildRoyalNPC({
      id: 'seraphina', name: 'Seraphina', ...WORLD_LANDMARKS.seraphina,
      yaw: -0.95, promptLabel: 'Commander Seraphina · Briefing',
    });
  }

  _buildLivingPopulation() {
    // 6 Patrolling Royal Guards (lightweight rigs with spears, sapphire cloaks & gold helms)
    const guardRoutes = [
      { a: [-92, -6], b: [-92, 6], speed: 2.2 }, // West Gate
      { a: [22, -6], b: [22, 6], speed: 2.2 },   // East Gate
      { a: [-47, -13], b: [-23, -13], speed: 2.0 }, // Foot of Sovereign Keep stairs
      { a: [-16, 12], b: [-16, 26], speed: 2.1 }, // Seraphina Barracks patrol
      { a: [-56, -2], b: [-14, -2], speed: 2.4 }, // Central Royal Avenue
      { a: [-42, 36], b: [-28, 36], speed: 1.9 }, // Market Square watch
    ];
    for (let i = 0; i < guardRoutes.length; i++) {
      const r = guardRoutes[i];
      const g = new THREE.Group();
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.85, 6), this.charMat.vanguardSteel);
      legL.position.set(-0.11, 0.44, 0); g.add(legL);
      const legR = legL.clone(); legR.position.x = 0.11; g.add(legR);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.65, 8), this.mat.ivoryMarble);
      torso.position.y = 1.15; torso.castShadow = true; g.add(torso);
      const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.85, 0.08), this.mat.marketClothBlue);
      cloak.position.set(0, 1.05, -0.2); g.add(cloak);
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), this.mat.burnishedGold);
      helm.position.y = 1.64; g.add(helm);
      const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.7, 5), this.mat.warmTimber);
      spear.position.set(0.32, 1.35, 0.05); g.add(spear);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 5), this.charMat.vanguardSteel);
      tip.position.set(0.32, 2.78, 0.05); g.add(tip);

      g.position.set(r.a[0], this.cy + 0.16, r.a[1]);
      this.group.add(g);
      this.guards.push({ mesh: g, legL, legR, ...r, t: (i * 0.27) % 1, dir: 1 });
    }

    // 8 Idle Citizens & Merchants populating Market, Sanctuary, Forge & Guild
    const citizenSpots = [
      [-43, 27, 0x244885], [-26, 28, 0x7b2d32], [-44, 43, 0x3b6e52], [-25, 43, 0x6b4c30],
      [-62, -6, 0x244885], [-64, 34, 0x5c3c28], [2, -37, 0x3b4d7a], [-50, -3, 0x695a46],
    ];
    citizenSpots.forEach(([x, z, col], i) => {
      const c = new THREE.Group();
      const robe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.36, 1.38, 8),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 })
      );
      robe.position.y = 0.72; robe.castShadow = true; c.add(robe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 8), this.charMat.skin);
      head.position.y = 1.56; c.add(head);
      c.position.set(x, this.cy + 0.16, z);
      c.rotation.y = i * 1.1;
      this.group.add(c);
      this.citizens.push({ mesh: c, baseYaw: i * 1.1, phase: i * 0.9 });
    });
  }

  updateWater(dt) {
    for (const w of this.waterMeshes) {
      if (w?.material?.uniforms?.time) {
        w.material.uniforms.time.value += dt * 0.55;
      }
    }
  }

  /** NPC heads turn to follow the player when close. */
  trackPlayer(pos) {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.face) continue;
      const dx = pos.x - n.root.position.x;
      const dz = pos.z - n.root.position.z;
      let yaw = 0;
      if (dx * dx + dz * dz < 196) {
        yaw = Math.atan2(dx, dz) - n.root.rotation.y;
        yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        yaw = Math.max(-0.7, Math.min(0.7, yaw));
      }
      n.face.group.rotation.y += (yaw - n.face.group.rotation.y) * 0.12;
    }
  }

  npcTalk(id, seconds = 3.5) {
    const npc = this.npcs.find((n) => n.id === id);
    if (npc) npc.talk = seconds;
  }

  // Queen's Sanctuary Heal: light pillar + expanding rings. Built once, then reused.
  playHealFx(playerPosition) {
    if (!this._healFx) {
      const mat = (color) => new THREE.MeshBasicMaterial({
        color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      const pillarGeo = new THREE.CylinderGeometry(1.3, 1.3, 5, 24, 1, true).translate(0, 2.5, 0);
      const ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
      const queen = this.npcs.find((n) => n.id === 'elara');
      if (!queen) return;
      this._healFx = [queen.root.position, new THREE.Vector3()].map((anchor) => {
        const group = new THREE.Group();
        const pillar = new THREE.Mesh(pillarGeo, mat(0xfde68a));
        const rings = [mat(0x34d399), mat(0xfbbf24), mat(0x34d399)].map((m) => new THREE.Mesh(ringGeo, m));
        group.add(pillar, ...rings);
        group.visible = false;
        this.group.add(group);
        return { group, pillar, rings, anchor };
      });
    }
    this._healFx[1].anchor.copy(playerPosition);
    for (const fx of this._healFx) fx.group.position.copy(fx.anchor);
    this._healTime = 2.4;
    this.npcTalk('elara');
  }

  _updateHealFx(dt) {
    if (!this._healFx || !(this._healTime > 0)) return;
    this._healTime -= dt;
    const k = 1 - Math.max(0, this._healTime) / 2.4;
    for (const { group, pillar, rings } of this._healFx) {
      group.visible = this._healTime > 0;
      pillar.material.opacity = 0.32 * Math.sin(Math.PI * k);
      rings.forEach((ring, i) => {
        const p = (k * 2 + i / 3) % 1;
        ring.scale.setScalar(0.6 + p * 3.2);
        ring.position.y = 0.25 + p * 1.6;
        ring.material.opacity = (1 - p) * (1 - k * k);
      });
    }
  }

  update(dt, elapsedSec) {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      n.hips.position.y = 1.05 + Math.sin(elapsedSec * 1.8 + i) * 0.025;
      n.halo.rotation.z += dt * 0.45;
      if (n.face) {
        n.talk = Math.max(0, n.talk - dt);
        animateNpcFace(n.face, elapsedSec, i, n.talk > 0);
      }
    }
    this._updateHealFx(dt);

    // Patrol Royal Guards cleanly along citadel routes
    for (const gd of this.guards) {
      const dist = Math.max(1, Math.hypot(gd.b[0] - gd.a[0], gd.b[1] - gd.a[1]));
      gd.t += (gd.speed / dist) * dt * gd.dir;
      if (gd.t >= 1) { gd.t = 1; gd.dir = -1; }
      if (gd.t <= 0) { gd.t = 0; gd.dir = 1; }
      const nx = THREE.MathUtils.lerp(gd.a[0], gd.b[0], gd.t);
      const nz = THREE.MathUtils.lerp(gd.a[1], gd.b[1], gd.t);
      gd.mesh.position.set(nx, this.cy + 0.16, nz);
      const vx = (gd.b[0] - gd.a[0]) * gd.dir;
      const vz = (gd.b[1] - gd.a[1]) * gd.dir;
      gd.mesh.rotation.y = Math.atan2(vx, vz);
      const swing = Math.sin(elapsedSec * 5.2 + gd.speed) * 0.28;
      gd.legL.rotation.x = swing;
      gd.legR.rotation.x = -swing;
    }

    // Subtle gentle breathing / head-turn idle on Citizens & Merchants
    for (const cz of this.citizens) {
      cz.mesh.rotation.y = cz.baseYaw + Math.sin(elapsedSec * 0.7 + cz.phase) * 0.22;
      cz.mesh.scale.y = 1 + Math.sin(elapsedSec * 2.0 + cz.phase) * 0.015;
    }
  }
}
