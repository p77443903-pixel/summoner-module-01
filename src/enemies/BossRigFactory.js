import * as THREE from 'three';

/**
 * SUMMONER — Module 01: Articulated Boss Rig Factory (Figures 14 & 15)
 *  - The Dread Marshal (Bloodstone Courtyard)
 *  - The Soul Matriarch (Soul Prison)
 *  - The Abyssal Dragon (Ritual Chamber)
 *  - Final Demon Lord (Throne Hall — LOCKED Primary Victory Objective!)
 */

export function buildBossRig(bossId, materialLib) {
  const mat = materialLib.materials;
  const root = new THREE.Group();
  root.name = `Boss_${bossId}`;

  const obsidian = mat.obsidianMagma;
  const gold = mat.burnishedGold;
  const violetGlow = new THREE.MeshStandardMaterial({
    color: 0x4c1d95, emissive: 0xa855f7, emissiveIntensity: 2.2, roughness: 0.25, toneMapped: false,
  });
  const crimsonGlow = new THREE.MeshStandardMaterial({
    color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 2.35, roughness: 0.22, toneMapped: false,
  });
  const tatteredCrimson = new THREE.MeshStandardMaterial({
    color: 0x5c1118, emissive: 0x450a0a, emissiveIntensity: 0.45, roughness: 0.85, side: THREE.DoubleSide,
  });

  const refs = { body: new THREE.Group(), armR: null, armL: null, wingL: null, wingR: null, lanterns: [], sword: null, cape: null, auraRing: null };
  root.add(refs.body);
  const body = refs.body;

  if (bossId === 'dreadMarshal') {
    // Figure 14 Left — Hulking black-iron & tarnished-gold warlord with colossal siege warhammer
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.65, 1.85, 10), obsidian);
    torso.position.y = 2.65; body.add(torso);
    const chestGold = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), gold);
    chestGold.position.set(0, 2.75, 0.82); body.add(chestGold);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), obsidian);
    head.position.y = 3.95; body.add(head);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 5), gold);
      horn.position.set(s * 0.42, 4.38, 0); horn.rotation.z = s * -0.5; body.add(horn);
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), gold);
      pauldron.position.set(s * 1.18, 3.35, 0); body.add(pauldron);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 1.8, 8), obsidian);
      leg.position.set(s * 0.48, 0.9, 0); body.add(leg);
    }

    const armR = new THREE.Group(); armR.position.set(1.22, 3.15, 0); body.add(armR);
    armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.45, 8), obsidian).translateY(-0.7));
    // Colossal Siege Warhammer
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.6, 8), mat.darkBronze);
    haft.position.set(0, -1.2, 0.72); haft.rotation.x = Math.PI * 0.35; armR.add(haft);
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 0.85), obsidian);
    hammer.position.set(0, -0.2, 1.95); armR.add(hammer);
    const hammerTrim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 0.92), gold);
    hammerTrim.position.set(0, -0.2, 1.95); armR.add(hammerTrim);
    refs.armR = armR;

    const armL = new THREE.Group(); armL.position.set(-1.22, 3.15, 0); body.add(armL);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.45, 8), obsidian).translateY(-0.7));
    refs.armL = armL;
  } else if (bossId === 'soulMatriarch') {
    // Figure 14 Center — Levitating spectral sovereign with chained glowing soul lanterns
    body.position.y = 1.25;
    const gown = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.4, 12, 1, true), new THREE.MeshStandardMaterial({
      color: 0x1e1330, emissive: 0x3b0764, emissiveIntensity: 0.65, roughness: 0.8, side: THREE.DoubleSide,
    }));
    gown.position.y = 1.65; body.add(gown);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.32, 0.95, 10), obsidian);
    chest.position.y = 2.85; body.add(chest);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.55, 7, 1, true), violetGlow);
    crown.position.y = 3.92; body.add(crown);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45 }));
    head.position.y = 3.6; body.add(head);

    // Chained glowing soul lanterns orbiting Sovereign
    for (let i = 0; i < 3; i++) {
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), violetGlow);
      body.add(lantern);
      refs.lanterns.push(lantern);
    }
  } else if (bossId === 'abyssalDragon') {
    // Figure 14 Right — Winged obsidian dragon with crimson-purple molten wings
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 3.6, 10).rotateX(Math.PI * 0.42), obsidian);
    torso.position.y = 2.55; body.add(torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 2.2, 8).rotateX(-0.45), obsidian);
    neck.position.set(0, 3.95, 1.55); body.add(neck);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.85, 6).rotateX(Math.PI * 0.52), obsidian);
    head.position.set(0, 4.75, 2.55); body.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crimsonGlow);
      eye.position.set(s * 0.32, 4.88, 2.65); body.add(eye);
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), new THREE.MeshStandardMaterial({
        color: 0x260c1f, emissive: 0xa21caf, emissiveIntensity: 0.85, side: THREE.DoubleSide,
      }));
      wing.position.set(s * 3.1, 4.2, -0.2);
      wing.rotation.y = s * -0.25;
      body.add(wing);
      if (s > 0) refs.wingR = wing; else refs.wingL = wing;
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.48, 3.8, 6).rotateX(-Math.PI * 0.46), obsidian);
    tail.position.set(0, 1.35, -2.85); body.add(tail);
  } else {
    // === FINAL DEMON LORD (Figure 15 — LOCKED Primary Victory Objective!) ===
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.72, 2.35, 10), obsidian);
    torso.position.y = 3.25; body.add(torso);

    // Molten-gold abyssal plate core & chest ribs
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), crimsonGlow);
    core.scale.set(0.85, 1.3, 0.5);
    core.position.set(0, 3.35, 0.96); body.add(core);
    refs.core = core;

    // Horned Dark Sovereign Crown & glowing violet eyes
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), obsidian);
    head.position.y = 4.92; body.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), violetGlow);
      eye.position.set(s * 0.18, 4.95, 0.48); body.add(eye);
      const bigHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.55, 5), obsidian);
      bigHorn.position.set(s * 0.46, 5.72, -0.05); bigHorn.rotation.z = s * -0.45; body.add(bigHorn);
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 12).rotateX(Math.PI / 2), gold);
      goldBand.position.set(s * 0.35, 5.38, -0.05); body.add(goldBand);

      // Massive jagged obsidian-gold pauldrons
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.35, 6), obsidian);
      p.position.set(s * 1.48, 4.3, 0); p.rotation.z = s * -0.6; body.add(p);

      // Legs
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 2.25, 8), obsidian);
      leg.position.set(s * 0.58, 1.12, 0); body.add(leg);
    }

    // Tattered Crimson-Obsidian Sovereign Cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.2, 4, 8), tatteredCrimson);
    cape.position.set(0, 2.5, -0.95);
    body.add(cape); refs.cape = cape;

    // Right arm wielding Colossal Runic Crimson-Flame Greatsword!
    const armR = new THREE.Group(); armR.position.set(1.52, 3.85, 0); body.add(armR);
    armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.75, 8), obsidian).translateY(-0.85));
    const sword = new THREE.Group();
    const gsBlade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 4.4, 0.08), crimsonGlow);
    gsBlade.position.y = 2.0; sword.add(gsBlade);
    const gsGuard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.24), gold);
    sword.add(gsGuard);
    sword.position.set(0, -1.55, 0.65); sword.rotation.x = Math.PI * 0.38;
    armR.add(sword); refs.armR = armR; refs.sword = sword;

    const armL = new THREE.Group(); armL.position.set(-1.52, 3.85, 0); body.add(armL);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.75, 8), obsidian).translateY(-0.85));
    refs.armL = armL;

    // Glowing sovereign ground rune aura ring
    const aura = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.1, 32).rotateX(-Math.PI / 2), crimsonGlow);
    aura.position.y = 0.14;
    root.add(aura); refs.auraRing = aura;
  }

  root.traverse((o) => {
    if (o.isMesh && !o.material?.transparent) o.castShadow = true;
  });

  root.userData.refs = refs;
  return root;
}
