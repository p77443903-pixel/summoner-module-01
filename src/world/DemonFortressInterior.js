import * as THREE from 'three';
import { WORLD_LANDMARKS } from './WorldTerrain.js';
import {
  createObsidianBasaltMaterial,
  createDemonBannerMaterial,
} from '../graphics/DemonRealmAssets.js';

/**
 * SUMMONER — Module 01: 6 Distinct Gothic Dark-Fantasy Demon Fortress Zones (Pass C Upgrade)
 * Seamlessly joins X=342 horned Demon King's Gate (group.position.x = 204):
 *  1. Demon King's Gate       (X: 342..368, Z: -14..+14) — Spiked obsidian arch + crimson runic veil
 *  2. Bloodstone Courtyard    (X: 368..402, Z:  -2..+28) — Magma channels, braziers (Boss: Dread Marshal)
 *  3. Soul Prison / Overlook  (X: 368..402, Z: -30.. -2) — Suspended iron cages, wisps (Boss: Abyssal Dragon overlook!)
 *  4. Ritual Chamber          (X: 402..430, Z: -26.. -4) — Circular obsidian summoning dais (Boss: Soul Matriarch)
 *  5. Royal Treasure Vault    (X: 402..430, Z:  +6..+28) — Cursed gold piles & mythic hoard chest
 *  6. Throne Hall             (X: 430..470, Z: -24..+24) — Vaulted obsidian cathedral, Demon Throne, crimson lancet windows (Boss: Final Demon Lord)
 */

export class DemonFortressInterior {
  constructor(scene, materialLib, quarksVfx = null) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.quarksVfx = quarksVfx;
    this.group = new THREE.Group();
    this.group.name = 'DemonFortress_6Zones';
    this.group.position.set(204, 0, 0);
    this.scene.add(this.group);

    this.floorY = WORLD_LANDMARKS.fortressFloorY;
    this.xOffset = 204;
    this._slabAABBs = [];
    this.colliders = [];
    this.dynamicColliders = [];
    this.onDynamicColliderRemoved = null;
    this.traps = [];
    this.lavaZones = [];
    this.destructiblePillars = [];
    this.secretWalls = [];
    this.interactables = [];
    this.throneIntact = true;
    this.throneBackCollider = null;
    this.cages = [];

    this._basalt = createObsidianBasaltMaterial(2, 2, false);
    this._veinedBasalt = createObsidianBasaltMaterial(2, 2, true);
    this._demonBanner = createDemonBannerMaterial();
    this._crimsonGlow = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d, emissive: 0xdc2626, emissiveIntensity: 1.85, roughness: 0.3, toneMapped: false,
    });
    this._violetGlow = new THREE.MeshStandardMaterial({
      color: 0x3b0764, emissive: 0xa855f7, emissiveIntensity: 1.8, roughness: 0.32, toneMapped: false,
    });
    this._gateVeilMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626, transparent: true, opacity: 0.22, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    this._buildFloorZones();
    this._buildWallsAndHiddenPassages();
    this._buildZone1Gate();
    this._buildZone2Courtyard();
    this._buildZone3SoulPrison();
    this._buildZone4RitualChamber();
    this._buildZone5RoyalTreasureVault();
    this._buildZone6ThroneHall();

    // Separate unlockable secret walls from static BVH colliders so opening them unblocks immediately!
    const secretSet = new Set(this.secretWalls.map((sw) => sw.mesh));
    this.colliders = this.colliders.filter((m) => {
      if (secretSet.has(m)) {
        this.dynamicColliders.push(m);
        return false;
      }
      return true;
    });

    // Offset interactables, traps, lavaZones, and secretWall world positions
    this.interactables.forEach((it) => { it.pos.x += this.xOffset; });
    this.traps.forEach((tr) => { tr.pos.x += this.xOffset; });
    this.lavaZones.forEach((lz) => { lz.x += this.xOffset; });
    this.secretWalls.forEach((sw) => { sw.pos.x += this.xOffset; });
  }

  /**
   * Returns exact fortress floor height strictly inside built slab footprints,
   * including the elevated Ritual Chamber dais (+0.525m) and intact Throne dais (+1.35m).
   * Returns -Infinity outside the fortress so terrain height is used there (B07, B09, N03).
   */
  getElevatedFloorY(x, z) {
    // Zone 4 Ritual Chamber circular obsidian summoning dais (world 416, -15, r=9.6, top=+0.525)
    if (Math.hypot(x - 416, z + 15) <= 9.6) {
      return this.floorY + 0.525;
    }
    // Zone 6 Obsidian Throne dais (world 463, 0, r=4.8, top=+1.35 while intact)
    if (this.throneIntact && Math.hypot(x - 463, z) <= 4.8) {
      return this.floorY + 1.35;
    }
    for (let i = 0; i < this._slabAABBs.length; i++) {
      const s = this._slabAABBs[i];
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        return this.floorY;
      }
    }
    return -Infinity;
  }

  _addSlab(x, z, w, d, mat = this.mat.obsidianRock) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.85, d), mat);
    slab.position.set(x, this.floorY - 0.42, z);
    slab.receiveShadow = true;
    this.group.add(slab);
    const wx = x + this.xOffset;
    this._slabAABBs.push({
      minX: wx - w * 0.5,
      maxX: wx + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
    });
    return slab;
  }

  _addWall(x, z, w, h, d, mat = this.mat.obsidianRock) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    wall.position.set(x, this.floorY + h * 0.5, z);
    wall.castShadow = false;
    wall.receiveShadow = true;
    this.group.add(wall);
    this.colliders.push(wall);
    return wall;
  }

  _addGothicBrazier(lx, lz, colorType = 'gold', _addLight = false) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.42, 2.0, 8), this.mat.darkIron);
    stand.position.set(lx, this.floorY + 1.0, lz);
    this.group.add(stand);
    const coal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      colorType === 'sapphire' ? this.mat.sapphireCore : colorType === 'violet' ? this._violetGlow : this._crimsonGlow
    );
    coal.position.set(lx, this.floorY + 2.25, lz);
    this.group.add(coal);
    if (this.quarksVfx) {
      this.quarksVfx.addBrazierFlame(
        new THREE.Vector3(lx + this.xOffset, this.floorY + 2.25, lz),
        colorType === 'sapphire' ? 'sapphire' : 'gold',
        0.95
      );
    }
  }

  _buildFloorZones() {
    this._addSlab(151, 0, 26, 26, this._basalt);            // 1. Demon King's Gate
    this._addSlab(181, 12, 34, 30, this.mat.ashRock);       // 2. Bloodstone Courtyard
    this._addSlab(181, -17, 34, 26, this._basalt);          // 3. Soul Prison / Dragon Spire Overlook
    this._addSlab(212, -15, 28, 22, this._basalt);          // 4. Ritual Chamber
    this._addSlab(212, 17, 28, 22, this._basalt);           // 5. Royal Treasure Vault
    this._addSlab(212, 1, 28, 10, this._basalt);            // N03: Central connecting stone bridge (z: -4..+6)
    this._addSlab(246, 0, 40, 44, this._veinedBasalt);      // 6. Throne Hall (carved ember-veined basalt!)

    // Gothic connector threshold strips
    this._addSlab(164, 4, 6, 10, this.mat.darkIron);
    this._addSlab(181, -3, 10, 6, this.mat.darkIron);
    this._addSlab(198, -15, 6, 10, this.mat.darkIron);
    this._addSlab(198, 17, 6, 10, this._basalt);
    this._addSlab(226, -8, 6, 10, this.mat.darkIron);
    this._addSlab(226, 12, 6, 10, this._basalt);
  }

  _buildWallsAndHiddenPassages() {
    // Zone 1 Gate side walls (B11)
    this._addWall(151, -13, 26, 14, 2.2, this._basalt);
    this._addWall(151, 13, 26, 14, 2.2, this._basalt);

    // Outer fortress perimeter walls (all registered in static BVH!)
    this._addWall(181, -30, 36, 14, 2.2, this._basalt);
    this._addWall(212, -27, 28, 14, 2.2, this._basalt);
    this._addWall(181, 28, 36, 14, 2.2, this._basalt);
    this._addWall(212, 29, 28, 14, 2.2, this._basalt);
    this._addWall(246, -23, 40, 20, 2.4, this._veinedBasalt);
    this._addWall(246, 23, 40, 20, 2.4, this._veinedBasalt);
    this._addWall(266, 0, 2.4, 22, 46, this._veinedBasalt);

    // Concealed Cracked Obsidian Flank Wall (pure dark textured obsidian; only the sapphire rune sigil glows!)
    const flankWall = this._addWall(164, -15, 1.8, 7.6, 8.5, this.mat.obsidianRock);
    const flankSigil = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.25, 6).rotateY(Math.PI / 2),
      this.mat.sapphireCore
    );
    flankSigil.position.set(-0.94, 0.2, 0);
    flankWall.add(flankSigil);
    const flankSigilBack = flankSigil.clone();
    flankSigilBack.position.set(0.94, 0.2, 0);
    flankWall.add(flankSigilBack);
    const flankTrim = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.42, 8.7), this.mat.darkIron);
    flankTrim.position.set(0, 3.62, 0);
    flankWall.add(flankTrim);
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

  _buildZone1Gate() {
    // Spiked obsidian gate pilasters + pulsing crimson runic barrier veil
    for (const s of [-1, 1]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(1.4, 14, 6), this.mat.obsidianMagma);
      spike.position.set(145, this.floorY + 7, s * 10.5);
      this.group.add(spike);
      this.colliders.push(spike);
      this._addGothicBrazier(150, s * 8.5, 'crimson', s > 0);
    }
    this.gateVeil = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), this._gateVeilMat);
    this.gateVeil.rotation.y = Math.PI / 2;
    this.gateVeil.position.set(141, this.floorY + 6.0, 0);
    this.group.add(this.gateVeil);
  }

  _buildZone2Courtyard() {
    // Open dark-stone battle plaza with glowing lava channels (Dread Marshal arena)
    for (const [fx, fz, w, d] of [[181, 23, 24, 2.8], [181, 2, 16, 1.8]]) {
      const lava = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), this.mat.magmaFlow);
      lava.position.set(fx, this.floorY + 0.06, fz);
      this.group.add(lava);
      this.lavaZones.push({
        id: `courtyard_magma_${fx}_${fz}`,
        x: fx,
        y: this.floorY + 0.06,
        z: fz,
        halfW: w * 0.5,
        halfD: d * 0.5,
        rotY: 0,
        maxAboveY: 1.8,
      });
    }
    this._addGothicBrazier(169, 22, 'crimson', true);
    this._addGothicBrazier(193, 22, 'crimson', false);
    this._addGothicBrazier(169, 4, 'crimson', false);
    if (this.quarksVfx) {
      this.quarksVfx.addDemonEmbers(new THREE.Vector3(181 + this.xOffset, this.floorY + 3, 12), 18, 14);
    }
  }

  _buildZone3SoulPrison() {
    // Suspended iron soul cages hanging on chains + drifting violet-crimson spirit wisps!
    const cageSpots = [[172, -22], [188, -24], [176, -8], [192, -11]];
    for (let i = 0; i < cageSpots.length; i++) {
      const [cx, cz] = cageSpots[i];
      const cage = new THREE.Group();
      cage.position.set(cx, this.floorY + 8.5 + (i % 2) * 1.4, cz);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 8.0, 5), this.mat.darkIron);
      chain.position.y = 4.6; cage.add(chain);
      const ringTop = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.1, 6, 12).rotateX(Math.PI / 2), this.mat.darkIron);
      ringTop.position.y = 1.1; cage.add(ringTop);
      const ringBot = ringTop.clone(); ringBot.position.y = -1.1; cage.add(ringBot);
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 4), this.mat.darkIron);
        bar.position.set(Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1);
        cage.add(bar);
      }
      const soul = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), i % 2 === 0 ? this._violetGlow : this._crimsonGlow);
      cage.add(soul);
      this.group.add(cage);
      this.cages.push({ mesh: cage, phase: i * 1.5 });
    }

    // Glowing violet soul-snare floor runes
    for (const [sx, sz] of [[176, -18], [186, -14]]) {
      const rune = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.65, 6).rotateX(-Math.PI / 2), this._violetGlow);
      rune.position.set(sx, this.floorY + 0.08, sz);
      this.group.add(rune);
      this.traps.push({ pos: new THREE.Vector3(sx, this.floorY, sz), radius: 1.9, type: 'snare' });
    }

    this._addGothicBrazier(170, -26, 'violet', true);
    if (this.quarksVfx) {
      this.quarksVfx.addSoulWisps(new THREE.Vector3(181 + this.xOffset, this.floorY + 3.5, -17), 15, 16);
    }
  }

  _buildZone4RitualChamber() {
    // Circular obsidian summoning dais with glowing arcane runes & obelisks (Soul Matriarch arena!)
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.6, 0.55, 24), this.mat.obsidianRock);
    dais.position.set(212, this.floorY + 0.25, -15);
    dais.receiveShadow = true;
    this.group.add(dais);

    const runeRing = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.6, 32).rotateX(-Math.PI / 2), this._violetGlow);
    runeRing.position.set(212, this.floorY + 0.56, -15);
    this.group.add(runeRing);
    this.ritualRing = runeRing;

    const innerStar = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 6).rotateX(-Math.PI / 2), this.mat.burnishedGold);
    innerStar.position.set(212, this.floorY + 0.56, -15);
    this.group.add(innerStar);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const ox = 212 + Math.cos(a) * 10.2;
      const oz = -15 + Math.sin(a) * 10.2;
      const ob = new THREE.Mesh(new THREE.ConeGeometry(0.9, 9.5, 4), this.mat.obsidianMagma);
      ob.position.set(ox, this.floorY + 4.75, oz);
      this.group.add(ob);
      this.colliders.push(ob);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this._violetGlow);
      crystal.position.set(ox, this.floorY + 10.2, oz);
      this.group.add(crystal);
    }
    this._addGothicBrazier(202, -23, 'violet', true);
    if (this.quarksVfx) {
      this.quarksVfx.addSoulWisps(new THREE.Vector3(212 + this.xOffset, this.floorY + 2.8, -15), 11, 12);
    }
  }

  _buildZone5RoyalTreasureVault() {
    const vx = 212, vz = 17;
    // Hidden seal door between Courtyard and Treasure Vault (pure dark textured obsidian + gold rune trim)
    const sealDoor = this._addWall(198, 17, 1.8, 7.6, 9, this.mat.obsidianRock);
    const sealRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.45, 6).rotateY(Math.PI / 2),
      this.mat.burnishedGold
    );
    sealRing.position.set(-0.94, 0.2, 0);
    sealDoor.add(sealRing);
    const sealRingBack = sealRing.clone();
    sealRingBack.position.set(0.94, 0.2, 0);
    sealDoor.add(sealRingBack);
    const sealLint = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.45, 9.2), this.mat.burnishedGold);
    sealLint.position.set(0, 3.65, 0);
    sealDoor.add(sealLint);
    this.secretWalls.push({ id: 'vault_seal', mesh: sealDoor, pos: new THREE.Vector3(198, this.floorY + 2, 17), open: false });
    this.interactables.push({
      id: 'vault_lever',
      type: 'secret_wall',
      label: 'Unseal Royal Treasure Vault',
      pos: new THREE.Vector3(194, this.floorY, 17),
      radius: 4.8,
      ref: this.secretWalls[1],
    });

    // Cursed gold coin piles flanking mythic hoard chest
    const goldPileGeo = new THREE.ConeGeometry(1.7, 1.0, 9);
    for (const [gx, gz] of [[vx - 4.2, vz - 2.6], [vx + 4.2, vz - 2.4], [vx + 3.8, vz + 2.8], [vx - 3.6, vz + 3.0]]) {
      const pile = new THREE.Mesh(goldPileGeo, this.mat.burnishedGold);
      pile.position.set(gx, this.floorY + 0.5, gz);
      this.group.add(pile);
    }
    const hoard = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 1.5), this.mat.burnishedGold);
    hoard.position.set(vx, this.floorY + 0.65, vz);
    this.group.add(hoard);
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.mat.sapphireCore);
    crownGem.position.set(vx, this.floorY + 1.85, vz);
    this.group.add(crownGem);
    this.vaultGem = crownGem;
    this._addGothicBrazier(vx - 6, vz, 'sapphire', true);

    this.interactables.push({
      id: 'vault_hoard',
      type: 'vault_loot',
      label: 'Claim Royal Treasure Vault (+450g)',
      pos: new THREE.Vector3(vx, this.floorY, vz),
      radius: 4.8,
    });
  }

  _buildZone6ThroneHall() {
    // Grand vaulted obsidian cathedral with cracked pillars, banners & crimson lancet windows!
    for (const [px, pz] of [[236, -12], [236, 12], [254, -12], [254, 12]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 16, 8), this._veinedBasalt);
      p.position.set(px, this.floorY + 8, pz);
      this.group.add(p);
      this.colliders.push(p);
      this.destructiblePillars.push(p);

      // Tattered crimson banner hanging from each cathedral pillar
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6.2), this._demonBanner);
      ban.position.set(px, this.floorY + 10.5, pz + (pz < 0 ? 1.75 : -1.75));
      this.group.add(ban);

      // Vaulted gothic overhead rib arch connecting North <-> South pillars
      if (pz < 0) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(12.2, 0.85, 8, 20, Math.PI).rotateY(Math.PI / 2), this._basalt);
        rib.position.set(px, this.floorY + 15.2, 0);
        this.group.add(rib);
      }
    }

    // Towering crimson glowing Gothic lancet windows behind the Demon Throne
    for (const wz of [-14, -7, 0, 7, 14]) {
      const winH = wz === 0 ? 14 : 10;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.45, winH, 2.2), this._crimsonGlow);
      win.position.set(264.6, this.floorY + 5.5 + winH * 0.5, wz);
      this.group.add(win);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.28, 6, 12, Math.PI).rotateY(Math.PI / 2), this._basalt);
      arch.position.set(264.5, this.floorY + 5.5 + winH, wz);
      this.group.add(arch);
    }

    // Elevated Obsidian Demon Throne (shatters in Final Demon Lord Phase 3!)
    const throneGroup = new THREE.Group();
    throneGroup.position.set(259, this.floorY, 0);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.8, 1.35, 8), this._basalt);
    dais.position.y = 0.68; throneGroup.add(dais);
    this.colliders.push(dais);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7.6, 4.4), this._veinedBasalt);
    back.position.set(1.2, 4.2, 0); throneGroup.add(back);
    this.colliders.push(back);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.8, 5), this._basalt);
    hornL.position.set(1.2, 8.6, -1.9); hornL.rotation.x = -0.35; throneGroup.add(hornL);
    const hornR = hornL.clone(); hornR.position.z = 1.9; hornR.rotation.x = 0.35; throneGroup.add(hornR);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.48, 4.6), this._crimsonGlow);
    trim.position.set(1.2, 7.6, 0); throneGroup.add(trim);
    this.group.add(throneGroup);
    this.obsidianThrone = throneGroup;

    // Dramatic crimson rear rim vs cool sapphire entry rim lights
    this._addGothicBrazier(260, -14, 'crimson', true);
    this._addGothicBrazier(260, 14, 'crimson', true);
    this._addGothicBrazier(231, -9, 'sapphire', true);
    this._addGothicBrazier(231, 9, 'sapphire', false);

    // Subtle ground sigil seal + towering crimson barrier wall blocking Demon King until 3 Lords + Elites fall!
    const sigil = new THREE.Mesh(
      new THREE.RingGeometry(3.8, 4.25, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
    );
    sigil.position.set(230, this.floorY + 0.08, 0);
    this.group.add(sigil);
    this.throneBarrier = sigil;

    this.throneGateSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 20),
      new THREE.MeshBasicMaterial({
        color: 0xdc2626, transparent: true, opacity: 0.28,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.throneGateSeal.rotation.y = Math.PI / 2;
    this.throneGateSeal.position.set(228, this.floorY + 10.0, 0);
    this.group.add(this.throneGateSeal);

    if (this.quarksVfx) {
      this.quarksVfx.addDemonEmbers(new THREE.Vector3(250 + this.xOffset, this.floorY + 4.5, 0), 22, 16);
    }
  }

  shatterThrone() {
    if (!this.throneIntact || !this.obsidianThrone) return;
    this.throneIntact = false;
    this.obsidianThrone.children.forEach((c, i) => {
      c.position.x -= 2.2 + i * 0.9;
      c.position.y = 0.55;
      c.rotation.set(0.35 + i * 0.25, i * 0.9, 0.48);
    });
  }

  openSecretWall(wallEntry) {
    if (!wallEntry || wallEntry.open) return false;
    wallEntry.open = true;
    wallEntry.mesh.visible = false;
    const idx = this.dynamicColliders.indexOf(wallEntry.mesh);
    if (idx !== -1) this.dynamicColliders.splice(idx, 1);
    const cIdx = this.colliders.indexOf(wallEntry.mesh);
    if (cIdx !== -1) this.colliders.splice(cIdx, 1);
    this.onDynamicColliderRemoved?.(wallEntry.mesh);
    return true;
  }

  update(dt, elapsedSec, throneSealed = true) {
    if (this.vaultGem) {
      this.vaultGem.rotation.y += dt * 1.6;
      this.vaultGem.position.y = this.floorY + 1.85 + Math.sin(elapsedSec * 2.5) * 0.18;
    }
    if (this.throneBarrier) {
      this.throneBarrier.visible = throneSealed;
      if (throneSealed) this.throneBarrier.rotation.z += dt * 0.45;
    }
    if (this.throneGateSeal) {
      this.throneGateSeal.visible = throneSealed;
      if (throneSealed) {
        this.throneGateSeal.material.opacity = 0.24 + Math.sin(elapsedSec * 3.1) * 0.08;
      }
    }
    if (this.ritualRing) {
      this.ritualRing.rotation.z -= dt * 0.5;
    }
    if (this.gateVeil) {
      this._gateVeilMat.opacity = 0.18 + Math.sin(elapsedSec * 2.4) * 0.06;
    }
    for (let i = 0; i < this.cages.length; i++) {
      const c = this.cages[i];
      c.mesh.rotation.z = Math.sin(elapsedSec * 0.9 + c.phase) * 0.06;
      c.mesh.rotation.y += dt * 0.18;
    }
  }
}
