import * as THREE from 'three';

/** Cached 512px procedural carved-panel PBR maps (albedo, normal, packed ao/rough/metal). */
const cache = new Map();

function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  return c;
}

function buildHeight() {
  const c = canvas();
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  const frame = (x, y, w, h, shade, width) => {
    g.strokeStyle = shade; g.lineWidth = width; g.strokeRect(x, y, w, h);
  };
  frame(10, 10, 492, 492, '#d0d0d0', 20);
  frame(40, 40, 432, 432, '#303030', 8);
  frame(64, 64, 384, 384, '#b8b8b8', 12);
  g.strokeStyle = '#c8c8c8';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(256, 96); g.lineTo(416, 256); g.lineTo(256, 416); g.lineTo(96, 256); g.closePath();
  g.stroke();
  for (const r of [96, 56]) { g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#e0e0e0';
  for (const [x, y] of [[40, 40], [472, 40], [40, 472], [472, 472], [256, 256]]) {
    g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill();
  }
  return c;
}

export function carvedMaterial({ base = '#8a6a33', accent = '#d9b35b', metalness = 0.55, roughness = 0.5 } = {}) {
  const key = `${base}|${accent}|${metalness}|${roughness}`;
  if (cache.has(key)) return cache.get(key);

  const height = buildHeight();
  const h = height.getContext('2d').getImageData(0, 0, 512, 512).data;
  const albedo = canvas(), normal = canvas(), orm = canvas();
  const a = albedo.getContext('2d');
  a.fillStyle = base;
  a.fillRect(0, 0, 512, 512);
  const aData = a.getImageData(0, 0, 512, 512);
  const nData = normal.getContext('2d').createImageData(512, 512);
  const oData = orm.getContext('2d').createImageData(512, 512);
  const acc = new THREE.Color(accent);
  const accRGB = [acc.r, acc.g, acc.b].map((v) => Math.pow(v, 1 / 2.2) * 255);
  const at = (x, y) => h[(((y + 512) % 512) * 512 + ((x + 512) % 512)) * 4];

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4;
      const v = h[i];
      const grain = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 14;
      const raised = v > 150 ? 1 : 0;
      for (let k = 0; k < 3; k++) {
        const col = raised ? accRGB[k] : aData.data[i + k] * (v < 90 ? 0.55 : 1);
        aData.data[i + k] = Math.max(0, Math.min(255, col + grain));
      }
      const nx = (at(x - 2, y) - at(x + 2, y)) / 255;
      const ny = (at(x, y + 2) - at(x, y - 2)) / 255;
      const len = Math.hypot(nx * 2, ny * 2, 1);
      nData.data[i] = ((nx * 2) / len * 0.5 + 0.5) * 255;
      nData.data[i + 1] = ((ny * 2) / len * 0.5 + 0.5) * 255;
      nData.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      nData.data[i + 3] = 255;
      oData.data[i] = v < 90 ? 150 : 255;
      oData.data[i + 1] = (raised ? roughness * 0.7 : roughness) * 255;
      oData.data[i + 2] = (raised ? Math.min(1, metalness + 0.25) : metalness) * 255;
      oData.data[i + 3] = 255;
    }
  }
  a.putImageData(aData, 0, 0);
  normal.getContext('2d').putImageData(nData, 0, 0);
  orm.getContext('2d').putImageData(oData, 0, 0);

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normal);
  const ormMap = new THREE.CanvasTexture(orm);
  const mat = new THREE.MeshStandardMaterial({
    map, normalMap, aoMap: ormMap, roughnessMap: ormMap, metalnessMap: ormMap,
    roughness: 1, metalness: 1,
  });
  cache.set(key, mat);
  return mat;
}
