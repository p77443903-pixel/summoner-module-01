import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merges static, never-animated scenery meshes into one mesh per
 * (material, shadow flags, map cell) bucket to dramatically reduce draw calls.
 *
 * Safety rules:
 * - Anything a builder keeps a reference to (gates, chests, NPCs, traps, etc.) is untouched.
 * - Custom/animated ShaderMaterial & CustomShaderMaterial (banners, lava, waterfalls, runes)
 *   and transparent meshes are skipped so local-space vertex shaders and sorting stay intact.
 * - Call strictly AFTER the BVH collision world is built; original meshes are only hidden.
 */

const CELL = 72;
const SKIP_KEYS = new Set(['group', 'scene', 'colliders', 'mat', 'materialLib', 'charMat', 'quarksVfx']);

function collectReferenced(builders) {
  const keep = new Set();
  const seen = new Set();
  const visit = (value, depth) => {
    if (!value || typeof value !== 'object' || depth > 5 || seen.has(value)) return;
    seen.add(value);
    if (value.isObject3D) {
      if (!value.isScene) keep.add(value);
      return;
    }
    if (value.isMaterial || value.isBufferGeometry || value.isVector3) return;
    if (Array.isArray(value) || value instanceof Set) {
      for (const v of value) visit(v, depth + 1);
    } else if (value instanceof Map) {
      for (const v of value.values()) visit(v, depth + 1);
    } else {
      for (const v of Object.values(value)) visit(v, depth + 1);
    }
  };
  for (const b of builders) {
    if (!b || typeof b !== 'object') continue;
    for (const [key, v] of Object.entries(b)) {
      if (SKIP_KEYS.has(key)) continue;
      if (v?.isGroup && v === b.group) continue;
      visit(v, 0);
    }
  }
  for (const b of builders) {
    if (b?.group) keep.delete(b.group);
  }
  return keep;
}

function isMergeable(o) {
  const m = o.material;
  return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isWater && o.visible
    && o.children.length === 0 && o.renderOrder === 0
    && !o.userData?.noBatch
    && m && !Array.isArray(m) && !m.transparent
    && !m.isShaderMaterial && !m.uniforms
    && o.matrixWorld.determinant() > 0
    && !o.geometry.morphAttributes.position;
}

export function batchStaticScenery(scene, builders) {
  scene.updateMatrixWorld(true);
  const keep = collectReferenced(builders);
  const center = new THREE.Vector3();
  const invGroup = new THREE.Matrix4();
  const toLocal = new THREE.Matrix4();
  const batches = [];

  for (const b of builders) {
    if (!b?.group) continue;
    const buckets = new Map();
    const walk = (node) => {
      if (keep.has(node) || !node.visible) return;
      if (isMergeable(node)) {
        center.setFromMatrixPosition(node.matrixWorld);
        const attrs = ['position', 'normal', 'uv', 'color'].filter((a) => node.geometry.getAttribute(a));
        if (attrs.includes('position')) {
          const key = [
            node.material.uuid,
            +node.castShadow,
            +node.receiveShadow,
            Math.floor(center.x / CELL),
            Math.floor(center.z / CELL),
            attrs.join(),
          ].join('|');
          if (!buckets.has(key)) buckets.set(key, { attrs, meshes: [] });
          buckets.get(key).meshes.push(node);
        }
      }
      for (const child of node.children) walk(child);
    };
    walk(b.group);

    invGroup.copy(b.group.matrixWorld).invert();
    for (const { attrs, meshes } of buckets.values()) {
      if (meshes.length < 2) continue;
      const parts = meshes.map((mesh) => {
        const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        const out = new THREE.BufferGeometry();
        for (const a of attrs) out.setAttribute(a, src.getAttribute(a));
        src.dispose();
        toLocal.multiplyMatrices(invGroup, mesh.matrixWorld);
        return out.applyMatrix4(toLocal);
      });
      const merged = mergeGeometries(parts, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const first = meshes[0];
      const batch = new THREE.Mesh(merged, first.material);
      batch.name = `StaticBatch_${first.material.name || first.material.type}`;
      batch.castShadow = first.castShadow;
      batch.receiveShadow = first.receiveShadow;
      batch.matrixAutoUpdate = false;
      batch.updateMatrix();
      b.group.add(batch);
      batches.push(batch);
      for (const mesh of meshes) mesh.visible = false;
    }
  }
  return batches;
}
