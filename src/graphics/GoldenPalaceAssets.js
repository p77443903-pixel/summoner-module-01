import * as THREE from 'three';

/**
 * Original procedural PBR materials & lightweight GPU shaders for the
 * Golden Kingdom Royal Palace, Sunburst Marble Plaza, Celestial Fountains,
 * Sapphire-Slate Roofs, and Distant Aqueduct Waterfalls.
 * Mobile-safe: cached CanvasTextures + allocation-free uniforms.
 */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finalizeTexture(canvas, srgb = true, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 radial ivory-veined marble & burnished-gold sunburst plaza PBR material.
 * Separates polished cream marble (low metalness, ~0.30 roughness) from ornate
 * raised gold filigree inlays (high metalness, ~0.20 roughness).
 */
export function createSunburstPlazaMaterial() {
  const S = 1024;
  const H = S * 0.5;
  const [colC, c] = makeCanvas(S, S);
  const [rghC, r] = makeCanvas(S, S);
  const [metC, m] = makeCanvas(S, S);
  const [bmpC, b] = makeCanvas(S, S);

  // Base warm veined travertine-ivory marble (balanced against golden-hour sun so zero whiteout glare)
  const bg = c.createRadialGradient(H, H, 20, H, H, H);
  bg.addColorStop(0.0, '#c8baa0');
  bg.addColorStop(0.45, '#bdb096');
  bg.addColorStop(0.82, '#ae9f84');
  bg.addColorStop(1.0, '#99896e');
  c.fillStyle = bg;
  c.fillRect(0, 0, S, S);

  r.fillStyle = '#7a7a7a'; // ~0.48 satin travertine marble roughness (no blown-out glare)
  r.fillRect(0, 0, S, S);
  m.fillStyle = '#080808'; // non-metallic marble
  m.fillRect(0, 0, S, S);
  b.fillStyle = '#787878';
  b.fillRect(0, 0, S, S);

  // Soft marble veining & tonal variation
  for (let i = 0; i < 80; i++) {
    const a = (i * 1.618) % (Math.PI * 2);
    const rr = 50 + ((i * 97) % (H - 70));
    c.strokeStyle = i % 2 === 0 ? 'rgba(92,80,62,0.18)' : 'rgba(238,228,206,0.2)';
    c.lineWidth = 1.5 + (i % 4) * 1.2;
    c.beginPath();
    const sx = H + Math.cos(a) * rr;
    const sy = H + Math.sin(a) * rr;
    c.moveTo(sx, sy);
    c.bezierCurveTo(
      sx + Math.cos(a + 0.9) * 80, sy + Math.sin(a + 0.9) * 80,
      sx + Math.cos(a + 2.1) * 130, sy + Math.sin(a + 2.1) * 130,
      sx + Math.cos(a + 1.4) * 190, sy + Math.sin(a + 1.4) * 190
    );
    c.stroke();
  }

  // Subtle concentric marble tile seams
  const seamRadii = [110, 165, 225, 290, 355, 420, 480];
  for (const rad of seamRadii) {
    c.strokeStyle = 'rgba(105,92,72,0.34)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(H, H, rad, 0, Math.PI * 2);
    c.stroke();

    b.strokeStyle = '#303030';
    b.lineWidth = 3;
    b.beginPath();
    b.arc(H, H, rad, 0, Math.PI * 2);
    b.stroke();
  }

  // Radial tile divisions
  const drawRadial = (ctx, color, width, r0, r1, count, offset = 0) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let i = 0; i < count; i++) {
      const ang = offset + (i / count) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(H + Math.cos(ang) * r0, H + Math.sin(ang) * r0);
      ctx.lineTo(H + Math.cos(ang) * r1, H + Math.sin(ang) * r1);
      ctx.stroke();
    }
  };
  drawRadial(c, 'rgba(110,96,75,0.28)', 1.8, 110, 495, 32);
  drawRadial(b, '#383838', 2.4, 110, 495, 32);

  // Helper to paint gold filigree on all 4 PBR maps simultaneously
  const goldStroke = (drawFn, width, color = '#d2a74a') => {
    c.strokeStyle = color; c.lineWidth = width; c.beginPath(); drawFn(c); c.stroke();
    r.strokeStyle = '#343434'; r.lineWidth = width; r.beginPath(); drawFn(r); r.stroke();
    m.strokeStyle = '#dedede'; m.lineWidth = width; m.beginPath(); drawFn(m); m.stroke();
    b.strokeStyle = '#d4d4d4'; b.lineWidth = width; b.beginPath(); drawFn(b); b.stroke();
  };

  // Concentric gilded sunburst rings
  for (const [rad, lw] of [
    [118, 9], [134, 4], [194, 11], [208, 3.5], [270, 5], [322, 13], [340, 4.5], [402, 7], [468, 16], [490, 5],
  ]) {
    goldStroke((ctx) => ctx.arc(H, H, rad, 0, Math.PI * 2), lw, lw > 8 ? '#c79638' : '#e0bb62');
  }

  // Sweeping Gothic petal/arch arabesque ring around the grand fountain
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x1 = H + Math.cos(a) * 136;
    const y1 = H + Math.sin(a) * 136;
    const cx1 = H + Math.cos(a + 0.19) * 245;
    const cy1 = H + Math.sin(a + 0.19) * 245;
    const x2 = H + Math.cos(a + 0.39) * 136;
    const y2 = H + Math.sin(a + 0.39) * 136;
    goldStroke((ctx) => { ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx1, cy1, x2, y2); }, 5.5, '#d5a846');
  }

  // Outer sunburst ray bands radiating between middle and outer colonnade
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    goldStroke((ctx) => {
      ctx.moveTo(H + Math.cos(a) * 208, H + Math.sin(a) * 208);
      ctx.lineTo(H + Math.cos(a) * 468, H + Math.sin(a) * 468);
    }, 6.5, '#caa044');

    // Decorative scroll circle medallions at satellite axes
    const mx = H + Math.cos(a + Math.PI / 16) * 370;
    const my = H + Math.sin(a + Math.PI / 16) * 370;
    goldStroke((ctx) => ctx.arc(mx, my, 20, 0, Math.PI * 2), 4, '#ddb860');
    goldStroke((ctx) => ctx.arc(mx, my, 9, 0, Math.PI * 2), 3, '#b8882e');
  }

  // Outer warm scroll border band (dark bronze-gold trim for grounded edge contrast)
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const sx = H + Math.cos(a) * 442;
    const sy = H + Math.sin(a) * 442;
    goldStroke((ctx) => ctx.arc(sx, sy, 14, a + 0.3, a + Math.PI + 0.3), 3.5, '#b88b35');
  }

  // Soft sunlit center & subtle cool shadowed rim near colonnades
  const ao = c.createRadialGradient(H, H, 360, H, H, H);
  ao.addColorStop(0.0, 'rgba(65,58,48,0.0)');
  ao.addColorStop(1.0, 'rgba(42,38,32,0.28)');
  c.fillStyle = ao;
  c.fillRect(0, 0, S, S);

  return new THREE.MeshStandardMaterial({
    name: 'SunburstPlazaMarble',
    map: finalizeTexture(colC, true, 1),
    roughnessMap: finalizeTexture(rghC, false, 1),
    metalnessMap: finalizeTexture(metC, false, 1),
    bumpMap: finalizeTexture(bmpC, false, 1),
    bumpScale: 0.08,
    roughness: 1.0,
    metalness: 0.92,
  });
}

/**
 * Ribbed burnished-gold imperial dome PBR material catching warm golden sunlight.
 */
export function createPalaceDomeMaterial() {
  const [colC, c] = makeCanvas(512, 512);
  const [bmpC, b] = makeCanvas(512, 512);
  const [rghC, r] = makeCanvas(512, 512);

  c.fillStyle = '#cf9e3d';
  c.fillRect(0, 0, 512, 512);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, 512, 512);
  r.fillStyle = '#404040';
  r.fillRect(0, 0, 512, 512);

  // Vertical gilded ribs + horizontal chevron paneling
  for (let i = 0; i < 16; i++) {
    const x = i * 32;
    const g = c.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0.0, '#9c6e1e');
    g.addColorStop(0.14, '#f0ca6b');
    g.addColorStop(0.5, '#d3a241');
    g.addColorStop(0.86, '#a97926');
    g.addColorStop(1.0, '#805614');
    c.fillStyle = g;
    c.fillRect(x, 0, 32, 512);

    b.fillStyle = '#e5e5e5';
    b.fillRect(x + 2, 0, 4, 512);
    b.fillStyle = '#383838';
    b.fillRect(x + 30, 0, 2, 512);

    r.fillStyle = '#262626';
    r.fillRect(x + 2, 0, 5, 512);
  }
  for (let y = 0; y < 512; y += 64) {
    c.fillStyle = 'rgba(255,226,145,0.35)';
    c.fillRect(0, y, 512, 4);
    c.fillStyle = 'rgba(85,55,14,0.4)';
    c.fillRect(0, y + 4, 512, 3);
    b.fillStyle = '#c8c8c8';
    b.fillRect(0, y, 512, 4);
  }

  return new THREE.MeshStandardMaterial({
    name: 'PalaceRibbedGoldDome',
    map: finalizeTexture(colC, true, 1),
    bumpMap: finalizeTexture(bmpC, false, 1),
    bumpScale: 0.16,
    roughnessMap: finalizeTexture(rghC, false, 1),
    roughness: 0.85,
    metalness: 0.9,
  });
}

/**
 * Deep royal sapphire slate roof tile material contrasting sharply with ivory stone & gold domes.
 */
export function createSapphireSlateRoofMaterial() {
  const [colC, c] = makeCanvas(512, 512);
  const [bmpC, b] = makeCanvas(512, 512);
  c.fillStyle = '#1b356e';
  c.fillRect(0, 0, 512, 512);
  b.fillStyle = '#606060';
  b.fillRect(0, 0, 512, 512);

  const rowH = 32;
  const colW = 32;
  for (let row = 0; row < 16; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col < 17; col++) {
      const x = col * colW + off;
      const y = row * rowH;
      const shade = ((row * 7 + col * 13) & 3) * 6;
      c.fillStyle = `rgb(${24 + shade}, ${50 + shade}, ${106 + shade * 1.4})`;
      c.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      c.fillStyle = 'rgba(130,170,255,0.16)';
      c.fillRect(x + 2, y + 2, colW - 4, 4);
      c.fillStyle = 'rgba(8,14,32,0.5)';
      c.fillRect(x, y + rowH - 3, colW, 3);

      b.fillStyle = '#b8b8b8';
      b.fillRect(x + 2, y + 2, colW - 4, rowH - 6);
      b.fillStyle = '#202020';
      b.fillRect(x, y + rowH - 3, colW, 3);
    }
  }

  return new THREE.MeshStandardMaterial({
    name: 'PalaceSapphireSlateRoof',
    map: finalizeTexture(colC, true, 3),
    bumpMap: finalizeTexture(bmpC, false, 3),
    bumpScale: 0.14,
    roughness: 0.42,
    metalness: 0.22,
  });
}

/**
 * Detailed royal sapphire banner texture with gold sunburst crest & ornate border.
 */
export function createPalaceBannerMaterial() {
  const [colC, c] = makeCanvas(256, 512);
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#142c63');
  g.addColorStop(0.55, '#1f4494');
  g.addColorStop(1.0, '#10214a');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 512);

  // Double gold borders
  c.strokeStyle = '#e0b857';
  c.lineWidth = 10;
  c.strokeRect(12, 12, 232, 488);
  c.strokeStyle = '#a87b22';
  c.lineWidth = 3;
  c.strokeRect(24, 24, 208, 464);

  // Radiant 8-point royal sunburst emblem
  c.save();
  c.translate(128, 220);
  c.fillStyle = '#f2ca6b';
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 74 : 46;
    c.beginPath();
    c.moveTo(0, -len);
    c.lineTo(13, -12);
    c.lineTo(0, 0);
    c.lineTo(-13, -12);
    c.closePath();
    c.fill();
  }
  c.beginPath();
  c.arc(0, 0, 18, 0, Math.PI * 2);
  c.fillStyle = '#6ad8ff';
  c.fill();
  c.strokeStyle = '#f2ca6b';
  c.lineWidth = 5;
  c.stroke();
  c.restore();

  // Bottom chevron trim
  c.strokeStyle = '#e0b857';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(40, 405);
  c.lineTo(128, 455);
  c.lineTo(216, 405);
  c.stroke();

  return new THREE.MeshStandardMaterial({
    name: 'PalaceSunburstBanner',
    map: finalizeTexture(colC, true, 1),
    roughness: 0.65,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
}

/**
 * Luminous animated cyan-white geyser plume & cascading curtain shader for palace fountains.
 */
export function createCyanFountainShader(timeUniform, isPlume = true) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uIsPlume: { value: isPlume ? 1.0 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform highp float uTime;
      uniform float uIsPlume;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float flowDir = uIsPlume > 0.5 ? -uTime * 2.1 : uTime * 1.45;
        vec2 uv1 = vec2(vUv.x * 11.0, vUv.y * 3.8 + flowDir);
        vec2 uv2 = vec2(vUv.x * 19.0 + 2.3, vUv.y * 6.5 + flowDir * 1.35);
        float streak = noise(uv1) * 0.62 + noise(uv2) * 0.38;

        // Bright core tapering softly toward top & rim
        float edgeFade = uIsPlume > 0.5
          ? pow(max(abs(dot(normalize(vNormal), normalize(vViewDir))), 1e-4), 0.65)
          : 0.72;
        float topFade = smoothstep(1.0, 0.72, vUv.y);
        float botFade = smoothstep(0.0, 0.14, vUv.y);
        float alpha = (0.34 + streak * 0.62) * topFade * botFade * edgeFade;

        vec3 aqua = vec3(0.28, 0.84, 1.0);
        vec3 core = vec3(0.92, 0.99, 1.0);
        vec3 col = mix(aqua, core, smoothstep(0.45, 0.9, streak) * (uIsPlume > 0.5 ? 0.9 : 0.68));
        col *= uIsPlume > 0.5 ? 1.25 : 0.9;

        gl_FragColor = vec4(col, alpha * (uIsPlume > 0.5 ? 0.88 : 0.62));
      }
    `,
  });
}

/**
 * Shimmering turquoise-cyan fountain pool surface with expanding concentric ripples.
 */
export function createAquaBasinMaterial(timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform highp float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float wave = 0.5 + 0.5 * sin(r * 28.0 - uTime * 3.8 + sin(atan(p.y, p.x) * 6.0));
        float foam = smoothstep(0.84, 0.96, wave) * smoothstep(1.0, 0.25, r);
        float edgeFoam = smoothstep(0.86, 0.98, r) * 0.55;
        vec3 deep = vec3(0.06, 0.42, 0.64);
        vec3 bright = vec3(0.28, 0.86, 0.98);
        vec3 col = mix(bright, deep, smoothstep(0.08, 0.92, r));
        col = mix(col, vec3(0.88, 0.98, 1.0), clamp(foam * 0.55 + edgeFoam + smoothstep(0.22, 0.0, r) * 0.65, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });
}

/**
 * Soft misty distant waterfall curtain shader for the twin cliff waterfalls behind the palace.
 */
export function createCliffWaterfallShader(timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform highp float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float n1 = noise(vec2(vUv.x * 14.0, vUv.y * 3.0 + uTime * 0.72));
        float n2 = noise(vec2(vUv.x * 26.0 + 3.1, vUv.y * 5.2 + uTime * 1.12));
        float streaks = n1 * 0.6 + n2 * 0.4;
        float sideFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float mist = smoothstep(0.28, 0.0, vUv.y) * 0.65;
        vec3 col = mix(vec3(0.56, 0.78, 0.92), vec3(0.96, 0.98, 1.0), smoothstep(0.32, 0.85, streaks) + mist * 0.5);
        float alpha = (0.42 + streaks * 0.45 + mist) * sideFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}
