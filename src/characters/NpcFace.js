import * as THREE from 'three';

// Lightweight face for royal NPCs: blinking eyes and a mouth that moves while talking.
// Geometry and materials are shared between all faces (mobile friendly).
const ball = new THREE.SphereGeometry(1, 8, 6);
const box = new THREE.BoxGeometry(1, 1, 1);
const cap = new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
const white = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
const dark = new THREE.MeshBasicMaterial({ color: 0x1e293b });
const lip = new THREE.MeshBasicMaterial({ color: 0x8f2f45 });
const HAIR = { elara: 0xd9a84e, aldric: 0xb9bcc4, seraphina: 0x5a2a22 };

function part(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

export function buildNpcFace(id) {
  const group = new THREE.Group();
  const hairMat = new THREE.MeshStandardMaterial({ color: HAIR[id] ?? 0x3b2a1e, roughness: 0.7 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.045, 0.012, 0.118);
    part(eye, ball, white, 0, 0, 0, 0.024, 0.016, 0.01);
    part(eye, ball, dark, 0, 0, 0.009, 0.009, 0.012, 0.005);
    group.add(eye);
    eyes.push(eye);
    part(group, box, hairMat, s * 0.046, 0.042, 0.124, 0.045, 0.008, 0.008);
  }
  const mouth = part(group, box, lip, 0, -0.052, 0.117, 0.042, 0.009, 0.008);
  // Hair: a cap tilted backwards, plus long hair for the Queen and Commander
  const top = part(group, cap, hairMat, 0, 0.008, -0.012);
  top.rotation.x = -0.45;
  if (id !== 'aldric') part(group, ball, hairMat, 0, -0.09, -0.085, 0.12, 0.2, 0.06);
  else part(group, ball, hairMat, 0, -0.085, 0.085, 0.065, 0.06, 0.04); // beard
  return { group, eyes, mouth };
}

export function animateNpcFace(face, t, phase, talking) {
  const blink = (t + phase * 1.3) % 3.4 < 0.12 ? 0.12 : 1;
  for (const eye of face.eyes) eye.scale.y = blink;
  face.mouth.scale.y = talking ? 0.009 + Math.abs(Math.sin(t * 11)) * 0.022 : 0.009;
}
