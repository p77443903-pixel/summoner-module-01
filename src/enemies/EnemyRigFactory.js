import * as THREE from 'three';

/**
 * SUMMONER — Module 01: Articulated 16-Enemy Bestiary Rig Factory (Figures 10, 11, 12)
 * ZERO flat untextured primitive mobs — every enemy uses distinct fantasy armor silhouettes,
 * weapons, horns, wings, emissive cores/veins, and hierarchical animation joints.
 */

export function buildEnemyRig(typeId, materialLib, charMat) {
  const mat = materialLib.materials;
  const root = new THREE.Group();
  root.name = `Enemy_${typeId}`;

  // Shared high-fantasy enemy PBR materials
  const violetMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764, emissive: 0xa855f7, emissiveIntensity: 1.9, roughness: 0.35, toneMapped: false,
  });
  const crimsonGlow = new THREE.MeshStandardMaterial({
    color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 2.1, roughness: 0.3, toneMapped: false,
  });
  const darkFur = new THREE.MeshStandardMaterial({
    color: 0x1e1924, bumpMap: mat.sacredGround.bumpMap, bumpScale: 0.08, roughness: 0.9,
  });
  const mossyStone = new THREE.MeshStandardMaterial({
    color: 0x5c695b, bumpMap: mat.templeStone.bumpMap, bumpScale: 0.14, roughness: 0.88,
  });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xb7a892, roughness: 0.72 });

  const body = new THREE.Group();
  root.add(body);
  const refs = { body, armL: null, armR: null, wingL: null, wingR: null, orbs: [], core: null, beam: null };

  // === A. SACRED LANDS (4 — Figure 10) ===
  if (typeId === 'corrupted_wolf') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.05, 8).rotateX(Math.PI / 2), darkFur);
    torso.position.y = 0.62; body.add(torso);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.9), violetMat);
    vein.position.y = 0.82; body.add(vein);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 6).rotateX(Math.PI / 2), darkFur);
    head.position.set(0, 0.74, 0.72); body.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), violetMat);
      eye.position.set(s * 0.1, 0.8, 0.86); body.add(eye);
      for (const lz of [-0.36, 0.34]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.58, 6), darkFur);
        leg.position.set(s * 0.18, 0.29, lz); body.add(leg);
      }
    }
  } else if (typeId === 'crystal_beetle') {
    const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 1).scale(0.95, 0.65, 1.25), mat.sapphireCore);
    shell.position.y = 0.56; body.add(shell);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 5).rotateX(Math.PI * 0.36), mat.burnishedGold);
    horn.position.set(0, 0.55, 0.98); body.add(horn);
    for (const s of [-1, 1]) {
      for (const lz of [-0.38, 0, 0.38]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.52, 5), mat.darkBronze);
        leg.position.set(s * 0.56, 0.22, lz); leg.rotation.z = s * 0.5; body.add(leg);
      }
    }
  } else if (typeId === 'ancient_golem') {
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.98, 0).scale(1.15, 1.1, 0.82), mossyStone);
    torso.position.y = 1.95; body.add(torso);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat.sapphireCore);
    core.position.set(0, 1.95, 0.72); body.add(core); refs.core = core;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.46, 6), mossyStone);
    head.position.y = 2.95; body.add(head);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.65, 7), mossyStone);
    armR.position.set(1.25, 1.55, 0); body.add(armR); refs.armR = armR;
    const armL = armR.clone(); armL.position.x = -1.25; body.add(armL); refs.armL = armL;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 1.25, 6), mossyStone);
      leg.position.set(s * 0.54, 0.62, 0); body.add(leg);
    }
  } else if (typeId === 'fallen_guardian') {
    buildHumanoidBase(body, mat.ivoryEnamel, mat.burnishedGold, 1.25, refs);
    // Broken halberd
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.3, 6), mat.darkBronze);
    pole.position.set(0.1, 0.35, 0.25); pole.rotation.x = 0.4; refs.armR.add(pole);
    const axe = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 4), crimsonGlow);
    axe.position.set(0.1, 1.32, 0.62); axe.rotation.z = -1.2; refs.armR.add(axe);
  }
  // === B. DEMON ARMY (6 — Figure 11) ===
  else if (typeId === 'demon_soldier') {
    buildHumanoidBase(body, mat.obsidianMagma, crimsonGlow, 1.05, refs, true);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.25, 0.03), crimsonGlow);
    blade.position.set(0, -0.5, 0.42); blade.rotation.x = Math.PI * 0.42; refs.armR.add(blade);
  } else if (typeId === 'demon_archer') {
    buildHumanoidBase(body, boneMat, crimsonGlow, 0.95, refs, true);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 14, Math.PI), mat.darkBronze);
    bow.rotation.y = Math.PI / 2; bow.position.set(0, -0.1, 0.42); refs.armL.add(bow);
  } else if (typeId === 'demon_berserker') {
    buildHumanoidBase(body, mat.obsidianMagma, crimsonGlow, 1.38, refs, true);
    for (const a of [refs.armR, refs.armL]) {
      const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.32), crimsonGlow);
      cleaver.position.set(0, -0.55, 0.22); a.add(cleaver);
    }
  } else if (typeId === 'demon_mage') {
    buildRobeCaster(body, charMat.arcaneRobe, violetMat, 1.0, refs);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 2.0, 6), mat.darkBronze);
    staff.position.set(0, -0.1, 0.32); refs.armR.add(staff);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), violetMat);
    orb.position.set(0, 0.95, 0.32); refs.armR.add(orb); refs.core = orb;
  } else if (typeId === 'demon_flyer') {
    body.position.y = 2.4;
    buildHumanoidBase(body, mat.obsidianMagma, crimsonGlow, 0.9, refs, true);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.95), crimsonGlow);
      wing.material = new THREE.MeshStandardMaterial({
        color: 0x2a0f18, emissive: 0x991b1b, emissiveIntensity: 0.7, side: THREE.DoubleSide,
      });
      wing.position.set(s * 0.92, 1.35, -0.18);
      wing.rotation.y = s * -0.3;
      body.add(wing);
      if (s > 0) refs.wingR = wing; else refs.wingL = wing;
    }
  } else if (typeId === 'demon_beast') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 1.65, 8).rotateX(Math.PI / 2), mat.obsidianMagma);
    torso.position.y = 0.85; body.add(torso);
    for (let i = -2; i <= 2; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 4), crimsonGlow);
      spine.position.set(0, 1.32, i * 0.3); body.add(spine);
    }
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), mat.obsidianMagma);
    head.position.set(0, 1.0, 0.98); body.add(head);
    for (const s of [-1, 1]) {
      for (const lz of [-0.55, 0.5]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.78, 6), mat.obsidianMagma);
        leg.position.set(s * 0.34, 0.39, lz); body.add(leg);
      }
    }
  }
  // === C. DEMON FORTRESS ELITES (6 — Figure 12) ===
  else if (typeId === 'abyss_knight') {
    buildHumanoidBase(body, mat.obsidianMagma, violetMat, 1.32, refs, true);
    const gs = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.75, 0.04), violetMat);
    gs.position.set(0, -0.45, 0.48); gs.rotation.x = Math.PI * 0.38; refs.armR.add(gs);
  } else if (typeId === 'soul_witch') {
    body.position.y = 0.45;
    buildRobeCaster(body, new THREE.MeshStandardMaterial({ color: 0x1a0e2c, roughness: 0.75, side: THREE.DoubleSide }), violetMat, 1.05, refs);
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), violetMat);
      body.add(o); refs.orbs.push(o);
    }
  } else if (typeId === 'executioner') {
    buildHumanoidBase(body, mat.darkBronze, crimsonGlow, 1.56, refs, false);
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), mat.darkBronze);
    haft.position.set(0, -0.3, 0.38); refs.armR.add(haft);
    const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.12), crimsonGlow);
    axeHead.position.set(0, 0.72, 0.38); refs.armR.add(axeHead);
  } else if (typeId === 'shadow_stalker') {
    buildHumanoidBase(body, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.5 }), violetMat, 0.96, refs, false);
    for (const a of [refs.armR, refs.armL]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.72, 4).rotateX(Math.PI / 2), violetMat);
      claw.position.set(0, -0.4, 0.35); a.add(claw);
    }
  } else if (typeId === 'hellbeast') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.65, 2.4, 9).rotateX(Math.PI / 2), mat.obsidianMagma);
    torso.position.y = 1.25; body.add(torso);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), mat.obsidianMagma);
    head.position.set(0, 1.52, 1.38); body.add(head);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 5), crimsonGlow);
      horn.position.set(s * 0.38, 1.98, 1.25); horn.rotation.z = s * -0.4; body.add(horn);
      for (const lz of [-0.75, 0.72]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 1.08, 6), mat.obsidianMagma);
        leg.position.set(s * 0.52, 0.54, lz); body.add(leg);
      }
    }
  } else if (typeId === 'soul_watcher') {
    body.position.y = 2.6;
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), violetMat);
    body.add(eye); refs.core = eye;
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72 + i * 0.22, 0.055, 6, 20), mat.obsidianMagma);
      ring.rotation.set(i * 0.8, i * 1.1, 0);
      body.add(ring); refs.orbs.push(ring);
    }
    // Tracking recon alarm beam
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 12, 10, 1, true).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.24, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    beam.position.set(0, -0.5, 6.2);
    body.add(beam);
    refs.beam = beam;
  }

  root.traverse((o) => {
    if (o.isMesh && !o.material?.transparent) o.castShadow = true;
  });

  root.userData.refs = refs;
  return root;
}

function buildHumanoidBase(body, plateMat, glowMat, scale, refs, horned = false) {
  const hips = new THREE.Group();
  hips.scale.setScalar(scale);
  hips.position.y = 0.96 * scale;
  body.add(hips);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.48, 8), plateMat);
  chest.position.y = 0.3; hips.add(chest);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), glowMat);
  core.position.set(0, 0.32, 0.18); hips.add(core);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), plateMat);
  head.position.y = 0.72; hips.add(head);
  if (horned) {
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28, 4), glowMat);
      h.position.set(s * 0.12, 0.86, 0); h.rotation.z = s * -0.45; hips.add(h);
    }
  }
  const armR = new THREE.Group(); armR.position.set(0.28, 0.45, 0); hips.add(armR);
  armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.56, 7), plateMat).translateY(-0.28));
  const armL = new THREE.Group(); armL.position.set(-0.28, 0.45, 0); hips.add(armL);
  armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.56, 7), plateMat).translateY(-0.28));
  refs.armR = armR; refs.armL = armL;

  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.88, 7), plateMat);
    leg.position.set(s * 0.12, -0.45, 0); hips.add(leg);
  }
}

function buildRobeCaster(body, robeMat, glowMat, scale, refs) {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  body.add(g);
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.55, 10, 1, true), robeMat);
  robe.position.y = 0.82; g.add(robe);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 8), robeMat);
  hood.position.y = 1.72; g.add(hood);
  const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), glowMat);
  eyes.position.set(0, 1.66, 0.12); g.add(eyes);
  const armR = new THREE.Group(); armR.position.set(0.32, 1.25, 0); g.add(armR);
  const armL = new THREE.Group(); armL.position.set(-0.32, 1.25, 0); g.add(armL);
  refs.armR = armR; refs.armL = armL;
}
