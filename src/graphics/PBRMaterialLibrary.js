import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';

/**
 * SUMMONER — Module 01: Procedural PBR Material & Shader Library (M01-ART-001)
 *
 * Strictly zero flat solid-color materials. Every surface combines procedural
 * offscreen <canvas> albedo, bump, roughness, metalness, and/or emissive maps
 * plus animated GLSL shaders for water, hexagonal barriers, magma, and sky.
 */

function createCanvas(size = 512) {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const off = new OffscreenCanvas(size, size);
      const offCtx = off.getContext('2d');
      if (offCtx) return { canvas: off, ctx: offCtx };
    } catch {
      // Fallback to standard HTMLCanvasElement on older WebViews
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalizeTexture(canvas, { isColor = true, repeat = [1, 1], anisotropy = 4 } = {}) {
  const isMob = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = isMob ? 1 : Math.min(4, anisotropy);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic PRNG for crisp reproducible PBR textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Converts a grayscale height <canvas> into a tangent-space normal map CanvasTexture
 * via Sobel gradient filtering (100% procedural, zero external network assets).
 */
function heightCanvasToNormalTexture(heightCanvas, strength = 2.4, repeat = [1, 1], anisotropy = 8) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const { canvas, ctx } = createCanvas(w);
  const dst = ctx.createImageData(w, h);

  const sample = (x, y) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.floor((-dx * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.floor((-dy * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.floor((dz * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(dst, 0, 0);
  return finalizeTexture(canvas, { isColor: false, repeat, anisotropy });
}

/**
 * Shared seamless procedural water normal texture for Three.js Water addon
 */
export function buildWaterNormalTexture(size = 256) {
  const { canvas, ctx } = createCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const nx = Math.sin(u * 3 + v * 2) * 0.35 + Math.cos(u * 7 - v * 5) * 0.2 + Math.sin(u * 13 + v * 9) * 0.08;
      const ny = Math.cos(v * 4 + u * 2) * 0.35 + Math.sin(v * 6 + u * 5) * 0.2 + Math.cos(v * 11 - u * 8) * 0.08;
      const i = (y * size + x) * 4;
      img.data[i] = Math.floor((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = 235;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates Royal Ivory Enamel (#F8F6F0) with subtle ceramic panel lines & pearl grain
 */
function buildIvoryEnamelMaps(repeat = [2, 2]) {
  const size = 512;
  const rng = mulberry32(101);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = '#F5F2EA';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#5a5a5a'; // ~0.35 roughness
  rgh.ctx.fillRect(0, 0, size, size);

  // Fine mineral pearlescence speckles
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 0.6 + rng() * 2.4;
    const shade = 232 + Math.floor(rng() * 22);
    alb.ctx.fillStyle = `rgba(${shade},${shade - 3},${shade - 10},0.22)`;
    alb.ctx.beginPath();
    alb.ctx.arc(x, y, rad, 0, Math.PI * 2);
    alb.ctx.fill();

    const rv = 78 + Math.floor(rng() * 34);
    rgh.ctx.fillStyle = `rgba(${rv},${rv},${rv},0.16)`;
    rgh.ctx.fillRect(x, y, rad, rad);
  }

  // Subtle carved armor/temple panel seams & chamfered gold-kissed corner inlays
  const drawSeam = (ctx, x1, y1, x2, y2, color, lw = 2) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  for (let p = 0; p < 2; p++) {
    const off = p * 256;
    drawSeam(alb.ctx, off, 0, off, size, 'rgba(182,169,144,0.55)', 3);
    drawSeam(alb.ctx, 0, off, size, off, 'rgba(182,169,144,0.55)', 3);
    drawSeam(bmp.ctx, off, 0, off, size, '#323232', 4);
    drawSeam(bmp.ctx, 0, off, size, off, '#323232', 4);
    drawSeam(rgh.ctx, off, 0, off, size, '#a8a8a8', 4);
    drawSeam(rgh.ctx, 0, off, size, off, '#a8a8a8', 4);

    // Inner beveled trim line
    alb.ctx.strokeStyle = 'rgba(212,164,70,0.32)';
    alb.ctx.lineWidth = 1.5;
    alb.ctx.strokeRect(off + 18, 18, 220, 220);
    alb.ctx.strokeRect(off + 18, 274, 220, 220);

    bmp.ctx.strokeStyle = '#b4b4b4';
    bmp.ctx.lineWidth = 2;
    bmp.ctx.strokeRect(off + 18, 18, 220, 220);
    bmp.ctx.strokeRect(off + 18, 274, 220, 220);
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    bumpMap: finalizeTexture(bmp.canvas, { isColor: false, repeat }),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates Burnished Royal Gold (#D4A446) with etched filigree scroll bump texture
 */
function buildBurnishedGoldMaps(repeat = [2, 2]) {
  const size = 512;
  const rng = mulberry32(202);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);
  const rgh = createCanvas(size);

  const grad = alb.ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#D4A446');
  grad.addColorStop(0.5, '#E4BA63');
  grad.addColorStop(1, '#BC8D34');
  alb.ctx.fillStyle = grad;
  alb.ctx.fillRect(0, 0, size, size);

  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#424242'; // ~0.25 roughness
  rgh.ctx.fillRect(0, 0, size, size);

  // Fine brushed metal grain
  for (let i = 0; i < 1400; i++) {
    const y = rng() * size;
    const len = 30 + rng() * 140;
    const x = rng() * size;
    alb.ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,236,179,0.16)' : 'rgba(130,90,22,0.15)';
    alb.ctx.lineWidth = 0.8 + rng() * 0.9;
    alb.ctx.beginPath();
    alb.ctx.moveTo(x, y);
    alb.ctx.lineTo(x + len, y + (rng() - 0.5) * 3);
    alb.ctx.stroke();

    const rv = 45 + Math.floor(rng() * 45);
    rgh.ctx.strokeStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rgh.ctx.beginPath();
    rgh.ctx.moveTo(x, y);
    rgh.ctx.lineTo(x + len, y);
    rgh.ctx.stroke();
  }

  // Ornate royal filigree diamond & scroll embossing
  const drawMotif = (cx, cy, r) => {
    alb.ctx.strokeStyle = 'rgba(120,78,16,0.45)';
    alb.ctx.lineWidth = 3;
    bmp.ctx.strokeStyle = '#d4d4d4';
    bmp.ctx.lineWidth = 5;
    rgh.ctx.strokeStyle = '#242424';
    rgh.ctx.lineWidth = 5;

    for (const ctx of [alb.ctx, bmp.ctx, rgh.ctx]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Inner engraved groove
    bmp.ctx.strokeStyle = '#383838';
    bmp.ctx.lineWidth = 2;
    bmp.ctx.beginPath();
    bmp.ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
    bmp.ctx.stroke();
  };

  for (let gy = 64; gy < size; gy += 128) {
    for (let gx = 64; gx < size; gx += 128) {
      drawMotif(gx, gy, 44);
    }
  }

  // Border filigree ribbons
  alb.ctx.strokeStyle = 'rgba(255,232,168,0.42)';
  alb.ctx.lineWidth = 6;
  alb.ctx.strokeRect(4, 4, size - 8, size - 8);
  bmp.ctx.strokeStyle = '#e0e0e0';
  bmp.ctx.lineWidth = 8;
  bmp.ctx.strokeRect(4, 4, size - 8, size - 8);

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    bumpMap: finalizeTexture(bmp.canvas, { isColor: false, repeat }),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates Ancient Temple Stone & Gilded Fortress Masonry with mortar bump & moss wear
 */
function buildTempleStoneMaps(repeat = [3, 3], gilded = false) {
  const size = 512;
  const rng = mulberry32(gilded ? 309 : 303);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = gilded ? '#9f9481' : '#857f73'; // Mortar base
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#262626';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#e0e0e0';
  rgh.ctx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3 + (r % 2);
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 4;
      const by = r * rowH + 4;
      const bw = colW - 8;
      const bh = rowH - 8;

      const tone = gilded ? 196 + Math.floor(rng() * 34) : 178 + Math.floor(rng() * 38);
      const warm = gilded ? 14 : 6;
      alb.ctx.fillStyle = `rgb(${tone + warm},${tone + 4},${tone - 14})`;
      alb.ctx.fillRect(bx, by, bw, bh);

      // Subtle stone patina & wear spots
      for (let s = 0; s < 48; s++) {
        const px = bx + rng() * bw;
        const py = by + rng() * bh;
        const pr = 2 + rng() * 14;
        const d = Math.floor(rng() * 32 - 16);
        alb.ctx.fillStyle = `rgba(${tone + warm + d},${tone + d},${tone - 16 + d},0.18)`;
        alb.ctx.beginPath();
        alb.ctx.arc(px, py, pr, 0, Math.PI * 2);
        alb.ctx.fill();
      }

      // Faint moss creep near bottom joints
      if (!gilded && rng() > 0.55) {
        alb.ctx.fillStyle = 'rgba(54,96,74,0.28)';
        alb.ctx.fillRect(bx, by + bh - 12, bw * (0.3 + rng() * 0.7), 12);
      }

      // Gilded trim inset for Royal Citadel masonry
      if (gilded && r % 3 === 0) {
        alb.ctx.fillStyle = 'rgba(212,164,70,0.48)';
        alb.ctx.fillRect(bx, by, bw, 5);
      }

      // Bump height per block
      const bv = 148 + Math.floor(rng() * 52);
      bmp.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bmp.ctx.fillRect(bx, by, bw, bh);
      bmp.ctx.strokeStyle = '#666666';
      bmp.ctx.lineWidth = 3;
      bmp.ctx.strokeRect(bx + 2, by + 2, bw - 4, bh - 4);

      const rv = 195 + Math.floor(rng() * 40);
      rgh.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rgh.ctx.fillRect(bx, by, bw, bh);
    }
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    normalMap: heightCanvasToNormalTexture(bmp.canvas, 2.6, repeat),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates Inlaid Celestial Temple Floor (veined ivory marble + gold rune rings + sapphire inlays)
 */
function buildRunicFloorMaps() {
  const size = 1024;
  const rng = mulberry32(404);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);
  const rgh = createCanvas(size);
  const emi = createCanvas(size);

  const cx = size / 2;
  const cy = size / 2;

  alb.ctx.fillStyle = '#DED8CA';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#5c5c5c';
  rgh.ctx.fillRect(0, 0, size, size);
  emi.ctx.fillStyle = '#000000';
  emi.ctx.fillRect(0, 0, size, size);

  // Subtle marble veins
  for (let i = 0; i < 95; i++) {
    let vx = rng() * size;
    let vy = rng() * size;
    alb.ctx.strokeStyle = rng() > 0.45 ? 'rgba(130,122,110,0.22)' : 'rgba(252,250,245,0.4)';
    alb.ctx.lineWidth = 0.8 + rng() * 2.5;
    alb.ctx.beginPath();
    alb.ctx.moveTo(vx, vy);
    for (let step = 0; step < 12; step++) {
      vx += (rng() - 0.5) * 90;
      vy += (rng() - 0.5) * 90;
      alb.ctx.lineTo(vx, vy);
    }
    alb.ctx.stroke();
  }

  // Radial masonry slabs
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    alb.ctx.strokeStyle = 'rgba(104,95,82,0.5)';
    alb.ctx.lineWidth = 4;
    bmp.ctx.strokeStyle = '#303030';
    bmp.ctx.lineWidth = 6;
    for (const ctx of [alb.ctx, bmp.ctx]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140);
      ctx.lineTo(cx + Math.cos(a) * 510, cy + Math.sin(a) * 510);
      ctx.stroke();
    }
  }

  // Concentric gilded gold inlays
  const drawRing = (r, color, lw, target) => {
    target.strokeStyle = color;
    target.lineWidth = lw;
    target.beginPath();
    target.arc(cx, cy, r, 0, Math.PI * 2);
    target.stroke();
  };

  for (const r of [140, 210, 315, 345, 455, 490]) {
    drawRing(r, '#D4A446', r === 315 || r === 455 ? 14 : 6, alb.ctx);
    drawRing(r, '#d6d6d6', 10, bmp.ctx);
    drawRing(r, '#2a2a2a', 10, rgh.ctx);
  }

  // Deep obsidian inner ring band
  drawRing(262, '#1A2438', 78, alb.ctx);
  drawRing(262, '#424242', 78, rgh.ctx);

  // Glowing sapphire celestial rune ring & 8-point star
  drawRing(262, '#3B82F6', 10, emi.ctx);
  drawRing(262, '#60A5FA', 8, alb.ctx);
  drawRing(182, '#1D4ED8', 8, emi.ctx);

  // Carved arcane rune glyphs around ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 262;
    const ry = cy + Math.sin(a) * 262;
    for (const ctx of [alb.ctx, emi.ctx]) {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(a + Math.PI / 2);
      ctx.strokeStyle = ctx === emi.ctx ? '#60A5FA' : '#93C5FD';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 18);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 8-point compass star in center
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const outer = i % 2 === 0 ? 195 : 135;
    for (const ctx of [alb.ctx, bmp.ctx, emi.ctx]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle =
        ctx === emi.ctx ? (i % 2 === 0 ? '#3B82F6' : '#000000') :
        ctx === bmp.ctx ? '#e4e4e4' :
        i % 2 === 0 ? '#D4A446' : '#2563EB';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(outer, 0);
      ctx.lineTo(0, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true }),
    bumpMap: finalizeTexture(bmp.canvas, { isColor: false }),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false }),
    emissiveMap: finalizeTexture(emi.canvas, { isColor: true }),
  };
}

/**
 * Generates Obsidian & Molten Demon Plate (#12141C + #DC2626 glowing magma veins)
 */
function buildObsidianMagmaMaps(repeat = [2, 2]) {
  const size = 512;
  const rng = mulberry32(666);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);
  const rgh = createCanvas(size);
  const emi = createCanvas(size);

  alb.ctx.fillStyle = '#12141C';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#888888';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#6e6e6e';
  rgh.ctx.fillRect(0, 0, size, size);
  emi.ctx.fillStyle = '#000000';
  emi.ctx.fillRect(0, 0, size, size);

  // Volcanic rock facets
  for (let i = 0; i < 1200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 6 + rng() * 24;
    const h = 4 + rng() * 16;
    const v = 16 + Math.floor(rng() * 28);
    alb.ctx.fillStyle = `rgba(${v},${v + 2},${v + 10},0.45)`;
    alb.ctx.fillRect(x, y, w, h);
    const bv = 90 + Math.floor(rng() * 110);
    bmp.ctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bmp.ctx.fillRect(x, y, w, h);
  }

  // Molten crimson-orange fracture veins
  for (let i = 0; i < 16; i++) {
    let vx = rng() * size;
    let vy = rng() * size;
    const path = [[vx, vy]];
    for (let s = 0; s < 14; s++) {
      vx += (rng() - 0.5) * 78;
      vy += (rng() - 0.5) * 78;
      path.push([vx, vy]);
    }
    const drawCrack = (ctx, color, lw) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    };
    drawCrack(bmp.ctx, '#1c1c1c', 11);
    drawCrack(emi.ctx, 'rgba(220,38,38,0.65)', 12);
    drawCrack(emi.ctx, '#F97316', 5);
    drawCrack(emi.ctx, '#FEF08A', 1.8);
    drawCrack(alb.ctx, '#DC2626', 6);
    drawCrack(rgh.ctx, '#d8d8d8', 8);
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    bumpMap: finalizeTexture(bmp.canvas, { isColor: false, repeat }),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
    emissiveMap: finalizeTexture(emi.canvas, { isColor: true, repeat }),
  };
}

/**
 * Generates Divine Sapphire Crystal Rune texture
 */
function buildSapphireRuneMaps() {
  const size = 256;
  const rng = mulberry32(777);
  const alb = createCanvas(size);
  const emi = createCanvas(size);

  const grad = alb.ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#1D4ED8');
  grad.addColorStop(0.5, '#3B82F6');
  grad.addColorStop(1, '#60A5FA');
  alb.ctx.fillStyle = grad;
  alb.ctx.fillRect(0, 0, size, size);

  emi.ctx.fillStyle = '#1d4ed8';
  emi.ctx.fillRect(0, 0, size, size);

  // Faceted crystal planes
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 50;
    alb.ctx.fillStyle = `rgba(147,197,253,${0.08 + rng() * 0.22})`;
    emi.ctx.fillStyle = `rgba(96,165,250,${0.15 + rng() * 0.35})`;
    for (const ctx of [alb.ctx, emi.ctx]) {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.65, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.65, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true }),
    emissiveMap: finalizeTexture(emi.canvas, { isColor: true }),
  };
}

/**
 * Generates Luminous Sacred Lands moss/grass terrain texture
 */
function buildSacredGroundMaps(repeat = [8, 8]) {
  const size = 512;
  const rng = mulberry32(808);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = '#334c3d';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#787878';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#d4d4d4';
  rgh.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 9000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 4.5;
    const pick = rng();
    if (pick > 0.992) {
      alb.ctx.fillStyle = 'rgba(96,165,250,0.6)'; // Subtle bioluminescent speck
    } else if (pick > 0.48) {
      alb.ctx.fillStyle = `rgba(${46 + Math.floor(rng() * 34)},${82 + Math.floor(rng() * 42)},${62 + Math.floor(rng() * 28)},0.38)`;
    } else {
      alb.ctx.fillStyle = `rgba(${78 + Math.floor(rng() * 30)},${76 + Math.floor(rng() * 28)},${64 + Math.floor(rng() * 24)},0.32)`;
    }
    alb.ctx.beginPath();
    alb.ctx.arc(x, y, r, 0, Math.PI * 2);
    alb.ctx.fill();

    const bv = 90 + Math.floor(rng() * 110);
    bmp.ctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bmp.ctx.fillRect(x, y, r, r);
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    bumpMap: finalizeTexture(bmp.canvas, { isColor: false, repeat }),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates dark hammered cloth texture for flowing royal ivory-gold cape
 */
function buildRoyalFabricMaps(repeat = [2, 2]) {
  const size = 256;
  const rng = mulberry32(909);
  const alb = createCanvas(size);
  const bmp = createCanvas(size);

  alb.ctx.fillStyle = '#F2EDE2';
  alb.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 4) {
    alb.ctx.strokeStyle = i % 8 === 0 ? 'rgba(218,208,188,0.35)' : 'rgba(255,255,255,0.25)';
    alb.ctx.lineWidth = 1;
    alb.ctx.beginPath();
    alb.ctx.moveTo(0, i);
    alb.ctx.lineTo(size, i);
    alb.ctx.stroke();

    bmp.ctx.strokeStyle = i % 8 === 0 ? '#a0a0a0' : '#656565';
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(0, i);
    bmp.ctx.lineTo(size, i);
    bmp.ctx.stroke();
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(i, 0);
    bmp.ctx.lineTo(i, size);
    bmp.ctx.stroke();
  }

  for (let j = 0; j < 200; j++) {
    alb.ctx.fillStyle = 'rgba(212,164,70,0.06)';
    alb.ctx.fillRect(rng() * size, rng() * size, 3, 3);
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    bumpMap: finalizeTexture(bmp.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates grounded veined Ivory Marble for Golden Kingdom citadel & GOD Temple
 * (Slightly warmed cream so ACESFilmic 0.85 stays crisp with zero whiteout glare)
 */
function buildIvoryMarbleMaps(repeat = [2, 2]) {
  const size = 512;
  const rng = mulberry32(1101);
  const alb = createCanvas(size);
  const hgt = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = '#C9C0AE';
  alb.ctx.fillRect(0, 0, size, size);
  hgt.ctx.fillStyle = '#929292';
  hgt.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#707070';
  rgh.ctx.fillRect(0, 0, size, size);

  // Subtle flowing marble mineral veins
  for (let i = 0; i < 65; i++) {
    let vx = rng() * size;
    let vy = rng() * size;
    const isLight = rng() > 0.45;
    alb.ctx.strokeStyle = isLight ? 'rgba(232,224,208,0.26)' : 'rgba(130,118,98,0.26)';
    alb.ctx.lineWidth = 0.8 + rng() * 2.6;
    hgt.ctx.strokeStyle = isLight ? 'rgba(165,165,165,0.2)' : 'rgba(105,105,105,0.25)';
    hgt.ctx.lineWidth = 1.4;
    for (const ctx of [alb.ctx, hgt.ctx]) {
      ctx.beginPath();
      ctx.moveTo(vx, vy);
    }
    for (let s = 0; s < 14; s++) {
      vx += (rng() - 0.5) * 72;
      vy += (rng() - 0.5) * 48;
      alb.ctx.lineTo(vx, vy);
      hgt.ctx.lineTo(vx, vy);
    }
    alb.ctx.stroke();
    hgt.ctx.stroke();
  }

  // Dressed marble ashlar tile seams with hairline gold accent
  for (let r = 0; r < 4; r++) {
    const y = (r * size) / 4;
    const off = (r % 2) * 128;
    alb.ctx.fillStyle = 'rgba(110,98,80,0.48)';
    alb.ctx.fillRect(0, y, size, 4);
    hgt.ctx.fillStyle = '#404040';
    hgt.ctx.fillRect(0, y, size, 5);
    rgh.ctx.fillStyle = '#c8c8c8';
    rgh.ctx.fillRect(0, y, size, 5);
    for (let c = 0; c < 2; c++) {
      const x = (c * 256 + off) % size;
      alb.ctx.fillRect(x, y, 4, 128);
      hgt.ctx.fillRect(x, y, 5, 128);
      rgh.ctx.fillRect(x, y, 5, 128);
    }
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    normalMap: heightCanvasToNormalTexture(hgt.canvas, 2.2, repeat),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates Royal Cobblestone Roads & Courtyard with subtle burnished-gold border trim
 */
function buildCobblestoneGoldMaps(repeat = [6, 6]) {
  const size = 512;
  const rng = mulberry32(1202);
  const alb = createCanvas(size);
  const hgt = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = '#3c3730';
  alb.ctx.fillRect(0, 0, size, size);
  hgt.ctx.fillStyle = '#242424';
  hgt.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#e0e0e0';
  rgh.ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 6;
    const colW = size / cols;
    const shift = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + shift + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      const shade = 86 + Math.floor(rng() * 38);
      const warm = 8 + Math.floor(rng() * 14);
      alb.ctx.fillStyle = `rgb(${shade + warm},${shade + 4},${shade - 6})`;
      alb.ctx.beginPath();
      alb.ctx.roundRect(x, y, w, h, 8);
      alb.ctx.fill();

      // Subtle stone grain
      const bv = 135 + Math.floor(rng() * 68);
      hgt.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      hgt.ctx.beginPath();
      hgt.ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 8);
      hgt.ctx.fill();

      const rv = 150 + Math.floor(rng() * 60);
      rgh.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rgh.ctx.fillRect(x, y, w, h);
    }
  }

  // Subtle inlaid royal gold divider strips
  for (const gy of [0, 256]) {
    alb.ctx.fillStyle = 'rgba(184,136,48,0.68)';
    alb.ctx.fillRect(0, gy, size, 6);
    hgt.ctx.fillStyle = '#ececec';
    hgt.ctx.fillRect(0, gy, size, 6);
    rgh.ctx.fillStyle = '#505050';
    rgh.ctx.fillRect(0, gy, size, 6);
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    normalMap: heightCanvasToNormalTexture(hgt.canvas, 3.0, repeat),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates furrowed ancient tree bark PBR maps for Sacred Lands Luminous Forest
 */
function buildTreeBarkMaps(repeat = [2, 4]) {
  const size = 512;
  const rng = mulberry32(1303);
  const alb = createCanvas(size);
  const hgt = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = '#3c342e';
  alb.ctx.fillRect(0, 0, size, size);
  hgt.ctx.fillStyle = '#505050';
  hgt.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#dcdcdc';
  rgh.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const w = 3 + rng() * 14;
    const y0 = rng() * size;
    const h = 45 + rng() * 170;
    const dark = rng() > 0.45;
    const tone = dark ? 44 + Math.floor(rng() * 24) : 78 + Math.floor(rng() * 26);
    alb.ctx.fillStyle = `rgb(${tone + 6},${tone},${tone - 4})`;
    alb.ctx.fillRect(x, y0, w, h);

    const hv = dark ? 40 + Math.floor(rng() * 35) : 145 + Math.floor(rng() * 75);
    hgt.ctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hgt.ctx.fillRect(x, y0, w, h);

    if (rng() > 0.94) {
      // Faint emerald-moss bark patch
      alb.ctx.fillStyle = 'rgba(38,94,68,0.42)';
      alb.ctx.fillRect(x, y0, w * 1.3, h * 0.35);
    }
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    normalMap: heightCanvasToNormalTexture(hgt.canvas, 3.4, repeat),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates glazed royal sapphire-blue roof tiles with subtle gold rim trim
 */
function buildSapphireRoofMaps(repeat = [3, 3]) {
  const size = 512;
  const rng = mulberry32(1404);
  const alb = createCanvas(size);
  const hgt = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = '#122952';
  alb.ctx.fillRect(0, 0, size, size);
  hgt.ctx.fillStyle = '#303030';
  hgt.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#606060';
  rgh.ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const rh = size / rows;
  const cols = 8;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cx = c * cw + off + cw * 0.5;
      const cy = r * rh;
      const blue = 88 + Math.floor(rng() * 44);
      alb.ctx.fillStyle = `rgb(${22 + Math.floor(rng() * 14)},${46 + Math.floor(rng() * 20)},${blue})`;
      alb.ctx.beginPath();
      alb.ctx.arc(cx, cy, cw * 0.52, 0, Math.PI, false);
      alb.ctx.lineTo(cx - cw * 0.52, cy - rh * 0.35);
      alb.ctx.lineTo(cx + cw * 0.52, cy - rh * 0.35);
      alb.ctx.closePath();
      alb.ctx.fill();
      alb.ctx.strokeStyle = 'rgba(184,136,48,0.45)';
      alb.ctx.lineWidth = 2;
      alb.ctx.stroke();

      hgt.ctx.fillStyle = `rgb(${155 + Math.floor(rng() * 55)},${155 + Math.floor(rng() * 55)},${155 + Math.floor(rng() * 55)})`;
      hgt.ctx.beginPath();
      hgt.ctx.arc(cx, cy, cw * 0.48, 0, Math.PI, false);
      hgt.ctx.fill();

      rgh.ctx.fillStyle = `rgb(${75 + Math.floor(rng() * 30)},${75 + Math.floor(rng() * 30)},${75 + Math.floor(rng() * 30)})`;
      rgh.ctx.beginPath();
      rgh.ctx.arc(cx, cy, cw * 0.48, 0, Math.PI, false);
      rgh.ctx.fill();
    }
  }

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    normalMap: heightCanvasToNormalTexture(hgt.canvas, 2.8, repeat),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

/**
 * Generates Royal Sapphire-and-Gold Heraldic Banner texture (pinned at top)
 */
function buildRoyalBannerTexture() {
  const { canvas, ctx } = createCanvas(256);
  const w = 256, h = 512;
  canvas.width = w; canvas.height = h;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#163168');
  grad.addColorStop(0.55, '#1D3F82');
  grad.addColorStop(1, '#102145');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Woven cloth grain
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, w, 2);
  }

  // Ornate gold double-borders
  ctx.strokeStyle = '#D4A446';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Royal Golden Sun-and-Sword crest
  ctx.save();
  ctx.translate(w / 2, h * 0.42);
  ctx.fillStyle = '#D4A446';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 64 : 34;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Sapphire inner diamond
  ctx.fillStyle = '#3B82F6';
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(20, 0); ctx.lineTo(0, 30); ctx.lineTo(-20, 0);
  ctx.closePath();
  ctx.fill();

  // Stylized sword silhouette
  ctx.fillStyle = '#E8DFC8';
  ctx.fillRect(-4, -90, 8, 178);
  ctx.fillStyle = '#D4A446';
  ctx.fillRect(-26, -18, 52, 8);
  ctx.restore();

  // Gold fringe at bottom hem
  for (let x = 0; x < w; x += 10) {
    ctx.fillStyle = '#D4A446';
    ctx.fillRect(x, h - 24, 6, 24);
  }

  return finalizeTexture(canvas, { isColor: true, repeat: [1, 1] });
}

/**
 * Generates dark scorched volcanic ash & obsidian rock PBR sets
 */
function buildRockNormalMaps(baseHex, streakHex, seed, repeat = [3, 3]) {
  const size = 512;
  const rng = mulberry32(seed);
  const alb = createCanvas(size);
  const hgt = createCanvas(size);
  const rgh = createCanvas(size);

  alb.ctx.fillStyle = baseHex;
  alb.ctx.fillRect(0, 0, size, size);
  hgt.ctx.fillStyle = '#7c7c7c';
  hgt.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#c8c8c8';
  rgh.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 6 + rng() * 34;
    const h = 4 + rng() * 20;
    alb.ctx.fillStyle = streakHex;
    alb.ctx.globalAlpha = 0.08 + rng() * 0.22;
    alb.ctx.fillRect(x, y, w, h);
    const hv = 65 + Math.floor(rng() * 145);
    hgt.ctx.globalAlpha = 0.32;
    hgt.ctx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hgt.ctx.fillRect(x, y, w, h);
    const rv = 150 + Math.floor(rng() * 85);
    rgh.ctx.globalAlpha = 0.25;
    rgh.ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rgh.ctx.fillRect(x, y, w, h);
  }
  alb.ctx.globalAlpha = 1;
  hgt.ctx.globalAlpha = 1;
  rgh.ctx.globalAlpha = 1;

  return {
    map: finalizeTexture(alb.canvas, { isColor: true, repeat }),
    normalMap: heightCanvasToNormalTexture(hgt.canvas, 3.0, repeat),
    roughnessMap: finalizeTexture(rgh.canvas, { isColor: false, repeat }),
  };
}

export class PBRMaterialLibrary {
  constructor() {
    this.timeUniforms = [];
    this.materials = {};
    this._initMaterials();
    this._initShaders();
  }

  _initMaterials() {
    this.csmTimeUniform = { value: 0 };
    this.timeUniforms.push(this.csmTimeUniform);

    const ivoryMaps = buildIvoryEnamelMaps([2, 2]);
    // CustomShaderMaterial extending MeshPhysicalMaterial: pulsing sapphire runes on GOD armor!
    this.materials.ivoryEnamel = new CustomShaderMaterial({
      baseMaterial: THREE.MeshPhysicalMaterial,
      ...ivoryMaps,
      color: 0xd8d1c2,
      roughness: 0.42,
      metalness: 0.14,
      clearcoat: 0.28,
      clearcoatRoughness: 0.3,
      bumpScale: 0.035,
      envMapIntensity: 0.55,
      uniforms: { uTime: this.csmTimeUniform },
      vertexShader: /* glsl */ `
        varying vec3 vCsmPos;
        void main() {
          vCsmPos = position;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vCsmPos;
        void main() {
          float wave = smoothstep(0.94, 0.995, sin(vCsmPos.y * 12.0 - uTime * 2.2) * cos(vCsmPos.x * 10.0));
          csm_Emissive = mix(csm_Emissive, vec3(0.22, 0.52, 1.0) * 1.15, wave * 0.42);
        }
      `,
    });

    const goldMaps = buildBurnishedGoldMaps([2, 2]);
    this.materials.burnishedGold = new THREE.MeshStandardMaterial({
      ...goldMaps,
      color: 0xb88830,
      metalness: 0.96,
      roughness: 0.25,
      bumpScale: 0.05,
      envMapIntensity: 0.85,
    });

    const goldTrimMaps = buildBurnishedGoldMaps([4, 1]);
    this.materials.goldTrim = new THREE.MeshStandardMaterial({
      ...goldTrimMaps,
      color: 0xc29238,
      metalness: 0.96,
      roughness: 0.24,
      bumpScale: 0.045,
      envMapIntensity: 0.9,
    });

    const sapphireMaps = buildSapphireRuneMaps();
    this.materials.sapphireCore = new THREE.MeshPhysicalMaterial({
      ...sapphireMaps,
      color: 0x2563eb,
      emissive: 0x1e5cff,
      emissiveIntensity: 3.0,
      roughness: 0.16,
      metalness: 0.22,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });

    this.materials.sapphireGlowSoft = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1e5cff,
      emissiveIntensity: 1.8,
      roughness: 0.28,
      metalness: 0.12,
      toneMapped: false,
    });

    const templeStoneMaps = buildTempleStoneMaps([2, 3], false);
    this.materials.templeStone = new THREE.MeshStandardMaterial({
      ...templeStoneMaps,
      color: 0x867e6e,
      roughness: 0.88,
      metalness: 0.04,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMapIntensity: 0.25,
    });

    const citadelStoneMaps = buildTempleStoneMaps([4, 2], true);
    this.materials.citadelMasonry = new THREE.MeshStandardMaterial({
      ...citadelStoneMaps,
      color: 0x625c52,
      roughness: 0.78,
      metalness: 0.12,
      normalScale: new THREE.Vector2(0.9, 0.9),
      envMapIntensity: 0.3,
    });

    const ivoryMarbleMaps = buildIvoryMarbleMaps([2, 2]);
    this.materials.ivoryMarble = new THREE.MeshStandardMaterial({
      ...ivoryMarbleMaps,
      color: 0xd0c7b4, // Rich warm marble — pops strongly without whiteout glare
      roughness: 0.44,
      metalness: 0.08,
      normalScale: new THREE.Vector2(0.55, 0.55),
      envMapIntensity: 0.38,
    });

    const cobbleMaps = buildCobblestoneGoldMaps([8, 8]);
    this.materials.cobblestoneGold = new THREE.MeshStandardMaterial({
      ...cobbleMaps,
      color: 0x8d8576,
      roughness: 0.82,
      metalness: 0.08,
      normalScale: new THREE.Vector2(1.15, 1.15),
      envMapIntensity: 0.25,
    });

    const sapphireRoofMaps = buildSapphireRoofMaps([3, 3]);
    this.materials.sapphireRoof = new THREE.MeshStandardMaterial({
      ...sapphireRoofMaps,
      color: 0x1d478f,
      roughness: 0.34,
      metalness: 0.36,
      normalScale: new THREE.Vector2(0.95, 0.95),
      envMapIntensity: 0.65,
    });

    const floorMaps = buildRunicFloorMaps();
    this.materials.runicFloor = new THREE.MeshStandardMaterial({
      ...floorMaps,
      color: 0x615a4e,
      roughness: 0.62,
      metalness: 0.14,
      emissive: 0x1e5cff,
      emissiveIntensity: 0.95,
      bumpScale: 0.08,
      envMapIntensity: 0.25,
    });

    const obsidianMaps = buildObsidianMagmaMaps([2, 2]);
    // CustomShaderMaterial extending MeshStandardMaterial: animated flowing magma veins!
    this.materials.obsidianMagma = new CustomShaderMaterial({
      baseMaterial: THREE.MeshStandardMaterial,
      ...obsidianMaps,
      color: 0x1e1b22,
      roughness: 0.56,
      metalness: 0.52,
      emissive: 0xff4e1a,
      emissiveIntensity: 2.2,
      bumpScale: 0.12,
      envMapIntensity: 0.35,
      uniforms: { uTime: this.csmTimeUniform },
      vertexShader: /* glsl */ `
        varying vec3 vLavaPos;
        void main() {
          vLavaPos = position;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vLavaPos;
        void main() {
          float pulse = 0.72 + 0.28 * sin(uTime * 1.9 + vLavaPos.x * 0.4 + vLavaPos.z * 0.3);
          csm_Emissive *= pulse;
        }
      `,
    });

    const groundMaps = buildSacredGroundMaps([10, 10]);
    this.materials.sacredGround = new THREE.MeshStandardMaterial({
      ...groundMaps,
      color: 0x1e3a24,
      roughness: 0.94,
      metalness: 0.02,
      bumpScale: 0.16,
      envMapIntensity: 0.15,
    });

    const fabricMaps = buildRoyalFabricMaps([2, 2]);
    this.materials.royalFabric = new THREE.MeshStandardMaterial({
      ...fabricMaps,
      color: 0xd9d2c3,
      roughness: 0.84,
      metalness: 0.05,
      side: THREE.DoubleSide,
      bumpScale: 0.03,
      envMapIntensity: 0.2,
    });

    // Animated Royal Sapphire-and-Gold Heraldic Banner (CSM wind sway pinned at top edge)
    const bannerTex = buildRoyalBannerTexture();
    this.materials.royalBanner = new CustomShaderMaterial({
      baseMaterial: THREE.MeshStandardMaterial,
      map: bannerTex,
      roughness: 0.72,
      metalness: 0.12,
      side: THREE.DoubleSide,
      envMapIntensity: 0.25,
      uniforms: { uTime: this.csmTimeUniform },
      vertexShader: /* glsl */ `
        uniform float uTime;
        void main() {
          vec3 p = position;
          float droop = clamp(1.0 - uv.y, 0.0, 1.0);
          float phase = 0.0;
          #ifdef USE_INSTANCING
            phase = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;
          #endif
          float gust = sin(uTime * 2.4 + uv.y * 5.0 + phase) * 0.42
                     + sin(uTime * 4.1 + uv.x * 3.0 + phase) * 0.14;
          p.z += gust * droop * droop;
          p.x += cos(uTime * 1.6 + uv.y * 3.0 + phase) * 0.12 * droop;
          csm_Position = p;
        }
      `,
    });

    // CustomShaderMaterial extending MeshStandardMaterial: organic foliage wind sway + sapphire-teal rim glow!
    this.materials.biolumLeaf = new CustomShaderMaterial({
      baseMaterial: THREE.MeshStandardMaterial,
      color: 0x164a3b,
      roughness: 0.66,
      metalness: 0.04,
      side: THREE.DoubleSide,
      envMapIntensity: 0.22,
      uniforms: { uTime: this.csmTimeUniform },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vLeafNrm;
        varying vec3 vLeafView;
        varying float vLeafTip;
        void main() {
          vec3 swayPos = position;
          float phase = 0.0;
          #ifdef USE_INSTANCING
            phase = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.09;
          #endif
          float wind = sin(uTime * 1.45 + position.x * 0.7 + position.z * 0.55 + phase) * 0.26;
          swayPos.x += wind;
          swayPos.z += wind * 0.55;
          swayPos.y += cos(uTime * 1.15 + phase + position.x * 0.4) * 0.09;
          csm_Position = swayPos;

          vLeafTip = clamp(length(position.xz) * 0.28, 0.0, 1.0);
          vec4 localPos = vec4(swayPos, 1.0);
          vec3 localNrm = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNrm = mat3(instanceMatrix) * localNrm;
          #endif
          vec4 mvPos = modelViewMatrix * localPos;
          vLeafView = normalize(-mvPos.xyz);
          vLeafNrm = normalize(normalMatrix * localNrm);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vLeafNrm;
        varying vec3 vLeafView;
        varying float vLeafTip;
        void main() {
          float rim = pow(max(1.0 - abs(dot(normalize(vLeafNrm), normalize(vLeafView))), 1e-4), 2.2);
          vec3 tealSapphire = mix(vec3(0.06, 0.42, 0.52), vec3(0.18, 0.54, 0.96), vLeafTip);
          csm_Emissive = tealSapphire * (0.14 + rim * 0.42 + vLeafTip * 0.16);
        }
      `,
    });

    // Soft blossom foliage for Queen Elara's Sanctuary flowering trees
    this.materials.blossomLeaf = new THREE.MeshStandardMaterial({
      color: 0xb9c9de,
      emissive: 0x1e40af,
      emissiveIntensity: 0.18,
      roughness: 0.68,
      metalness: 0.04,
      side: THREE.DoubleSide,
      envMapIntensity: 0.22,
    });

    const barkMaps = buildTreeBarkMaps([1, 3]);
    this.materials.luminousBark = new THREE.MeshStandardMaterial({
      ...barkMaps,
      color: 0x564c44,
      roughness: 0.92,
      metalness: 0.03,
      normalScale: new THREE.Vector2(1.25, 1.25),
      envMapIntensity: 0.18,
    });
    this.materials.treeBark = this.materials.luminousBark;

    const ashMaps = buildRockNormalMaps('#34302e', '#1c1918', 1505, [3, 3]);
    this.materials.ashRock = new THREE.MeshStandardMaterial({
      ...ashMaps,
      roughness: 0.9,
      metalness: 0.05,
      normalScale: new THREE.Vector2(1.2, 1.2),
      envMapIntensity: 0.2,
    });

    const obsRockMaps = buildRockNormalMaps('#22242c', '#4a4e5c', 1606, [2, 2]);
    this.materials.obsidianRock = new THREE.MeshStandardMaterial({
      ...obsRockMaps,
      roughness: 0.72,
      metalness: 0.18,
      normalScale: new THREE.Vector2(1.25, 1.25),
      envMapIntensity: 0.28,
    });

    this.materials.marketClothBlue = new THREE.MeshStandardMaterial({
      ...fabricMaps,
      color: 0x244885,
      roughness: 0.82,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    this.materials.marketClothCrimson = new THREE.MeshStandardMaterial({
      ...fabricMaps,
      color: 0x7b2d32,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    const timberMaps = buildTreeBarkMaps([2, 2]);
    this.materials.warmTimber = new THREE.MeshStandardMaterial({
      ...timberMaps,
      color: 0x6b4c30,
      roughness: 0.86,
      metalness: 0.04,
      normalScale: new THREE.Vector2(0.8, 0.8),
    });

    this.materials.darkBronze = new THREE.MeshStandardMaterial({
      ...buildBurnishedGoldMaps([2, 2]),
      color: 0x473a2c,
      metalness: 0.78,
      roughness: 0.42,
      bumpScale: 0.04,
    });
    this.materials.darkIron = new THREE.MeshStandardMaterial({
      ...obsRockMaps,
      color: 0x3b3f47,
      metalness: 0.82,
      roughness: 0.38,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
  }

  _initShaders() {
    // 1. UV-Scrolling Celestial Waterfall & Grand Sea Water Shader
    const waterfallUniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x0c3470) },
      uShallowColor: { value: new THREE.Color(0x3a94e8) },
      uFoamColor: { value: new THREE.Color(0xdcf0ff) },
    };
    this.timeUniforms.push(waterfallUniforms.uTime);
    this.materials.celestialWaterfall = new THREE.ShaderMaterial({
      uniforms: waterfallUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.z += sin(uv.y * 12.0 + uTime * 3.8 + uv.x * 6.0) * 0.08;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform highp float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        varying vec2 vUv;
        varying vec3 vNormalW;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec2 uv1 = vec2(vUv.x * 5.0, vUv.y * 3.0 + uTime * 0.85);
          vec2 uv2 = vec2(vUv.x * 9.0 - 0.3, vUv.y * 6.0 + uTime * 1.35);
          float streak = noise(uv1) * 0.65 + noise(uv2) * 0.35;
          float foam = smoothstep(0.56, 0.84, streak);
          float crest = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
          float edgeFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float bottomMist = smoothstep(0.28, 0.0, vUv.y);
          float topLip = smoothstep(0.84, 0.99, vUv.y);

          vec3 col = mix(uDeepColor, uShallowColor, streak * 0.85 + 0.15);
          col = mix(col, uFoamColor, foam * 0.65 + bottomMist * 0.72 + topLip * 0.5);
          col *= 1.08 + foam * 0.35;

          float alpha = (0.58 + foam * 0.28 + bottomMist * 0.22) * edgeFade * (0.45 + 0.55 * crest);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        }
      `,
    });

    // 2. Animated Grand Sea / Pool Surface Shader
    const poolUniforms = {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x0b2c5c) },
      uShallow: { value: new THREE.Color(0x2878cc) },
      uGlint: { value: new THREE.Color(0xd7ecff) },
    };
    this.timeUniforms.push(poolUniforms.uTime);
    this.materials.celestialPool = new THREE.ShaderMaterial({
      uniforms: poolUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 0.9 + uTime * 1.6) * 0.06 + cos(p.y * 1.1 + uTime * 1.2) * 0.05;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform highp float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uGlint;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          vec2 p = vWorldPos.xz * 0.22;
          float w1 = sin(p.x * 3.2 + uTime * 1.5 + sin(p.y * 2.4 - uTime));
          float w2 = cos(p.y * 3.8 - uTime * 1.3 + cos(p.x * 2.1 + uTime * 0.7));
          float caustic = smoothstep(0.55, 1.4, abs(w1 + w2));
          float dist = length(vUv - 0.5) * 2.0;
          vec3 col = mix(uShallow, uDeep, smoothstep(0.15, 0.98, dist));
          col = mix(col, uGlint, caustic * 0.52);
          float alpha = 0.82 * (1.0 - smoothstep(0.86, 1.0, dist) * 0.4);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    // 3. Shimmering Hexagonal Golden Gate Energy Barrier Shader (Figure 8)
    const hexUniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x1d4ed8) },
      uColorB: { value: new THREE.Color(0x60a5fa) },
      uGold: { value: new THREE.Color(0xf4c96b) },
    };
    this.timeUniforms.push(hexUniforms.uTime);
    this.materials.hexBarrier = new THREE.ShaderMaterial({
      uniforms: hexUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform highp float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uGold;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;

        float hexDist(vec2 p) {
          p = abs(p);
          float c = dot(p, normalize(vec2(1.0, 1.73205)));
          return max(c, p.x);
        }

        void main() {
          vec2 uv = vUv * vec2(11.0, 7.5);
          vec2 r = vec2(1.0, 1.73205);
          vec2 h = r * 0.5;
          vec2 a = mod(uv, r) - h;
          vec2 b = mod(uv - h, r) - h;
          vec2 gv = dot(a, a) < dot(b, b) ? a : b;
          float d = hexDist(gv);
          float edge = smoothstep(0.42, 0.49, d);

          float scan = 0.5 + 0.5 * sin(vUv.y * 16.0 - uTime * 3.4);
          float pulse = 0.72 + 0.28 * sin(uTime * 2.2 + vUv.x * 5.0);
          float fresnel = pow(max(1.0 - abs(dot(vNormalW, vViewDir)), 1e-4), 2.2);
          float borderGlow = smoothstep(0.14, 0.0, vUv.x) + smoothstep(0.86, 1.0, vUv.x)
                           + smoothstep(0.14, 0.0, vUv.y) + smoothstep(0.86, 1.0, vUv.y);

          vec3 col = mix(uColorA, uColorB, edge * 0.9 + scan * 0.35);
          col = mix(col, uGold, clamp(borderGlow * 0.28, 0.0, 0.45));
          float alpha = (0.14 + edge * 0.58 * pulse + fresnel * 0.4 + clamp(borderGlow, 0.0, 1.0) * 0.35);
          gl_FragColor = vec4(col * 1.45, clamp(alpha, 0.0, 0.92));
        }
      `,
    });

    // 4. Biome-Reactive Atmospheric Sky Dome Shader
    const skyUniforms = {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(0x162956) },
      uMid: { value: new THREE.Color(0x3c699d) },
      uHorizon: { value: new THREE.Color(0xf2d9a8) },
      uGlow: { value: new THREE.Color(0xffe4aa) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.55, 0.42).normalize() },
    };
    this.timeUniforms.push(skyUniforms.uTime);
    this.skyUniforms = skyUniforms;
    this.materials.skyDome = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform highp float uTime;
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGlow;
        uniform vec3 uSunDir;
        varying vec3 vDir;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        // Fast mobile-safe 2-octave billowing FBM cloud density
        float cloudFbm(vec2 p) {
          return vnoise(p) * 0.64 + vnoise(p * 2.13 + vec2(3.7, 1.9)) * 0.36;
        }

        // Henyey-Greenstein forward scattering phase for natural sun halo
        float hgPhase(float cosTheta, float g) {
          float g2 = g * g;
          return (1.0 - g2) / max(0.05, pow(max(1.0 + g2 - 2.0 * g * cosTheta, 1e-4), 1.5)) * 0.0796;
        }

        void main() {
          vec3 dir = normalize(vDir);
          vec3 sunD = normalize(uSunDir);
          float h = clamp(dir.y, -0.25, 1.0);
          float sunDot = max(dot(dir, sunD), 1e-4);

          // Multi-stop atmospheric zenith -> mid -> horizon gradient
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
          col = mix(col, uZenith, smoothstep(0.28, 0.92, h));

          // Subtle twinkling circular pinpoint stars visible ONLY in dark linear-space biomes (Ashen/Demon)
          float zenithLum = dot(uZenith, vec3(0.2126, 0.7152, 0.0722));
          float darkness = 1.0 - smoothstep(0.012, 0.048, zenithLum);
          if (h > 0.08 && darkness > 0.05) {
            vec2 gp = dir.xz / max(h, 0.14) * 72.0;
            vec2 cell = floor(gp);
            vec2 f = fract(gp) - 0.5;
            float sh = hash2(cell);
            float dotMask = smoothstep(0.18, 0.03, length(f));
            float star = step(0.986, sh) * dotMask * (0.65 + 0.35 * sin(uTime * 2.4 + sh * 62.8));
            col += vec3(0.92, 0.95, 1.0) * star * darkness * smoothstep(0.08, 0.35, h) * 1.1;
          }

          // Layered billowing FBM clouds with sun-facing silver lining & shaded base
          if (h > 0.02) {
            vec2 cuv = dir.xz / (h + 0.24) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);
            float baseC = cloudFbm(cuv);
            float litC = cloudFbm(cuv + sunD.xz * 0.18);
            float puff = smoothstep(0.46, 0.78, baseC);
            float sunEdge = clamp((baseC - litC) * 2.8 + 0.5, 0.0, 1.0);
            vec3 cloudShade = mix(uZenith * 0.78, uMid, 0.42);
            vec3 cloudLit = mix(uHorizon, uGlow, 0.55) * (0.95 + hgPhase(sunDot, 0.58) * 1.15);
            vec3 cloudCol = mix(cloudShade, cloudLit, sunEdge);
            float fade = smoothstep(0.02, 0.22, h);
            col = mix(col, cloudCol, puff * 0.58 * fade);
          }

          // Atmospheric solar scattering glow + crisp solar disc (v3 balanced)
          col += uGlow * (pow(sunDot, 10.0) * 0.32 + hgPhase(sunDot, 0.72) * 0.22);
          col += vec3(1.0, 0.96, 0.88) * pow(sunDot, 120.0) * 0.55;
          col += uGlow * pow(sunDot, 700.0) * 0.9;
          col = mix(col, vec3(1.0, 0.98, 0.9), smoothstep(0.99925, 0.99958, sunDot));

          // Subtle darker nadir ground bounce
          col = mix(col, uZenith * 0.38, smoothstep(0.02, -0.24, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    // 5. Animated Domain-Warped Magma Fissure River Shader (Demon Territory)
    const magmaUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]);
    this.timeUniforms.push(magmaUniforms.uTime);
    this.materials.magmaFlow = new THREE.ShaderMaterial({
      uniforms: magmaUniforms,
      fog: true,
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        varying vec2 vP;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vP = world.xz * 0.22;
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        #include <fog_pars_fragment>
        uniform highp float uTime;
        varying vec2 vP;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          // Domain warp, then two layers scrolling against each other
          vec2 w = vec2(noise(vP + uTime * 0.16), noise(vP - uTime * 0.13 + 7.3));
          float a = noise(vP * 1.3 + w * 1.6 + vec2(uTime * 0.34, uTime * 0.08));
          float b = noise(vP * 2.7 - w * 1.1 - vec2(uTime * 0.22, -uTime * 0.17));
          float n = a * 0.65 + b * 0.35;
          float crack = 1.0 - smoothstep(0.02, 0.2, abs(n - 0.5));
          float pool = smoothstep(0.56, 0.74, n);
          float heat = max(crack, pool);
          vec3 crust = vec3(0.07, 0.035, 0.035) + vec3(0.09, 0.02, 0.01) * b;
          vec3 col = mix(crust, vec3(0.9, 0.2, 0.04), smoothstep(0.0, 0.55, heat));
          col = mix(col, vec3(1.0, 0.62, 0.08), smoothstep(0.45, 0.85, heat));
          col = mix(col, vec3(1.0, 0.92, 0.5), smoothstep(0.82, 1.0, heat) * (0.75 + 0.25 * sin(uTime * 3.0 + n * 20.0)));
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
        }
      `,
    });
  }

  applyBiomeSky(biomePreset, alpha = 1.0) {
    if (!this.skyUniforms || !biomePreset) return;
    if (!this._skyTmpColor) {
      this._skyTmpColor = new THREE.Color();
      this._skyTmpVec = new THREE.Vector3();
    }
    this.skyUniforms.uZenith.value.lerp(this._skyTmpColor.set(biomePreset.skyZenith), alpha);
    this.skyUniforms.uMid.value.lerp(this._skyTmpColor.set(biomePreset.skyMid), alpha);
    this.skyUniforms.uHorizon.value.lerp(this._skyTmpColor.set(biomePreset.skyHorizon), alpha);
    this.skyUniforms.uGlow.value.lerp(this._skyTmpColor.set(biomePreset.skyGlow), alpha);
    this._skyTmpVec.set(biomePreset.sunPos[0], biomePreset.sunPos[1], biomePreset.sunPos[2]).normalize();
    this.skyUniforms.uSunDir.value.lerp(this._skyTmpVec, alpha).normalize();
  }

  update(elapsedSec) {
    for (let i = 0; i < this.timeUniforms.length; i++) {
      this.timeUniforms[i].value = elapsedSec;
    }
  }
}
