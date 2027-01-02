import { carvedMaterial } from '../graphics/CarvedTextures.js';
import {
  createSunburstPlazaMaterial,
  createPalaceDomeMaterial,
  createSapphireSlateRoofMaterial,
  createPalaceBannerMaterial,
  createCyanFountainShader,
  createAquaBasinMaterial,
  createCliffWaterfallShader,
} from '../graphics/GoldenPalaceAssets.js';
import { buildNpcFace, animateNpcFace } from '../characters/NpcFace.js';
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';
import { buildWaterNormalTexture } from '../graphics/PBRMaterialLibrary.js';
import { IS_MOBILE_GPU } from '../graphics/EnginePipeline.js';
import { buildRoyalDivineSword, buildArcaneStaff } from '../characters/WeaponForge.js';
import { getProceduralPBRMaterial, createContactShadowBlob } from '../engine/ProceduralPBRFactory.js';

/**
 * SUMMONER — Module 01: CENTER — Golden Kingdom Royal Palace & Citadel
 * Redesigned to match the Sunburst Marble Plaza & Imperial Gothic Palace reference:
 *  - 1024px veined ivory-marble & burnished-gold sunburst radial plaza
 *  - Hero central 3-tier Celestial Fountain (4 golden rearing crest statues + cyan-white geyser)
 *    + 4 symmetrical satellite turquoise-and-cyan plaza fountains
 *  - 2-tier curved Roman-Gothic colonnade arcade with royal sapphire sunburst banners
 *  - Twin grand elevated aqueduct arcades + golden-domed bell towers + misty cliff waterfalls
 *  - Gothic-Imperial Royal Palace facade with ribbed golden dome, deep sapphire-slate roofs,
 *    golden rosette gable portal, corner spire turrets, and King Aldric's Sovereign Throne
 *  - Preserves Queen Elara's Sanctuary, Seraphina's Barracks, Royal Forge, Market, Guild, & NPCs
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

    // Shared animation uniform & palace-specific PBR materials/shaders
    this._palaceTimeUniform = { value: 0 };
    this.palaceAssets = {
      sunburstPlaza: createSunburstPlazaMaterial(),
      goldDome: createPalaceDomeMaterial(),
      sapphireRoof: createSapphireSlateRoofMaterial(),
      banner: createPalaceBannerMaterial(),
      fountainPlume: createCyanFountainShader(this._palaceTimeUniform, true),
      fountainCurtain: createCyanFountainShader(this._palaceTimeUniform, false),
      aquaBasin: createAquaBasinMaterial(this._palaceTimeUniform),
      cliffWaterfall: createCliffWaterfallShader(this._palaceTimeUniform),
    };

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
    this._buildPalaceColonnadeAndAqueducts();
    this._buildGrandPlazaFountains();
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
    // Royal Council steps (-78, -46, +1.4m), Forge (-68, 32, +0.52m), Barracks (1, 18, +0.42m), Elara (-76.5, -14, +0.26m)
    if (Math.hypot(x + 78, z + 46) <= 10.5) return Math.max(baseTerrainY, this.cy + 1.40);
    if (Math.hypot(x + 68, z - 32) <= 9.0) return Math.max(baseTerrainY, this.cy + 0.52);
    if (Math.hypot(x - 1, z - 18) <= 9.5) return Math.max(baseTerrainY, this.cy + 0.42);
    if (Math.hypot(x + 76.5, z + 14) <= 9.5) return Math.max(baseTerrainY, this.cy + 0.26);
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

    // Grounded base deck cylinder under the sunburst plaza
    const baseDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(68, 74, 0.72, 48),
      this.mat.ivoryMarble
    );
    baseDeck.position.set(cx, cy - 0.22, cz);
    baseDeck.receiveShadow = true;
    this.group.add(baseDeck);

    // Hero 1024px veined ivory-marble & burnished-gold sunburst radial plaza floor
    const sunburstDisc = new THREE.Mesh(
      new THREE.CircleGeometry(64, 64).rotateX(-Math.PI / 2),
      this.palaceAssets.sunburstPlaza
    );
    sunburstDisc.position.set(cx, cy + 0.16, cz);
    sunburstDisc.receiveShadow = true;
    this.group.add(sunburstDisc);

    // Raised burnished-gold concentric framing rings matching the reference courtyard
    for (const [r, w, h] of [
      [8.0, 0.48, 0.12],
      [18.5, 0.42, 0.08],
      [39.5, 0.52, 0.1],
      [53.5, 0.72, 0.14],
    ]) {
      const curb = new THREE.Mesh(
        new THREE.CylinderGeometry(r + w, r + w, h, 56, 1, true),
        this.mat.burnishedGold
      );
      curb.position.set(cx, cy + 0.16 + h * 0.5, cz);
      this.group.add(curb);
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 56).rotateX(-Math.PI / 2), this.mat.burnishedGold);
      ring.position.set(cx, cy + 0.16 + h, cz);
      ring.receiveShadow = true;
      this.group.add(ring);
    }

    // Outer West & East gate approach runners (stop outside the sunburst plaza court so it stays clean)
    for (const s of [-1, 1]) {
      const road = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 11.2), this.mat.ivoryMarble);
      road.position.set(cx + s * 66, cy + 0.11, cz);
      road.receiveShadow = true;
      this.group.add(road);
      for (const zs of [-1, 1]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(24, 0.17, 0.65), this.mat.burnishedGold);
        trim.position.set(cx + s * 66, cy + 0.12, cz + zs * 5.8);
        this.group.add(trim);
      }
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
    this.colliders.push(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 16), this.mat.ivoryMarble);
    shaft.position.y = h * 0.5; shaft.castShadow = true; shaft.receiveShadow = true; g.add(shaft);
    this.colliders.push(shaft);

    const stoneBand = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 1.4, 16), this.mat.citadelMasonry);
    stoneBand.position.y = h * 0.55; g.add(stoneBand);

    const belfry = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.12, r * 0.96, 4.2, 16), this.mat.citadelMasonry);
    belfry.position.y = h + 1.5; belfry.castShadow = true; g.add(belfry);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.14, 0.35, 8, 24).rotateX(Math.PI / 2), this.mat.burnishedGold);
    rim.position.y = h + 3.6; g.add(rim);

    // Ribbed burnished-gold dome on tall north bell towers; sapphire slate spire on south towers
    if (h >= 34) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.92, 5.4, 16), this.mat.ivoryMarble);
      drum.position.y = h + 6.1; drum.castShadow = true; g.add(drum);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.94, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        this.palaceAssets.goldDome
      );
      dome.position.y = h + 8.6; dome.castShadow = true; g.add(dome);
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.36, 5.6, 8), this.mat.burnishedGold);
      finial.position.y = h + 8.6 + r * 0.94 + 2.2; g.add(finial);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), this.mat.sapphireCore);
      orb.position.y = h + 8.6 + r * 0.94 + 5.2; g.add(orb);
    } else {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.38, h * 0.52, 16), this.palaceAssets.sapphireRoof);
      roof.position.y = h + 3.5 + h * 0.26;
      roof.castShadow = true;
      g.add(roof);
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 6.2, 8), this.mat.burnishedGold);
      finial.position.y = h + 3.5 + h * 0.52 + 2.4; g.add(finial);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), this.mat.sapphireCore);
      orb.position.y = h + 3.5 + h * 0.52 + 5.6; g.add(orb);
    }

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

  /**
   * 2-tier curved Roman-Gothic colonnade arcade wrapping the Sunburst Plaza,
   * twin elevated aqueduct arcades flanking the Royal Palace, golden-domed bell towers,
   * and misty distant waterfalls pouring through the north aqueduct arches.
   */
  _buildPalaceColonnadeAndAqueducts() {
    const { cx, cz, cy } = this;
    const arcadeGroup = new THREE.Group();
    arcadeGroup.name = 'PalaceColonnadeAndAqueducts';
    arcadeGroup.position.set(cx, cy, cz);

    const bayCount = 32;
    const R = 54.0;
    const pierGeo = new THREE.BoxGeometry(1.5, 8.2, 2.2);
    const upperPierGeo = new THREE.BoxGeometry(1.15, 6.4, 1.8);
    const archGeo = new THREE.TorusGeometry(3.4, 0.42, 8, 16, Math.PI);
    const upperArchGeo = new THREE.TorusGeometry(2.15, 0.3, 6, 12, Math.PI);
    const capGeo = new THREE.BoxGeometry(9.6, 0.9, 2.9);
    const railGeo = new THREE.BoxGeometry(9.4, 1.25, 0.85);
    const bannerGeo = new THREE.PlaneGeometry(2.1, 4.8);

    // Keep wide unobstructed openings for: West Gate, East Gate, Palace Stairs, South Overlook
    for (let i = 0; i < bayCount; i++) {
      const a = (i / bayCount) * Math.PI * 2;
      const deg = ((a * 180) / Math.PI + 360) % 360;
      // Three.js (cos(a), sin(a)): 0°=+X(East), 90°=+Z(South), 180°=-X(West), 270°=-Z(North/Palace)
      if (deg < 16 || deg > 344) continue; // East Gate avenue
      if (deg > 164 && deg < 196) continue; // West Gate avenue
      if (deg > 236 && deg < 304) continue; // North Royal Palace & Stairs
      if (deg > 68 && deg < 112) continue; // South Market / Sea Overlook

      const bay = new THREE.Group();
      bay.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
      bay.rotation.y = -a + Math.PI * 0.5;

      // Ground-floor ivory piers & arched vault
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(pierGeo, this.mat.ivoryMarble);
        p.position.set(s * 3.8, 4.1, 0);
        p.castShadow = true; p.receiveShadow = true;
        bay.add(p);
        this.colliders.push(p);

        const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 2.6), this.mat.templeStone);
        base.position.set(s * 3.8, 0.45, 0);
        bay.add(base);
      }
      const lowerArch = new THREE.Mesh(archGeo, this.mat.ivoryMarble);
      lowerArch.position.set(0, 4.9, 0);
      bay.add(lowerArch);
      const lowerTrim = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 6, 16, Math.PI), this.mat.burnishedGold);
      lowerTrim.position.set(0, 4.9, 1.0);
      bay.add(lowerTrim);

      // Mid cornice slab + balustrade rail
      const midSlab = new THREE.Mesh(capGeo, this.mat.ivoryMarble);
      midSlab.position.set(0, 8.65, 0);
      midSlab.castShadow = true; midSlab.receiveShadow = true;
      bay.add(midSlab);
      const midGold = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.3, 3.1), this.mat.burnishedGold);
      midGold.position.set(0, 9.15, 0);
      bay.add(midGold);

      const rail = new THREE.Mesh(railGeo, this.mat.ivoryMarble);
      rail.position.set(0, 9.9, 0.95);
      bay.add(rail);

      // Upper loggia twin-arch gallery
      for (const ux of [-4.1, 0, 4.1]) {
        const up = new THREE.Mesh(upperPierGeo, this.mat.ivoryMarble);
        up.position.set(ux, 12.4, 0);
        up.castShadow = true;
        bay.add(up);
      }
      for (const ax of [-2.05, 2.05]) {
        const ua = new THREE.Mesh(upperArchGeo, this.mat.ivoryMarble);
        ua.position.set(ax, 13.4, 0);
        bay.add(ua);
      }

      // Top gilded cornice & parapet
      const topCap = new THREE.Mesh(capGeo, this.mat.ivoryMarble);
      topCap.position.set(0, 15.9, 0);
      topCap.castShadow = true;
      bay.add(topCap);
      const topGold = new THREE.Mesh(new THREE.BoxGeometry(9.9, 0.38, 3.2), this.mat.burnishedGold);
      topGold.position.set(0, 16.4, 0);
      bay.add(topGold);

      // Alternating royal sapphire-and-gold sunburst banners on inward piers
      if (i % 2 === 0) {
        const ban = new THREE.Mesh(bannerGeo, this.palaceAssets.banner);
        ban.position.set(0, 11.4, 1.48);
        bay.add(ban);
      }

      arcadeGroup.add(bay);
    }

    // Twin Monumental Elevated Aqueduct Arcades flanking the Royal Palace facade
    for (const side of [-1, 1]) {
      const aq = new THREE.Group();
      aq.position.set(side * 42, 0, -52);
      const aqSpans = 4;
      const spanW = 11.0;
      for (let k = 0; k <= aqSpans; k++) {
        const px = (k - aqSpans * 0.5) * spanW;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 26, 3.4), this.mat.ivoryMarble);
        pier.position.set(px, 13, 0);
        pier.castShadow = true; pier.receiveShadow = true;
        aq.add(pier);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 4.0), this.mat.burnishedGold);
        cap.position.set(px, 25.8, 0);
        aq.add(cap);
        if (k < aqSpans) {
          const ax = px + spanW * 0.5;
          const arch = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.72, 8, 18, Math.PI), this.mat.ivoryMarble);
          arch.position.set(ax, 19.6, 0);
          aq.add(arch);
          const goldRim = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.18, 6, 18, Math.PI), this.mat.burnishedGold);
          goldRim.position.set(ax, 19.6, 1.65);
          aq.add(goldRim);
        }
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(aqSpans * spanW + 4, 2.2, 4.2), this.mat.ivoryMarble);
      deck.position.set(0, 26.8, 0);
      deck.castShadow = true;
      aq.add(deck);
      const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(aqSpans * spanW + 4.4, 0.48, 4.5), this.mat.burnishedGold);
      deckTrim.position.set(0, 28.1, 0);
      aq.add(deckTrim);

      // Golden-domed bell tower anchoring outer wing of each aqueduct
      const tower = new THREE.Group();
      tower.position.set(side * (aqSpans * spanW * 0.5 + 1.5), 0, 0);
      const tBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 18, 7.2), this.mat.citadelMasonry);
      tBase.position.y = 9; tower.add(tBase);
      const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 18, 14), this.mat.ivoryMarble);
      tShaft.position.y = 26; tShaft.castShadow = true; tower.add(tShaft);
      const tBand = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.25, 6, 18).rotateX(Math.PI / 2), this.mat.burnishedGold);
      tBand.position.y = 35; tower.add(tBand);
      const tDome = new THREE.Mesh(
        new THREE.SphereGeometry(3.45, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        this.palaceAssets.goldDome
      );
      tDome.position.y = 35.2; tDome.castShadow = true; tower.add(tDome);
      const tFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 4.4, 8), this.mat.burnishedGold);
      tFinial.position.y = 40.4; tower.add(tFinial);
      aq.add(tower);

      arcadeGroup.add(aq);
    }

    // Distant North Cliff Backdrop & Misty Cascading Waterfalls behind the aqueduct arches
    const cliffSpecs = [
      { x: -58, z: -78, w: 38, h: 48, d: 18, wfX: -48, wfW: 16 },
      { x: -28, z: -84, w: 30, h: 44, d: 16, wfX: -28, wfW: 12 },
      { x: 58, z: -78, w: 38, h: 48, d: 18, wfX: 48, wfW: 16 },
      { x: 28, z: -84, w: 30, h: 44, d: 16, wfX: 28, wfW: 12 },
    ];
    for (const cf of cliffSpecs) {
      const cliff = new THREE.Mesh(
        new THREE.CylinderGeometry(cf.w * 0.44, cf.w * 0.56, cf.h, 8).scale(1.0, 1.0, cf.d / cf.w),
        this.mat.templeStone
      );
      cliff.position.set(cf.x, cf.h * 0.42, cf.z);
      arcadeGroup.add(cliff);

      const wf = new THREE.Mesh(
        new THREE.PlaneGeometry(cf.wfW, cf.h * 0.85),
        this.palaceAssets.cliffWaterfall
      );
      wf.position.set(cf.wfX, cf.h * 0.4, cf.z + cf.d * 0.46);
      wf.renderOrder = 2;
      arcadeGroup.add(wf);
    }

    this.group.add(arcadeGroup);
  }

  /**
   * Builds a sculpted gilded heraldic rearing steed crest ornament (low-poly faceted elegance)
   * framing the central grand fountain pool rim.
   */
  _buildGoldenSteedStatue() {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 1.6), this.mat.ivoryMarble);
    plinth.position.y = 0.375;
    g.add(plinth);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.25, 8).rotateX(Math.PI * 0.28), this.mat.burnishedGold);
    body.position.set(0, 1.35, 0.05);
    g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.78, 8).rotateX(-0.35), this.mat.burnishedGold);
    neck.position.set(0, 2.0, 0.42);
    g.add(neck);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 6).rotateX(Math.PI * 0.58), this.mat.burnishedGold);
    head.position.set(0, 2.28, 0.68);
    g.add(head);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.55), this.mat.goldTrim);
      wing.position.set(s * 0.3, 1.85, -0.05);
      wing.rotation.z = s * -0.45;
      wing.rotation.x = -0.3;
      g.add(wing);
    }
    return g;
  }

  /**
   * Builds the Hero Central 3-Tier Celestial Fountain + 4 Symmetrical Satellite Fountains
   * with shimmering turquoise basins, animated cyan-white geyser plumes & falling curtains.
   */
  _buildGrandPlazaFountains() {
    const { cx, cz, cy } = this;

    const addFountain = (fx, fz, radius, height, isHero = false) => {
      const fg = new THREE.Group();
      fg.position.set(fx, cy + 0.16, fz);

      // Outer carved marble basin rim (collidable so player walks gracefully around)
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.45, radius + 0.72, 0.92, 32),
        this.mat.ivoryMarble
      );
      rim.position.y = 0.46;
      rim.castShadow = true; rim.receiveShadow = true;
      fg.add(rim);
      this.colliders.push(rim);

      const goldLip = new THREE.Mesh(
        new THREE.TorusGeometry(radius + 0.25, 0.2, 8, 36).rotateX(Math.PI / 2),
        this.mat.burnishedGold
      );
      goldLip.position.y = 0.92;
      fg.add(goldLip);

      // Shimmering animated turquoise pool surface
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 36).rotateX(-Math.PI / 2),
        this.palaceAssets.aquaBasin
      );
      pool.position.y = 0.89;
      pool.renderOrder = 1;
      fg.add(pool);

      // Multi-tiered scalloped pedestal bowls
      const tiers = isHero
        ? [[1.15, 3.85, 2.2], [0.78, 2.45, 4.15], [0.46, 1.2, 5.95]]
        : [[0.56, 1.85, 1.9], [0.34, 0.98, 3.35]];
      const pedH = isHero ? 6.2 : 3.55;
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(isHero ? 0.55 : 0.35, isHero ? 1.55 : 0.92, pedH, 16),
        this.mat.ivoryMarble
      );
      ped.position.y = pedH * 0.5 + 0.6;
      ped.castShadow = true;
      fg.add(ped);

      for (const [innerR, outerR, ty] of tiers) {
        const bowl = new THREE.Mesh(
          new THREE.LatheGeometry([
            new THREE.Vector2(innerR * 0.7, 0),
            new THREE.Vector2(outerR * 0.82, 0.16),
            new THREE.Vector2(outerR, 0.45),
            new THREE.Vector2(outerR * 0.96, 0.56),
          ], 24),
          this.mat.ivoryMarble
        );
        bowl.position.y = ty;
        bowl.castShadow = true;
        fg.add(bowl);

        const trim = new THREE.Mesh(
          new THREE.TorusGeometry(outerR, 0.1, 6, 28).rotateX(Math.PI / 2),
          this.mat.burnishedGold
        );
        trim.position.y = ty + 0.52;
        fg.add(trim);

        // Cascading animated water curtain pouring off each bowl rim
        const dropH = Math.max(1.2, ty - 0.82);
        const curtain = new THREE.Mesh(
          new THREE.CylinderGeometry(outerR * 0.98, outerR * 1.18, dropH, 24, 1, true),
          this.palaceAssets.fountainCurtain
        );
        curtain.position.y = ty - dropH * 0.5 + 0.42;
        curtain.renderOrder = 3;
        fg.add(curtain);
      }

      // Soaring luminous cyan-white vertical geyser plume
      const plumeBaseY = isHero ? 6.4 : 3.7;
      const plume = new THREE.Mesh(
        new THREE.CylinderGeometry(isHero ? 0.25 : 0.14, isHero ? 1.55 : 0.88, height, 18, 1, true),
        this.palaceAssets.fountainPlume
      );
      plume.position.y = plumeBaseY + height * 0.5;
      plume.renderOrder = 4;
      fg.add(plume);

      const core = new THREE.Mesh(
        new THREE.ConeGeometry(isHero ? 0.72 : 0.42, height * 0.94, 14, 1, true),
        this.palaceAssets.fountainPlume
      );
      core.position.y = plumeBaseY + height * 0.47;
      core.renderOrder = 5;
      fg.add(core);

      // 4 gilded heraldic rearing steed crest ornaments around the hero fountain
      if (isHero) {
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
          const steed = this._buildGoldenSteedStatue();
          steed.position.set(Math.cos(ang) * (radius - 1.55), 0.78, Math.sin(ang) * (radius - 1.55));
          steed.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
          fg.add(steed);
        }
      }

      this.group.add(fg);
    };

    // Hero Grand Central Celestial Fountain
    addFountain(cx, cz, 7.2, 13.5, true);

    // 4 Symmetrical Satellite Courtyard Fountains (clear of stairs, sanctuary, barracks & market)
    const satellites = [
      [cx - 23, cz - 14], // NW
      [cx + 23, cz - 14], // NE
      [cx - 23, cz + 14], // SW
      [cx + 20, cz + 14], // SE (leaves wide gap before Seraphina's Barracks)
    ];
    for (const [sx, sz] of satellites) {
      addFountain(sx, sz, 3.1, 7.8, false);
    }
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

    // Wide Grand Marble Staircase facing south toward the central fountain plaza (z = -14 -> -26)
    const steps = 12;
    for (let i = 0; i < steps; i++) {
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
      const railCap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.26, 13.8), this.mat.burnishedGold);
      railCap.position.set(s * 8.1, keepElevation * 0.5 + 2.42, -20.5);
      railCap.rotation.x = 0.28;
      dais.add(railCap);
      this._addBrazierAt(cx + s * 8.2, cy, cz - 13.8, 'gold', true, 1.05);
      this._addBrazierAt(cx + s * 8.2, cy + keepElevation, cz - 27.5, 'sapphire', true, 0.95);
    }

    // ─── HERO GOTHIC-IMPERIAL ROYAL PALACE FACADE ─────────────────────────────
    // Central main nave body
    const keepBody = new THREE.Mesh(new THREE.BoxGeometry(30, 25, 14), this.mat.ivoryMarble);
    keepBody.position.set(0, keepElevation + 12.5, -52);
    keepBody.castShadow = true; keepBody.receiveShadow = true;
    dais.add(keepBody);
    this.colliders.push(keepBody);

    // Lower ornate horizontal gold string-courses & recessed sapphire lancet windows
    for (const wy of [12.5, 22.5]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(31.2, 0.65, 14.8), this.mat.burnishedGold);
      band.position.set(0, keepElevation + wy, -52);
      dais.add(band);
    }
    for (const wx of [-10.5, -6.5, 6.5, 10.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.4, 0.5), this.mat.sapphireGlowSoft);
      win.position.set(wx, keepElevation + 17.5, -44.85);
      dais.add(win);
      const winArch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.16, 6, 12, Math.PI), this.mat.burnishedGold);
      winArch.position.set(wx, keepElevation + 20.6, -44.8);
      dais.add(winArch);
    }

    // Side pitched royal sapphire-slate wings extending behind main facade
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(16, 19, 12), this.mat.ivoryMarble);
      wing.position.set(s * 22, keepElevation + 9.5, -53);
      wing.castShadow = true; wing.receiveShadow = true;
      dais.add(wing);
      this.colliders.push(wing);
      const wingRoof = new THREE.Mesh(
        new THREE.ConeGeometry(11.4, 8.2, 4).rotateY(Math.PI / 4).scale(1.18, 1.0, 0.92),
        this.palaceAssets.sapphireRoof
      );
      wingRoof.position.set(s * 22, keepElevation + 23.0, -53);
      wingRoof.castShadow = true;
      dais.add(wingRoof);
      const wingRidge = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.45, 0.45), this.mat.burnishedGold);
      wingRidge.position.set(s * 22, keepElevation + 26.8, -53);
      dais.add(wingRidge);
    }

    // Pointed Gothic Entrance Gable Portal with golden tracery & rosette window
    const gable = new THREE.Mesh(new THREE.BoxGeometry(13.2, 18.5, 4.8), this.mat.ivoryMarble);
    gable.position.set(0, keepElevation + 9.25, -45.2);
    gable.castShadow = true;
    dais.add(gable);
    const gableRoof = new THREE.Mesh(
      new THREE.ConeGeometry(9.6, 10.2, 3).scale(0.95, 1.0, 0.48),
      this.palaceAssets.sapphireRoof
    );
    gableRoof.position.set(0, keepElevation + 23.2, -44.8);
    gableRoof.rotation.y = Math.PI * 0.5;
    gableRoof.castShadow = true;
    dais.add(gableRoof);
    const gableTrim = new THREE.Mesh(
      new THREE.ConeGeometry(9.8, 10.4, 3).scale(0.96, 1.0, 0.52),
      this.mat.burnishedGold
    );
    gableTrim.position.set(0, keepElevation + 23.0, -44.2);
    gableTrim.rotation.y = Math.PI * 0.5;
    gableTrim.scale.set(0.92, 0.96, 0.14);
    dais.add(gableTrim);

    // Grand recessed golden portal arch behind the Sovereign Throne
    for (const [r, tube, zOff] of [[4.2, 0.58, -42.7], [3.15, 0.3, -42.85]]) {
      const pArch = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 24, Math.PI), this.mat.burnishedGold);
      pArch.position.set(0, keepElevation + 6.8, zOff);
      dais.add(pArch);
    }
    const rosette = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.28, 8, 24), this.mat.burnishedGold);
    rosette.position.set(0, keepElevation + 15.8, -42.65);
    dais.add(rosette);
    const rosetteGlass = new THREE.Mesh(new THREE.CircleGeometry(2.15, 24), this.mat.sapphireGlowSoft);
    rosetteGlass.position.set(0, keepElevation + 15.8, -42.72);
    dais.add(rosetteGlass);

    // Fluted colonnade arcade framing the throne pavilion
    for (const ox of [-12, -6, 6, 12]) {
      const col = this._buildFlutedMarbleColumn(12.5, 0.85);
      col.position.set(ox, keepElevation, -44);
      dais.add(col);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(32, 1.6, 4.2), this.mat.burnishedGold);
    lintel.position.set(0, keepElevation + 12.8, -44);
    dais.add(lintel);

    // Monumental Central Tall Windowed Drum & Ribbed Burnished-Gold Imperial Dome!
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(11.0, 11.8, 3.8, 24), this.mat.ivoryMarble);
    domeBase.position.set(0, keepElevation + 26.8, -52);
    dais.add(domeBase);
    const domeDrum = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.2, 10.5, 24), this.mat.ivoryMarble);
    domeDrum.position.set(0, keepElevation + 33.4, -52);
    domeDrum.castShadow = true; dais.add(domeDrum);
    for (let i = 0; i < 8; i++) {
      const wa = (i / 8) * Math.PI * 2;
      const dw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.2, 0.5), this.mat.sapphireGlowSoft);
      dw.position.set(Math.sin(wa) * 9.85, keepElevation + 33.4, -52 + Math.cos(wa) * 9.85);
      dw.rotation.y = wa;
      dais.add(dw);
    }
    const drumGold = new THREE.Mesh(new THREE.TorusGeometry(10.0, 0.42, 8, 32).rotateX(Math.PI / 2), this.mat.burnishedGold);
    drumGold.position.set(0, keepElevation + 38.6, -52);
    dais.add(drumGold);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(10.1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.52),
      this.palaceAssets.goldDome
    );
    dome.position.set(0, keepElevation + 38.6, -52);
    dome.castShadow = true; dais.add(dome);

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.15, 4.4, 12), this.mat.ivoryMarble);
    lantern.position.set(0, keepElevation + 49.4, -52); dais.add(lantern);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.2, 12), this.palaceAssets.goldDome);
    lanternCap.position.set(0, keepElevation + 53.6, -52); dais.add(lanternCap);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.48, 8.8, 8), this.mat.burnishedGold);
    spire.position.set(0, keepElevation + 59.0, -52); dais.add(spire);
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), this.mat.sapphireCore);
    crownGem.position.set(0, keepElevation + 63.8, -52); dais.add(crownGem);

    // 4 sharp gold-tipped Gothic turret spires clustering around the central golden dome
    for (const [tx, tz] of [[-11.5, -47], [11.5, -47], [-11.5, -57], [11.5, -57]]) {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.25, 28, 12), this.mat.ivoryMarble);
      tur.position.set(tx, keepElevation + 19, tz);
      tur.castShadow = true; dais.add(tur);
      const tBand = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.2, 6, 14).rotateX(Math.PI / 2), this.mat.burnishedGold);
      tBand.position.set(tx, keepElevation + 33, tz); dais.add(tBand);
      const tSpire = new THREE.Mesh(new THREE.ConeGeometry(2.35, 11.5, 12), this.palaceAssets.goldDome);
      tSpire.position.set(tx, keepElevation + 38.8, tz); tSpire.castShadow = true; dais.add(tSpire);
    }

    // Twin flanking ivory towers with deep sapphire-slate roofs & gold spire tips
    for (const s of [-1, 1]) {
      const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 36, 14), this.mat.ivoryMarble);
      tShaft.position.set(s * 16.8, keepElevation + 18, -52);
      tShaft.castShadow = true; dais.add(tShaft);
      this.colliders.push(tShaft);
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 14.5, 14), this.palaceAssets.sapphireRoof);
      tRoof.position.set(s * 16.8, keepElevation + 43.2, -52);
      tRoof.castShadow = true; dais.add(tRoof);
      const tTip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 4.2, 8), this.mat.burnishedGold);
      tTip.position.set(s * 16.8, keepElevation + 52.0, -52); dais.add(tTip);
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
      return mesh;
    };
    this.colliders.push(part(3.0, 1.2, 2.0, 0, 0.6, 0));
    this.colliders.push(part(3.0, 3.6, 0.45, 0, 3.0, -0.8));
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
      { x: -55, z: 32, ry: 0.95, mat: this.mat.marketClothBlue },
      { x: -15, z: 32, ry: -0.95, mat: this.mat.marketClothCrimson },
      { x: -54, z: 44, ry: 1.1, mat: this.mat.royalFabric },
      { x: -16, z: 44, ry: -1.1, mat: this.mat.marketClothBlue },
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
    this._palaceTimeUniform.value += dt;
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
    this._palaceTimeUniform.value = elapsedSec;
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
