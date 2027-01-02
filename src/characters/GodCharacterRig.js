import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  buildRoyalDivineSword,
  buildRoyalScabbard,
  buildRoyalArcanePistol,
} from './WeaponForge.js';
import { createFlowingCapeMesh } from '../engine/CapeClothAndPosture.js';
import { createContactShadowBlob } from '../engine/ProceduralPBRFactory.js';

/**
 * SUMMONER — Module 01: Articulated GOD Character Rig (Figure 1 — VA-M01-002 LOCKED)
 *
 * Male royal champion in ivory-white & burnished gold layered plate armour with
 * luminous sapphire diamond chest core, broad gold-trimmed pauldrons, gauntlet
 * energy conduits, dual hip pistol holsters, diagonal back scabbard, split
 * vertex-animated ivory-gold cape, silver-white anime hair, and GLTFLoader+DRACOLoader hook.
 */

export class GodCharacterRig {
  constructor(materialLib, charMat) {
    this.mat = materialLib.materials;
    this.charMat = charMat;
    this.root = new THREE.Group();
    this.root.name = 'GOD_Champion_Root';

    // Hierarchical bone references for Animation State Machine
    this.bones = {};
    this.sockets = {};
    this.weapons = {};
    this.activeWeapon = 'sword'; // 'sword' | 'pistols'
    this.capeData = [];
    this.chestCoreWorldPos = new THREE.Vector3();
    this.externalModel = null;

    this._buildRig();
    this._buildWeapons();
    this._buildDefenceWard();
    this.root.add(createContactShadowBlob(0.75, 0.45));
    this.setWeaponMode('sword');
  }

  /**
   * Drop-in GLTFLoader + DRACOLoader hook for replacing the procedural rig with
   * an authored or Draco-compressed .glb model without breaking animations/sockets.
   */
  async loadCharacterModel(url, dracoDecoderPath = null) {
    const loader = new GLTFLoader();
    if (dracoDecoderPath) {
      const draco = new DRACOLoader();
      draco.setDecoderPath(dracoDecoderPath);
      loader.setDRACOLoader(draco);
    }
    const gltf = await loader.loadAsync(url);
    if (this.externalModel) this.root.remove(this.externalModel);
    if (this.bones.hips) this.bones.hips.visible = false;
    this.externalModel = gltf.scene;
    this.externalModel.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    this.root.add(this.externalModel);
    return gltf;
  }

  async loadExternalGLB(url) {
    return this.loadCharacterModel(url);
  }

  _buildSculptedPlateShape(topW, midW, botW, h) {
    const s = new THREE.Shape();
    s.moveTo(-topW / 2, h / 2);
    s.lineTo(topW / 2, h / 2);
    s.quadraticCurveTo(midW / 2, 0, botW / 2, -h / 2);
    s.lineTo(0, -h / 2 - 0.045);
    s.lineTo(-botW / 2, -h / 2);
    s.quadraticCurveTo(-midW / 2, 0, -topW / 2, h / 2);
    s.closePath();
    return s;
  }

  _buildPauldron(side) {
    const g = new THREE.Group();
    // Layered broad ivory shell plate curved over shoulder
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.21, 0.24, 14, 1, false, -Math.PI * 0.5, Math.PI),
      this.mat.ivoryEnamel
    );
    shell.rotation.z = side * -0.62;
    shell.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    shell.position.set(side * 0.055, 0.04, 0);
    shell.castShadow = true;
    g.add(shell);

    // Outer raised burnished gold wing crest
    const wing = new THREE.Shape();
    wing.moveTo(0, 0.02);
    wing.quadraticCurveTo(side * 0.14, 0.14, side * 0.24, 0.11);
    wing.quadraticCurveTo(side * 0.22, -0.04, side * 0.14, -0.1);
    wing.lineTo(0, -0.06);
    wing.closePath();
    const crest = new THREE.Mesh(
      new THREE.ExtrudeGeometry(wing, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012 }).translate(0, 0, -0.09),
      this.mat.burnishedGold
    );
    crest.position.set(side * 0.01, 0.08, 0);
    crest.castShadow = true;
    g.add(crest);

    // Lower secondary overlap plate
    const tier2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 0.21),
      this.mat.goldTrim
    );
    tier2.position.set(side * 0.11, -0.06, 0);
    tier2.rotation.z = side * -0.35;
    g.add(tier2);

    // Sapphire shoulder stud
    const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), this.mat.sapphireCore);
    stud.position.set(side * 0.15, 0.05, 0.1);
    g.add(stud);

    return g;
  }

  _buildAnimeHead() {
    const head = new THREE.Group();

    // Sculpted noble jawline / cranium (tapered lathe, NOT raw sphere!)
    const facePts = [
      new THREE.Vector2(0.0, -0.115),   // chin
      new THREE.Vector2(0.052, -0.09),  // jaw
      new THREE.Vector2(0.082, -0.035), // cheek
      new THREE.Vector2(0.092, 0.03),   // temple
      new THREE.Vector2(0.084, 0.095),  // brow/crown
      new THREE.Vector2(0.0, 0.132),    // top
    ];
    const cranium = new THREE.Mesh(new THREE.LatheGeometry(facePts, 20), this.charMat.skin);
    cranium.scale.set(0.95, 1.0, 1.02);
    cranium.castShadow = true;
    head.add(cranium);

    // Subtle sculpted nose bridge
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.044, 4), this.charMat.skin);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, -0.008, 0.096);
    head.add(nose);

    // Determined anime sapphire eyes + dark brows
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, 0.01), this.charMat.eyeSapphire);
      eye.position.set(side * 0.034, 0.016, 0.085);
      eye.rotation.z = side * -0.08;
      head.add(eye);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.012), this.charMat.silverHair);
      brow.position.set(side * 0.034, 0.035, 0.088);
      brow.rotation.z = side * -0.12;
      head.add(brow);
    }

    // Layered silver-white anime hair crown (multiple curved tapered spikes — matches Figure 1!)
    const makeLock = (len, width, curveBend) => {
      const s = new THREE.Shape();
      s.moveTo(-width, 0);
      s.quadraticCurveTo(curveBend, len * 0.55, curveBend * 0.6, len);
      s.quadraticCurveTo(-width * 0.35 + curveBend * 0.4, len * 0.55, width, 0);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.004,
      }).translate(0, 0, -0.011);
    };

    // Base hair volume cap
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.096, 0.099, 0.12, 16),
      this.charMat.silverHair
    );
    cap.position.set(0, 0.072, -0.012);
    head.add(cap);

    // Swept front bangs framing brow
    const bangSpecs = [
      [-0.06, 0.098, 0.068, 0.25, -0.22, -0.18, 0.095],
      [-0.022, 0.112, 0.078, 0.38, -0.12, -0.08, 0.105],
      [0.018, 0.112, 0.078, 0.36, 0.1, 0.08, 0.102],
      [0.058, 0.098, 0.068, 0.28, 0.25, 0.2, 0.095],
    ];
    for (const [x, y, z, rx, ry, rz, len] of bangSpecs) {
      const lock = new THREE.Mesh(makeLock(len, 0.028, ry * 0.12), this.charMat.silverHair);
      lock.position.set(x, y, z);
      lock.rotation.set(Math.PI - rx, ry, rz);
      head.add(lock);
    }

    // Back & side swept dynamic tufts
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 1.45 + Math.PI * 0.275;
      const tuft = new THREE.Mesh(makeLock(0.145, 0.036, 0.03), this.charMat.silverHair);
      tuft.position.set(Math.cos(a) * 0.082, 0.095, Math.sin(a) * -0.082);
      tuft.rotation.y = a - Math.PI * 0.5;
      tuft.rotation.x = Math.PI * 0.78 + (i % 2) * 0.14;
      head.add(tuft);
    }

    return head;
  }

  _buildSplitCapeWing(sideX) {
    // Subdivided cape panel for silky vertex-animated billowing physics
    const w = 0.28;
    const h = 1.24;
    const geo = new THREE.PlaneGeometry(w, h, 6, 14);
    geo.translate(sideX * 0.06, -h * 0.5, 0);

    // Subtle ivory flare near hem + gold bottom trim via vertex coloring not needed — add border ribbon mesh
    const basePos = new Float32Array(geo.attributes.position.array);
    const mesh = new THREE.Mesh(geo, this.mat.royalFabric);
    mesh.position.set(sideX * 0.15, 0.36, -0.175);
    mesh.rotation.y = sideX * 0.08;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Gold embroidered hem trim ribbon synced to cape bottom
    const hem = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.045, 0.018), this.mat.goldTrim);
    hem.position.set(sideX * 0.06, -h + 0.02, 0.008);
    mesh.add(hem);

    this.capeData.push({ mesh, geo, basePos, hem, side: sideX });
    return mesh;
  }

  _buildRig() {
    // 1. Hips / Pelvis root
    const hips = new THREE.Group();
    hips.position.set(0, 1.02, 0);
    this.root.add(hips);
    this.bones.hips = hips;

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.22), this.charMat.royalUndersuit);
    pelvis.castShadow = true;
    hips.add(pelvis);

    // Gilded royal war belt + sapphire diamond clasp
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.25), this.mat.burnishedGold);
    belt.position.y = 0.05;
    hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), this.mat.sapphireCore);
    buckle.position.set(0, 0.05, 0.14);
    hips.add(buckle);

    // Sculpted layered ivory-gold waist tassets/faulds (front, sides)
    for (const side of [-1, 1]) {
      const tasset = new THREE.Mesh(
        new THREE.ExtrudeGeometry(this._buildSculptedPlateShape(0.16, 0.19, 0.14, 0.34), {
          depth: 0.025,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.006,
        }),
        this.mat.ivoryEnamel
      );
      tasset.position.set(side * 0.19, -0.14, 0.02);
      tasset.rotation.y = side * 0.42;
      tasset.rotation.z = side * 0.14;
      tasset.castShadow = true;
      hips.add(tasset);

      // Ornate dual hip pistol holsters (Figure 1!)
      const holster = new THREE.Group();
      holster.position.set(side * 0.22, -0.14, -0.02);
      holster.rotation.z = side * 0.18;
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.11), this.charMat.darkLeather);
      holster.add(pouch);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.032, 0.12), this.mat.goldTrim);
      strap.position.y = 0.06;
      holster.add(strap);
      hips.add(holster);

      const hSocket = new THREE.Object3D();
      hSocket.position.set(side * 0.03, 0.05, 0.03);
      hSocket.rotation.set(Math.PI * 0.42, side * 0.2, 0);
      holster.add(hSocket);
      this.sockets[side > 0 ? 'rightHolster' : 'leftHolster'] = hSocket;
    }

    // 2. Spine & Sculpted Royal Torso Cuirass
    const spine = new THREE.Group();
    spine.position.set(0, 0.11, 0);
    hips.add(spine);
    this.bones.spine = spine;

    const abdomen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.142, 0.22, 12),
      this.charMat.royalUndersuit
    );
    abdomen.scale.set(1.08, 1.0, 0.78);
    abdomen.position.y = 0.1;
    spine.add(abdomen);

    const chest = new THREE.Group();
    chest.position.set(0, 0.22, 0);
    spine.add(chest);
    this.bones.chest = chest;

    const cuirassGeo = new THREE.ExtrudeGeometry(
      this._buildSculptedPlateShape(0.42, 0.44, 0.29, 0.36),
      { depth: 0.22, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 }
    );
    cuirassGeo.translate(0, 0, -0.11);
    const cuirass = new THREE.Mesh(cuirassGeo, this.mat.ivoryEnamel);
    cuirass.position.y = 0.17;
    cuirass.castShadow = true;
    chest.add(cuirass);

    // Gilded V-filigree chest breastplate frame
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.28, 0.03), this.mat.burnishedGold);
      rib.position.set(side * 0.085, 0.18, 0.138);
      rib.rotation.z = side * -0.42;
      chest.add(rib);
    }

    // Iconic Luminous Sapphire Diamond Chest Core (Figure 1!)
    const coreFrame = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), this.mat.burnishedGold);
    coreFrame.scale.set(0.85, 1.25, 0.45);
    coreFrame.position.set(0, 0.205, 0.145);
    chest.add(coreFrame);
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), this.mat.sapphireCore);
    coreGem.scale.set(0.75, 1.18, 0.42);
    coreGem.position.set(0, 0.205, 0.16);
    chest.add(coreGem);
    this.sockets.chestCore = coreGem;

    // Regal High Gold Collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.14, 0.085, 16, 1, true, Math.PI * 0.35, Math.PI * 1.3),
      this.mat.burnishedGold
    );
    collar.position.set(0, 0.37, -0.02);
    collar.rotation.y = Math.PI;
    chest.add(collar);

    // Diagonal Back Sword Scabbard Socket
    const scabbardSocket = new THREE.Object3D();
    scabbardSocket.position.set(-0.04, 0.12, -0.15);
    scabbardSocket.rotation.set(0, 0, -0.68);
    chest.add(scabbardSocket);
    const scabbard = buildRoyalScabbard(this.mat);
    scabbard.position.y = -0.52;
    scabbardSocket.add(scabbard);
    this.sockets.backScabbard = scabbardSocket;

    // GPU vertex-shader flowing royal ivory-gold cape (1 draw call, zero CPU normal recalc)
    this.flowingCape = createFlowingCapeMesh({ width: 0.72, length: 1.24 });
    this.flowingCape.mesh.position.set(0, 0.36, -0.175);
    this.flowingCape.mesh.rotation.y = Math.PI;
    chest.add(this.flowingCape.mesh);

    // 3. Neck & Anime Sculpted Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 12), this.charMat.skin);
    neck.position.set(0, 0.4, 0);
    chest.add(neck);

    const head = this._buildAnimeHead();
    head.position.set(0, 0.54, 0.01);
    chest.add(head);
    this.bones.head = head;

    // 4. Articulated Arms + Broad Pauldrons + Gauntlet Energy Conduits
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.275, 0.31, 0);
      chest.add(shoulder);
      shoulder.add(this._buildPauldron(side));

      const upperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.054, 0.28, 12),
        this.charMat.royalUndersuit
      );
      upperArm.position.set(side * 0.03, -0.15, 0);
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const vambraceBand = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.08, 0.115), this.mat.ivoryEnamel);
      vambraceBand.position.set(side * 0.03, -0.12, 0);
      shoulder.add(vambraceBand);

      const elbow = new THREE.Group();
      elbow.position.set(side * 0.03, -0.3, 0);
      shoulder.add(elbow);

      // Ornate Ivory-Gold Armored Gauntlet
      const forearm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.044, 0.29, 10),
        this.mat.ivoryEnamel
      );
      forearm.position.y = -0.145;
      forearm.castShadow = true;
      elbow.add(forearm);

      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.05, 0.112), this.mat.burnishedGold);
      cuff.position.y = -0.025;
      elbow.add(cuff);

      // Luminous sapphire gauntlet conduit strip (Figure 1!)
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.19, 0.022), this.mat.sapphireCore);
      conduit.position.set(side * 0.052, -0.14, 0.015);
      elbow.add(conduit);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.095, 0.062), this.charMat.darkLeather);
      hand.position.y = -0.31;
      elbow.add(hand);

      const handSocket = new THREE.Object3D();
      handSocket.position.set(0, -0.34, 0.025);
      elbow.add(handSocket);

      if (side > 0) {
        this.bones.rightShoulder = shoulder;
        this.bones.rightElbow = elbow;
        this.sockets.rightHand = handSocket;
      } else {
        this.bones.leftShoulder = shoulder;
        this.bones.leftElbow = elbow;
        this.sockets.leftHand = handSocket;
      }
    }

    // 5. Articulated Legs + Ivory-Gold Greaves + Armored Sabatons
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.125, -0.06, 0);
      hips.add(hip);

      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.068, 0.44, 12),
        this.charMat.royalUndersuit
      );
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      hip.add(thigh);

      const cuisse = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.24, 0.045), this.mat.ivoryEnamel);
      cuisse.position.set(0, -0.21, 0.078);
      hip.add(cuisse);

      const knee = new THREE.Group();
      knee.position.set(0, -0.46, 0);
      hip.add(knee);

      // Gold Knee Poleyn
      const poleyn = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), this.mat.burnishedGold);
      poleyn.scale.set(0.95, 1.15, 0.72);
      poleyn.position.set(0, 0, 0.055);
      knee.add(poleyn);

      // Sculpted Ivory-Gold Greave
      const shin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.054, 0.42, 12),
        this.mat.ivoryEnamel
      );
      shin.position.y = -0.21;
      shin.castShadow = true;
      knee.add(shin);

      const shinTrim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34, 0.035), this.mat.burnishedGold);
      shinTrim.position.set(0, -0.2, 0.068);
      knee.add(shinTrim);

      // Armored Sabaton Boot
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.09, 0.24), this.mat.ivoryEnamel);
      boot.position.set(0, -0.45, 0.058);
      boot.castShadow = true;
      knee.add(boot);
      const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.085), this.mat.burnishedGold);
      toeCap.position.set(0, -0.455, 0.165);
      knee.add(toeCap);

      if (side > 0) {
        this.bones.rightHip = hip;
        this.bones.rightKnee = knee;
      } else {
        this.bones.leftHip = hip;
        this.bones.leftKnee = knee;
      }
    }
  }

  _buildWeapons() {
    this.weapons.sword = buildRoyalDivineSword(this.mat, this.charMat);
    this.weapons.pistolR = buildRoyalArcanePistol(this.mat, this.charMat);
    this.weapons.pistolL = buildRoyalArcanePistol(this.mat, this.charMat);
  }

  _buildDefenceWard() {
    // Hexagonal sapphire-gold energy shield dome in front of GOD when guarding
    const wardGeo = new THREE.CircleGeometry(1.15, 6);
    const ward = new THREE.Mesh(wardGeo, this.mat.hexBarrier);
    ward.position.set(0, 1.32, 1.05);
    ward.visible = false;
    this.root.add(ward);
    this.wardShield = ward;

    const rim = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.18, 6),
      this.mat.goldTrim
    );
    ward.add(rim);
  }

  setWeaponMode(mode) {
    this.activeWeapon = mode;
    const { sword, pistolR, pistolL } = this.weapons;

    if (mode === 'sword') {
      // Equip sword in right hand; holster dual pistols on hips
      this.sockets.rightHand.add(sword);
      sword.position.set(0, 0, 0.02);
      sword.rotation.set(Math.PI * 0.48, 0, 0);

      this.sockets.rightHolster.add(pistolR);
      pistolR.position.set(0, 0, 0);
      pistolR.rotation.set(0, -Math.PI / 2, -Math.PI * 0.42);
      this.sockets.leftHolster.add(pistolL);
      pistolL.position.set(0, 0, 0);
      pistolL.rotation.set(0, -Math.PI / 2, -Math.PI * 0.42);
    } else {
      // Sheath sword diagonally across back; draw ornate dual pistols
      this.sockets.backScabbard.add(sword);
      sword.position.set(0, 0.45, 0.02);
      sword.rotation.set(0, 0, 0);

      this.sockets.rightHand.add(pistolR);
      pistolR.position.set(0, -0.02, 0.04);
      pistolR.rotation.set(Math.PI * 0.5, -Math.PI / 2, 0);

      this.sockets.leftHand.add(pistolL);
      pistolL.position.set(0, -0.02, 0.04);
      pistolL.rotation.set(Math.PI * 0.5, -Math.PI / 2, 0);
    }
  }

  updateCapePhysics(elapsedSec, speedRatio = 0, attackImpulse = 0, turnBank = 0) {
    if (this.flowingCape) {
      this.flowingCape.update(elapsedSec, speedRatio * 5.0 + attackImpulse * 2.5, turnBank, 1.0);
    }
  }

  /**
   * Swap in a hero returned by loadHeroOrFallback('/models/god.glb') while
   * preserving weapons, flowing GPU cape, ward shield, animations, and Covenant beams.
   */
  applyHeroModel(hero) {
    if (!hero || !hero.root) return;
    if (this.heroModel?.root) {
      this.root.remove(this.heroModel.root);
    }
    if (this.bones.hips) {
      this.bones.hips.visible = false;
    }

    this.heroModel = hero;
    this.root.add(hero.root);

    const hb = hero.bones || {};
    if (hb.chest) {
      // Attach flowing GPU cape to capeAnchor (or chest back fallback)
      if (this.flowingCape?.mesh) {
        if (hero.capeAnchor) {
          hero.capeAnchor.add(this.flowingCape.mesh);
          this.flowingCape.mesh.position.set(0, 0, 0);
        } else {
          hb.chest.add(this.flowingCape.mesh);
          this.flowingCape.mesh.position.set(0, 0.4, -0.18);
        }
        this.flowingCape.mesh.rotation.set(0, Math.PI, 0);
      }

      // Preserve Divine Covenant chest core world socket & diagonal back scabbard
      if (this.sockets.chestCore) {
        hb.chest.add(this.sockets.chestCore);
        this.sockets.chestCore.position.set(0, 0.31, 0.2);
      }
      if (this.sockets.backScabbard) {
        hb.chest.add(this.sockets.backScabbard);
        this.sockets.backScabbard.position.set(-0.04, 0.26, -0.19);
      }
    }

    if (hb.hips) {
      if (this.sockets.rightHolster) {
        hb.hips.add(this.sockets.rightHolster);
        this.sockets.rightHolster.position.set(0.22, -0.1, -0.02);
      }
      if (this.sockets.leftHolster) {
        hb.hips.add(this.sockets.leftHolster);
        this.sockets.leftHolster.position.set(-0.22, -0.1, -0.02);
      }
    }

    if (hb.rightHandSocket) this.sockets.rightHand = hb.rightHandSocket;
    if (hb.leftHandSocket) this.sockets.leftHand = hb.leftHandSocket;

    // Remap bone table for GodAnimationController & CharacterPostureController
    this.bones = {
      hips: hb.hips || null,
      spine: hb.torso || hb.chest || null,
      chest: hb.chest || hb.torso || null,
      neck: hb.neck || null,
      head: hb.head || null,
      leftShoulder: hb.leftArm || null,
      rightShoulder: hb.rightArm || null,
      leftElbow: null,
      rightElbow: null,
      leftHip: hb.leftLeg || null,
      rightHip: hb.rightLeg || null,
      leftKnee: null,
      rightKnee: null,
    };

    this.setWeaponMode(this.activeWeapon);
  }

  /**
   * Asynchronously swap in Blender-sculpted PBR Royal Divine Sword & Dual Pistols
   * (public/assets/models/god_weapons.glb) with graceful fallback to procedural WeaponForge meshes.
   */
  async loadBlenderWeapons(url = './assets/models/god_weapons.glb') {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      const scene = gltf.scene;
      scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = true;
        }
      });
      const glbSword = scene.getObjectByName('GOD_Divine_Sword');
      const glbPistol = scene.getObjectByName('GOD_Arcane_Pistol');
      if (glbSword) {
        this.weapons.sword.parent?.remove(this.weapons.sword);
        this.weapons.sword = glbSword;
        this.weapons.sword.userData.isGLB = true;
      }
      if (glbPistol) {
        const makePistol = () => {
          const p = glbPistol.clone(true);
          const muzzle = new THREE.Object3D();
          muzzle.position.set(0.44, 0.092, 0);
          p.add(muzzle);
          p.userData.muzzle = muzzle;
          p.userData.isGLB = true;
          return p;
        };
        this.weapons.pistolR.parent?.remove(this.weapons.pistolR);
        this.weapons.pistolL.parent?.remove(this.weapons.pistolL);
        this.weapons.pistolR = makePistol();
        this.weapons.pistolL = makePistol();
      }
      this.setWeaponMode(this.activeWeapon);
      return true;
    } catch (_err) {
      return false;
    }
  }

  getChestCoreWorldPos(out = new THREE.Vector3()) {
    this.sockets.chestCore.getWorldPosition(out);
    return out;
  }
}
