import * as THREE from 'three';

const _rimCache = new Map();

/** Copy of a standard material with a bright view-angle Fresnel rim, cached per base material + color. */
export function makeRimFlashMaterial(base, color) {
  const key = `${base.uuid}|${color}`;
  const cached = _rimCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshStandardMaterial({
    color: base.color,
    map: base.map,
    normalMap: base.normalMap,
    roughness: base.roughness,
    metalness: base.metalness,
    emissive: base.emissive,
    emissiveMap: base.emissiveMap,
    emissiveIntensity: base.emissiveIntensity,
    side: base.side,
  });
  const uniforms = { uRimColor: { value: new THREE.Color(color) } };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform vec3 uRimColor;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float fres = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float rim = fres * fres;
      outgoingLight += uRimColor * rim * 2.2;
      #include <opaque_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `rim-flash-${color}`;
  _rimCache.set(key, mat);
  return mat;
}
