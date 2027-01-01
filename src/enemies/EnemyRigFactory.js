import { makeRimFlashMaterial } from '../graphics/RimFlash.js';
import * as THREE from 'three';

/**
 * SUMMONER — Module 01: Articulated 16-Enemy Bestiary Rig Factory (Pass C Upgrade)
 * ZERO flat untextured primitive mobs — beveled armor silhouettes, articulated shoulders,
 * elbows/legs, sculpted snouts/carapaces, curved bat wings, tattered capes, distinct weapons,
 * glowing cores/eyes, and full animation joint refs for the Aggressive Action-RPG AI FSM.
 */

function createBeveledBladeGeo(width, length, thickness) {
  const s = new THREE.Shape();
  s.moveTo(0, length);
  s.lineTo(width * 0.55, length * 0.72);
  s.lineTo(width * 0.42, 0);
  s.lineTo(-width * 0.42, 0);
  s.lineTo(-width * 0.55, length * 0.72);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
  g.translate(0, 0, -thickness * 0.5);
  return g;
}

function createWingGeo(span, height) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(span * 0.35, height * 0.9, span, height * 0.55);
  s.quadraticCurveTo(span * 0.78, height * 0.15, span * 0.85, -height * 0.25);
  s.quadraticCurveTo(span * 0.52, -height * 0.05, span * 0.44, -height * 0.45);
  s.quadraticCurveTo(span * 0.2, -height * 0.1, 0, -height * 0.35);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

// Shared cached material palette so spawning 16+ enemies creates minimal shader programs
let _cachedEnemyMats = null;
function getEnemyMaterials(mat) {
  if (_cachedEnemyMats) return _cachedEnemyMats;
  _cachedEnemyMats = {
    violetGlow: new THREE.MeshStandardMaterial({ color: 0x4c1d95, emissive: 0xa855f7, emissiveIntensity: 1.9, roughness: 0.3, toneMapped: false }),
    crimsonGlow: new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 2.0, roughness: 0.28, toneMapped: false }),
    wingMembrane: new THREE.MeshStandardMaterial({ color: 0x260c18, emissive: 0x7f1d1d, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.75 }),
    darkFur: new THREE.MeshStandardMaterial({ color: 0x211b29, bumpMap: mat.sacredGround.bumpMap, bumpScale: 0.1, roughness: 0.9 }),
    mossyStone: new THREE.MeshStandardMaterial({ color: 0x5c695b, normalMap: mat.templeStone.normalMap, roughnessMap: mat.templeStone.roughnessMap, roughness: 0.88 }),
    bonePlate: new THREE.MeshStandardMaterial({ color: 0xc2b29a, roughness: 0.68, metalness: 0.08 }),
    darkCloth: new THREE.MeshStandardMaterial({ color: 0x1a0e29, roughness: 0.86, side: THREE.DoubleSide }),
    shadowCloth: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }),
    crimsonCloth: new THREE.MeshStandardMaterial({ color: 0x54131c, roughness: 0.88, side: THREE.DoubleSide }),
    matteObsidian: new THREE.MeshStandardMaterial({ color: 0x18131f, roughness: 0.44, metalness: 0.62 }),
    hotIris: new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xffc861, emissiveIntensity: 2.5, roughness: 0.2, toneMapped: false }),
    ivoryFang: new THREE.MeshStandardMaterial({ color: 0xdfd2be, roughness: 0.48 }),
  };
  return _cachedEnemyMats;
}

export function buildEnemyRig(typeId, materialLib, charMat) {
  const mat = materialLib.materials;
  const em = getEnemyMaterials(mat);
  const root = new THREE.Group();
  root.name = `Enemy_${typeId}`;

  const body = new THREE.Group();
  root.add(body);
  const refs = {
    body, head: null, armL: null, armR: null, legL: null, legR: null,
    wingL: null, wingR: null, cape: null, orbs: [], core: null, beam: null,
    origMats: [],
  };

  // === A. SACRED LANDS (4 — Figure 10) ===
  if (typeId === 'corrupted_wolf') {
    const chest = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, -0.58), new THREE.Vector2(0.24, -0.45), new THREE.Vector2(0.27, 0.0),
      new THREE.Vector2(0.32, 0.38), new THREE.Vector2(0.18, 0.6), new THREE.Vector2(0, 0.62),
    ], 10).rotateX(Math.PI / 2), em.darkFur);
    chest.position.y = 0.68; body.add(chest);
    const spine = new THREE.Mesh(createBeveledBladeGeo(0.08, 0.9, 0.05).rotateX(-Math.PI / 2), em.violetGlow);
    spine.position.set(0, 0.96, -0.4); body.add(spine);
    const head = new THREE.Group(); head.position.set(0, 0.82, 0.62); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 6).rotateX(Math.PI * 0.54), em.darkFur).translateZ(0.22));
    for (const s of [-1, 1]) {
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 4), em.darkFur).translateX(s * 0.14).translateY(0.18));
      head.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), em.violetGlow).translateX(s * 0.1).translateY(0.05).translateZ(0.26));
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.68, 6).rotateX(-Math.PI * 0.62), em.darkFur);
    tail.position.set(0, 0.72, -0.78); body.add(tail);
    for (const s of [-1, 1]) {
      const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.042, 0.64, 6), em.darkFur);
      fLeg.position.set(s * 0.2, 0.32, 0.34); body.add(fLeg);
      const bLeg = fLeg.clone(); bLeg.position.z = -0.36; body.add(bLeg);
      if (s < 0) refs.legL = fLeg; else refs.legR = fLeg;
    }
  } else if (typeId === 'crystal_beetle') {
    const bodyBase = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8).scale(1.0, 0.52, 1.32), mat.darkIron);
    bodyBase.position.y = 0.44; body.add(bodyBase);
    // Layered sapphire crystal carapace plates
    for (const [zOff, sx, sy] of [[-0.28, 0.92, 0.68], [0.16, 1.02, 0.72]]) {
      const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 1).scale(sx, sy, 0.78), mat.sapphireCore);
      plate.position.set(0, 0.66, zOff); body.add(plate);
    }
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.78, 5).rotateX(Math.PI * 0.32), mat.burnishedGold);
    horn.position.set(0, 0.58, 1.02); body.add(horn);
    for (const s of [-1, 1]) {
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 4).rotateX(Math.PI * 0.45), mat.burnishedGold);
      mand.position.set(s * 0.22, 0.42, 0.9); mand.rotation.z = s * 0.35; body.add(mand);
      for (const lz of [-0.4, 0, 0.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.03, 0.56, 5), mat.darkBronze);
        leg.position.set(s * 0.62, 0.24, lz); leg.rotation.z = s * 0.58; body.add(leg);
      }
    }
  } else if (typeId === 'ancient_golem') {
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.02, 1).scale(1.18, 1.08, 0.84), em.mossyStone);
    torso.position.y = 2.02; body.add(torso);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat.sapphireCore);
    core.position.set(0, 2.02, 0.76); body.add(core); refs.core = core;
    const head = new THREE.Group(); head.position.set(0, 3.05, 0.12); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.52, 0.6), em.mossyStone));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.1), mat.sapphireCore).translateZ(0.3));
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), em.mossyStone);
      sh.position.set(s * 1.18, 2.65, 0); body.add(sh);
      const arm = new THREE.Group(); arm.position.set(s * 1.28, 2.35, 0); body.add(arm);
      arm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 1.75, 7), em.mossyStone).translateY(-0.85));
      arm.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), mat.burnishedGold).translateY(-1.68));
      if (s > 0) refs.armR = arm; else refs.armL = arm;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.28, 7), em.mossyStone);
      leg.position.set(s * 0.56, 0.64, 0); body.add(leg);
      if (s < 0) refs.legL = leg; else refs.legR = leg;
    }
  } else if (typeId === 'fallen_guardian') {
    buildArticulatedHumanoid(body, mat.ivoryMarble, mat.burnishedGold, em.crimsonGlow, em.crimsonCloth, 1.28, refs, true);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.5, 6), mat.darkBronze);
    pole.position.set(0.06, -0.1, 0.36); pole.rotation.x = 0.6; refs.armR.add(pole);
    const axe = new THREE.Mesh(createBeveledBladeGeo(0.45, 0.85, 0.05), em.crimsonGlow);
    axe.position.set(0.06, 0.72, 0.82); axe.rotation.x = 0.6; refs.armR.add(axe);
  }
  // === B. DEMON ARMY (6 — Figure 11) ===
  else if (typeId === 'demon_soldier') {
    buildArticulatedHumanoid(body, mat.obsidianMagma, mat.darkIron, em.crimsonGlow, em.crimsonCloth, 1.08, refs, true);
    const blade = new THREE.Mesh(createBeveledBladeGeo(0.18, 1.42, 0.04), em.crimsonGlow);
    blade.position.set(0, -0.55, 0.14); blade.rotation.x = Math.PI * 0.44; refs.armR.add(blade);
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.1, 6).rotateX(Math.PI / 2), mat.obsidianRock);
    buckler.position.set(-0.08, -0.35, 0.22); refs.armL.add(buckler);
  } else if (typeId === 'demon_archer') {
    buildArticulatedHumanoid(body, em.bonePlate, mat.darkIron, em.crimsonGlow, em.darkCloth, 0.96, refs, true);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.045, 6, 16, Math.PI), mat.darkBronze);
    bow.rotation.y = Math.PI / 2; bow.position.set(0, -0.12, 0.44); refs.armL.add(bow);
    const nock = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), em.crimsonGlow);
    nock.position.set(0, -0.12, 0.68); refs.armL.add(nock);
  } else if (typeId === 'demon_berserker') {
    buildArticulatedHumanoid(body, mat.obsidianMagma, mat.burnishedGold, em.crimsonGlow, em.crimsonCloth, 1.38, refs, true);
    for (const a of [refs.armR, refs.armL]) {
      const cleaver = new THREE.Mesh(createBeveledBladeGeo(0.32, 1.12, 0.08), em.crimsonGlow);
      cleaver.position.set(0, -0.58, 0.16); cleaver.rotation.x = Math.PI * 0.44; a.add(cleaver);
    }
  } else if (typeId === 'demon_mage') {
    buildLayeredCaster(body, em.darkCloth, mat.obsidianMagma, em.violetGlow, 1.02, refs);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.2, 6), mat.darkBronze);
    staff.position.set(0, -0.1, 0.34); refs.armR.add(staff);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), em.violetGlow);
    orb.position.set(0, 1.05, 0.34); refs.armR.add(orb); refs.core = orb;
  } else if (typeId === 'demon_flyer') {
    body.position.y = 2.35;
    buildArticulatedHumanoid(body, mat.obsidianMagma, mat.darkIron, em.crimsonGlow, null, 0.94, refs, true);
    const wGeo = createWingGeo(2.05, 1.15);
    for (const s of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(s * 0.28, 1.48, -0.18);
      const wing = new THREE.Mesh(wGeo, em.wingMembrane);
      if (s < 0) wing.scale.x = -1;
      wPivot.add(wing);
      body.add(wPivot);
      if (s > 0) refs.wingR = wPivot; else refs.wingL = wPivot;
    }
  } else if (typeId === 'demon_beast') {
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, -0.88), new THREE.Vector2(0.45, -0.68), new THREE.Vector2(0.48, 0.0),
      new THREE.Vector2(0.58, 0.56), new THREE.Vector2(0.32, 0.88), new THREE.Vector2(0, 0.92),
    ], 10).rotateX(Math.PI / 2), mat.obsidianMagma);
    torso.position.y = 0.92; body.add(torso);
    for (let i = -2; i <= 2; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.52, 4), em.crimsonGlow);
      spine.position.set(0, 1.44, i * 0.3); body.add(spine);
    }
    const head = new THREE.Group(); head.position.set(0, 1.05, 0.98); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0).scale(0.95, 0.78, 1.1), em.matteObsidian));
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 5).rotateX(Math.PI * 0.52), em.matteObsidian).translateZ(0.42));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.34), em.crimsonGlow).translateY(-0.14).translateZ(0.3));
    for (const s of [-1, 1]) {
      head.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.04), em.crimsonGlow).translateX(s * 0.18).translateY(0.1).translateZ(0.26).rotateZ(s * -0.32));
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.2, 4).rotateX(Math.PI), em.ivoryFang).translateX(s * 0.14).translateY(-0.1).translateZ(0.48));
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.56, 4).rotateX(-0.7), em.crimsonGlow).translateX(s * 0.24).translateY(0.26).translateZ(-0.08));
    }
    for (const s of [-1, 1]) {
      const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.84, 6), mat.obsidianMagma);
      fLeg.position.set(s * 0.38, 0.42, 0.52); body.add(fLeg);
      const bLeg = fLeg.clone(); bLeg.position.z = -0.56; body.add(bLeg);
      if (s < 0) refs.legL = fLeg; else refs.legR = fLeg;
    }
  }
  // === C. DEMON FORTRESS ELITES (6 — Figure 12) ===
  else if (typeId === 'abyss_knight') {
    buildArticulatedHumanoid(body, mat.obsidianMagma, mat.darkIron, em.violetGlow, em.darkCloth, 1.36, refs, true);
    const gs = new THREE.Mesh(createBeveledBladeGeo(0.26, 2.05, 0.06), em.violetGlow);
    gs.position.set(0, -0.58, 0.22); gs.rotation.x = Math.PI * 0.42; refs.armR.add(gs);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.16), mat.burnishedGold);
    guard.position.set(0, -0.58, 0.22); refs.armR.add(guard);
  } else if (typeId === 'soul_witch') {
    body.position.y = 0.55;
    buildLayeredCaster(body, em.darkCloth, mat.obsidianRock, em.violetGlow, 1.12, refs);
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), em.violetGlow);
      body.add(o); refs.orbs.push(o);
    }
  } else if (typeId === 'executioner') {
    buildArticulatedHumanoid(body, mat.darkIron, mat.obsidianMagma, em.crimsonGlow, em.crimsonCloth, 1.62, refs, false);
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.7, 7), mat.darkBronze);
    haft.position.set(0, -0.4, 0.42); haft.rotation.x = 0.3; refs.armR.add(haft);
    const axeHead = new THREE.Mesh(createBeveledBladeGeo(0.88, 0.95, 0.14).rotateZ(Math.PI / 2), em.crimsonGlow);
    axeHead.position.set(0.35, 0.65, 0.72); axeHead.rotation.x = 0.3; refs.armR.add(axeHead);
  } else if (typeId === 'shadow_stalker') {
    buildArticulatedHumanoid(body, em.shadowCloth, mat.obsidianRock, em.violetGlow, em.shadowCloth, 1.02, refs, false);
    for (const a of [refs.armR, refs.armL]) {
      const claw = new THREE.Mesh(createBeveledBladeGeo(0.11, 0.85, 0.03), em.violetGlow);
      claw.position.set(0, -0.48, 0.16); claw.rotation.x = Math.PI * 0.45; a.add(claw);
    }
  } else if (typeId === 'hellbeast') {
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, -1.2), new THREE.Vector2(0.68, -0.9), new THREE.Vector2(0.75, 0.0),
      new THREE.Vector2(0.86, 0.72), new THREE.Vector2(0.45, 1.25), new THREE.Vector2(0, 1.28),
    ], 10).rotateX(Math.PI / 2), mat.obsidianMagma);
    torso.position.y = 1.28; body.add(torso);
    const head = new THREE.Group(); head.position.set(0, 1.56, 1.38); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.54, 0).scale(0.96, 0.82, 1.1), em.matteObsidian));
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.92, 5).rotateX(Math.PI * 0.52), em.matteObsidian).translateZ(0.52));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.42), em.crimsonGlow).translateY(-0.18).translateZ(0.36));
    for (const s of [-1, 1]) {
      head.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.05), em.hotIris).translateX(s * 0.24).translateY(0.14).translateZ(0.34).rotateZ(s * -0.34));
      head.add(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 4).rotateX(Math.PI), em.ivoryFang).translateX(s * 0.18).translateY(-0.12).translateZ(0.62));
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.18, 5), em.crimsonGlow);
      horn.position.set(s * 0.4, 0.46, -0.14); horn.rotation.z = s * -0.46; horn.rotation.x = -0.38; head.add(horn);
      const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 1.12, 7), mat.obsidianMagma);
      fLeg.position.set(s * 0.54, 0.56, 0.74); body.add(fLeg);
      const bLeg = fLeg.clone(); bLeg.position.z = -0.78; body.add(bLeg);
      if (s < 0) refs.legL = fLeg; else refs.legR = fLeg;
    }
  } else if (typeId === 'soul_watcher') {
    body.position.y = 2.6;
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 1), em.violetGlow);
    body.add(eye); refs.core = eye;
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75 + i * 0.24, 0.06, 6, 20), mat.obsidianMagma);
      ring.rotation.set(i * 0.8, i * 1.1, 0);
      body.add(ring); refs.orbs.push(ring);
    }
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 12, 10, 1, true).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    beam.position.set(0, -0.5, 6.2);
    body.add(beam); refs.beam = beam;
  }

  root.traverse((o) => {
    if (o.isMesh && !o.material?.transparent) {
      o.castShadow = false;
      o.receiveShadow = true;
      let flashMat = o.material;
      if (o.material && o.material.isMeshStandardMaterial) {
        flashMat = makeRimFlashMaterial(o.material, 0xffb866);
      }
      refs.origMats.push({ mesh: o, mat: o.material, flashMat });
    }
  });

  root.userData.refs = refs;
  return root;
}

function buildArticulatedHumanoid(body, plateMat, trimMat, glowMat, capeMat, scale, refs, horned = false) {
  const hips = new THREE.Group();
  hips.scale.setScalar(scale);
  hips.position.y = 0.96 * scale;
  body.add(hips);

  // Tapered beveled cuirass & waist fauld
  const cuirass = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.05), new THREE.Vector2(0.18, 0.02), new THREE.Vector2(0.26, 0.34),
    new THREE.Vector2(0.3, 0.52), new THREE.Vector2(0.14, 0.58),
  ], 10), plateMat);
  hips.add(cuirass);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 8), trimMat);
  belt.position.y = 0.02; hips.add(belt);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), glowMat);
  core.position.set(0, 0.35, 0.24); hips.add(core);

  // Sculpted angular horned skull-helm with brow visor, twin glowing eyes & jaw plate
  const head = new THREE.Group();
  head.position.y = 0.72;
  hips.add(head);
  refs.head = head;
  head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.155, 0).scale(0.94, 1.1, 0.96), plateMat));
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.085, 0.09), trimMat).translateY(-0.085).translateZ(0.11));
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), trimMat).translateY(0.0).translateZ(0.15));
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.032), glowMat);
    eye.position.set(s * 0.062, 0.026, 0.145);
    eye.rotation.z = s * -0.34;
    head.add(eye);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.04), trimMat).translateX(s * 0.064).translateY(0.056).translateZ(0.146).rotateZ(s * -0.34));
  }
  if (horned) {
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.2, 4), trimMat).translateY(0.19).translateZ(0.08).rotateX(0.32));
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.36, 5), trimMat);
      h.position.set(s * 0.13, 0.19, -0.02); h.rotation.z = s * -0.52; h.rotation.x = -0.22; head.add(h);
      const h2 = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.2, 4), glowMat);
      h2.position.set(s * 0.22, 0.26, -0.06); h2.rotation.z = s * -0.78; head.add(h2);
    }
  }

  // Sculpted pauldrons & articulated arms
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.32, 0.48, 0);
    hips.add(arm);
    arm.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0).scale(1.15, 0.85, 1.0), trimMat));
    arm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.56, 7), plateMat).translateY(-0.28));
    if (s > 0) refs.armR = arm; else refs.armL = arm;
  }

  // Tattered cape
  if (capeMat) {
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.08, 2, 4), capeMat);
    cape.position.set(0, 0.04, -0.24);
    cape.rotation.x = 0.14;
    hips.add(cape);
    refs.cape = cape;
  }

  // Articulated legs & armored boots
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.13, -0.02, 0);
    hips.add(leg);
    leg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.86, 7), plateMat).translateY(-0.42));
    leg.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.2), trimMat).translateY(-0.84).translateZ(0.05));
    if (s < 0) refs.legL = leg; else refs.legR = leg;
  }
}

function buildLayeredCaster(body, robeMat, trimMat, glowMat, scale, refs) {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  body.add(g);
  const skirt = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.54, 0), new THREE.Vector2(0.42, 0.45),
    new THREE.Vector2(0.24, 0.98), new THREE.Vector2(0.32, 1.38), new THREE.Vector2(0.12, 1.54),
  ], 12), robeMat);
  g.add(skirt);
  const mantle = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.075, 6, 14).rotateX(Math.PI / 2), trimMat);
  mantle.position.y = 1.38; g.add(mantle);
  const head = new THREE.Group(); head.position.y = 1.72; g.add(head); refs.head = head;
  head.add(new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.46, 8), robeMat));
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.1), trimMat).translateY(-0.08).translateZ(0.08));
  for (const s of [-1, 1]) {
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.026, 0.03), glowMat).translateX(s * 0.058).translateY(-0.04).translateZ(0.145).rotateZ(s * -0.32));
  }
  head.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), glowMat).translateY(0.06).translateZ(0.16));
  const armR = new THREE.Group(); armR.position.set(0.36, 1.3, 0); g.add(armR);
  const armL = new THREE.Group(); armL.position.set(-0.36, 1.3, 0); g.add(armL);
  refs.armR = armR; refs.armL = armL;
}
