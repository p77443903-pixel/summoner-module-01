import { carvedMaterial } from '../graphics/CarvedTextures.js';
import {
  createObsidianBasaltMaterial,
  createCrimsonLeafCardMaterial,
  createDemonBannerMaterial,
  createDemonVortexPortalShader,
  createEclipseHaloShader,
  createLavaWaterfallShader,
  createPurpleMistShader,
} from '../graphics/DemonRealmAssets.js';
import * as THREE from 'three';
import { createRisingBubbles } from '../graphics/AmbientFX.js';
import { getTerrainHeight, WORLD_LANDMARKS } from './WorldTerrain.js';
import { getProceduralPBRMaterial } from '../engine/ProceduralPBRFactory.js';

/**
 * SUMMONER — Module 01: Ashen Frontier & Redesigned 4-Zone Demon Territory
 * Built to match the dark-fantasy open-world reference (wrhf62.jpg & a7drsx.jpg):
 *  - Player Entry: Horned skull-arch Demon Portal with swirling crimson-magenta vortex & heavy chains
 *  - A. Corrupted Wilds: Gnarled crimson-magenta foliage trees, violet spore vents, ruins & purple mist
 *  - B. Infernal Wastes: Braided molten magma rivers, volcanic basalt canyon ridges, circling dragon silhouettes
 *  - C. Fortress Approach: Carved dark-basalt battlements, crimson banners, violet watchtower crystals & lava waterfalls
 *  - D. Demon King's Fortress: Colossal obsidian cathedral spires, twin 34m horned Colossus guardians,
 *       anchor chains, and giant glowing crimson Eclipse Summoning Ring towering behind the citadel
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
    this.dragons = [];

    // Shared original Demon Realm PBR materials & lightweight GPU shaders
    this.demonAssets = {
      basalt: createObsidianBasaltMaterial(2, 2, false),
      veinedBasalt: createObsidianBasaltMaterial(2, 2, true),
      crimsonLeaves: createCrimsonLeafCardMaterial(),
      banner: createDemonBannerMaterial(),
      vortexPortal: createDemonVortexPortalShader(this.timeUniform),
      eclipseHalo: createEclipseHaloShader(this.timeUniform),
      lavaWaterfall: createLavaWaterfallShader(this.timeUniform),
      purpleMist: createPurpleMistShader(this.timeUniform),
    };
    this._crimsonGlow = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d, emissive: 0xff2e1f, emissiveIntensity: 1.9, roughness: 0.3, toneMapped: false,
    });
    this._violetGlow = new THREE.MeshStandardMaterial({
      color: 0x3b0764, emissive: 0xa855f7, emissiveIntensity: 1.85, roughness: 0.32, toneMapped: false,
    });

    this._buildColossalFrontierWall();
    this._buildBastionAndWatchtower();
    this._buildBattlefieldAndOutpost();
    this._buildHiddenFlankCanyon();
    this._buildObsidianBridgeAndSeal();
    this._buildDemonWildsAndWastes();
    this._buildCirclingDragons();
    this._buildDemonFortressExterior();
  }

  _buildColossalFrontierWall() {
    const { x: gx, z: gz } = WORLD_LANDMARKS.goldenGate;
    const gy = getTerrainHeight(gx, gz);

    // North wall (z: -248..-16)
    const northW = new THREE.Mesh(new THREE.BoxGeometry(8.5, 60, 232), this.mat.citadelMasonry);
    northW.position.set(gx, gy + 26, -132);
    northW.castShadow = true; northW.receiveShadow = true;
    this.group.add(northW);
    this.colliders.push(northW);
    const northTrim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 232), this.mat.burnishedGold);
    northTrim.position.set(gx, gy + 56, -132);
    this.group.add(northTrim);

    // Split South wall around Hidden Canyon Flank opening z in [114, 138] (B04)
    for (const [cz, len] of [[66, 96], [176, 76]]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(8.5, 60, len), this.mat.citadelMasonry);
      w.position.set(gx, gy + 26, cz);
      w.castShadow = true; w.receiveShadow = true;
      this.group.add(w);
      this.colliders.push(w);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, len), this.mat.burnishedGold);
      trim.position.set(gx, gy + 56, cz);
      this.group.add(trim);
    }
    const flankLintel = new THREE.Mesh(new THREE.BoxGeometry(8.5, 36, 24), this.mat.citadelMasonry);
    flankLintel.position.set(gx, gy + 38, 126);
    this.group.add(flankLintel);
    const flankTrim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 24), this.mat.burnishedGold);
    flankTrim.position.set(gx, gy + 56, 126);
    this.group.add(flankTrim);

    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(19, 2.6, 12, 32, Math.PI).rotateY(Math.PI / 2),
      this.mat.burnishedGold
    );
    arch.position.set(gx, gy + 16, gz);
    this.group.add(arch);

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

    this.watchtowerBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), this._crimsonGlow);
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

    [[224, -18], [224, 11], [224, 24]].forEach(([sx, sz], idx) => {
      const sy = getTerrainHeight(sx, sz);
      const stone = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.8, 0).scale(0.75, 2.2, 0.75),
        this._crimsonGlow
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
      carvedMaterial({ base: '#3d282e', accent: '#7d6e68', metalness: 0.35, roughness: 0.75 })
    );
    box.position.set(x, y + 0.7, z); this.group.add(box);
    const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.mat.goldTrim);
    glow.position.set(x, y + 2.1, z); this.group.add(glow);
    this.caches.push({ id, mesh: box, glow, pos: new THREE.Vector3(x, y, z), goldReward, label });
    this.interactables.push({ id: `chest_${id}`, type: 'chest', label: `Claim ${label}`, pos: new THREE.Vector3(x, y, z), radius: 6.5, ref: { id, goldReward, label } });
  }

  _buildHiddenFlankCanyon() {
    for (let x = 165; x <= 258; x += 18) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(6.8, 1.2, 8, 18, Math.PI).rotateY(Math.PI / 2),
        this.demonAssets.basalt
      );
      arch.position.set(x, getTerrainHeight(x, WORLD_LANDMARKS.flankLaneZ) + 2, WORLD_LANDMARKS.flankLaneZ);
      this.group.add(arch);
    }
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(44, 1.4, 10), this.demonAssets.basalt);
    bridgeDeck.position.set(248, 5.2, WORLD_LANDMARKS.flankLaneZ);
    this.group.add(bridgeDeck);
    for (const s of [-1, 1]) {
      const fCurb = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 1.0), this.demonAssets.veinedBasalt);
      fCurb.position.set(248, 6.2, WORLD_LANDMARKS.flankLaneZ + s * 5.0);
      this.group.add(fCurb);
      this.colliders.push(fCurb);
    }
  }

  /**
   * Builds a sagging heavy dark-iron anchor chain connecting two 3D points.
   */
  _addSaggingChain(p0, p1, sag = 3.5, radius = 0.28) {
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const geo = new THREE.TubeGeometry(curve, 14, radius, 5, false);
    const mesh = new THREE.Mesh(geo, this.mat.darkIron);
    this.group.add(mesh);
    return mesh;
  }

  /**
   * Player Entry Gate: Carved horned skull-arch Demon Portal + swirling crimson-magenta vortex
   * + chained obsidian bridge crossing into the Corrupted Wilds.
   */
  _buildObsidianBridgeAndSeal() {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(46, 1.8, 14), this.demonAssets.basalt);
    deck.position.set(WORLD_LANDMARKS.chasmCenterX, 5.2, 0);
    deck.receiveShadow = true;
    this.group.add(deck);

    // Smooth beveled approach ramps matching analytic getBridgeFloorY (X: 218.5..224.5 and 271.5..277.5)
    const westRamp = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.2, 14), this.demonAssets.basalt);
    westRamp.position.set(221.8, 4.95, 0);
    westRamp.rotation.z = 0.22;
    westRamp.receiveShadow = true;
    this.group.add(westRamp);

    const eastRamp = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.2, 14), this.demonAssets.basalt);
    eastRamp.position.set(274.5, 5.71, 0);
    eastRamp.rotation.z = 0.07;
    eastRamp.receiveShadow = true;
    this.group.add(eastRamp);

    // Bridge side parapets & spiked fire braziers (solid colliders prevent slipping into chasm!)
    for (const s of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(46, 3.2, 1.3), this.demonAssets.veinedBasalt);
      curb.position.set(WORLD_LANDMARKS.chasmCenterX, 7.2, s * 6.9);
      this.group.add(curb);
      this.colliders.push(curb);
      for (const bx of [234, 248, 262]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 3.6, 6), this.demonAssets.basalt);
        post.position.set(bx, 7.6, s * 6.8);
        this.group.add(post);
        const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), this._crimsonGlow);
        ember.position.set(bx, 9.8, s * 6.8);
        this.group.add(ember);
      }
    }

    // Carved horned Demon Entry Gate framing the swirling dimensional vortex
    const gx = 234;
    const gate = new THREE.Group();
    gate.position.set(gx, 5.8, 0);
    for (const s of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(3.4, 15.5, 3.2), this.demonAssets.basalt);
      pil.position.set(0, 7.75, s * 8.4);
      pil.castShadow = true;
      gate.add(pil);
      this.colliders.push(pil);

      // Sweeping jagged demon horns crowning each gate pier
      const h1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 7.8, 6), this.demonAssets.basalt);
      h1.position.set(0, 17.5, s * 9.8);
      h1.rotation.x = s * 0.48;
      gate.add(h1);
      const h2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 5.2, 5), this.demonAssets.veinedBasalt);
      h2.position.set(-1.1, 19.6, s * 12.1);
      h2.rotation.x = s * 0.2;
      gate.add(h2);

      // Sagging anchor chains stretching down to terrain bollards
      this._addSaggingChain(
        new THREE.Vector3(gx, 14.5, s * 8.4),
        new THREE.Vector3(gx + 16, 7.8, s * 18.5),
        2.6, 0.24
      );
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.3, 4.4, 6), this.demonAssets.basalt);
      bollard.position.set(gx + 16, 6.2, s * 18.5);
      this.group.add(bollard);
    }

    const topArch = new THREE.Mesh(
      new THREE.TorusGeometry(8.5, 1.65, 8, 22, Math.PI).rotateY(Math.PI / 2),
      this.demonAssets.veinedBasalt
    );
    topArch.position.set(0, 11.2, 0);
    gate.add(topArch);

    // Carved demon skull keystone crest atop arch
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(2.0, 0).scale(0.8, 1.15, 1.1), this.demonAssets.basalt);
    crest.position.set(-0.6, 19.6, 0);
    gate.add(crest);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), this._crimsonGlow);
      eye.position.set(-1.8, 19.6, s * 0.65);
      gate.add(eye);
    }
    this.group.add(gate);

    // Swirling crimson-magenta dimensional vortex portal (hides when bridge unlocks!)
    this.bridgeSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(16.2, 16.2),
      this.demonAssets.vortexPortal
    );
    this.bridgeSeal.rotation.y = Math.PI / 2;
    this.bridgeSeal.position.set(gx, 13.0, 0);
    this.bridgeSeal.renderOrder = 3;
    this.group.add(this.bridgeSeal);
  }

  /**
   * Builds a gnarled Corrupted Tree with dark twisted bark & alpha-cutout crimson-magenta leaf cards.
   */
  _addCorruptedTree(x, y, z, scale = 1.0, seed = 0) {
    const t = new THREE.Group();
    t.position.set(x, y - 0.25, z);
    t.rotation.y = seed * 1.37;
    t.scale.setScalar(scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.92, 6.8, 6),
      this.demonAssets.basalt
    );
    trunk.position.set(0, 3.2, 0);
    trunk.rotation.z = (seed % 2 === 0 ? 1 : -1) * 0.14;
    trunk.castShadow = true;
    t.add(trunk);
    this.colliders.push(trunk);

    // Spreading gnarled boughs
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + seed * 0.4;
      const limb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.34, 4.4, 5),
        this.demonAssets.basalt
      );
      limb.position.set(Math.cos(ang) * 1.2, 6.2, Math.sin(ang) * 1.2);
      limb.rotation.z = -Math.cos(ang) * 0.72;
      limb.rotation.x = Math.sin(ang) * 0.72;
      t.add(limb);
    }

    // Layered alpha-cutout crimson-magenta leaf cluster cards
    const cardGeo = new THREE.PlaneGeometry(5.6, 5.2);
    const crownOffsets = [
      [0, 8.2, 0, 0],
      [2.2, 7.1, 1.2, 0.8],
      [-2.0, 7.4, -1.3, 1.9],
      [0.4, 9.2, -0.6, 2.7],
    ];
    for (const [cx, cy, cz, ry] of crownOffsets) {
      const c1 = new THREE.Mesh(cardGeo, this.demonAssets.crimsonLeaves);
      c1.position.set(cx, cy, cz);
      c1.rotation.set(-0.35, ry, 0.15);
      t.add(c1);
      const c2 = new THREE.Mesh(cardGeo, this.demonAssets.crimsonLeaves);
      c2.position.set(cx, cy, cz);
      c2.rotation.set(0.32, ry + Math.PI * 0.5, -0.18);
      t.add(c2);
    }
    this.group.add(t);
  }

  _buildDemonWildsAndWastes() {
    // Zone A: Corrupted Wilds — gnarled crimson-magenta trees framing roads (replaces stick cylinders!)
    const treeSpots = [
      [262, -26, 1.15], [272, 22, 1.25], [280, -48, 1.0], [288, -16, 1.3],
      [268, -62, 1.1], [295, 38, 1.2], [274, 48, 1.05], [286, 62, 1.15],
      [266, 12, 0.95], [298, -36, 1.25], [282, 18, 0.9], [292, -64, 1.2],
    ];
    treeSpots.forEach(([x, z, s], i) => {
      this._addCorruptedTree(x, getTerrainHeight(x, z), z, s, i);
    });

    // Dramatic volcanic obsidian cliff spires forming canyon walls North & South of the territory
    const ridgeSpecs = [
      [278, -94, 18, 52], [308, -98, 22, 66], [336, -92, 24, 72],
      [276, 94, 18, 48], [306, 98, 22, 60], [336, 92, 24, 68],
      [294, -76, 11, 28], [318, 72, 12, 32],
    ];
    for (const [rx, rz, rad, h] of ridgeSpecs) {
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 7),
        this.demonAssets.basalt
      );
      spire.position.set(rx, getTerrainHeight(rx, rz) + h * 0.42, rz);
      spire.rotation.y = rx * 0.13;
      this.group.add(spire);
      this.colliders.push(spire);
    }

    // Ruined Gothic stone arches framing the Corrupted Wilds approach
    for (const [ax, az, ry] of [[274, -10, 0.18], [290, 8, -0.22], [308, -14, 0.08]]) {
      const ryH = getTerrainHeight(ax, az);
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(6.8, 0.95, 7, 16, Math.PI).rotateY(Math.PI * 0.5 + ry),
        this.demonAssets.basalt
      );
      arch.position.set(ax, ryH + 3.2, az);
      this.group.add(arch);
    }

    // Low drifting violet-magenta valley miasma mist sheets across Corrupted Wilds
    for (const [mx, mz, s] of [[274, -22, 42], [286, 20, 44], [298, -8, 38], [268, 40, 36]]) {
      const mist = new THREE.Mesh(
        new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2),
        this.demonAssets.purpleMist
      );
      mist.position.set(mx, getTerrainHeight(mx, mz) + 1.8, mz);
      mist.renderOrder = 2;
      this.group.add(mist);
    }

    // Violet glowing toxic spore vents + rising bubbles (preserved gameplay hazards!)
    for (const [vx, vz] of [[276, -18], [292, 16], [304, -26]]) {
      const vy = getTerrainHeight(vx, vz);
      const vent = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.8, 12).rotateX(-Math.PI / 2),
        this._violetGlow
      );
      vent.position.set(vx, vy + 0.35, vz);
      this.group.add(vent);
      this.sporeVents.push({ pos: new THREE.Vector3(vx, vy, vz), radius: 3.4 });
    }
    this.group.add(createRisingBubbles(this.sporeVents.map((v) => v.pos), this.timeUniform));

    // Zone B: Infernal Wastes — wide braided molten lava plains & fissure rivers
    const magmaSpecs = [
      [312, 28, 42, 7.5, 0.25],
      [320, -26, 38, 6.8, -0.38],
      [304, -18, 22, 6.0, 0.35],
      [324, 18, 20, 5.5, -0.32],
      [294, -46, 32, 6.0, 0.18],
    ];
    for (const [fx, fz, w, h, ry] of magmaSpecs) {
      const fy = getTerrainHeight(fx, fz);
      const fissure = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), this.mat.magmaFlow);
      fissure.position.set(fx, fy + 0.45, fz);
      fissure.rotation.y = ry;
      this.group.add(fissure);
      this.lavaZones.push({
        id: `infernal_fissure_${fx}_${fz}`,
        x: fx, y: fy + 0.45, z: fz,
        halfW: w * 0.5, halfD: h * 0.5,
        rotY: ry, maxAboveY: 2.2,
      });
    }

    // Crimson approach braziers & banners leading directly to the Demon King's Gate
    for (const bx of [292, 310, 328]) {
      for (const s of [-1, 1]) {
        const bz = s * 10.5;
        const by = getTerrainHeight(bx, bz);
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 3.8, 6), this.demonAssets.basalt);
        stand.position.set(bx, by + 1.9, bz);
        this.group.add(stand);
        const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), this._crimsonGlow);
        flame.position.set(bx, by + 4.3, bz);
        this.group.add(flame);
      }
    }

    this._addSupplyCache('infernal_ember', 312, 42, 250, 'Infernal Ember Cache');
  }

  /**
   * 3 circling dark-winged dragon silhouettes gliding high around the Fortress & Eclipse Ring.
   */
  _buildCirclingDragons() {
    const bodyGeo = new THREE.ConeGeometry(1.1, 7.2, 6).rotateX(Math.PI * 0.5);
    const wingGeo = new THREE.BoxGeometry(10.5, 0.25, 3.8);
    for (let i = 0; i < 3; i++) {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, this.demonAssets.basalt);
      dg.add(body);
      const wingL = new THREE.Mesh(wingGeo, this.demonAssets.basalt);
      wingL.position.set(-5.2, 0.4, -0.4);
      dg.add(wingL);
      const wingR = new THREE.Mesh(wingGeo, this.demonAssets.basalt);
      wingR.position.set(5.2, 0.4, -0.4);
      dg.add(wingR);
      const emberEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this._crimsonGlow);
      emberEye.position.set(0, 0.3, 2.8);
      dg.add(emberEye);

      this.group.add(dg);
      this.dragons.push({
        group: dg, wingL, wingR,
        radius: 42 + i * 16,
        height: 48 + i * 12,
        speed: 0.26 + i * 0.08,
        phase: i * 2.1,
      });
    }
  }

  /**
   * Monumental 34m Horned Demon Colossus Guardian Statue flanking the Fortress ramparts.
   */
  _buildColossusGuardian(side) {
    const g = new THREE.Group();
    // Pedestal base
    const ped = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 14), this.demonAssets.basalt);
    ped.position.y = 7; g.add(ped);
    this.colliders.push(ped);
    // Legs & torso armor
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(3.8, 12, 4.4), this.demonAssets.basalt);
      leg.position.set(0, 19, s * 3.0); g.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 4.2, 13, 8), this.demonAssets.veinedBasalt);
    torso.position.y = 30.5; torso.castShadow = true; g.add(torso);
    for (const s of [-1, 1]) {
      const pld = new THREE.Mesh(new THREE.ConeGeometry(4.4, 5.2, 5), this.demonAssets.basalt);
      pld.position.set(0, 36.2, s * 6.8);
      pld.rotation.x = s * 0.6; g.add(pld);
    }
    // Horned head + glowing crimson eye slits
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.8, 4.6), this.demonAssets.basalt);
    head.position.y = 40.2; g.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 1.15), this._crimsonGlow);
      eye.position.set(-2.35, 40.6, s * 1.1); g.add(eye);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(1.15, 8.8, 6), this.demonAssets.basalt);
      horn.position.set(-0.5, 45.2, s * 3.2);
      horn.rotation.x = s * 0.42; g.add(horn);
    }
    // Massive dark iron greatblade planted downward
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.2, 24, 3.2), this.mat.darkIron);
    blade.position.set(-4.2, 24, side * 7.8);
    g.add(blade);
    return g;
  }

  /**
   * Zone C & D: Monumental Demon King's Fortress Exterior, Colossus Guardians,
   * Molten Lava Waterfalls, Jagged Obsidian Spires & Giant Crimson Eclipse Ring!
   */
  _buildDemonFortressExterior() {
    const fx = WORLD_LANDMARKS.demonFortressGate.x, fz = 0, fy = WORLD_LANDMARKS.fortressFloorY;
    const fort = new THREE.Group();
    fort.position.set(fx, fy, fz);

    // Carved dark volcanic basalt wings (walkable portal z: -11..+11 preserved!)
    const northWing = new THREE.Mesh(new THREE.BoxGeometry(16, 42, 35), this.demonAssets.basalt);
    northWing.position.set(2, 20, -28.5); northWing.castShadow = true;
    fort.add(northWing); this.colliders.push(northWing);

    const southWing = new THREE.Mesh(new THREE.BoxGeometry(16, 42, 35), this.demonAssets.basalt);
    southWing.position.set(2, 20, 28.5); southWing.castShadow = true;
    fort.add(southWing); this.colliders.push(southWing);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(16, 20, 22), this.demonAssets.veinedBasalt);
    lintel.position.set(2, 31, 0);
    fort.add(lintel); this.colliders.push(lintel);

    // Fortified crenellated battlements & crimson tattered banners along front facade
    for (let bz = -42; bz <= 42; bz += 8.4) {
      const merl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 4.2), this.demonAssets.basalt);
      merl.position.set(-5.2, 43.2, bz);
      fort.add(merl);
      if (Math.abs(bz) > 12 && Math.abs(bz) < 40) {
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12.5), this.demonAssets.banner);
        ban.position.set(-6.35, 31, bz);
        ban.rotation.y = -Math.PI * 0.5;
        fort.add(ban);
      }
    }

    // Spiked obsidian main portal arch + towering horned tusks
    const gateArch = new THREE.Mesh(
      new THREE.TorusGeometry(13, 2.4, 10, 24, Math.PI).rotateY(Math.PI / 2),
      this.demonAssets.veinedBasalt
    );
    gateArch.position.set(-6, 10, 0); fort.add(gateArch);
    for (const sz of [-11, 11]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(2.4, 22, 6), this.demonAssets.basalt);
      horn.position.set(-6, 27, sz); horn.rotation.x = sz > 0 ? 0.48 : -0.48;
      fort.add(horn);
    }

    // Crimson runic Fortress Gate Seal (blocks entry until outside Demon Army is defeated!)
    this.fortressGateSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 26),
      new THREE.MeshBasicMaterial({
        color: 0xdc2626, transparent: true, opacity: 0.3,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.fortressGateSeal.position.set(-6.2, 12.5, 0);
    this.fortressGateSeal.rotation.y = Math.PI / 2;
    this.fortressGateSeal.renderOrder = 3;
    fort.add(this.fortressGateSeal);

    // Cascading molten lava waterfalls pouring off the Fortress ramparts into the Infernal Wastes!
    for (const wz of [-24, 24, -40, 40]) {
      const lwf = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 36),
        this.demonAssets.lavaWaterfall
      );
      lwf.position.set(-6.4, 18, wz);
      lwf.rotation.y = -Math.PI * 0.5;
      lwf.renderOrder = 2;
      fort.add(lwf);
    }

    // Twin Monumental Horned Demon Colossus Guardian Statues flanking the Fortress!
    for (const s of [-1, 1]) {
      const colossus = this._buildColossusGuardian(s);
      colossus.position.set(14, 18, s * 44);
      fort.add(colossus);

      // Heavy anchor chain draping from each Colossus plinth to the rampart corner
      this._addSaggingChain(
        new THREE.Vector3(fx + 14, fy + 44, s * 44),
        new THREE.Vector3(fx - 4, fy + 32, s * 22),
        5.5, 0.42
      );
    }

    // Jagged Obsidian Cathedral Spire Skyline soaring to 112m (exact wrhf62.jpg silhouette!)
    const spireSpecs = [
      [14, -32, 8.2, 68, this._violetGlow],
      [14, 32, 8.2, 68, this._violetGlow],
      [62, 0, 10.5, 96, this._crimsonGlow], // N02: behind doorway so Zone 1->2/3 is clear
      [28, -18, 7.0, 78, this._crimsonGlow],
      [28, 18, 7.0, 78, this._crimsonGlow],
      [34, -48, 9.2, 82, this._crimsonGlow],
      [34, 48, 9.2, 82, this._crimsonGlow],
      [40, -10, 6.2, 106, this._crimsonGlow],
      [40, 10, 6.2, 106, this._crimsonGlow],
    ];
    for (const [sx, sz, rad, h, beaconMat] of spireSpecs) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), this.demonAssets.basalt);
      spire.position.set(sx, h * 0.5, sz);
      fort.add(spire);
      if (sx <= 40 && Math.abs(sz) >= 18) this.colliders.push(spire);
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), beaconMat);
      beacon.position.set(sx, h + 3.0, sz);
      fort.add(beacon);
    }

    // Colossal glowing Crimson Eclipse Summoning Ring towering behind the central spires!
    this.eclipseHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(118, 118),
      this.demonAssets.eclipseHalo
    );
    this.eclipseHalo.position.set(52, 84, 0);
    this.eclipseHalo.rotation.y = -Math.PI * 0.5;
    this.eclipseHalo.renderOrder = 1;
    fort.add(this.eclipseHalo);

    this.group.add(fort);
  }

  update(dt, elapsedSec, worldState, fortressSealed = false) {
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
    if (this.fortressGateSeal) {
      this.fortressGateSeal.visible = fortressSealed;
      if (fortressSealed) {
        this.fortressGateSeal.material.opacity = 0.24 + Math.sin(elapsedSec * 2.8) * 0.08;
      }
    }
    if (this.eclipseHalo) this.eclipseHalo.rotation.x += dt * 0.06;

    // Circling winged dragons overhead
    for (const dr of this.dragons) {
      const ang = elapsedSec * dr.speed + dr.phase;
      const x = 345 + Math.cos(ang) * dr.radius;
      const z = Math.sin(ang) * dr.radius;
      const y = dr.height + Math.sin(elapsedSec * 1.4 + dr.phase) * 3.8;
      dr.group.position.set(x, y, z);
      dr.group.rotation.y = -ang;
      const flap = Math.sin(elapsedSec * 5.2 + dr.phase) * 0.42;
      dr.wingL.rotation.z = flap;
      dr.wingR.rotation.z = -flap;
    }

    for (const c of this.caches) {
      const open = worldState.openedChests.has(c.id);
      c.glow.visible = !open;
      if (!open) c.glow.rotation.y += dt * 2.2;
    }
  }
}
