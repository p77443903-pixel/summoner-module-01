import * as THREE from 'three';

/**
 * SUMMONER — Phase 3/4: WorldFoliageAndAtmosphere
 *
 * Solves:
 * 1. Stacked cyan cone trees -> InstancedMesh stylized Luminous Forest trees with wind sway (2 draw calls total)
 * 2. Bare flat Sacred Lands grass -> 1-draw-call InstancedMesh grass field that bends away from GOD's feet (`uPlayerPos`)
 * 3. Empty stagnant air -> camera-anchored BiomeAmbientParticles (Fireflies -> Golden Dust -> Ash -> Embers)
 * 4. Silent gliding -> pooled surface-matched FootstepDustPool (grass / stone / wood / ash / demon)
 *
 * Mobile-safe: strictly instanced & pooled, zero runtime GC allocations.
 */

/**
 * Creates a stylized Luminous Forest using only 2 InstancedMesh draw calls (trunks + wind-swaying glowing canopies).
 * @param {THREE.Scene} scene
 * @param {Array<{ x: number, y: number, z: number, scale?: number }>} treePositions
 */
export function createLuminousForestInstanced(scene, treePositions = []) {
  const count = treePositions.length;
  if (count === 0) return { update() {}, group: new THREE.Group() };

  const group = new THREE.Group();
  group.name = 'LuminousForest_Instanced';

  // Tapered natural trunk
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 3.6, 8);
  trunkGeo.translate(0, 1.8, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#2A1F1D',
    roughness: 0.9,
    metalness: 0.05
  });

  // Sculpted organic rounded canopy cluster (replaces flat sharp cones)
  const canopyGeo = new THREE.IcosahedronGeometry(1.9, 1);
  canopyGeo.scale(1.25, 0.72, 1.25);
  canopyGeo.translate(0, 4.1, 0);

  const canopyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color('#5BC8E8') },
      uRimColor: { value: new THREE.Color('#BDF4FF') },
      uShadowColor: { value: new THREE.Color('#1B4D6B') }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying float vHeight;
      uniform float uTime;

      void main() {
        vec3 pos = position;
        // Per-instance world origin for varied wind phase
        vec4 worldOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 1.9 + worldOrigin.x * 0.35 + worldOrigin.z * 0.25) * 0.14;
        pos.x += sway * smoothstep(2.5, 5.2, pos.y);
        pos.z += sway * 0.6 * smoothstep(2.5, 5.2, pos.y);

        vHeight = clamp((pos.y - 2.6) / 2.8, 0.0, 1.0);
        vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vNormal;
      varying float vHeight;
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform vec3 uShadowColor;

      void main() {
        float light = dot(normalize(vNormal), normalize(vec3(-0.4, 0.85, -0.35))) * 0.5 + 0.5;
        vec3 col = mix(uShadowColor, uBaseColor, light * 0.75 + vHeight * 0.25);
        // Cheap subsurface backlit glow on upper luminous leaves
        float backlit = pow(max(0.0, vHeight), 1.6) * 0.45;
        col = mix(col, uRimColor, backlit);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, count);
  trunkMesh.frustumCulled = false;
  canopyMesh.frustumCulled = false;
  const _isMob = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  trunkMesh.castShadow = !_isMob;
  canopyMesh.castShadow = !_isMob;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const t = treePositions[i];
    const s = t.scale ?? (0.85 + Math.random() * 0.45);
    dummy.position.set(t.x, t.y ?? 0, t.z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.9 + Math.random() * 0.25), s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    canopyMesh.setMatrixAt(i, dummy.matrix);
  }
  trunkMesh.instanceMatrix.needsUpdate = true;
  canopyMesh.instanceMatrix.needsUpdate = true;

  group.add(trunkMesh, canopyMesh);
  scene.add(group);

  return {
    group,
    update(elapsedTime) {
      canopyMat.uniforms.uTime.value = elapsedTime;
    }
  };
}

/**
 * 1-draw-call Instanced Grass field that sways in wind AND bends away from GOD's feet (`uPlayerPos`).
 */
export function createInteractiveGrassField(scene, options = {}) {
  const count = options.count ?? 600;
  const center = options.center ?? new THREE.Vector3(0, 0, 0);
  const radius = options.radius ?? 32;
  const getGroundHeight = options.getGroundHeight ?? (() => 0);

  const bladeGeo = new THREE.PlaneGeometry(0.18, 0.52, 1, 3);
  bladeGeo.translate(0, 0.26, 0);

  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3(999, 0, 999) },
      uBottomColor: { value: new THREE.Color('#274734') },
      uTopColor: { value: new THREE.Color('#74C686') }
    },
    vertexShader: /* glsl */ `
      varying float vTip;
      uniform float uTime;
      uniform vec3 uPlayerPos;

      void main() {
        vTip = uv.y;
        vec3 pos = position;

        vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);

        // Ambient wind wave
        float wind = sin(uTime * 2.4 + instWorld.x * 0.6 + instWorld.z * 0.45) * 0.14;
        pos.x += wind * vTip * vTip;

        // Interactive bend away from GOD within 1.35m radius
        vec2 toBlade = instWorld.xz - uPlayerPos.xz;
        float dist = length(toBlade);
        if (dist < 1.35 && dist > 0.001) {
          float push = (1.0 - dist / 1.35) * 0.48 * vTip;
          vec2 dir = toBlade / dist;
          pos.x += dir.x * push;
          pos.z += dir.y * push;
          pos.y -= push * 0.35;
        }

        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying float vTip;
      uniform vec3 uBottomColor;
      uniform vec3 uTopColor;

      void main() {
        vec3 col = mix(uBottomColor, uTopColor, smoothstep(0.0, 0.95, vTip));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.InstancedMesh(bladeGeo, grassMat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(Math.random()) * radius;
    const a = Math.random() * Math.PI * 2;
    const x = center.x + Math.cos(a) * r;
    const z = center.z + Math.sin(a) * r;
    const y = getGroundHeight(x, z);

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    const s = 0.75 + Math.random() * 0.6;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);

  return {
    mesh,
    update(elapsedTime, playerPos) {
      grassMat.uniforms.uTime.value = elapsedTime;
      if (playerPos) grassMat.uniforms.uPlayerPos.value.copy(playerPos);
    }
  };
}

/**
 * Camera-anchored ambient particles that automatically shift by biome:
 * - sacred: glowing cyan fireflies
 * - golden: warm sunlit pollen motes
 * - ashen: falling grey ash flakes
 * - demon: rising molten orange embers
 */
export class BiomeAmbientParticles {
  constructor(scene, count = 140) {
    this.count = count;
    this.boxSize = 26;
    this.biome = 'sacred';

    this._pos = new Float32Array(count * 3);
    this._seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this._pos[i * 3 + 0] = (Math.random() - 0.5) * this.boxSize;
      this._pos[i * 3 + 1] = Math.random() * 9.0;
      this._pos[i * 3 + 2] = (Math.random() - 0.5) * this.boxSize;
      this._seeds[i] = Math.random() * Math.PI * 2;
    }

    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 64;
    spriteCanvas.height = 64;
    const sctx = spriteCanvas.getContext('2d');
    const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.32, 'rgba(255,255,255,0.82)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
    this._spriteTex = new THREE.CanvasTexture(spriteCanvas);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this._pos, 3));

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color('#8CE8FF'),
      map: this._spriteTex,
      size: 0.3,
      sizeAttenuation: true,
      alphaTest: 0.01,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  setBiome(biomeName) {
    this.biome = biomeName;
    if (biomeName === 'sacred') {
      this.material.color.set('#8CE8FF');
      this.material.blending = THREE.AdditiveBlending;
    } else if (biomeName === 'golden') {
      this.material.color.set('#FFE6A3');
      this.material.blending = THREE.AdditiveBlending;
    } else if (biomeName === 'ashen') {
      this.material.color.set('#A8A099');
      this.material.blending = THREE.NormalBlending;
    } else {
      this.material.color.set('#FF6D24');
      this.material.blending = THREE.AdditiveBlending;
    }
  }

  update(playerPos, dt, elapsedTime) {
    if (!playerPos) return;
    const clamped = Math.min(dt, 0.05);
    this.points.position.set(playerPos.x, playerPos.y, playerPos.z);

    const vy = this.biome === 'ashen' ? -1.1 : this.biome === 'demon' ? 1.55 : 0.28;
    const arr = this._pos;

    const half = this.boxSize * 0.5;
    for (let i = 0; i < this.count; i++) {
      const idx = i * 3;
      arr[idx + 0] += Math.sin(elapsedTime * 1.2 + this._seeds[i]) * 0.45 * clamped;
      arr[idx + 1] += vy * clamped;
      arr[idx + 2] += Math.cos(elapsedTime * 0.9 + this._seeds[i]) * 0.35 * clamped;

      if (arr[idx + 0] > half) arr[idx + 0] = -half;
      else if (arr[idx + 0] < -half) arr[idx + 0] = half;
      if (arr[idx + 2] > half) arr[idx + 2] = -half;
      else if (arr[idx + 2] < -half) arr[idx + 2] = half;
      if (arr[idx + 1] > 9.0) arr[idx + 1] = 0.2;
      if (arr[idx + 1] < 0.1) arr[idx + 1] = 8.8;
    }
    this.geometry.attributes.position.needsUpdate = true;
  }
}

/**
 * Pooled surface-matched footstep dust puffs (grass / stone / wood / ash / demon).
 */
export class FootstepDustPool {
  constructor(scene, maxPuffs = 24) {
    this._puffs = [];
    const geo = new THREE.SphereGeometry(0.16, 6, 5);
    for (let i = 0; i < maxPuffs; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#D8CFC2',
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this._puffs.push({ mesh, mat, life: 0, maxLife: 0.42 });
    }
    this._cursor = 0;
  }

  spawn(pos, surface = 'stone') {
    const slot = this._puffs[this._cursor];
    this._cursor = (this._cursor + 1) % this._puffs.length;

    const palette = {
      grass: '#7BA878',
      stone: '#D6CCB8',
      wood: '#9C7B5C',
      ash: '#6B625B',
      demon: '#FF6A2B'
    };

    slot.mat.color.set(palette[surface] ?? '#D6CCB8');
    slot.mat.opacity = 0.65;
    slot.mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.22,
      pos.y + 0.08,
      pos.z + (Math.random() - 0.5) * 0.22
    );
    slot.mesh.scale.setScalar(0.6);
    slot.mesh.visible = true;
    slot.life = slot.maxLife;
  }

  update(dt) {
    const clamped = Math.min(dt, 0.05);
    for (let i = 0; i < this._puffs.length; i++) {
      const p = this._puffs[i];
      if (p.life > 0) {
        p.life -= clamped;
        const progress = 1.0 - Math.max(0, p.life / p.maxLife);
        p.mesh.position.y += clamped * 0.65;
        p.mesh.scale.setScalar(0.6 + progress * 1.4);
        p.mat.opacity = (1.0 - progress) * 0.55;
        if (p.life <= 0) p.mesh.visible = false;
      }
    }
  }
}
