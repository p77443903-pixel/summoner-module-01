import * as THREE from 'three';

/**
 * SUMMONER — Module 01: Fantasy Weapon Forge (Figure 2 — VA-M01-009 LOCKED)
 * Strictly 100% high-fantasy royal craftsmanship — zero modern ballistic firearms.
 */

/**
 * Royal Divine Longsword (GOD Primary Weapon)
 * Tapered beveled rune-etched blade, glowing sapphire fuller, winged burnished
 * gold crossguard, sapphire centerpiece gem, ivory-wrapped hilt & faceted pommel.
 */
export function buildRoyalDivineSword(mat, charMat) {
  const sword = new THREE.Group();
  sword.name = 'RoyalDivineLongsword';

  // Faceted Pommel (gold cradle + glowing sapphire crystal)
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), mat.burnishedGold);
  pommel.scale.set(0.85, 1.15, 0.7);
  pommel.position.y = -0.22;
  sword.add(pommel);

  const pommelGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), mat.sapphireCore);
  pommelGem.position.set(0, -0.22, 0.028);
  sword.add(pommelGem);

  // Ivory-wrapped fluted grip with golden wire collars
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.24, 12), mat.ivoryEnamel);
  grip.position.y = -0.07;
  sword.add(grip);

  for (const ry of [-0.16, -0.07, 0.02]) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.034, 0.008, 8, 16).rotateX(Math.PI / 2),
      mat.goldTrim
    );
    collar.position.y = ry;
    sword.add(collar);
  }

  // Sculpted Winged Crossguard (ExtrudeGeometry)
  const guardShape = new THREE.Shape();
  guardShape.moveTo(0, 0.06);
  guardShape.lineTo(0.09, 0.03);
  guardShape.quadraticCurveTo(0.22, 0.08, 0.28, 0.14);
  guardShape.lineTo(0.22, 0.01);
  guardShape.quadraticCurveTo(0.14, -0.04, 0.06, -0.05);
  guardShape.lineTo(0, -0.08);
  guardShape.lineTo(-0.06, -0.05);
  guardShape.quadraticCurveTo(-0.14, -0.04, -0.22, 0.01);
  guardShape.lineTo(-0.28, 0.14);
  guardShape.quadraticCurveTo(-0.22, 0.08, -0.09, 0.03);
  guardShape.closePath();

  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, -0.023);
  const guard = new THREE.Mesh(guardGeo, mat.burnishedGold);
  guard.position.y = 0.08;
  guard.castShadow = true;
  sword.add(guard);

  // Inset Sapphire Centerpiece Gem (front & back)
  for (const side of [-1, 1]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), mat.sapphireCore);
    gem.scale.set(0.78, 1.25, 0.45);
    gem.position.set(0, 0.095, side * 0.036);
    sword.add(gem);
  }

  // Tapered Beveled Longsword Blade
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.068, 0);
  bladeShape.lineTo(0.068, 0);
  bladeShape.lineTo(0.056, 0.88);
  bladeShape.lineTo(0, 1.24);
  bladeShape.lineTo(-0.056, 0.88);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.011,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0, -0.007);
  const blade = new THREE.Mesh(bladeGeo, charMat.bladeSteel);
  blade.position.y = 0.13;
  blade.castShadow = true;
  sword.add(blade);

  // Glowing Sapphire Rune Fuller Strip
  const fullerGeo = new THREE.BoxGeometry(0.022, 0.82, 0.042);
  const fuller = new THREE.Mesh(fullerGeo, mat.sapphireCore);
  fuller.position.y = 0.56;
  sword.add(fuller);

  // Golden Ricasso collar
  const ricasso = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.08, 0.044), mat.goldTrim);
  ricasso.position.y = 0.16;
  sword.add(ricasso);

  // Tip glow locator for ribbon VFX
  const tip = new THREE.Object3D();
  tip.position.set(0, 1.38, 0);
  sword.add(tip);
  sword.userData.tip = tip;

  return sword;
}

/**
 * Matching Scabbard for GOD's Diagonal Back Socket
 */
export function buildRoyalScabbard(mat) {
  const scabbard = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.072, 0);
  shape.lineTo(0.072, 0);
  shape.lineTo(0.058, 0.92);
  shape.lineTo(0, 1.12);
  shape.lineTo(-0.058, 0.92);
  shape.closePath();

  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006 }).translate(0, 0, -0.02),
    mat.royalFabric
  );
  body.castShadow = true;
  scabbard.add(body);

  for (const [yy, w] of [[0.04, 0.16], [0.5, 0.135], [0.92, 0.118]]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.062), mat.burnishedGold);
    band.position.y = yy;
    scabbard.add(band);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), mat.sapphireGlowSoft);
  gem.position.set(0, 0.5, 0.032);
  scabbard.add(gem);
  return scabbard;
}

/**
 * Royal Arcane Dual Pistol (Figure 2 — ornate fantasy sidearm, ivory grip,
 * burnished gold filigree barrel, glowing sapphire crystal energy chamber)
 */
export function buildRoyalArcanePistol(mat, charMat) {
  const pistol = new THREE.Group();
  pistol.name = 'RoyalArcanePistol';

  // Curved Ornate Ivory Grip
  const gripShape = new THREE.Shape();
  gripShape.moveTo(0, 0);
  gripShape.lineTo(0.065, 0.015);
  gripShape.quadraticCurveTo(0.055, -0.1, 0.09, -0.2);
  gripShape.quadraticCurveTo(0.06, -0.24, 0.02, -0.21);
  gripShape.quadraticCurveTo(-0.015, -0.12, -0.01, -0.01);
  gripShape.closePath();

  const grip = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gripShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006 }).translate(0, 0, -0.02),
    mat.ivoryEnamel
  );
  grip.position.set(-0.02, 0.01, 0);
  grip.rotation.z = -0.28;
  pistol.add(grip);

  // Gold Grip Pommel Cap
  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), mat.burnishedGold);
  cap.position.set(0.02, -0.2, 0);
  pistol.add(cap);

  // Receiver Frame (Burnished Gold)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.088, 0.056), mat.burnishedGold);
  frame.position.set(0.09, 0.055, 0);
  pistol.add(frame);

  // Glowing Sapphire Crystal Arcane Energy Chamber (rotates on reload!)
  const chamber = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.095, 8).rotateZ(Math.PI / 2),
    mat.sapphireCore
  );
  chamber.position.set(0.105, 0.058, 0);
  pistol.add(chamber);
  pistol.userData.chamber = chamber;

  // Gold cage bars framing crystal chamber
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 6).rotateZ(Math.PI / 2), mat.goldTrim);
    bar.position.set(0.105, 0.058 + Math.sin(a) * 0.044, Math.cos(a) * 0.044);
    pistol.add(bar);
  }

  // Ornate Fluted Ivory-and-Gold Barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.032, 0.28, 8).rotateZ(Math.PI / 2),
    mat.ivoryEnamel
  );
  barrel.position.set(0.28, 0.072, 0);
  pistol.add(barrel);

  const goldRail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.034), mat.goldTrim);
  goldRail.position.set(0.28, 0.096, 0);
  pistol.add(goldRail);

  // Decorative Muzzle Rune Ring
  const muzzleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.031, 0.008, 8, 16).rotateY(Math.PI / 2),
    mat.goldTrim
  );
  muzzleRing.position.set(0.42, 0.072, 0);
  pistol.add(muzzleRing);

  // Curved Ornamental Hammer & Trigger Guard
  const triggerGuard = new THREE.Mesh(
    new THREE.TorusGeometry(0.038, 0.006, 6, 12, Math.PI * 1.1),
    mat.burnishedGold
  );
  triggerGuard.position.set(0.085, -0.002, 0);
  triggerGuard.rotation.z = Math.PI * 0.95;
  pistol.add(triggerGuard);

  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.055, 0.02), mat.goldTrim);
  hammer.position.set(-0.005, 0.1, 0);
  hammer.rotation.z = 0.45;
  pistol.add(hammer);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.45, 0.072, 0);
  pistol.add(muzzle);
  pistol.userData.muzzle = muzzle;

  // Rotate cleanly so barrel points along local +Z forward
  pistol.rotation.y = -Math.PI / 2;
  return pistol;
}

/**
 * Ally 2 — Vanguard Warden Warhammer & Royal Shield (Figure 3 left)
 */
export function buildVanguardHammer(mat, charMat) {
  const hammer = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.48, 10), mat.darkBronze);
  shaft.position.y = 0.62;
  hammer.add(shaft);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.24), charMat.vanguardSteel);
  head.position.y = 1.24;
  head.castShadow = true;
  hammer.add(head);

  for (const sx of [-0.22, 0.22]) {
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.05, 6).rotateZ(Math.PI / 2), mat.burnishedGold);
    face.position.set(sx, 1.24, 0);
    hammer.add(face);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), mat.burnishedGold);
  core.position.y = 1.4;
  hammer.add(core);
  return hammer;
}

export function buildVanguardShield(mat, charMat) {
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.42);
  shieldShape.lineTo(0.28, 0.34);
  shieldShape.quadraticCurveTo(0.32, -0.08, 0, -0.42);
  shieldShape.quadraticCurveTo(-0.32, -0.08, -0.28, 0.34);
  shieldShape.closePath();

  const shield = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shieldShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012 }).translate(0, 0, -0.02),
    charMat.vanguardSteel
  );
  plate.castShadow = true;
  shield.add(plate);

  const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), mat.burnishedGold);
  boss.scale.set(0.9, 1.2, 0.5);
  boss.position.set(0, 0.04, 0.036);
  shield.add(boss);

  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), mat.sapphireGlowSoft);
  gem.position.set(0, 0.04, 0.068);
  shield.add(gem);
  return shield;
}

/**
 * Ally 3 — Arcane Weaver Crystal Staff (Figure 3 top-right)
 */
export function buildArcaneStaff(mat) {
  const staff = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.85, 10), mat.darkBronze);
  pole.position.y = 0.85;
  staff.add(pole);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 24), mat.burnishedGold);
  ring.position.y = 1.88;
  staff.add(ring);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), mat.sapphireCore);
  crystal.scale.set(0.75, 1.4, 0.75);
  crystal.position.y = 1.88;
  staff.add(crystal);
  staff.userData.crystal = crystal;
  return staff;
}

/**
 * Ally 4 — Blade Runner Twin Curved Fantasy Daggers (Figure 3 right)
 */
export function buildTwinDagger(mat, charMat) {
  const d = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.16, 8), mat.darkBronze);
  d.add(grip);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.024, 0.032), mat.burnishedGold);
  guard.position.y = 0.085;
  d.add(guard);

  const s = new THREE.Shape();
  s.moveTo(-0.028, 0);
  s.lineTo(0.028, 0);
  s.quadraticCurveTo(0.055, 0.25, 0.0, 0.52);
  s.quadraticCurveTo(-0.012, 0.25, -0.028, 0);
  const blade = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004 }).translate(0, 0, -0.005),
    charMat.bladeSteel
  );
  blade.position.y = 0.095;
  d.add(blade);
  return d;
}
