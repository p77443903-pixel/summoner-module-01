import * as THREE from 'three';

/**
 * SUMMONER — Phase 3: HeroCharacterFactory (Zero-Box Sculpted GOD + Live Anime Face Rig)
 *
 * Solves the "dabba-dabba" (boxy primitive) look using pure Three.js code:
 * 1. Sculpted rounded anime/fantasy head (contoured sphere + tapered jaw + 3D layered hair spikes)
 * 2. High-res 512x512 procedural Anime Face Canvas texture with sapphire eyes, brows, nose, mouth
 * 3. Live Facial Rig: randomized eye blinking (2.5-5.5s) + 4 combat expressions
 *    ('neutral' | 'focus' | 'hurt' | 'ultimate')
 * 4. Contoured royal white/ivory & gold armor (sculpted chestplate, pauldrons, gauntlets, greaves)
 * 5. Exposed bone hierarchy (`bones.head`, `bones.neck`, `bones.chest`, `bones.leftArm`, `bones.rightArm`)
 *    ready for PhantomCameraController.applyHeadLookUpIK & CharacterPostureController.
 */

export class LiveAnimeFaceController {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.expression = 'neutral';
    this._blinkTimer = 2.8;
    this._blinkProgress = 0; // 0 = open, 1 = closed
    this._isBlinking = false;
    this._dirty = true;

    this._redraw();
  }

  /** Set combat/dialogue expression ('neutral' | 'focus' | 'hurt' | 'ultimate'). */
  setExpression(expr) {
    if (this.expression !== expr) {
      this.expression = expr;
      this._dirty = true;
    }
  }

  /** Call every frame for natural randomized eye blinking. */
  update(dt) {
    const clamped = Math.min(dt, 0.05);
    if (!this._isBlinking) {
      this._blinkTimer -= clamped;
      if (this._blinkTimer <= 0) {
        this._isBlinking = true;
        this._blinkProgress = 0;
      }
    } else {
      this._blinkProgress += clamped * 11.5; // crisp ~0.17s full blink
      this._dirty = true;
      if (this._blinkProgress >= 2.0) {
        this._isBlinking = false;
        this._blinkProgress = 0;
        this._blinkTimer = 2.5 + Math.random() * 3.0;
      }
    }

    if (this._dirty) {
      this._redraw();
      this._dirty = false;
    }
  }

  _redraw() {
    const ctx = this.ctx;
    const w = 512;
    const h = 512;

    // 1. Warm anime skin base with subtle cheek/jaw shading
    const skinGrad = ctx.createRadialGradient(256, 230, 40, 256, 260, 240);
    skinGrad.addColorStop(0, '#FFE4CE');
    skinGrad.addColorStop(0.75, '#F5CBAE');
    skinGrad.addColorStop(1, '#DFAA8B');
    ctx.fillStyle = skinGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft blush on cheeks
    ctx.fillStyle = 'rgba(235, 130, 115, 0.14)';
    ctx.beginPath();
    ctx.ellipse(176, 286, 28, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(336, 286, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Blink close factor (0 = open, 1 = fully closed)
    const closeAmt = this._isBlinking
      ? 1.0 - Math.abs(1.0 - this._blinkProgress)
      : 0.0;

    // 2. Draw sharp stylized anime eyes (sapphire divine iris)
    const drawEye = (cx, isRight) => {
      const cy = 242;
      const eyeW = 36;
      const eyeH = Math.max(3, 28 * (1.0 - closeAmt * 0.92));

      if (this.expression === 'hurt') {
        // Wincing > < eyes
        ctx.strokeStyle = '#2B1B18';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const dir = isRight ? -1 : 1;
        ctx.moveTo(cx - 24 * dir, cy - 12);
        ctx.lineTo(cx + 16 * dir, cy);
        ctx.lineTo(cx - 24 * dir, cy + 12);
        ctx.stroke();
        return;
      }

      // Sclera
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(cx, cy, eyeW, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();

      if (eyeH > 8) {
        // Sapphire glowing iris (brighter cyan-gold in Ultimate mode)
        const irisGrad = ctx.createRadialGradient(cx, cy - 4, 4, cx, cy, 22);
        if (this.expression === 'ultimate') {
          irisGrad.addColorStop(0, '#FFF4B8');
          irisGrad.addColorStop(0.45, '#38B6FF');
          irisGrad.addColorStop(1, '#0F3D99');
        } else {
          irisGrad.addColorStop(0, '#66CCFF');
          irisGrad.addColorStop(0.55, '#1D64D8');
          irisGrad.addColorStop(1, '#0A2154');
        }
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 1, 20, Math.min(20, eyeH * 0.85), 0, 0, Math.PI * 2);
        ctx.fill();

        // Pupil
        ctx.fillStyle = '#081229';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, 9, Math.min(9, eyeH * 0.45), 0, 0, Math.PI * 2);
        ctx.fill();

        // Crisp anime specular catchlights
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx - 7, cy - 6, 5.5, 0, Math.PI * 2);
        ctx.arc(cx + 8, cy + 7, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bold upper eyelash line
      ctx.strokeStyle = '#1E1414';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - eyeW - 4, cy - eyeH * 0.2);
      ctx.quadraticCurveTo(cx, cy - eyeH - 5, cx + eyeW + 4, cy - eyeH * 0.1);
      ctx.stroke();
    };

    drawEye(192, false);
    drawEye(320, true);

    // 3. Expressive eyebrows
    ctx.strokeStyle = '#3B302C';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    const browTilt =
      this.expression === 'focus' || this.expression === 'ultimate' ? 12 : this.expression === 'hurt' ? -8 : 3;

    // Left brow
    ctx.beginPath();
    ctx.moveTo(154, 198 - browTilt * 0.4);
    ctx.lineTo(226, 196 + browTilt);
    ctx.stroke();
    // Right brow
    ctx.beginPath();
    ctx.moveTo(358, 198 - browTilt * 0.4);
    ctx.lineTo(286, 196 + browTilt);
    ctx.stroke();

    // 4. Subtle anime nose shadow
    ctx.fillStyle = 'rgba(165, 108, 82, 0.45)';
    ctx.beginPath();
    ctx.moveTo(256, 274);
    ctx.lineTo(251, 294);
    ctx.lineTo(260, 294);
    ctx.closePath();
    ctx.fill();

    // 5. Mouth matching expression
    ctx.strokeStyle = '#8F4C42';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (this.expression === 'ultimate') {
      // Determined battle shout
      ctx.fillStyle = '#6E2626';
      ctx.ellipse(256, 336, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (this.expression === 'hurt') {
      ctx.moveTo(238, 340);
      ctx.quadraticCurveTo(256, 326, 274, 340);
      ctx.stroke();
    } else if (this.expression === 'focus') {
      ctx.moveTo(238, 335);
      ctx.lineTo(274, 333);
      ctx.stroke();
    } else {
      // Calm confident slight smile
      ctx.moveTo(238, 334);
      ctx.quadraticCurveTo(256, 342, 274, 334);
      ctx.stroke();
    }

    this.texture.needsUpdate = true;
  }
}

/**
 * Builds a sleek, non-boxy sculpted GOD character with royal ivory/gold armor,
 * contoured anime head + 3D layered hair + live blinking face, and clean bone hierarchy.
 */
export function createSculptedGodCharacter() {
  const root = new THREE.Group();
  root.name = 'GOD_SculptedHero';

  const ivoryArmorMat = new THREE.MeshStandardMaterial({
    color: '#F5F2EB',
    roughness: 0.34,
    metalness: 0.25
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#E0AE42',
    roughness: 0.24,
    metalness: 0.88
  });
  const underSuitMat = new THREE.MeshStandardMaterial({
    color: '#1E2538',
    roughness: 0.65,
    metalness: 0.15
  });
  const sapphireGemMat = new THREE.MeshStandardMaterial({
    color: '#2B8CFF',
    emissive: '#1E6BFF',
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.4
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#E6EAF2', // Royal silver-white anime hair
    roughness: 0.42,
    metalness: 0.1
  });

  // --- Pelvis / Hips ---
  const hips = new THREE.Group();
  hips.position.y = 0.96;
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.16, 0.2, 12),
    underSuitMat
  );
  hips.add(pelvisMesh);

  // Gold royal belt & sapphire buckle
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.195, 0.032, 8, 18),
    goldTrimMat
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.05;
  hips.add(belt);

  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), sapphireGemMat);
  buckle.position.set(0, 0.05, 0.21);
  hips.add(buckle);

  // --- Chest / Torso (tapered V-shape athletic breastplate, NOT a cube) ---
  const chest = new THREE.Group();
  chest.position.y = 0.14;
  hips.add(chest);

  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.175, 0.46, 14),
    ivoryArmorMat
  );
  torsoMesh.position.y = 0.23;
  torsoMesh.scale.set(1.08, 1.0, 0.78);
  torsoMesh.castShadow = true;
  chest.add(torsoMesh);

  // Chest gold trim & central sapphire core crest
  const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), sapphireGemMat);
  chestCrest.position.set(0, 0.31, 0.2);
  chestCrest.scale.set(0.85, 1.25, 0.5);
  chest.add(chestCrest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 16), goldTrimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.45;
  chest.add(collar);

  // --- Neck & Sculpted Anime Head (with Live Face Rig) ---
  const neck = new THREE.Group();
  neck.position.y = 0.47;
  chest.add(neck);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.082, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: '#F2C6A8', roughness: 0.65 })
  );
  neckMesh.position.y = 0.05;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.y = 0.12;
  neck.add(head);

  const faceController = new LiveAnimeFaceController();
  const headMat = new THREE.MeshStandardMaterial({
    map: faceController.texture,
    roughness: 0.58,
    metalness: 0.02
  });

  // Contoured oval anime head (slightly tapered chin)
  const headGeo = new THREE.SphereGeometry(0.175, 20, 18);
  const posAttr = headGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (y < 0) {
      // Taper lower half into a clean jawline & chin
      const chinTaper = 1.0 + y * 1.15;
      posAttr.setXYZ(i, x * Math.max(0.65, chinTaper), y * 1.12, z * Math.max(0.72, chinTaper));
    }
  }
  headGeo.computeVertexNormals();

  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.y = 0.14;
  // Rotate so UV front center (0.5, 0.5) faces +Z forward
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  head.add(headMesh);

  // 3D Layered Anime Hair Crown + Spikes + Royal Gold Circlet
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.186, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.set(0, 0.155, -0.01);
  head.add(hairCap);

  const spikeGeo = new THREE.ConeGeometry(0.05, 0.19, 6);
  const hairSpikes = [
    { pos: [0.0, 0.25, 0.15], rot: [0.75, 0, 0] },      // center bangs
    { pos: [-0.09, 0.23, 0.13], rot: [0.65, 0, 0.35] }, // left bang
    { pos: [0.09, 0.23, 0.13], rot: [0.65, 0, -0.35] }, // right bang
    { pos: [-0.15, 0.16, 0.04], rot: [0.2, 0, 0.45] },  // left side lock
    { pos: [0.15, 0.16, 0.04], rot: [0.2, 0, -0.45] },  // right side lock
    { pos: [0.0, 0.24, -0.16], rot: [-0.75, 0, 0] },    // back spike
    { pos: [-0.1, 0.21, -0.14], rot: [-0.65, 0, 0.3] },
    { pos: [0.1, 0.21, -0.14], rot: [-0.65, 0, -0.3] }
  ];
  for (const s of hairSpikes) {
    const spike = new THREE.Mesh(spikeGeo, hairMat);
    spike.position.set(...s.pos);
    spike.rotation.set(...s.rot);
    head.add(spike);
  }

  // Royal gold brow circlet with sapphire gem
  const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.016, 6, 20), goldTrimMat);
  circlet.rotation.x = Math.PI / 2 + 0.15;
  circlet.position.set(0, 0.235, 0.01);
  head.add(circlet);

  // --- Articulated Arms with Sculpted Pauldrons & Gauntlets ---
  const buildArm = (side) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.31, 0.4, 0);
    chest.add(armGroup);

    // Layered shoulder pauldron
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      ivoryArmorMat
    );
    pauldron.rotation.z = -side * 0.35;
    pauldron.castShadow = true;
    armGroup.add(pauldron);

    const pauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.016, 6, 14), goldTrimMat);
    pauldronTrim.rotation.x = Math.PI / 2;
    pauldronTrim.rotation.y = side * 0.35;
    pauldronTrim.position.y = -0.02;
    armGroup.add(pauldronTrim);

    // Tapered upper arm + armored gauntlet + hand
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.22, 6, 10), underSuitMat);
    upperArm.position.y = -0.17;
    armGroup.add(upperArm);

    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.26, 10), ivoryArmorMat);
    gauntlet.position.y = -0.42;
    gauntlet.castShadow = true;
    armGroup.add(gauntlet);

    const handSocket = new THREE.Group();
    handSocket.position.set(0, -0.57, 0.02);
    const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), goldTrimMat);
    handSocket.add(handMesh);
    armGroup.add(handSocket);

    return { armGroup, handSocket };
  };

  const leftArmData = buildArm(-1);
  const rightArmData = buildArm(1);

  // --- Articulated Legs with Armored Greaves & Boots ---
  const buildLeg = (side) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.13, -0.06, 0);
    hips.add(legGroup);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.32, 6, 10), underSuitMat);
    thigh.position.y = -0.22;
    legGroup.add(thigh);

    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.064, 0.42, 10), ivoryArmorMat);
    greave.position.y = -0.62;
    greave.castShadow = true;
    legGroup.add(greave);

    const kneeGuard = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), goldTrimMat);
    kneeGuard.position.set(0, -0.42, 0.05);
    legGroup.add(kneeGuard);

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.12, 6, 8), goldTrimMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.84, 0.05);
    legGroup.add(boot);

    return legGroup;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Cape anchor behind upper shoulders
  const capeAnchor = new THREE.Group();
  capeAnchor.position.set(0, 0.43, -0.18);
  chest.add(capeAnchor);

  return {
    root,
    faceController,
    capeAnchor,
    bones: {
      hips,
      torso: chest,
      chest,
      neck,
      head,
      leftArm: leftArmData.armGroup,
      rightArm: rightArmData.armGroup,
      leftHandSocket: leftArmData.handSocket,
      rightHandSocket: rightArmData.handSocket,
      leftLeg,
      rightLeg
    }
  };
}
