import * as THREE from 'three';
import CameraControls from 'camera-controls';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';

CameraControls.install({ THREE });

/**
 * SUMMONER — Module 01: Smooth Damped Third-Person RPG Camera
 * Integrates:
 *  - yomotsu/camera-controls: silky damped follow, smooth transitions between
 *    Lobby, Exploration, Combat & Temple Ritual, and native colliderMeshes support.
 *  - gkjohnson/three-mesh-bvh: accelerated first-hit raycast wall/pillar collision pull-in.
 */

export class RaycastCamera {
  constructor(camera, domElement, colliders = []) {
    this.camera = camera;
    this.domElement = domElement;
    this.colliders = colliders;

    const cfg = BALANCE_CONFIG.camera;
    this.controls = new CameraControls(camera, domElement);
    this.controls.smoothTime = 0.16;
    this.controls.draggingSmoothTime = 0.08;
    this.controls.minDistance = cfg.minDistance;
    this.controls.maxDistance = cfg.maxDistance;
    this.controls.minPolarAngle = Math.PI * 0.5 - cfg.maxPitch;
    this.controls.maxPolarAngle = Math.PI * 0.5 - cfg.minPitch;
    this.controls.truckSpeed = 0; // Lock pure third-person RPG orbit
    this.controls.colliderMeshes = colliders;

    this.target = new THREE.Vector3(0, 0, 0);
    this.groundHeightSampler = null;
    this._desiredDistance = cfg.defaultDistance;
    this._smoothedDist = cfg.defaultDistance;
    this._smoothedTargetY = 0;
    this._targetYInitialized = false;
    this._focusPoint = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._probeOrigin = new THREE.Vector3();
    this._whiskerOffsets = [
      [0, 0], [0.38, 0.24], [-0.38, 0.24], [0.38, -0.24], [-0.38, -0.24],
    ];
    this._rayDir = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true; // Accelerated by three-mesh-bvh!

    // Smooth third-person mobile RPG orbit speeds (no jerky whips!)
    this.controls.azimuthRotateSpeed = 0.72;
    this.controls.polarRotateSpeed = 0.62;
    this.controls.dollySpeed = 0.85;
    this._wasBlocked = false;
    this.trauma = 0;
    this._shakeTime = 0;
    this.setAngles(cfg.defaultYaw, cfg.defaultPitch, cfg.defaultDistance);
  }

  /** Trauma-based micro shake: amplitude = trauma^2, decays linearly. */
  addCameraTrauma(amount) {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  setCollisionWorld(collisionWorld) {
    this.collisionWorld = collisionWorld;
    const targets = collisionWorld ? collisionWorld.getRayTargets() : this.colliders;
    this.colliders = targets;
    this.controls.colliderMeshes = targets;
  }

  setGroundHeightSampler(fn) {
    this.groundHeightSampler = typeof fn === 'function' ? fn : null;
  }

  setColliders(meshes) {
    this.colliders = meshes;
    this.controls.colliderMeshes = meshes;
  }

  setTarget(positionVector) {
    this.target.copy(positionVector);
    if (!this._targetYInitialized) {
      this._smoothedTargetY = positionVector.y;
      this._targetYInitialized = true;
    }
  }

  setAngles(yaw, pitch, distance, enableTransition = false) {
    const cfg = BALANCE_CONFIG.camera;
    const clampedPitch = THREE.MathUtils.clamp(pitch, cfg.minPitch, cfg.maxPitch);
    const polar = Math.PI * 0.5 - clampedPitch;
    const dist = typeof distance === 'number'
      ? THREE.MathUtils.clamp(distance, cfg.minDistance, cfg.maxDistance)
      : this.controls.distance;

    this._desiredDistance = dist;
    if (!enableTransition) this._smoothedDist = dist;
    this.controls.rotateTo(yaw, polar, enableTransition);
    this.controls.dollyTo(dist, enableTransition);
  }

  transitionToLookAt(pos, target, enableTransition = true) {
    this._smoothedTargetY = target.y;
    this._targetYInitialized = true;
    this.controls.setLookAt(
      pos.x, pos.y, pos.z,
      target.x, target.y, target.z,
      enableTransition
    );
  }

  update(dt, opts = null) {
    const cfg = BALANCE_CONFIG.camera;
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    const azim = this.controls.azimuthAngle;
    const isAirborne = !!(opts && opts.isAirborne);

    // Respect user pinch/wheel zoom while camera is unobstructed!
    if (!this._wasBlocked && Math.abs(this._smoothedDist - this._desiredDistance) < 0.12) {
      this._desiredDistance = THREE.MathUtils.clamp(this.controls.distance, cfg.minDistance, cfg.maxDistance);
      this._smoothedDist = this._desiredDistance;
    }

    // Anti-bob vertical damping: smooth out stair steps & micro hop jitter
    if (!this._targetYInitialized) {
      this._smoothedTargetY = this.target.y;
      this._targetYInitialized = true;
    } else {
      const yDiff = Math.abs(this.target.y - this._smoothedTargetY);
      if (yDiff > 8.0) {
        this._smoothedTargetY = this.target.y;
      } else {
        const yRate = isAirborne ? 5.0 : (yDiff < 0.25 ? 8.0 : 14.0);
        this._smoothedTargetY += (this.target.y - this._smoothedTargetY) * (1 - Math.exp(-yRate * clampedDt));
      }
    }

    // Over-the-shoulder framing
    this._right.set(Math.cos(azim), 0, -Math.sin(azim));
    this._focusPoint.set(
      this.target.x + this._right.x * cfg.shoulderOffsetX,
      this._smoothedTargetY + cfg.heightOffset,
      this.target.z + this._right.z * cfg.shoulderOffsetX
    );

    this.controls.moveTo(this._focusPoint.x, this._focusPoint.y, this._focusPoint.z, false);

    // Zero-alloc 5-ray BVH spring-arm whisker pull-in with smooth recovery
    const prevBlocked = this._wasBlocked;
    this._wasBlocked = false;
    this._rayDir.subVectors(this.camera.position, this._focusPoint);
    const rawDist = this._rayDir.length();
    const targetDist = THREE.MathUtils.clamp(this._desiredDistance, cfg.minDistance, cfg.maxDistance);
    let desiredArm = targetDist;

    if (rawDist > 0.35) {
      this._rayDir.divideScalar(rawDist);
      const probeDist = targetDist + cfg.collisionMargin;
      let closest = probeDist;
      if (this.collisionWorld) {
        for (let i = 0; i < this._whiskerOffsets.length; i++) {
          const [ox, oy] = this._whiskerOffsets[i];
          this._probeOrigin.copy(this._focusPoint)
            .addScaledVector(this._right, ox)
            .addScaledVector(this._up, oy);
          const d = this.collisionWorld.raycastFirstHitDistance(this._probeOrigin, this._rayDir, probeDist);
          if (d > 0 && d < closest) closest = d;
        }
      } else if (this.colliders.length > 0) {
        for (let i = 0; i < this._whiskerOffsets.length; i++) {
          const [ox, oy] = this._whiskerOffsets[i];
          this._probeOrigin.copy(this._focusPoint)
            .addScaledVector(this._right, ox)
            .addScaledVector(this._up, oy);
          this.raycaster.set(this._probeOrigin, this._rayDir);
          this.raycaster.far = probeDist;
          const hits = this.raycaster.intersectObjects(this.colliders, false);
          if (hits.length > 0 && hits[0].distance < closest) closest = hits[0].distance;
        }
      }
      if (closest < probeDist) {
        desiredArm = Math.max(1.25, closest - cfg.collisionMargin);
        this._wasBlocked = true;
      }
    }

    // Only override dollyTo when blocked or smoothly recovering from a wall!
    const armDiff = Math.abs(desiredArm - this._smoothedDist);
    if (this._wasBlocked || prevBlocked || armDiff > 0.12) {
      const armRate = desiredArm < this._smoothedDist ? 24.0 : 6.0;
      this._smoothedDist += (desiredArm - this._smoothedDist) * (1 - Math.exp(-armRate * clampedDt));
      this.controls.dollyTo(this._smoothedDist, false);
    }
    this.controls.update(clampedDt);

    // Conditional ground-clearance clamp: maintain >= 1.2u above valid ground when grounded
    // and NOT blindly clamping airborne or multilevel/unverified ground points.
    if (this.groundHeightSampler && !isAirborne) {
      const camX = this.camera.position.x;
      const camZ = this.camera.position.z;
      const camGround = this.groundHeightSampler(camX, camZ);
      const minClear = cfg.minGroundClearance ?? 1.2;
      if (
        Number.isFinite(camGround) &&
        Math.abs(camGround - this._smoothedTargetY) < 9.0 &&
        this.camera.position.y < camGround + minClear
      ) {
        this.camera.position.y = camGround + minClear;
        // Looking up: keep the view direction so the sky stays in frame.
        if (this.controls.polarAngle <= Math.PI * 0.5) this.camera.lookAt(this._focusPoint);
      }
    }

    if (this.trauma > 0) {
      this._shakeTime = (this._shakeTime || 0) + clampedDt;
      const s = this.trauma * this.trauma;
      const t = this._shakeTime;
      this.camera.position.x += Math.sin(t * 91.0) * 0.32 * s;
      this.camera.position.y += Math.sin(t * 117.0 + 1.7) * 0.24 * s;
      this.camera.rotateZ(Math.sin(t * 73.0) * 0.018 * s);
      this.trauma = Math.max(0, this.trauma - clampedDt * 2.4);
    }
  }

  getForwardXZ(out = new THREE.Vector3()) {
    this.camera.getWorldDirection(out);
    out.y = 0;
    if (out.lengthSq() < 1e-6) out.set(0, 0, -1);
    return out.normalize();
  }

  getRightXZ(out = new THREE.Vector3()) {
    this.getForwardXZ(out);
    return out.cross(THREE.Object3D.DEFAULT_UP).normalize();
  }

  get isOccluded() {
    return this._wasBlocked;
  }

  get groundClearance() {
    if (!this.groundHeightSampler) return null;
    const gy = this.groundHeightSampler(this.camera.position.x, this.camera.position.z);
    return Number.isFinite(gy) ? this.camera.position.y - gy : null;
  }
}
