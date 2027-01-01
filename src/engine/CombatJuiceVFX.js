import * as THREE from 'three';

/**
 * SUMMONER — Phase 2: CombatJuiceVFX
 *
 * Solves:
 * 1. Flat thin sword slash lines -> 6-frame dynamic 3D sapphire-gold Sword Ribbon Trail
 * 2. Invisible pistol bullets -> pooled glowing Arcane Sapphire tracer bolts + muzzle flashes
 * 3. Floaty melee hits -> pooled directional Hit Sparks, fading Boss Slam Ground Cracks & 45ms Hitstop
 *
 * Mobile-safe: strictly pooled buffers, zero runtime allocations in combat loops.
 */

export class SwordTrailRibbon {
  constructor(scene, options = {}) {
    this.segments = options.segments ?? 7; // 7 sample pairs = 6 quads
    this.active = false;

    const vertexCount = this.segments * 2;
    this._positions = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    const indices = [];

    for (let i = 0; i < this.segments; i++) {
      const t = i / (this.segments - 1);
      uvs[i * 4 + 0] = t;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = t;
      uvs[i * 4 + 3] = 1;

      if (i < this.segments - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this._positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCoreColor: { value: new THREE.Color(options.coreColor ?? '#FFFFFF') },
        uEdgeColor: { value: new THREE.Color(options.edgeColor ?? '#3B8CFF') },
        uGoldColor: { value: new THREE.Color(options.goldColor ?? '#FFD166') },
        uOpacity: { value: 0.0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        varying vec2 vUv;
        uniform vec3 uCoreColor;
        uniform vec3 uEdgeColor;
        uniform vec3 uGoldColor;
        uniform float uOpacity;

        void main() {
          float trailFade = pow(1.0 - vUv.x, 1.5);
          float tipGlow = smoothstep(0.15, 0.95, vUv.y);
          vec3 col = mix(uEdgeColor, uCoreColor, tipGlow * 0.75);
          col = mix(col, uGoldColor, smoothstep(0.75, 1.0, vUv.y) * 0.55);
          float alpha = trailFade * smoothstep(0.0, 0.25, vUv.y) * uOpacity;
          gl_FragColor = vec4(col * 1.65, alpha);
        }
      `
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /** Call when sword swing starts/stops. */
  setActive(isActive, hiltPos, tipPos) {
    this.active = isActive;
    if (isActive && hiltPos && tipPos) {
      // Seed all segments at blade start to avoid stretched streak from old position
      for (let i = 0; i < this.segments; i++) {
        const idx = i * 6;
        this._positions[idx + 0] = hiltPos.x;
        this._positions[idx + 1] = hiltPos.y;
        this._positions[idx + 2] = hiltPos.z;
        this._positions[idx + 3] = tipPos.x;
        this._positions[idx + 4] = tipPos.y;
        this._positions[idx + 5] = tipPos.z;
      }
      this.geometry.attributes.position.needsUpdate = true;
    }
  }

  /** Sample blade hilt & tip world positions every frame. */
  update(hiltPos, tipPos, dt) {
    const targetOp = this.active ? 0.95 : 0.0;
    this.material.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      this.material.uniforms.uOpacity.value,
      targetOp,
      1.0 - Math.exp(-(this.active ? 26.0 : 14.0) * dt)
    );

    if (this.material.uniforms.uOpacity.value < 0.01) return;

    // Shift trail history back by 1 segment
    for (let i = this.segments - 1; i > 0; i--) {
      const dst = i * 6;
      const src = (i - 1) * 6;
      for (let k = 0; k < 6; k++) {
        this._positions[dst + k] = this._positions[src + k];
      }
    }

    // Write newest blade pair at index 0
    this._positions[0] = hiltPos.x;
    this._positions[1] = hiltPos.y;
    this._positions[2] = hiltPos.z;
    this._positions[3] = tipPos.x;
    this._positions[4] = tipPos.y;
    this._positions[5] = tipPos.z;

    this.geometry.attributes.position.needsUpdate = true;
  }
}

/**
 * Unified Combat Juice Manager:
 * - Hitstop (35-55ms time-scale freeze on heavy hits & boss stagger)
 * - Pooled Arcane Sapphire Pistol Tracers
 * - Pooled Directional Hit Sparks
 * - Pooled Boss Slam Ground-Crack Decals
 */
export class CombatJuiceManager {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.hitstopRemaining = 0;

    // --- 1. Pooled Hit Sparks (single Points draw call) ---
    this.maxSparks = options.maxSparks ?? 160;
    this._sparkPos = new Float32Array(this.maxSparks * 3);
    this._sparkVel = new Float32Array(this.maxSparks * 3);
    this._sparkLife = new Float32Array(this.maxSparks);
    this._sparkCursor = 0;

    for (let i = 0; i < this.maxSparks; i++) {
      this._sparkPos[i * 3 + 1] = -9999; // hidden below world
    }

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this._sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: new THREE.Color('#FFE082'),
      size: 0.24,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    scene.add(this.sparkPoints);

    // --- 2. Pooled Sapphire Pistol Tracers ---
    this._tracers = [];
    const tracerGeo = new THREE.BoxGeometry(0.06, 0.06, 1.35);
    const tracerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#66C2FF'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(tracerGeo, tracerMat);
      mesh.visible = false;
      scene.add(mesh);
      this._tracers.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0
      });
    }

    // --- 3. Pooled Boss Slam Magma Ground Cracks ---
    this._cracks = [];
    const crackTex = this._createCrackTexture();
    const crackGeo = new THREE.PlaneGeometry(4.2, 4.2);
    crackGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: crackTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(crackGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this._cracks.push({ mesh, mat, life: 0, maxLife: 3.0 });
    }
  }

  /** Trigger AAA combat hitstop (e.g. 0.045s on sword finisher, 0.055s on Boss Stagger). */
  triggerHitstop(durationSec = 0.045) {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, durationSec);
  }

  /** Returns scaled delta for character/enemy animations (0.05x during hitstop). */
  getScaledDelta(rawDelta) {
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - rawDelta);
      return rawDelta * 0.05;
    }
    return rawDelta;
  }

  /** Spawn burst of directional hit sparks at exact impact point. */
  spawnHitSparks(pos, count = 14) {
    for (let n = 0; n < count; n++) {
      const i = this._sparkCursor;
      this._sparkCursor = (this._sparkCursor + 1) % this.maxSparks;
      const idx = i * 3;
      this._sparkPos[idx + 0] = pos.x;
      this._sparkPos[idx + 1] = pos.y;
      this._sparkPos[idx + 2] = pos.z;

      const angle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 6.5;
      this._sparkVel[idx + 0] = Math.cos(angle) * speed;
      this._sparkVel[idx + 1] = 2.2 + Math.random() * 5.0;
      this._sparkVel[idx + 2] = Math.sin(angle) * speed;
      this._sparkLife[i] = 0.25 + Math.random() * 0.22;
    }
  }

  /** Fire a glowing Arcane Sapphire tracer bolt from muzzle to target. */
  spawnPistolTracer(origin, target, speed = 58) {
    const slot = this._tracers.find((t) => t.life <= 0) ?? this._tracers[0];
    slot.mesh.position.copy(origin);
    slot.mesh.lookAt(target);
    slot.vel.subVectors(target, origin).normalize().multiplyScalar(speed);
    const dist = origin.distanceTo(target);
    slot.life = Math.min(0.45, dist / speed);
    slot.mesh.visible = true;
  }

  /** Spawn glowing cracked-magma decal under heavy Boss slams (Dread Marshal / Final Demon Lord). */
  spawnBossGroundCrack(pos, scale = 1.0) {
    const slot = this._cracks.find((c) => c.life <= 0) ?? this._cracks[0];
    slot.mesh.position.set(pos.x, pos.y + 0.04, pos.z);
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.mesh.scale.setScalar(scale);
    slot.life = slot.maxLife;
    slot.mat.opacity = 0.95;
    slot.mesh.visible = true;
  }

  /** Update all pooled VFX (always use rawDelta so VFX stay crisp during hitstop). */
  update(rawDelta, groundY = 0) {
    const dt = Math.min(rawDelta, 0.05);

    // 1. Update sparks with simple floor bounce
    let sparksDirty = false;
    for (let i = 0; i < this.maxSparks; i++) {
      if (this._sparkLife[i] > 0) {
        sparksDirty = true;
        this._sparkLife[i] -= dt;
        const idx = i * 3;
        if (this._sparkLife[i] <= 0) {
          this._sparkPos[idx + 1] = -9999;
        } else {
          this._sparkVel[idx + 1] -= 18.0 * dt;
          this._sparkPos[idx + 0] += this._sparkVel[idx + 0] * dt;
          this._sparkPos[idx + 1] += this._sparkVel[idx + 1] * dt;
          this._sparkPos[idx + 2] += this._sparkVel[idx + 2] * dt;
          if (this._sparkPos[idx + 1] < groundY + 0.05) {
            this._sparkPos[idx + 1] = groundY + 0.05;
            this._sparkVel[idx + 1] *= -0.35;
          }
        }
      }
    }
    if (sparksDirty) {
      this.sparkPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 2. Update pistol tracers
    for (let i = 0; i < this._tracers.length; i++) {
      const t = this._tracers[i];
      if (t.life > 0) {
        t.life -= dt;
        t.mesh.position.addScaledVector(t.vel, dt);
        if (t.life <= 0) t.mesh.visible = false;
      }
    }

    // 3. Fade boss ground cracks
    for (let i = 0; i < this._cracks.length; i++) {
      const c = this._cracks[i];
      if (c.life > 0) {
        c.life -= dt;
        c.mat.opacity = Math.max(0, (c.life / c.maxLife) * 0.95);
        if (c.life <= 0) c.mesh.visible = false;
      }
    }
  }

  _createCrackTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    // Soft glowing center burst
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx * 0.85);
    grad.addColorStop(0, 'rgba(255, 200, 80, 0.95)');
    grad.addColorStop(0.4, 'rgba(255, 70, 20, 0.55)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Jagged glowing radial fissures
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const baseAngle = (i / 9) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      let r = 0;
      while (r < cx * 0.88) {
        r += 18 + Math.random() * 14;
        const a = baseAngle + (Math.random() - 0.5) * 0.28;
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
