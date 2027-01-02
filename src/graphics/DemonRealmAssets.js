import * as THREE from 'three';

/**
 * Original procedural PBR textures & lightweight GPU shaders for the
 * Demon Territory (Corrupted Wilds, Infernal Wastes, Fortress Approach,
 * Demon King's Fortress & Interior Cathedral).
 * Mobile-safe: cached CanvasTextures + allocation-free GLSL uniforms.
 */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finalizeTexture(canvas, srgb = true, rx = 1, ry = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Carved dark volcanic basalt / obsidian fortress masonry PBR material
 * with subtle weathered mortar depth & faint ember-lit bevels (replaces harsh orange squiggles!).
 */
export function createObsidianBasaltMaterial(rx = 2, ry = 2, withEmberVeins = false) {
  const S = 512;
  const [colC, c] = makeCanvas(S, S);
  const [bmpC, b] = makeCanvas(S, S);
  const [rghC, r] = makeCanvas(S, S);

  c.fillStyle = '#18131d';
  c.fillRect(0, 0, S, S);
  b.fillStyle = '#5a5a5a';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#b8b8b8'; // weathered stone roughness ~0.72
  r.fillRect(0, 0, S, S);

  const rowH = 64;
  const colW = 128;
  for (let row = 0; row < S / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= S / colW; col++) {
      const x = col * colW + off;
      const y = row * rowH;
      const n = ((row * 17 + col * 31) & 15) * 1.4;
      const baseR = 26 + n;
      const baseG = 21 + n * 0.8;
      const baseB = 34 + n * 1.25;
      c.fillStyle = `rgb(${baseR | 0},${baseG | 0},${baseB | 0})`;
      c.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Subtle purple-charcoal chiseled top bevel
      c.fillStyle = 'rgba(130,90,145,0.12)';
      c.fillRect(x + 3, y + 3, colW - 6, 4);
      c.fillStyle = 'rgba(6,4,10,0.65)';
      c.fillRect(x, y + rowH - 4, colW, 4);
      c.fillRect(x + colW - 4, y, 4, rowH);

      b.fillStyle = `rgb(${(150 + n * 2) | 0},${(150 + n * 2) | 0},${(150 + n * 2) | 0})`;
      b.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
      b.fillStyle = '#1a1a1a';
      b.fillRect(x, y + rowH - 4, colW, 4);
      b.fillRect(x + colW - 4, y, 4, rowH);

      // Subtle wet sheen patches vs rough ash
      r.fillStyle = (row + col) % 3 === 0 ? '#787878' : '#c6c6c6';
      r.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
    }
  }

  // Optional delicate glowing lava mortar hairline cracks (subtle, realistic!)
  let emTex = null;
  if (withEmberVeins) {
    const [emC, e] = makeCanvas(S, S);
    e.fillStyle = '#000000';
    e.fillRect(0, 0, S, S);
    e.strokeStyle = '#ff3b1f';
    e.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      let vx = (i * 93) % S;
      let vy = 0;
      e.beginPath();
      e.moveTo(vx, vy);
      while (vy < S) {
        vy += 40 + ((i * 23 + vy) % 30);
        vx += (((vy * 13 + i * 7) % 41) - 20);
        e.lineTo(vx, vy);
      }
      e.stroke();
    }
    e.strokeStyle = '#ff9a3c';
    e.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      let vx = (i * 127 + 30) % S;
      let vy = 0;
      e.beginPath();
      e.moveTo(vx, vy);
      while (vy < S) {
        vy += 48;
        vx += (((vy * 11 + i * 19) % 31) - 15);
        e.lineTo(vx, vy);
      }
      e.stroke();
    }
    emTex = finalizeTexture(emC, true, rx, ry);
  }

  return new THREE.MeshStandardMaterial({
    name: withEmberVeins ? 'DemonObsidianVeined' : 'DemonObsidianBasalt',
    map: finalizeTexture(colC, true, rx, ry),
    bumpMap: finalizeTexture(bmpC, false, rx, ry),
    bumpScale: 0.22,
    roughnessMap: finalizeTexture(rghC, false, rx, ry),
    roughness: 0.9,
    metalness: 0.22,
    emissive: withEmberVeins ? new THREE.Color(0xff2e14) : new THREE.Color(0x000000),
    emissiveMap: emTex,
    emissiveIntensity: withEmberVeins ? 0.65 : 0.0,
  });
}

/**
 * Alpha-cutout blood-crimson / magenta corrupted foliage card texture
 * replacing flat stick trees in the Corrupted Wilds.
 */
export function createCrimsonLeafCardMaterial() {
  const S = 256;
  const [colC, c] = makeCanvas(S, S);
  c.clearRect(0, 0, S, S);

  const palette = ['#8f1138', '#b81748', '#d92657', '#630b2a', '#e83f6c'];
  for (let i = 0; i < 110; i++) {
    const ang = (i * 2.39996);
    const rad = Math.sqrt(i / 110) * 102;
    const x = 128 + Math.cos(ang) * rad;
    const y = 128 + Math.sin(ang) * rad * 0.88;
    const rw = 14 + (i % 5) * 4;
    const rh = 7 + (i % 3) * 3;
    c.save();
    c.translate(x, y);
    c.rotate(ang + (i % 7) * 0.4);
    c.fillStyle = palette[i % palette.length];
    c.beginPath();
    c.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  return new THREE.MeshStandardMaterial({
    name: 'CorruptedCrimsonLeaves',
    map: finalizeTexture(colC, true, 1, 1),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.05,
    emissive: new THREE.Color(0x4a081d),
    emissiveIntensity: 0.35,
  });
}

/**
 * Tattered blood-crimson Demon Fortress banner with horned obsidian emblem.
 */
export function createDemonBannerMaterial() {
  const [colC, c] = makeCanvas(256, 512);
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#4f0915');
  g.addColorStop(0.6, '#9c1426');
  g.addColorStop(1.0, '#33060f');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 512);

  c.strokeStyle = '#180c14';
  c.lineWidth = 14;
  c.strokeRect(7, 7, 242, 498);
  c.strokeStyle = '#e8432e';
  c.lineWidth = 4;
  c.strokeRect(22, 22, 212, 468);

  // Horned demonic crest emblem
  c.save();
  c.translate(128, 215);
  c.fillStyle = '#ff6a33';
  c.beginPath();
  c.moveTo(0, -68);
  c.lineTo(28, -10);
  c.lineTo(0, 62);
  c.lineTo(-28, -10);
  c.closePath();
  c.fill();
  c.strokeStyle = '#ffd080';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(-28, -46, 36, Math.PI * 0.65, Math.PI * 1.45);
  c.stroke();
  c.beginPath();
  c.arc(28, -46, 36, -Math.PI * 0.45, Math.PI * 0.35);
  c.stroke();
  c.restore();

  return new THREE.MeshStandardMaterial({
    name: 'DemonCrimsonBanner',
    map: finalizeTexture(colC, true, 1, 1),
    roughness: 0.72,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
}

/**
 * Swirling crimson-magenta dimensional vortex portal shader (wrhf62.jpg Player Entry Gate!).
 */
export function createDemonVortexPortalShader(timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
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
        float a = atan(p.y, p.x);
        float spiral = sin(a * 5.0 - r * 14.0 + uTime * 3.4);
        float rings = 0.5 + 0.5 * sin(r * 18.0 - uTime * 4.2 + spiral * 1.4);
        float rim = smoothstep(1.0, 0.74, r);
        float glow = smoothstep(0.95, 0.0, r);
        vec3 outer = vec3(0.46, 0.02, 0.10);
        vec3 mid = vec3(0.92, 0.09, 0.10);
        vec3 core = vec3(1.0, 0.42, 0.26);
        vec3 col = mix(outer, mid, rings * 0.85);
        col = mix(col, core, smoothstep(0.38, 0.03, r) * (0.55 + 0.35 * rings));
        float alpha = rim * (0.48 + 0.48 * rings + glow * 0.28);
        gl_FragColor = vec4(col * 0.95, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

/**
 * Colossal glowing crimson Eclipse Summoning Ring hovering behind Demon King's Fortress.
 */
export function createEclipseHaloShader(timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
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
        float a = atan(p.y, p.x);
        float pulse = 0.82 + 0.18 * sin(uTime * 1.8);
        float d1 = (r - 0.78) * 18.0;
        float d2 = (r - 0.62) * 26.0;
        float d3 = (r - 0.46) * 16.0;
        float dh = (r - 0.66) * 4.0;
        float ring1 = exp(-d1 * d1);
        float ring2 = exp(-d2 * d2) * (0.6 + 0.4 * sin(a * 16.0 + uTime * 0.8));
        float ring3 = exp(-d3 * d3) * (0.5 + 0.5 * sin(a * 8.0 - uTime * 1.2));
        float haze = exp(-dh * dh) * 0.42;
        float intensity = (ring1 * 1.15 + ring2 * 0.85 + ring3 * 0.7 + haze) * pulse;
        vec3 col = mix(vec3(0.95, 0.12, 0.2), vec3(1.0, 0.62, 0.35), clamp(ring1 + ring3 * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col * intensity, clamp(intensity * 0.9, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Flowing molten crimson-orange lava waterfall curtain shader for Fortress ramparts & cliffs.
 */
export function createLavaWaterfallShader(timeUniform) {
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
        float n1 = noise(vec2(vUv.x * 8.0, vUv.y * 4.5 + uTime * 1.45));
        float n2 = noise(vec2(vUv.x * 16.0 + 2.1, vUv.y * 7.2 + uTime * 2.1));
        float flow = n1 * 0.62 + n2 * 0.38;
        float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        vec3 crust = vec3(0.42, 0.04, 0.03);
        vec3 magma = vec3(1.0, 0.28, 0.05);
        vec3 core = vec3(1.0, 0.82, 0.36);
        vec3 col = mix(crust, magma, smoothstep(0.2, 0.62, flow));
        col = mix(col, core, smoothstep(0.62, 0.9, flow));
        gl_FragColor = vec4(col * 1.25, sideFade * 0.95);
      }
    `,
  });
}

/**
 * Low drifting violet-magenta Corrupted Wilds valley miasma mist sheet.
 */
export function createPurpleMistShader(timeUniform) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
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
        vec2 p = vUv * 2.0 - 1.0;
        float rad = smoothstep(1.0, 0.2, length(p));
        float w = noise(vUv * 4.5 + vec2(uTime * 0.08, -uTime * 0.05));
        float w2 = noise(vUv * 8.0 - vec2(uTime * 0.06, uTime * 0.09));
        float alpha = rad * (w * 0.6 + w2 * 0.4) * 0.34;
        vec3 col = mix(vec3(0.45, 0.08, 0.56), vec3(0.78, 0.16, 0.45), w);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
