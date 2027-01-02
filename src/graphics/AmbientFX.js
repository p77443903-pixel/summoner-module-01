import * as THREE from 'three';

/**
 * GPU-only ambient effects: brazier fire billboards and toxic vent gas.
 * Each effect is a single draw call with all motion in the vertex/fragment shader.
 */

const MAX_FLAMES = 64;

export class FireField {
  constructor(scene) {
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    this.offsets = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAMES * 4), 4);
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAMES), 1);
    geo.setAttribute('aOffset', this.offsets);
    geo.setAttribute('aBlue', this.tints);
    geo.instanceCount = 0;
    this.geo = geo;
    this.uniforms = { uTime: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aOffset;
        attribute float aBlue;
        uniform float uTime;
        varying vec2 vUv;
        varying float vBlue;
        varying float vSeed;
        void main() {
          vUv = uv;
          vBlue = aBlue;
          vSeed = fract(aOffset.x * 0.137 + aOffset.z * 0.291) * 6.283;
          float flick = 1.0 + 0.12 * sin(uTime * 13.0 + vSeed) + 0.07 * sin(uTime * 23.0 + vSeed * 2.0);
          vec4 mv = modelViewMatrix * vec4(aOffset.xyz, 1.0);
          mv.xy += vec2(position.x * 1.15, position.y * 1.75 * flick) * aOffset.w;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform highp float uTime;
        varying vec2 vUv;
        varying float vBlue;
        varying float vSeed;
        void main() {
          float sway = sin(vUv.y * 7.0 - uTime * 9.0 + vSeed) * 0.09 * vUv.y;
          float x = abs(vUv.x - 0.5 + sway);
          float width = 0.36 * (1.0 - vUv.y) * smoothstep(0.0, 0.22, vUv.y) + 0.02;
          float body = smoothstep(width, width * 0.25, x) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
          vec3 warm = mix(vec3(1.0, 0.86, 0.38), vec3(0.95, 0.24, 0.03), smoothstep(0.1, 0.75, vUv.y));
          vec3 cool = mix(vec3(0.75, 0.93, 1.0), vec3(0.1, 0.28, 0.95), smoothstep(0.1, 0.75, vUv.y));
          gl_FragColor = vec4(mix(warm, cool, vBlue), body * 0.95);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'BrazierFireField';
    this.mesh.frustumCulled = false;
    this._time = 0;
    scene.add(this.mesh);
  }

  update(dt) {
    this._time += Math.max(0, dt);
    this.uniforms.uTime.value = this._time;
  }

  add(pos, blue = false, scale = 1) {
    const i = this.geo.instanceCount;
    if (i >= MAX_FLAMES) return;
    this.offsets.setXYZW(i, pos.x, pos.y - 0.05 * scale, pos.z, scale);
    this.tints.setX(i, blue ? 1 : 0);
    this.offsets.needsUpdate = true;
    this.tints.needsUpdate = true;
    this.geo.instanceCount = i + 1;
  }
}

export function createRisingBubbles(origins, timeUniform, perVent = 22) {
  const count = origins.length * perVent;
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  let i = 0;
  for (const o of origins) {
    for (let k = 0; k < perVent; k++, i++) {
      const a = k * 2.399;
      const r = 0.4 + ((k * 0.618) % 1) * 2.2;
      position.set([o.x + Math.cos(a) * r, o.y + 0.4, o.z + Math.sin(a) * r], i * 3);
      seed[i] = (k * 0.754877) % 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying float vLife;
      void main() {
        vLife = fract(uTime * (0.22 + aSeed * 0.18) + aSeed * 7.0);
        vec3 p = position;
        p.y += vLife * (3.0 + aSeed * 2.0);
        p.x += sin(uTime * 1.6 + aSeed * 20.0) * 0.4 * vLife;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((60.0 + aSeed * 110.0) * (0.5 + vLife) / max(1.0, -mv.z), 1.0, 48.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying float vLife;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float ring = smoothstep(1.0, 0.75, d) * (0.35 + 0.65 * smoothstep(0.35, 0.85, d));
        gl_FragColor = vec4(mix(vec3(0.75, 0.35, 1.0), vec3(0.35, 0.08, 0.6), vLife), ring * (1.0 - vLife) * 0.8);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'SporeVentGas';
  return points;
}
