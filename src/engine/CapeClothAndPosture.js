import * as THREE from 'three';

/**
 * SUMMONER — Phase 2: CapeClothAndPosture
 *
 * Solves:
 * 1. Rigid rectangular white cape -> segmented 6x10 vertex-shader cloth cape reacting to run speed & wind
 * 2. Stiff upright/gliding posture -> athletic combat stance, forward run lean, turn banking, breathing idle
 * 3. Rigid arms/hands -> distinct Sword guard pose vs. Dual-Pistol aim stance + alternating pistol recoil
 *
 * Mobile-safe: 1 draw call GPU vertex shader for cape, zero per-frame allocations.
 */

const CAPE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;

  uniform float uTime;
  uniform float uMoveSpeed;
  uniform float uWindStrength;
  uniform float uTurnBank;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // uv.y = 1.0 at top shoulders (pinned), 0.0 at bottom hem (free flowing)
    float freeFactor = 1.0 - uv.y;
    float weight = freeFactor * freeFactor;

    // Primary wind + sprint flutter waves
    float waveFreq = 5.5 + uMoveSpeed * 1.4;
    float flutter = sin(uTime * waveFreq - freeFactor * 4.8 + pos.x * 2.5) * (0.06 + uMoveSpeed * 0.028);
    float ripple = cos(uTime * (waveFreq * 1.6) - freeFactor * 7.2) * 0.025;

    // Billow backward (+Z in local cape space) proportional to movement speed & wind
    float billowZ = (0.12 * uWindStrength + uMoveSpeed * 0.14) * weight;
    float liftY = (uMoveSpeed * 0.045) * weight;

    pos.z += billowZ + (flutter + ripple) * freeFactor;
    pos.y += liftY;
    pos.x += uTurnBank * 0.25 * weight;

    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CAPE_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  varying vec2 vUv;
  varying vec3 vNormal;

  uniform vec3 uBaseColor;
  uniform vec3 uGoldTrimColor;
  uniform vec3 uSapphireAccent;

  void main() {
    // Royal white/ivory fabric with gold border trim & subtle sapphire center emblem line
    float edgeX = min(vUv.x, 1.0 - vUv.x);
    float bottomEdge = vUv.y;

    float goldTrim = 1.0 - smoothstep(0.055, 0.075, min(edgeX, bottomEdge));
    float centerStripe = 1.0 - smoothstep(0.025, 0.045, abs(vUv.x - 0.5));
    float stripeMask = centerStripe * smoothstep(0.15, 0.35, vUv.y) * smoothstep(0.85, 0.65, vUv.y);

    vec3 col = mix(uBaseColor, uGoldTrimColor, goldTrim);
    col = mix(col, uSapphireAccent, stripeMask * 0.65);

    // Simple soft wrap lighting so cape folds stay readable in both Sacred & Demon zones
    float ndl = dot(normalize(vNormal), normalize(vec3(0.3, 0.8, 0.5))) * 0.35 + 0.72;
    gl_FragColor = vec4(col * ndl, 1.0);
  }
`;

/**
 * Create GOD's flowing royal white/ivory & gold cape mesh.
 * Attach directly to GOD's upper back / chest bone.
 */
export function createFlowingCapeMesh(options = {}) {
  const width = options.width ?? 0.68;
  const length = options.length ?? 1.25;

  const geometry = new THREE.PlaneGeometry(width, length, 6, 10);
  // Shift pivot to top shoulder edge (y = 0 at shoulders, hangs down to -length)
  geometry.translate(0, -length * 0.5, 0);

  const material = new THREE.ShaderMaterial({
    vertexShader: CAPE_VERTEX_SHADER,
    fragmentShader: CAPE_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uMoveSpeed: { value: 0 },
      uWindStrength: { value: 1.0 },
      uTurnBank: { value: 0 },
      uBaseColor: { value: new THREE.Color('#F4F1EA') },
      uGoldTrimColor: { value: new THREE.Color('#D9A441') },
      uSapphireAccent: { value: new THREE.Color('#2B7FFF') }
    }
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.name = 'GOD_FlowingCape';
  return {
    mesh,
    update(elapsedTime, moveSpeed = 0, turnBank = 0, windStrength = 1.0) {
      material.uniforms.uTime.value = elapsedTime;
      material.uniforms.uMoveSpeed.value = THREE.MathUtils.lerp(
        material.uniforms.uMoveSpeed.value,
        moveSpeed,
        0.15
      );
      material.uniforms.uTurnBank.value = THREE.MathUtils.lerp(
        material.uniforms.uTurnBank.value,
        turnBank,
        0.12
      );
      material.uniforms.uWindStrength.value = windStrength;
    }
  };
}

/**
 * Procedural Athletic Posture, Breathing, Weapon Stance & Pistol Recoil Controller.
 * Works on both procedural rig groups and GLB humanoid bones.
 */
export class CharacterPostureController {
  constructor() {
    this.leftRecoil = 0;
    this.rightRecoil = 0;
    this.landingSquash = 0;
    this._breathPhase = 0;
  }

  /** Trigger alternating recoil on Royal Dual Pistols ('left' | 'right'). */
  triggerPistolRecoil(hand = 'right') {
    if (hand === 'left') this.leftRecoil = 1.0;
    else this.rightRecoil = 1.0;
  }

  /** Trigger brief knee-bend absorption when landing from a Jump. */
  triggerLanding() {
    this.landingSquash = 1.0;
  }

  /**
   * Apply athletic posture & micro-motion every frame.
   * @param {{ root?: THREE.Object3D, torso?: THREE.Object3D, leftArm?: THREE.Object3D, rightArm?: THREE.Object3D }} rig
   * @param {{ dt: number, moveSpeed: number, turnRate?: number, weaponMode?: 'sword' | 'pistols' }} state
   */
  update(rig, state) {
    if (!rig) return;
    const dt = Math.min(state.dt ?? 0.016, 0.05);
    const speed = state.moveSpeed ?? 0;
    const turnRate = state.turnRate ?? 0;
    const mode = state.weaponMode ?? 'sword';
    const lerp = 1.0 - Math.exp(-12.0 * dt);

    this._breathPhase += dt * (2.2 + speed * 0.4);
    const breath = Math.sin(this._breathPhase) * 0.025;

    // Decay recoil & landing compression
    this.leftRecoil = Math.max(0, this.leftRecoil - dt * 9.0);
    this.rightRecoil = Math.max(0, this.rightRecoil - dt * 9.0);
    this.landingSquash = Math.max(0, this.landingSquash - dt * 6.5);

    // 1. Torso athletic forward lean + banking into turns + subtle breathing
    if (rig.torso) {
      const targetLeanX = 0.06 + Math.min(speed * 0.032, 0.26) + this.landingSquash * 0.16;
      const targetBankZ = THREE.MathUtils.clamp(-turnRate * 0.18, -0.22, 0.22);
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, targetLeanX + breath, lerp);
      rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, targetBankZ, lerp);
    }

    // 2. Subtle vertical landing dip on root
    if (rig.root && this.landingSquash > 0.001) {
      rig.root.scale.y = 1.0 - this.landingSquash * 0.08;
    } else if (rig.root && Math.abs(rig.root.scale.y - 1.0) > 0.001) {
      rig.root.scale.y = THREE.MathUtils.lerp(rig.root.scale.y, 1.0, lerp);
    }

    // 3. Weapon-specific arm & hand posture
    if (mode === 'pistols') {
      // Athletic dual-pistol forward aim with alternating wrist/arm recoil kickback
      if (rig.rightArm) {
        const targetX = -1.25 - this.rightRecoil * 0.32;
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, targetX, lerp);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.12, lerp);
      }
      if (rig.leftArm) {
        const targetX = -1.25 - this.leftRecoil * 0.32;
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, targetX, lerp);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.12, lerp);
      }
    } else {
      // Royal Divine Sword ready guard stance (right arm angled cleanly, left arm counter-balanced)
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.35 + breath, lerp);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.22, lerp);
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.18 - breath, lerp);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.18, lerp);
      }
    }
  }
}
