import { makeRimFlashMaterial } from '../graphics/RimFlash.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const _bossGltfLoader = new GLTFLoader();

/**
 * SUMMONER — Module 01: AAA Articulated Boss Rig Factory (v3.5 Villain Face & Silhouette Upgrade)
 *  - Sculpted angular faces, brow ridges, cheekbones, jaw plates, fangs & angled glowing iris eyes
 *  - Articulated hinged lower jaw (refs.jaw) + molten throat on The Abyssal Dragon
 *  - Panel 4 "Obsidian Tyrant" multi-horned skull helm, glowing rib-core & shadow-wing tendrils on Final Demon Lord
 *  - Preserves all animation joint refs for aggressive FSM telegraphing, stagger kneel & Phase 4 wings
 */

function createBeveledSwordGeo(width, length, thickness) {
  const s = new THREE.Shape();
  s.moveTo(0, length);
  s.lineTo(width * 0.62, length * 0.78);
  s.lineTo(width * 0.48, 0.08);
  s.lineTo(-width * 0.48, 0.08);
  s.lineTo(-width * 0.62, length * 0.78);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2,
  });
  g.translate(0, 0, -thickness * 0.5);
  return g;
}

function createDragonWingGeo(span, chord) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(span * 0.3, chord * 0.92, span, chord * 0.58);
  s.quadraticCurveTo(span * 0.78, chord * 0.14, span * 0.88, -chord * 0.32);
  s.quadraticCurveTo(span * 0.58, -chord * 0.08, span * 0.5, -chord * 0.58);
  s.quadraticCurveTo(span * 0.28, -chord * 0.12, span * 0.22, -chord * 0.52);
  s.quadraticCurveTo(span * 0.08, -chord * 0.12, 0, -chord * 0.28);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

/** Builds a curved multi-segment horn using TubeGeometry along a CatmullRomCurve3. */
function makeCurvedHorn(points, baseRadius, mat, tubularSegs = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, 6, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const ringVerts = 7;
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const center = curve.getPointAt(t);
    const scale = Math.max(0.08, 1.0 - Math.pow(t, 1.25));
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(scale).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/** Adds menacing angled predator eyes with sculpted dark brow ridge + bright glowing iris core. */
function addPredatorEyes(head, eyeX, eyeY, eyeZ, w, h, browMat, outerGlowMat, irisMat, slant = 0.28) {
  for (const s of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(s * eyeX, eyeY, eyeZ);
    eyeGrp.rotation.z = s * -slant;
    eyeGrp.rotation.y = s * -0.14;
    // Deep socket shadow frame
    const brow = new THREE.Mesh(new THREE.BoxGeometry(w * 1.45, h * 0.95, 0.08), browMat);
    brow.position.set(0, h * 0.68, 0.02);
    eyeGrp.add(brow);
    // Outer blazing eye
    const outer = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.055), outerGlowMat);
    eyeGrp.add(outer);
    // Pinpoint hot iris core
    const iris = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.66, 0.068), irisMat);
    iris.position.set(s * -w * 0.06, 0, 0.01);
    eyeGrp.add(iris);
    head.add(eyeGrp);
  }
}

export function buildBossRig(bossId, materialLib) {
  const mat = materialLib.materials;
  const root = new THREE.Group();
  root.name = `Boss_${bossId}`;

  const obsidian = mat.obsidianMagma;
  const darkRock = mat.obsidianRock;
  const gold = mat.burnishedGold;
  const iron = mat.darkIron;
  const matteObsidian = new THREE.MeshStandardMaterial({
    color: 0x16121b, roughness: 0.42, metalness: 0.68,
  });
  const violetGlow = new THREE.MeshStandardMaterial({
    color: 0x4c1d95, emissive: 0xa855f7, emissiveIntensity: 2.15, roughness: 0.24, toneMapped: false,
  });
  const crimsonGlow = new THREE.MeshStandardMaterial({
    color: 0x991b1b, emissive: 0xff2a1e, emissiveIntensity: 2.45, roughness: 0.22, toneMapped: false,
  });
  const hotIris = new THREE.MeshStandardMaterial({
    color: 0xfff7ed, emissive: 0xffc861, emissiveIntensity: 2.8, roughness: 0.15, toneMapped: false,
  });
  const violetIris = new THREE.MeshStandardMaterial({
    color: 0xf5f3ff, emissive: 0xe9d5ff, emissiveIntensity: 2.6, roughness: 0.15, toneMapped: false,
  });
  const ivoryFang = new THREE.MeshStandardMaterial({
    color: 0xdfd2be, roughness: 0.48, metalness: 0.06,
  });
  const wingMembrane = new THREE.MeshStandardMaterial({
    color: 0x260919, emissive: 0x991b1b, emissiveIntensity: 0.72, side: THREE.DoubleSide, roughness: 0.72,
  });
  const violetWingMat = new THREE.MeshStandardMaterial({
    color: 0x1a0b15, emissive: 0x5c1130, emissiveIntensity: 0.42, side: THREE.DoubleSide, roughness: 0.68,
  });
  const tatteredCrimson = new THREE.MeshStandardMaterial({
    color: 0x561119, emissive: 0x3b080b, emissiveIntensity: 0.35, roughness: 0.86, side: THREE.DoubleSide,
  });
  const paleSkin = new THREE.MeshStandardMaterial({
    color: 0xd0d7e6, roughness: 0.38, metalness: 0.05,
  });
  const darkHair = new THREE.MeshStandardMaterial({
    color: 0x120d1e, roughness: 0.72, metalness: 0.15,
  });

  const refs = {
    body: new THREE.Group(), head: null, jaw: null, armR: null, armL: null,
    legL: null, legR: null, wingL: null, wingR: null, tail: null,
    lanterns: [], sword: null, cape: null, core: null, auraRing: null,
    origMats: [],
  };
  root.add(refs.body);
  const body = refs.body;

  if (bossId === 'dreadMarshal') {
    // === BOSS 1: THE DREAD MARSHAL — Towering Horned Obsidian Warlord (Sculpted Visor + Curved Horns + Molten Greatsword!) ===
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.72, 0.22), new THREE.Vector2(0.95, 0.82),
      new THREE.Vector2(1.16, 1.55), new THREE.Vector2(0.65, 1.98), new THREE.Vector2(0, 2.02),
    ], 14), obsidian);
    torso.position.y = 1.78; body.add(torso);

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0).scale(0.85, 1.25, 0.45), crimsonGlow);
    chestCore.position.set(0, 2.86, 0.92); body.add(chestCore); refs.core = chestCore;

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.88, 0.36, 10), gold);
    belt.position.y = 1.88; body.add(belt);

    // Sculpted Horned Warlord Skull-Helm
    const head = new THREE.Group(); head.position.set(0, 4.12, 0.08); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 1).scale(0.96, 1.12, 1.0), matteObsidian));
    // Angular jaw visor & nose ridge
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.16), iron).translateY(-0.02).translateZ(0.44));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.24), matteObsidian).translateY(-0.26).translateZ(0.32));
    // Glowing grill slots + lower tusks
    for (const gx of [-0.12, 0, 0.12]) {
      head.add(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.06), crimsonGlow).translateX(gx).translateY(-0.26).translateZ(0.45));
    }
    addPredatorEyes(head, 0.19, 0.07, 0.43, 0.18, 0.065, iron, crimsonGlow, hotIris, 0.34);
    // Central brow horn crest
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.56, 4), gold).translateY(0.54).translateZ(0.28).rotateX(0.35));
    for (const s of [-1, 1]) {
      head.add(makeCurvedHorn([
        [s * 0.3, 0.32, 0.0], [s * 0.62, 0.62, -0.08], [s * 0.82, 1.15, -0.22],
      ], 0.14, gold));
      // Cheek armor fins
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 4), matteObsidian)
        .translateX(s * 0.44).translateY(-0.14).translateZ(0.18).rotateZ(s * -1.1));
      // Lower tusks
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), ivoryFang)
        .translateX(s * 0.22).translateY(-0.22).translateZ(0.42).rotateX(0.22).rotateZ(s * -0.28));

      // Flanged spiked pauldrons
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.64, 0).scale(1.15, 0.88, 1.0), obsidian);
      pauldron.position.set(s * 1.28, 3.45, 0); body.add(pauldron);
      const pSpike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.86, 5), gold);
      pSpike.position.set(s * 1.6, 3.98, 0); pSpike.rotation.z = s * -0.45; body.add(pSpike);

      const leg = new THREE.Group(); leg.position.set(s * 0.48, 1.75, 0); body.add(leg);
      leg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 1.75, 9), obsidian).translateY(-0.88));
      leg.add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.68), gold).translateY(-1.62).translateZ(0.14));
      if (s < 0) refs.legL = leg; else refs.legR = leg;
    }

    // Tattered crimson war-cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.4, 3, 6), tatteredCrimson);
    cape.position.set(0, 2.05, -0.88); cape.rotation.x = 0.14; body.add(cape); refs.cape = cape;

    // Right arm wielding MASSIVE Molten Greatsword
    const armR = new THREE.Group(); armR.position.set(1.36, 3.25, 0); body.add(armR);
    armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.55, 8), obsidian).translateY(-0.78));
    const sword = new THREE.Group();
    sword.position.set(0, -1.42, 0.42); sword.rotation.x = Math.PI * 0.42;
    sword.add(new THREE.Mesh(createBeveledSwordGeo(0.54, 4.15, 0.12), crimsonGlow));
    sword.add(new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 0.28), gold));
    sword.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 7), iron).translateY(-0.48));
    armR.add(sword); refs.armR = armR; refs.sword = sword;

    // Left arm bearing Spiked Fortress Tower Shield
    const armL = new THREE.Group(); armL.position.set(-1.36, 3.25, 0); body.add(armL);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.55, 8), obsidian).translateY(-0.78));
    const shield = new THREE.Group(); shield.position.set(-0.28, -0.95, 0.55); shield.rotation.y = -0.35;
    shield.add(new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.55, 0.2), darkRock));
    shield.add(new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.28), gold).translateY(1.2));
    shield.add(new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.28), gold).translateY(-1.2));
    for (const [sx, sy] of [[-0.52, 0.65], [0.52, 0.65], [0, 0], [-0.52, -0.65], [0.52, -0.65]]) {
      shield.add(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 4).rotateX(Math.PI / 2), gold).translateX(sx).translateY(sy).translateZ(0.26));
    }
    armL.add(shield); refs.armL = armL;
  } else if (bossId === 'soulMatriarch') {
    // === BOSS 2: THE SOUL MATRIARCH — Sculpted Ghostly Sovereign (Detailed Face + Flowing Locks + 7-Shard Crown!) ===
    body.position.y = 1.2;
    const gown = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(1.45, 0), new THREE.Vector2(1.12, 0.85), new THREE.Vector2(0.72, 1.75),
      new THREE.Vector2(0.38, 2.45), new THREE.Vector2(0.52, 3.05), new THREE.Vector2(0.2, 3.22),
    ], 16), new THREE.MeshStandardMaterial({
      color: 0x1b102c, emissive: 0x3b0764, emissiveIntensity: 0.48, roughness: 0.82, side: THREE.DoubleSide,
    }));
    body.add(gown);

    const mantle = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.12, 8, 18).rotateX(Math.PI / 2), gold);
    mantle.position.y = 3.02; body.add(mantle);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), violetGlow);
    core.position.set(0, 2.75, 0.48); body.add(core); refs.core = core;

    // Sculpted sovereign face with cheekbones, nose bridge, lips, hair locks & piercing violet eyes
    const head = new THREE.Group(); head.position.y = 3.58; body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12).scale(0.86, 1.08, 0.92), paleSkin));
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.24, 6).rotateX(Math.PI), paleSkin).translateY(-0.2).translateZ(0.08));
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 4), paleSkin).translateY(-0.02).translateZ(0.25));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.04), new THREE.MeshStandardMaterial({ color: 0x5b1236, roughness: 0.4 })).translateY(-0.14).translateZ(0.22));
    addPredatorEyes(head, 0.095, 0.04, 0.23, 0.085, 0.034, darkHair, violetGlow, violetIris, 0.2);
    // Flowing dark hair hood & side locks
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.305, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), darkHair).translateY(0.04).translateZ(-0.03));
    for (const s of [-1, 1]) {
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 5).rotateX(Math.PI), darkHair).translateX(s * 0.22).translateY(-0.2).translateZ(0.02));
    }

    // Floating Crown of 7 Violet Soul-Shards
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0).scale(0.6, 1.9, 0.6), violetGlow);
      shard.position.set(Math.cos(a) * 0.56, 0.48 + Math.sin(i * 1.4) * 0.08, Math.sin(a) * 0.56);
      head.add(shard);
    }

    const armR = new THREE.Group(); armR.position.set(0.68, 2.95, 0); body.add(armR);
    armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 1.1, 8), darkRock).translateY(-0.52));
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 4.1, 8), gold);
    staff.position.set(0, -0.2, 0.52); staff.rotation.x = 0.22; armR.add(staff);
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 14), gold);
    cage.position.set(0, 1.78, 0.95); armR.add(cage);
    const staffGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), violetGlow);
    staffGem.position.set(0, 1.78, 0.95); armR.add(staffGem);
    refs.armR = armR;

    const armL = new THREE.Group(); armL.position.set(-0.68, 2.95, 0); body.add(armL);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 1.1, 8), darkRock).translateY(-0.52));
    refs.armL = armL;

    for (let i = 0; i < 3; i++) {
      const l = new THREE.Group();
      l.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 6, 10), gold));
      l.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), violetGlow));
      body.add(l);
      refs.lanterns.push(l);
    }
  } else if (bossId === 'abyssalDragon') {
    // === BOSS 3: THE ABYSSAL DRAGON — Realistic Sculpted Skull, Articulated Fang Jaw, Molten Throat & Double Curved Horns! ===
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, -1.9), new THREE.Vector2(0.88, -1.4), new THREE.Vector2(1.25, -0.4),
      new THREE.Vector2(1.42, 0.65), new THREE.Vector2(0.95, 1.65), new THREE.Vector2(0, 1.85),
    ], 12).rotateX(Math.PI * 0.44), matteObsidian);
    torso.position.y = 2.65; body.add(torso);

    // Armored dorsal spine ridge along back & neck
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.82 - k * 0.05, 5), k % 2 === 0 ? gold : crimsonGlow);
      sp.position.set(0, 3.6 + k * 0.25, -1.1 + k * 0.56);
      sp.rotation.x = -0.35;
      body.add(sp);
    }

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 1).scale(0.9, 1.15, 0.65), crimsonGlow);
    core.position.set(0, 2.75, 1.38); body.add(core); refs.core = core;

    // Ribbed armored neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.82, 2.75, 10).rotateX(-0.5), matteObsidian);
    neck.position.set(0, 4.18, 1.66); body.add(neck);

    // Sculpted fierce dragon skull with hinged lower jaw (refs.jaw!)
    const head = new THREE.Group(); head.position.set(0, 5.18, 2.65); body.add(head); refs.head = head;
    // Upper cranium & tapered armored snout
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1).scale(0.95, 0.72, 1.15), matteObsidian));
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.88, 6).rotateX(Math.PI * 0.52), matteObsidian);
    snout.scale.set(0.95, 0.64, 1.0);
    snout.position.set(0, 0.04, 1.12);
    head.add(snout);
    // Nasal crest horn
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.58, 4).rotateX(0.35), gold).translateY(0.32).translateZ(1.52));
    // Glowing inner molten throat core visible when jaw opens!
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8).scale(0.95, 0.55, 1.35), crimsonGlow).translateY(-0.14).translateZ(0.46));

    // Upper fang row + glowing nostril embers + angled fierce dragon eyes + swept double horns!
    addPredatorEyes(head, 0.42, 0.24, 0.48, 0.24, 0.095, darkRock, crimsonGlow, hotIris, 0.36);
    for (const s of [-1, 1]) {
      // Glowing nostril ember vents
      head.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), crimsonGlow).translateX(s * 0.16).translateY(0.12).translateZ(1.76));
      // Brow ridge crest spikes
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 4).rotateX(-0.95).rotateZ(s * -0.25), matteObsidian).translateX(s * 0.44).translateY(0.42).translateZ(0.16));
      // Swept primary dragon horns (multi-segment curved!)
      head.add(makeCurvedHorn([
        [s * 0.34, 0.32, -0.18], [s * 0.78, 0.68, -0.78], [s * 1.12, 1.18, -1.68],
      ], 0.16, gold));
      // Secondary lower cheek horns
      head.add(makeCurvedHorn([
        [s * 0.52, -0.02, -0.1], [s * 0.88, 0.04, -0.58], [s * 1.05, 0.12, -1.08],
      ], 0.11, matteObsidian));
      // Upper fangs
      for (const [fx, fz, fh] of [[0.28, 1.05, 0.28], [0.22, 1.48, 0.34], [0.34, 0.68, 0.22]]) {
        head.add(new THREE.Mesh(new THREE.ConeGeometry(0.055, fh, 4).rotateX(Math.PI), ivoryFang)
          .translateX(s * fx).translateY(-0.18).translateZ(fz));
      }
    }

    // Hinged lower jaw (pivots open during fire-breath telegraph!)
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.22, 0.05);
    jaw.add(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 1.56), matteObsidian).translateY(-0.08).translateZ(0.76));
    jaw.add(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.62, 4).rotateX(-Math.PI * 0.62), matteObsidian).translateY(-0.22).translateZ(1.42));
    for (const s of [-1, 1]) {
      for (const [fx, fz, fh] of [[0.24, 0.85, 0.24], [0.2, 1.28, 0.3]]) {
        jaw.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, fh, 4), ivoryFang)
          .translateX(s * fx).translateY(0.1).translateZ(fz));
      }
    }
    head.add(jaw);
    refs.jaw = jaw;

    // Articulated Multi-Segment Bat Wings
    const wingGeo = createDragonWingGeo(4.8, 2.75);
    for (const s of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(s * 0.95, 3.85, 0.2);
      const mem = new THREE.Mesh(wingGeo, violetWingMat);
      if (s < 0) mem.scale.x = -1;
      wPivot.add(mem);
      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 6.2, 6).rotateZ(Math.PI * 0.5), matteObsidian);
      spar.position.set(s * 3.0, 1.25, 0.08);
      spar.rotation.z = s * 0.16;
      wPivot.add(spar);
      body.add(wPivot);
      if (s > 0) refs.wingR = wPivot; else refs.wingL = wPivot;

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 2.0, 8), darkRock);
      leg.position.set(s * 0.96, 1.0, -0.35); body.add(leg);
    }

    const tail = new THREE.Group(); tail.position.set(0, 1.8, -1.9); body.add(tail); refs.tail = tail;
    tail.add(new THREE.Mesh(new THREE.ConeGeometry(0.55, 4.6, 7).rotateX(-Math.PI * 0.48), matteObsidian).translateZ(-2.1));
    tail.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0).scale(0.8, 0.4, 1.6), crimsonGlow).translateZ(-4.2));
  } else {
    // === BOSS 4: FINAL DEMON LORD — "THE OBSIDIAN TYRANT" (Matches Reference Sheet Panel 4!) ===
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.86, 0.25), new THREE.Vector2(1.12, 1.08),
      new THREE.Vector2(1.38, 2.0), new THREE.Vector2(0.76, 2.52), new THREE.Vector2(0, 2.56),
    ], 14), matteObsidian);
    torso.position.y = 2.15; body.add(torso);

    // Sculpted layered obsidian chest ribs framing the blazing crimson core!
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1).scale(0.85, 1.38, 0.54), crimsonGlow);
    core.position.set(0, 3.48, 1.08); body.add(core); refs.core = core;
    for (const s of [-1, 1]) {
      for (const ry of [2.95, 3.42, 3.88]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.22), obsidian);
        rib.position.set(s * 0.58, ry, 0.94);
        rib.rotation.z = s * -0.26;
        rib.rotation.y = s * -0.28;
        body.add(rib);
      }
    }

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 1.06, 0.42, 10), gold);
    belt.position.y = 2.25; body.add(belt);

    // Panel 4 Iconic Obsidian Tyrant Skull-Crown Head!
    const head = new THREE.Group(); head.position.set(0, 5.2, 0.12); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1).scale(0.94, 1.15, 0.98), matteObsidian));
    // Sharp angular cheekbone & skull-jaw mask
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.2), obsidian).translateY(0.02).translateZ(0.52));
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 5).rotateX(Math.PI), matteObsidian).translateY(-0.38).translateZ(0.34));
    // Fierce blazing angled crimson-orange eyes with bright hot-amber iris cores
    addPredatorEyes(head, 0.22, 0.08, 0.51, 0.22, 0.075, obsidian, crimsonGlow, hotIris, 0.38);
    // Glowing vertical jaw slit mouth + crown spikes
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), crimsonGlow).translateY(-0.24).translateZ(0.51));
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.88, 4), obsidian).translateY(0.76).translateZ(0.16).rotateX(0.2));
    head.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), crimsonGlow).translateY(0.68).translateZ(0.36));

    // Double-Sweeping Iconic Panel 4 Obsidian Crown Horns + Outer Ram Horns!
    for (const s of [-1, 1]) {
      // Inner towering swept crown horn with burnished gold band
      head.add(makeCurvedHorn([
        [s * 0.24, 0.42, 0.0], [s * 0.58, 1.05, -0.14], [s * 0.42, 1.92, -0.32],
      ], 0.19, matteObsidian));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.042, 6, 12).rotateX(Math.PI / 2), gold);
      band.position.set(s * 0.42, 0.72, -0.05); head.add(band);

      // Massive outer curved ram horns (Panel 4 signature silhouette!)
      head.add(makeCurvedHorn([
        [s * 0.48, 0.22, -0.08], [s * 1.15, 0.62, -0.22], [s * 1.65, 1.38, -0.45],
      ], 0.16, obsidian));

      // Sharp jaw cheek fangs
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 4), ivoryFang)
        .translateX(s * 0.22).translateY(-0.28).translateZ(0.46).rotateZ(s * -0.22));

      // Towering jagged spiked layered pauldrons
      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.86, 1.72, 6), obsidian);
      pauldron.position.set(s * 1.65, 4.42, 0); pauldron.rotation.z = s * -0.58; body.add(pauldron);
      body.add(makeCurvedHorn([
        [s * 1.48, 4.5, 0.05], [s * 2.25, 5.1, -0.15], [s * 2.68, 5.8, -0.35],
      ], 0.15, matteObsidian));

      const leg = new THREE.Group(); leg.position.set(s * 0.58, 2.2, 0); body.add(leg);
      leg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.28, 2.2, 9), matteObsidian).translateY(-1.1));
      leg.add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.76), gold).translateY(-2.02).translateZ(0.14));
      if (s < 0) refs.legL = leg; else refs.legR = leg;
    }

    // Tattered sovereign crimson-obsidian cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 4.8, 4, 8), tatteredCrimson);
    cape.position.set(0, 2.55, -1.04); cape.rotation.x = 0.14; body.add(cape); refs.cape = cape;

    // Massive Unfurling Demonic Wings (visible folded slightly menacing in P1-3? No — keep existing P4 reveal!)
    const lordWingGeo = createDragonWingGeo(5.8, 3.5);
    for (const s of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(s * 0.85, 4.1, -0.82);
      const mem = new THREE.Mesh(lordWingGeo, wingMembrane);
      if (s < 0) mem.scale.x = -1;
      wPivot.add(mem);
      wPivot.visible = false;
      wPivot.scale.setScalar(0.15);
      body.add(wPivot);
      if (s > 0) refs.wingR = wPivot; else refs.wingL = wPivot;
    }

    // Colossal Runic Abyssal Greatsword
    const armR = new THREE.Group(); armR.position.set(1.62, 3.92, 0); body.add(armR);
    armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.8, 8), matteObsidian).translateY(-0.9));
    const sword = new THREE.Group();
    sword.position.set(0, -1.62, 0.55); sword.rotation.x = Math.PI * 0.4;
    sword.add(new THREE.Mesh(createBeveledSwordGeo(0.58, 4.7, 0.14), crimsonGlow));
    sword.add(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.3), gold));
    armR.add(sword); refs.armR = armR; refs.sword = sword;

    const armL = new THREE.Group(); armL.position.set(-1.62, 3.92, 0); body.add(armL);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.8, 8), matteObsidian).translateY(-0.9));
    refs.armL = armL;

    const aura = new THREE.Mesh(
      new THREE.RingGeometry(2.5, 3.15, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
    );
    aura.position.y = 0.14; root.add(aura); refs.auraRing = aura;
  }

  root.traverse((o) => {
    if (o.isMesh && !o.material?.transparent) {
      o.castShadow = false;
      o.receiveShadow = true;
      let flashMat = o.material;
      if (o.material && o.material.isMeshStandardMaterial) {
        flashMat = makeRimFlashMaterial(o.material, 0xff9f45);
      }
      refs.origMats.push({ mesh: o, mat: o.material, flashMat });
    }
  });

  root.userData.refs = refs;
  return root;
}

/**
 * Asynchronously upgrades the Final Demon Lord procedural rig to the Blender-sculpted
 * PBR horned Obsidian Tyrant GLB (public/assets/models/final_demon_lord.glb), preserving
 * all animation refs, Phase 4 wing unfurl, ground aura ring, and cached RimFlash hit feedback.
 */
export async function upgradeFinalDemonLordFromGLB(root, url = './assets/models/final_demon_lord.glb') {
  try {
    const gltf = await _bossGltfLoader.loadAsync(url);
    const glbBody = gltf.scene.getObjectByName('DL_Body') || gltf.scene;
    const refs = root.userData?.refs;
    if (!refs) return false;

    if (refs.body) root.remove(refs.body);
    root.add(glbBody);
    refs.body = glbBody;
    refs.head = glbBody.getObjectByName('DL_Head') || null;
    refs.armR = glbBody.getObjectByName('DL_Arm_R') || null;
    refs.armL = glbBody.getObjectByName('DL_Arm_L') || null;
    refs.legL = glbBody.getObjectByName('DL_Leg_L') || null;
    refs.legR = glbBody.getObjectByName('DL_Leg_R') || null;
    refs.wingL = glbBody.getObjectByName('DL_Wing_L') || null;
    refs.wingR = glbBody.getObjectByName('DL_Wing_R') || null;
    refs.cape = glbBody.getObjectByName('DL_Cape') || null;
    refs.core = glbBody.getObjectByName('DL_ChestCore') || null;
    refs.sword = glbBody.getObjectByName('DL_Greatsword') || null;
    refs.isGLB = true;

    // Keep massive ribbed demonic wings folded/hidden until Phase 4 Final Divine Covenant climax!
    if (refs.wingL) { refs.wingL.visible = false; refs.wingL.scale.setScalar(0.15); }
    if (refs.wingR) { refs.wingR.visible = false; refs.wingR.scale.setScalar(0.15); }

    // Rebuild cached RimFlash origMats table for the new GLB meshes
    refs.origMats = [];
    glbBody.traverse((o) => {
      if (o.isMesh && !o.material?.transparent) {
        o.castShadow = false;
        o.receiveShadow = true;
        let flashMat = o.material;
        if (o.material && o.material.isMeshStandardMaterial) {
          flashMat = makeRimFlashMaterial(o.material, 0xff9f45);
        }
        refs.origMats.push({ mesh: o, mat: o.material, flashMat });
      }
    });
    return true;
  } catch (_err) {
    return false;
  }
}
