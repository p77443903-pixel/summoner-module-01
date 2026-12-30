import * as THREE from 'three';

/**
 * SUMMONER — Module 01: AAA Articulated Boss Rig Factory (Pass C Upgrade)
 * ZERO lava-boxes or purple-cones! Every boss features sculpted beveled armor plates,
 * ornate weapons, flowing capes/shrouds, multi-segment wings, crowns, glowing cores,
 * and full animation joints for aggressive FSM telegraphing, stagger kneel & Phase 4 wings!
 *  - The Dread Marshal (Bloodstone Courtyard)
 *  - The Soul Matriarch (Ritual Chamber)
 *  - The Abyssal Dragon (Spire Overlook / Soul Prison terrace)
 *  - Final Demon Lord (Throne Hall — 4-Phase Sovereign + Phase 4 Unfurling Wings!)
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

export function buildBossRig(bossId, materialLib) {
  const mat = materialLib.materials;
  const root = new THREE.Group();
  root.name = `Boss_${bossId}`;

  const obsidian = mat.obsidianMagma;
  const darkRock = mat.obsidianRock;
  const gold = mat.burnishedGold;
  const iron = mat.darkIron;
  const violetGlow = new THREE.MeshStandardMaterial({
    color: 0x4c1d95, emissive: 0xa855f7, emissiveIntensity: 2.1, roughness: 0.24, toneMapped: false,
  });
  const crimsonGlow = new THREE.MeshStandardMaterial({
    color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 2.25, roughness: 0.22, toneMapped: false,
  });
  const wingMembrane = new THREE.MeshStandardMaterial({
    color: 0x260919, emissive: 0x991b1b, emissiveIntensity: 0.65, side: THREE.DoubleSide, roughness: 0.72,
  });
  const violetWingMat = new THREE.MeshStandardMaterial({
    color: 0x240b2b, emissive: 0xa21caf, emissiveIntensity: 0.78, side: THREE.DoubleSide, roughness: 0.7,
  });
  const tatteredCrimson = new THREE.MeshStandardMaterial({
    color: 0x561119, emissive: 0x3b080b, emissiveIntensity: 0.35, roughness: 0.86, side: THREE.DoubleSide,
  });
  const hitFlashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const refs = {
    body: new THREE.Group(), head: null, armR: null, armL: null,
    legL: null, legR: null, wingL: null, wingR: null, tail: null,
    lanterns: [], sword: null, cape: null, core: null, auraRing: null,
    hitFlashMat, origMats: [],
  };
  root.add(refs.body);
  const body = refs.body;

  if (bossId === 'dreadMarshal') {
    // === BOSS 1: THE DREAD MARSHAL — Towering Horned Obsidian Warlord (Molten Greatsword + Spiked Fortress Shield!) ===
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.72, 0.22), new THREE.Vector2(0.95, 0.82),
      new THREE.Vector2(1.16, 1.55), new THREE.Vector2(0.65, 1.98), new THREE.Vector2(0, 2.02),
    ], 14), obsidian);
    torso.position.y = 1.78; body.add(torso);

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0).scale(0.85, 1.25, 0.45), crimsonGlow);
    chestCore.position.set(0, 2.86, 0.92); body.add(chestCore); refs.core = chestCore;

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.88, 0.36, 10), gold);
    belt.position.y = 1.88; body.add(belt);

    // Sculpted Horned Greathelm
    const head = new THREE.Group(); head.position.set(0, 4.1, 0.05); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), darkRock));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.12), crimsonGlow).translateY(0.05).translateZ(0.44));
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.15, 6), gold);
      horn.position.set(s * 0.45, 0.42, -0.04); horn.rotation.z = s * -0.58; head.add(horn);
      // Flanged spiked pauldrons
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.64, 0).scale(1.15, 0.88, 1.0), obsidian);
      pauldron.position.set(s * 1.28, 3.45, 0); body.add(pauldron);
      const pSpike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 5), gold);
      pSpike.position.set(s * 1.56, 3.92, 0); pSpike.rotation.z = s * -0.45; body.add(pSpike);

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
    // === BOSS 2: THE SOUL MATRIARCH — Levitating Necromantic Sovereign (7-Shard Crown, Lanterns & Ritual Staff!) ===
    body.position.y = 1.2;
    const gown = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(1.45, 0), new THREE.Vector2(1.12, 0.85), new THREE.Vector2(0.72, 1.75),
      new THREE.Vector2(0.38, 2.45), new THREE.Vector2(0.52, 3.05), new THREE.Vector2(0.2, 3.22),
    ], 16), new THREE.MeshStandardMaterial({
      color: 0x1b102c, emissive: 0x3b0764, emissiveIntensity: 0.48, roughness: 0.82, side: THREE.DoubleSide,
    }));
    body.add(gown);

    // Ornate corseted gold mantle & glowing heart gem
    const mantle = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.12, 8, 18).rotateX(Math.PI / 2), gold);
    mantle.position.y = 3.02; body.add(mantle);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), violetGlow);
    core.position.set(0, 2.75, 0.48); body.add(core); refs.core = core;

    const head = new THREE.Group(); head.position.y = 3.55; body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12).scale(0.88, 1.08, 0.94), new THREE.MeshStandardMaterial({ color: 0xc8d2e0, roughness: 0.42 })));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.06), violetGlow).translateY(0.03).translateZ(0.24));

    // Floating Crown of 7 Violet Soul-Shards
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0).scale(0.6, 1.9, 0.6), violetGlow);
      shard.position.set(Math.cos(a) * 0.56, 0.48 + Math.sin(i * 1.4) * 0.08, Math.sin(a) * 0.56);
      head.add(shard);
    }

    // Glowing Necromantic Ritual Staff in right arm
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

    // 3 Orbiting Chained Spirit Lanterns
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Group();
      l.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 6, 10), gold));
      l.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), violetGlow));
      body.add(l);
      refs.lanterns.push(l);
    }
  } else if (bossId === 'abyssalDragon') {
    // === BOSS 3: THE ABYSSAL DRAGON — Winged Obsidian Draconic Boss (Horns, Jaw, Molten Core, Tail Whip!) ===
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, -1.9), new THREE.Vector2(0.88, -1.4), new THREE.Vector2(1.25, -0.4),
      new THREE.Vector2(1.42, 0.65), new THREE.Vector2(0.95, 1.65), new THREE.Vector2(0, 1.85),
    ], 12).rotateX(Math.PI * 0.44), darkRock);
    torso.position.y = 2.65; body.add(torso);

    // Glowing molten furnace chest core
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 1).scale(0.9, 1.15, 0.65), crimsonGlow);
    core.position.set(0, 2.75, 1.38); body.add(core); refs.core = core;

    // Sinuous ribbed neck & horned dragon skull with hinged lower jaw
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.78, 2.6, 10).rotateX(-0.48), obsidian);
    neck.position.set(0, 4.15, 1.68); body.add(neck);
    const head = new THREE.Group(); head.position.set(0, 5.1, 2.68); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.05, 6).rotateX(Math.PI * 0.54), obsidian).translateZ(0.48));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 1.35), darkRock).translateY(-0.28).translateZ(0.55));
    for (const s of [-1, 1]) {
      head.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crimsonGlow).translateX(s * 0.34).translateY(0.16).translateZ(0.28));
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.55, 5).rotateX(-0.85), gold);
      horn.position.set(s * 0.42, 0.55, -0.45); head.add(horn);
    }

    // Articulated Multi-Segment Bat Wings
    const wingGeo = createDragonWingGeo(5.8, 3.0);
    for (const s of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(s * 0.95, 3.85, 0.2);
      const mem = new THREE.Mesh(wingGeo, violetWingMat);
      if (s < 0) mem.scale.x = -1;
      wPivot.add(mem);
      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 5.8, 6).rotateZ(Math.PI * 0.5), obsidian);
      spar.position.set(s * 2.8, 1.15, 0.08);
      spar.rotation.z = s * 0.16;
      wPivot.add(spar);
      body.add(wPivot);
      if (s > 0) refs.wingR = wPivot; else refs.wingL = wPivot;

      // Muscular clawed legs
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 2.0, 8), darkRock);
      leg.position.set(s * 0.96, 1.0, -0.35); body.add(leg);
    }

    // Segmented spiked whip tail
    const tail = new THREE.Group(); tail.position.set(0, 1.8, -1.9); body.add(tail); refs.tail = tail;
    tail.add(new THREE.Mesh(new THREE.ConeGeometry(0.55, 4.4, 7).rotateX(-Math.PI * 0.48), obsidian).translateZ(-2.0));
  } else {
    // === BOSS 4: FINAL DEMON LORD (Throne Hall — 4-Phase Sovereign + Phase 4 Unfurling Wings!) ===
    const torso = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.84, 0.25), new THREE.Vector2(1.08, 1.05),
      new THREE.Vector2(1.32, 1.95), new THREE.Vector2(0.75, 2.48), new THREE.Vector2(0, 2.52),
    ], 14), obsidian);
    torso.position.y = 2.15; body.add(torso);

    // Molten heart core & gold chest ribs
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1).scale(0.85, 1.32, 0.52), crimsonGlow);
    core.position.set(0, 3.45, 1.06); body.add(core); refs.core = core;

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.42, 10), gold);
    belt.position.y = 2.25; body.add(belt);

    // Horned Hellfire Sovereign Crown & glowing eyes
    const head = new THREE.Group(); head.position.set(0, 5.15, 0.05); body.add(head); refs.head = head;
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), darkRock));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.1), violetGlow).translateY(0.06).translateZ(0.52));
    for (const s of [-1, 1]) {
      const bigHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.85, 6), obsidian);
      bigHorn.position.set(s * 0.5, 0.72, -0.05); bigHorn.rotation.z = s * -0.46; head.add(bigHorn);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12).rotateX(Math.PI / 2), gold);
      band.position.set(s * 0.36, 0.4, -0.05); head.add(band);

      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.55, 6), obsidian);
      pauldron.position.set(s * 1.58, 4.35, 0); pauldron.rotation.z = s * -0.62; body.add(pauldron);

      const leg = new THREE.Group(); leg.position.set(s * 0.58, 2.2, 0); body.add(leg);
      leg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.28, 2.2, 9), obsidian).translateY(-1.1));
      leg.add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.76), gold).translateY(-2.02).translateZ(0.14));
      if (s < 0) refs.legL = leg; else refs.legR = leg;
    }

    // Tattered sovereign crimson-obsidian cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.6, 4, 8), tatteredCrimson);
    cape.position.set(0, 2.55, -1.04); cape.rotation.x = 0.14; body.add(cape); refs.cape = cape;

    // Massive Unfurling Demonic Wings (start folded/hidden in Phases 1-3, blaze open in Phase 4!)
    const lordWingGeo = createDragonWingGeo(5.2, 3.2);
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
    armR.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.8, 8), obsidian).translateY(-0.9));
    const sword = new THREE.Group();
    sword.position.set(0, -1.62, 0.55); sword.rotation.x = Math.PI * 0.4;
    sword.add(new THREE.Mesh(createBeveledSwordGeo(0.58, 4.7, 0.14), crimsonGlow));
    sword.add(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.3), gold));
    armR.add(sword); refs.armR = armR; refs.sword = sword;

    const armL = new THREE.Group(); armL.position.set(-1.62, 3.92, 0); body.add(armL);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.8, 8), obsidian).translateY(-0.9));
    refs.armL = armL;

    // Subtle sovereign ground rune aura ring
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
        flashMat = o.material.clone();
        flashMat.emissive = new THREE.Color(0xff9f45);
        flashMat.emissiveIntensity = 0.48;
      }
      refs.origMats.push({ mesh: o, mat: o.material, flashMat });
    }
  });

  root.userData.refs = refs;
  return root;
}
