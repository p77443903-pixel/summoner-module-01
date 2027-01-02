import * as THREE from 'three';

/**
 * SUMMONER — Phase 3/4: BossCinemaAndTelegraphs & Biome Sector Culler
 *
 * Solves:
 * 1. Static flat red boss circles -> animated radial fill-up Boss Telegraph Rings (exact dodge timing!)
 * 2. Abyssal Dragon / Dread Marshal clipping into fortress walls -> clean arena radius/AABB clamp
 * 3. Underwhelming Final Demon Lord kill -> 1.2s slow-mo Final Divine Covenant sky pillar + shockwave
 * 4. Draw-call waste across 4 biomes -> BiomeVisibilityCuller toggling off-biome prop groups
 */

/**
 * Pooled Radial Fill-Up Boss Telegraph Ring.
 * Inner translucent fill expands from 0% -> 100% of outer border right when the attack lands.
 */
export class BossTelegraphPool {
  constructor(scene, poolSize = 8) {
    this._slots = [];
    const ringGeo = new THREE.PlaneGeometry(2, 2);
    ringGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uProgress: { value: 0 },
          uColor: { value: new THREE.Color('#FF2A2A') }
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
          uniform float uProgress;
          uniform vec3 uColor;

          void main() {
            float d = length(vUv - 0.5) * 2.0;
            if (d > 1.0) discard;

            // Crisp outer warning rim
            float outerBorder = smoothstep(0.91, 0.96, d) * (1.0 - smoothstep(0.98, 1.0, d));
            // Expanding inner charge disc synced to wind-up progress
            float fillMask = step(d, uProgress) * (0.28 + 0.35 * uProgress);
            float chargeEdge = smoothstep(uProgress - 0.05, uProgress, d) * step(d, uProgress) * 0.75;

            float alpha = clamp(outerBorder * 0.95 + fillMask + chargeEdge, 0.0, 0.95);
            vec3 col = uColor * (1.2 + chargeEdge * 0.8);
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);

      this._slots.push({
        mesh,
        mat,
        elapsed: 0,
        duration: 1.0,
        active: false
      });
    }
  }

  /**
   * Spawn a radial telegraph ring.
   * @param {THREE.Vector3} pos Ground position
   * @param {number} radius AoE radius in meters
   * @param {number} durationSec Wind-up time before impact
   * @param {string} hexColor '#FF2A2A' (Demon) or '#B44CFF' (Soul Matriarch)
   */
  spawn(pos, radius = 3.5, durationSec = 0.95, hexColor = '#FF2A2A') {
    const slot = this._slots.find((s) => !s.active) ?? this._slots[0];
    slot.mesh.position.set(pos.x, pos.y + 0.05, pos.z);
    slot.mesh.scale.setScalar(radius);
    slot.mat.uniforms.uColor.value.set(hexColor);
    slot.mat.uniforms.uProgress.value = 0;
    slot.elapsed = 0;
    slot.duration = Math.max(0.15, durationSec);
    slot.active = true;
    slot.mesh.visible = true;
    return slot;
  }

  update(dt) {
    const clamped = Math.min(dt, 0.05);
    for (let i = 0; i < this._slots.length; i++) {
      const s = this._slots[i];
      if (!s.active) continue;
      s.elapsed += clamped;
      const p = Math.min(1.0, s.elapsed / s.duration);
      s.mat.uniforms.uProgress.value = p;
      if (s.elapsed >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
      }
    }
  }
}

/**
 * Prevents bosses (Abyssal Dragon, Dread Marshal, Final Demon Lord) from clipping into arena walls.
 */
export function clampBossToArenaBounds(bossPos, bounds) {
  if (!bossPos || !bounds) return;
  const pad = bounds.padding ?? 1.8;
  if (bounds.minX !== undefined) bossPos.x = Math.max(bounds.minX + pad, bossPos.x);
  if (bounds.maxX !== undefined) bossPos.x = Math.min(bounds.maxX - pad, bossPos.x);
  if (bounds.minZ !== undefined) bossPos.z = Math.max(bounds.minZ + pad, bossPos.z);
  if (bounds.maxZ !== undefined) bossPos.z = Math.min(bounds.maxZ - pad, bossPos.z);
}

/**
 * Dramatic 1.2s Final Divine Covenant (4/4) Finisher VFX:
 * Golden-sapphire sky pillar strike + expanding ground shockwave + 0.35x slow-motion time scale.
 */
export class FinalCovenantFinisher {
  constructor(scene) {
    this.active = false;
    this.elapsed = 0;
    this.duration = 1.25;

    // Sky light pillar
    const pillarGeo = new THREE.CylinderGeometry(1.1, 2.2, 36, 16, 1, true);
    pillarGeo.translate(0, 18, 0);
    this.pillarMat = new THREE.MeshBasicMaterial({
      color: '#7DD3FF',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.pillarMesh = new THREE.Mesh(pillarGeo, this.pillarMat);
    this.pillarMesh.visible = false;
    scene.add(this.pillarMesh);

    // Expanding golden-sapphire shockwave ring
    const waveGeo = new THREE.RingGeometry(0.75, 1.0, 32);
    waveGeo.rotateX(-Math.PI / 2);
    this.waveMat = new THREE.MeshBasicMaterial({
      color: '#FFD166',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.waveMesh = new THREE.Mesh(waveGeo, this.waveMat);
    this.waveMesh.visible = false;
    scene.add(this.waveMesh);
  }

  /** Trigger when player activates FINAL DIVINE COVENANT (4/4) on Final Demon Lord. */
  trigger(bossPosition, cameraCtrl) {
    this.active = true;
    this.elapsed = 0;
    this.pillarMesh.position.copy(bossPosition);
    this.waveMesh.position.set(bossPosition.x, bossPosition.y + 0.12, bossPosition.z);
    this.pillarMesh.visible = true;
    this.waveMesh.visible = true;
    this.pillarMesh.scale.set(1, 1, 1);
    this.waveMesh.scale.setScalar(1);
    if (cameraCtrl) {
      if (typeof cameraCtrl.addCameraTrauma === 'function') cameraCtrl.addCameraTrauma(0.65);
      else if (typeof cameraCtrl.addTrauma === 'function') cameraCtrl.addTrauma(0.65);
    }
  }

  /** Returns time-scale multiplier (0.35x during finisher climax, 1.0x normally). */
  update(rawDelta) {
    if (!this.active) return 1.0;
    this.elapsed += Math.min(rawDelta, 0.05);
    const t = Math.min(1.0, this.elapsed / this.duration);

    // Pillar flashes bright then narrows & fades
    this.pillarMat.opacity = (1.0 - t) * 0.9;
    this.pillarMesh.scale.set(1.0 + t * 0.6, 1.0, 1.0 + t * 0.6);

    // Ground shockwave expands rapidly outward
    this.waveMesh.scale.setScalar(1.0 + t * 18.0);
    this.waveMat.opacity = (1.0 - t) * 0.95;

    if (t >= 1.0) {
      this.active = false;
      this.pillarMesh.visible = false;
      this.waveMesh.visible = false;
      return 1.0;
    }
    return 0.35; // Dramatic slow-motion payoff
  }
}

/**
 * Biome Sector Visibility Culler:
 * Keeps active + immediately adjacent biomes visible while hiding far-away biome props
 * to stay under 120 draw calls and 50-60 FPS on Android.
 */
export class BiomeVisibilityCuller {
  constructor() {
    this.groups = new Map(); // biomeName -> THREE.Object3D[]
    this.adjacency = {
      sacred: ['sacred', 'golden'],
      golden: ['sacred', 'golden', 'ashen'],
      ashen: ['golden', 'ashen', 'demon'],
      demon: ['ashen', 'demon']
    };
  }

  register(biomeName, groupObj) {
    if (!this.groups.has(biomeName)) this.groups.set(biomeName, []);
    this.groups.get(biomeName).push(groupObj);
  }

  setActiveBiome(activeBiome) {
    const visibleSet = new Set(this.adjacency[activeBiome] ?? [activeBiome]);
    for (const [biome, objs] of this.groups.entries()) {
      const show = visibleSet.has(biome);
      for (let i = 0; i < objs.length; i++) {
        objs[i].visible = show;
      }
    }
  }
}
