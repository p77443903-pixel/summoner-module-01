import * as THREE from 'three';

/**
 * SUMMONER — Phase 2: ProceduralPBRFactory & Contact Shadows
 *
 * Solves:
 * 1. Flat untextured brown Temple doors, Ashen cover boxes, King's throne, and flat cobblestones
 * 2. Floating characters/NPCs/market stalls -> soft radial contact shadow blobs
 *
 * Mobile-safe: generates & caches lightweight 512x512 procedural albedo + bump/roughness maps
 * once at startup so materials are shared across meshes (zero runtime overhead).
 */

const _materialCache = new Map();

function makeCanvas(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d') };
}

function toTiledTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Returns a cached PBR MeshStandardMaterial for:
 * - 'temple_wood' (God Temple Doors & King Aldric's Throne)
 * - 'cobblestone' (Golden Kingdom Royal Citadel Plaza)
 * - 'ashen_barricade' (Ashen Frontier War Border cover boxes)
 * - 'bloodstone_brick' (Demon Fortress walls & courtyard)
 */
export function getProceduralPBRMaterial(type, repeatX = 2, repeatY = 2) {
  const key = `${type}_${repeatX}_${repeatY}`;
  if (_materialCache.has(key)) return _materialCache.get(key);

  const { canvas: albedoC, ctx: aCtx } = makeCanvas(512);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(512);

  let roughness = 0.78;
  let metalness = 0.08;

  if (type === 'temple_wood') {
    // Rich dark carved wood planks with royal gold trim bands
    aCtx.fillStyle = '#4B2E1E';
    aCtx.fillRect(0, 0, 512, 512);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 512);

    for (let x = 0; x < 512; x += 64) {
      aCtx.fillStyle = x % 128 === 0 ? '#563624' : '#442819';
      aCtx.fillRect(x + 2, 0, 60, 512);
      // Wood grain streaks
      aCtx.fillStyle = 'rgba(25, 12, 6, 0.25)';
      for (let g = 0; g < 16; g++) {
        aCtx.fillRect(x + 4 + Math.random() * 54, 0, 2, 512);
      }
      // Plank seam in bump map
      bCtx.fillStyle = '#202020';
      bCtx.fillRect(x, 0, 3, 512);
    }
    // Horizontal carved gold band
    aCtx.fillStyle = '#C89B3C';
    aCtx.fillRect(0, 236, 512, 40);
    bCtx.fillStyle = '#E0E0E0';
    bCtx.fillRect(0, 236, 512, 40);
    roughness = 0.58;
    metalness = 0.22;
  } else if (type === 'cobblestone') {
    // Golden Kingdom warm limestone cobbles with mortar depth
    aCtx.fillStyle = '#6E6254';
    aCtx.fillRect(0, 0, 512, 512);
    bCtx.fillStyle = '#252525';
    bCtx.fillRect(0, 0, 512, 512);

    const rows = 8;
    const cols = 4;
    const h = 512 / rows;
    const w = 512 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = 158 + Math.floor(Math.random() * 34);
        aCtx.fillStyle = `rgb(${shade}, ${shade - 14}, ${shade - 32})`;
        aCtx.fillRect(c * w + offset + 4, r * h + 4, w - 8, h - 8);

        const bVal = 175 + Math.floor(Math.random() * 55);
        bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bCtx.fillRect(c * w + offset + 4, r * h + 4, w - 8, h - 8);
      }
    }
    roughness = 0.72;
    metalness = 0.05;
  } else if (type === 'ashen_barricade') {
    // Scarred charred timber + iron bolt bands for Ashen Frontier cover
    aCtx.fillStyle = '#2E231D';
    aCtx.fillRect(0, 0, 512, 512);
    bCtx.fillStyle = '#606060';
    bCtx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 85) {
      aCtx.fillStyle = y % 170 === 0 ? '#3A2C24' : '#2A201B';
      aCtx.fillRect(0, y + 3, 512, 79);
      bCtx.fillStyle = '#181818';
      bCtx.fillRect(0, y, 512, 4);
    }
    // Iron reinforcement straps
    aCtx.fillStyle = '#4B4E54';
    aCtx.fillRect(72, 0, 38, 512);
    aCtx.fillRect(402, 0, 38, 512);
    bCtx.fillStyle = '#EAEAEA';
    bCtx.fillRect(72, 0, 38, 512);
    bCtx.fillRect(402, 0, 38, 512);
    roughness = 0.82;
    metalness = 0.25;
  } else {
    // 'bloodstone_brick' — dark volcanic obsidian masonry for Demon Fortress
    aCtx.fillStyle = '#1A1113';
    aCtx.fillRect(0, 0, 512, 512);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, 0, 512, 512);

    for (let r = 0; r < 8; r++) {
      const offset = (r % 2) * 64;
      for (let c = -1; c <= 4; c++) {
        const v = 34 + Math.floor(Math.random() * 20);
        aCtx.fillStyle = `rgb(${v + 12}, ${v}, ${v + 4})`;
        aCtx.fillRect(c * 128 + offset + 3, r * 64 + 3, 122, 58);

        bCtx.fillStyle = '#C8C8C8';
        bCtx.fillRect(c * 128 + offset + 3, r * 64 + 3, 122, 58);
      }
    }
    roughness = 0.68;
    metalness = 0.15;
  }

  const map = toTiledTexture(albedoC, repeatX, repeatY, true);
  const bumpMap = toTiledTexture(bumpC, repeatX, repeatY, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.08,
    roughness,
    metalness
  });

  _materialCache.set(key, mat);
  return mat;
}

let _contactShadowMat = null;

/**
 * Create a lightweight soft dark contact-shadow disc.
 * Attach at `y = 0.02` under GOD, squadmates, NPCs, bosses, and market stalls.
 */
export function createContactShadowBlob(radius = 0.75, opacity = 0.48) {
  if (!_contactShadowMat) {
    const { canvas, ctx } = makeCanvas(128);
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    _contactShadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false
    });
  }

  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, _contactShadowMat);
  mesh.position.y = 0.025;
  mesh.renderOrder = 1;
  mesh.name = 'ContactShadowBlob';
  return mesh;
}
