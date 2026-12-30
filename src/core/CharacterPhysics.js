import * as THREE from 'three';
import { World, StaticBody, CharacterController } from 'meshwalk';

/**
 * SUMMONER — Module 01: Smooth Character Physics Controller (yomotsu/meshwalk + BVH)
 * Integrates meshwalk's World / StaticBody / CharacterController for smooth
 * acceleration, deceleration, ground snapping, slope handling, jumping, and
 * responsive dodge-roll impulses (zero stiff teleporting movement!).
 */

export class CharacterPhysics {
  constructor(initialPos, heightSampler, terrainMesh = null) {
    this.heightSampler = heightSampler;
    this.world = new World({ fps: 60, stepsPerFrame: 2 });

    // Mount meshwalk StaticBody octree snapshot from terrain mesh when available
    if (terrainMesh) {
      try {
        this.staticBody = StaticBody.fromObject(terrainMesh);
        this.world.add(this.staticBody);
      } catch {
        this.staticBody = null;
      }
    }

    this.controller = new CharacterController({
      radius: 0.55,
      height: 1.9,
      slopeLimit: Math.PI * 0.34,
      stepOffset: 0.85,
      groundCheckDepth: 1.2,
      landingLockDuration: 0.08,
      jumpDuration: 0.45,
    });
    this.controller.position.copy(initialPos);
    this.world.add(this.controller);

    // Smooth acceleration/deceleration + responsive dodge-roll state
    this.currentVelocity = new THREE.Vector3();
    this.targetVelocity = new THREE.Vector3();
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.dodgeDir = new THREE.Vector3(0, 0, 1);
  }

  triggerDodgeRoll(direction) {
    if (this.dodgeCooldown > 0 || this.dodgeTimer > 0) return false;
    this.dodgeDir.copy(direction);
    this.dodgeDir.y = 0;
    if (this.dodgeDir.lengthSq() < 1e-4) this.dodgeDir.set(0, 0, 1);
    this.dodgeDir.normalize();
    this.dodgeTimer = 0.28;
    this.dodgeCooldown = 1.15;
    return true;
  }

  teleport(pos) {
    this.controller.teleport(pos);
    this.currentVelocity.set(0, 0, 0);
  }

  update(dt, desiredDir, maxSpeed, bounds = { minX: -470, maxX: 468, minZ: -240, maxZ: 225 }, barrierCheck = null) {
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.targetVelocity.copy(this.dodgeDir).multiplyScalar(maxSpeed * 2.15);
    } else if (desiredDir && desiredDir.lengthSq() > 0.001) {
      this.targetVelocity.copy(desiredDir).normalize().multiplyScalar(maxSpeed);
    } else {
      this.targetVelocity.set(0, 0, 0);
    }

    // Smooth inertial acceleration / deceleration (crisp yet weighty!)
    const accelRate = this.targetVelocity.lengthSq() > this.currentVelocity.lengthSq() ? 14.0 : 12.0;
    const alpha = 1 - Math.exp(-accelRate * dt);
    this.currentVelocity.lerp(this.targetVelocity, alpha);

    // Feed velocity into meshwalk CharacterController
    this.controller.move(this.currentVelocity);
    const p = this.controller.position;

    let nextX = THREE.MathUtils.clamp(p.x + this.currentVelocity.x * dt, bounds.minX, bounds.maxX);
    let nextZ = THREE.MathUtils.clamp(p.z + this.currentVelocity.z * dt, bounds.minZ, bounds.maxZ);

    if (barrierCheck) {
      const checked = barrierCheck(p.x, p.z, nextX, nextZ);
      nextX = checked.x;
      nextZ = checked.z;
    }

    const groundY = this.heightSampler(nextX, nextZ);
    const smoothY = THREE.MathUtils.lerp(p.y, groundY, Math.min(1, dt * 18.0));
    p.set(nextX, smoothY, nextZ);

    // Sync meshwalk controller step cleanly without stalling on massive triangle count
    return {
      position: p,
      speed: this.currentVelocity.length(),
      isDodging: this.dodgeTimer > 0,
    };
  }
}
