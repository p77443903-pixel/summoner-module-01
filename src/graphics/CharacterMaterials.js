import * as THREE from 'three';

/**
 * SUMMONER — Module 01: Character & Ally Procedural PBR Materials
 * Complements PBRMaterialLibrary.js with anime-inspired realistic skin,
 * brushed silver-white hair, dark leather strapping, royal blue undersuit,
 * and distinctive squadmate armor materials (matching Figures 1 & 3).
 */

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { canvas: c, ctx: c.getContext('2d') };
}

function makeTex(canvas, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildHairMaps() {
  const { canvas, ctx } = makeCanvas(256);
  const { canvas: bc, ctx: bctx } = makeCanvas(256);
  ctx.fillStyle = '#E6E9F0';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = (i / 420) * 256;
    const tone = 212 + Math.floor(Math.sin(i * 1.7) * 22);
    ctx.strokeStyle = `rgb(${tone},${tone + 4},${tone + 12})`;
    ctx.lineWidth = 1.2 + (i % 3) * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 4, 80, x - 4, 176, x, 256);
    ctx.stroke();

    const bv = 100 + Math.floor(Math.sin(i * 2.1) * 45);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x, 256);
    bctx.stroke();
  }
  return { map: makeTex(canvas, true), bumpMap: makeTex(bc, false) };
}

function buildSkinMap() {
  const { canvas, ctx } = makeCanvas(256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#F3D2BC');
  g.addColorStop(0.5, '#EDC4AA');
  g.addColorStop(1, '#E2B397');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,220,0.12)' : 'rgba(195,140,115,0.08)';
    ctx.fillRect(x, y, 4, 4);
  }
  return makeTex(canvas, true);
}

function buildLeatherMaps(baseHex = '#232834') {
  const { canvas, ctx } = makeCanvas(256);
  const { canvas: bc, ctx: bctx } = makeCanvas(256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = (i * 47) % 256;
    const y = (i * 89) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 6, 3);
    const b = i % 2 === 0 ? 150 : 96;
    bctx.fillStyle = `rgb(${b},${b},${b})`;
    bctx.fillRect(x, y, 5, 3);
  }
  // Subtle quilted diamond stitch
  ctx.strokeStyle = 'rgba(212,164,70,0.18)';
  ctx.lineWidth = 1;
  for (let o = -256; o < 512; o += 32) {
    ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + 256, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(o + 256, 0); ctx.lineTo(o, 256); ctx.stroke();
  }
  return { map: makeTex(canvas, true), bumpMap: makeTex(bc, false) };
}

function buildSteelPlateMaps(tint = '#5A6578') {
  const { canvas, ctx } = makeCanvas(256);
  const { canvas: bc, ctx: bctx } = makeCanvas(256);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    const y = (i * 53) % 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + 3); ctx.stroke();
    const bv = 110 + (i % 40);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(256, y); bctx.stroke();
  }
  return { map: makeTex(canvas, true), bumpMap: makeTex(bc, false) };
}

export function createCharacterMaterials() {
  const hair = buildHairMaps();
  const undersuit = buildLeatherMaps('#1C263B');
  const darkLeather = buildLeatherMaps('#2A211B');
  const vanguardSteel = buildSteelPlateMaps('#586274');
  const arcaneCloth = buildLeatherMaps('#1D3566');
  const runnerLeather = buildLeatherMaps('#1A202C');

  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return {
    skin: isMobile
      ? new THREE.MeshStandardMaterial({
          map: buildSkinMap(),
          roughness: 0.56,
          metalness: 0.0,
        })
      : new THREE.MeshPhysicalMaterial({
          map: buildSkinMap(),
          roughness: 0.56,
          metalness: 0.0,
          sheen: 0.25,
          sheenRoughness: 0.7,
          sheenColor: new THREE.Color(0xffc8aa),
        }),
    silverHair: new THREE.MeshStandardMaterial({
      ...hair,
      color: 0xeff2f8,
      roughness: 0.42,
      metalness: 0.14,
      bumpScale: 0.025,
    }),
    auburnHair: new THREE.MeshStandardMaterial({
      ...hair,
      color: 0x4b3528,
      roughness: 0.52,
      metalness: 0.06,
      bumpScale: 0.02,
    }),
    blondeHair: new THREE.MeshStandardMaterial({
      ...hair,
      color: 0xe8d094,
      roughness: 0.44,
      metalness: 0.12,
      bumpScale: 0.02,
    }),
    royalUndersuit: new THREE.MeshStandardMaterial({
      ...undersuit,
      roughness: 0.68,
      metalness: 0.12,
      bumpScale: 0.03,
    }),
    darkLeather: new THREE.MeshStandardMaterial({
      ...darkLeather,
      roughness: 0.72,
      metalness: 0.08,
      bumpScale: 0.035,
    }),
    eyeSapphire: new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x60a5fa,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.1,
    }),
    vanguardSteel: new THREE.MeshStandardMaterial({
      ...vanguardSteel,
      roughness: 0.34,
      metalness: 0.82,
      bumpScale: 0.04,
    }),
    arcaneRobe: new THREE.MeshStandardMaterial({
      ...arcaneCloth,
      roughness: 0.76,
      metalness: 0.1,
      side: THREE.DoubleSide,
      bumpScale: 0.03,
    }),
    runnerPlate: new THREE.MeshStandardMaterial({
      ...runnerLeather,
      roughness: 0.44,
      metalness: 0.45,
      bumpScale: 0.035,
    }),
    bladeSteel: new THREE.MeshStandardMaterial({
      ...vanguardSteel,
      color: 0xd9e6f6,
      roughness: 0.18,
      metalness: 0.94,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.28,
      bumpScale: 0.02,
    }),
    emeraldGlow: new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x10b981,
      emissiveIntensity: 2.0,
      roughness: 0.15,
      metalness: 0.2,
      toneMapped: false,
    }),
    goldGlow: new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd4a446,
      emissiveIntensity: 1.9,
      roughness: 0.18,
      metalness: 0.3,
      toneMapped: false,
    }),
  };
}
