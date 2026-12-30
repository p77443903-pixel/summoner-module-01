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
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = cfg.minDistance;
    this.controls.maxDistance = cfg.maxDistance;
    this.controls.minPolarAngle = Math.PI * 0.5 - cfg.maxPitch;
    this.controls.maxPolarAngle = Math.PI * 0.5 - cfg.minPitch;
    this.controls.truckSpeed = 0; // Lock pure third-person RPG orbit
    this.controls.colliderMeshes = colliders;

    this.target = new THREE.Vector3(0, 0, 0);
    this._focusPoint = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true; // Accelerated by three-mesh-bvh!

    this._wasBlocked = false;
    this.setAngles(cfg.defaultYaw, cfg.defaultPitch, cfg.defaultDistance);
  }

  setCollisionWorld(collisionWorld) {
    this.collisionWorld = collisionWorld;
    const targets = collisionWorld ? collisionWorld.getRayTargets() : this.colliders;
    this.colliders = targets;
    this.controls.colliderMeshes = targets;
  }

  setColliders(meshes) {
    this.colliders = meshes;
    this.controls.colliderMeshes = meshes;
  }

  setTarget(positionVector) {
    this.target.copy(positionVector);
  }

  setAngles(yaw, pitch, distance, enableTransition = false) {
    const cfg = BALANCE_CONFIG.camera;
    const clampedPitch = THREE.MathUtils.clamp(pitch, cfg.minPitch, cfg.maxPitch);
    const polar = Math.PI * 0.5 - clampedPitch;
    const dist = typeof distance === 'number'
      ? THREE.MathUtils.clamp(distance, cfg.minDistance, cfg.maxDistance)
      : this.controls.distance;

    this.controls.rotateTo(yaw, polar, enableTransition);
    this.controls.dollyTo(dist, enableTransition);
  }

  transitionToLookAt(pos, target, enableTransition = true) {
    this.controls.setLookAt(
      pos.x, pos.y, pos.z,
      target.x, target.y, target.z,
      enableTransition
    );
  }

  update(dt) {
    const cfg = BALANCE_CONFIG.camera;
    const azim = this.controls.azimuthAngle;

    // Over-the-shoulder BGMI framing (heightOffset 3.45, shoulderOffsetX 0.65)
    this._right.set(Math.cos(azim), 0, -Math.sin(azim));
    this._focusPoint.set(
      this.target.x + this._right.x * cfg.shoulderOffsetX,
      this.target.y + cfg.heightOffset,
      this.target.z + this._right.z * cfg.shoulderOffsetX
    );

    this.controls.moveTo(this._focusPoint.x, this._focusPoint.y, this._focusPoint.z, false);

    // Zero-alloc BVH first-hit raycast wall pull-in (smoothly pulls camera in front of walls!)
    this._wasBlocked = false;
    this._rayDir.subVectors(this.camera.position, this._focusPoint);
    const dist = this._rayDir.length();
    if (dist > 0.5) {
      this._rayDir.normalize();
      let hitDist = -1;
      if (this.collisionWorld) {
        hitDist = this.collisionWorld.raycastFirstHitDistance(this._focusPoint, this._rayDir, dist + cfg.collisionMargin);
      } else if (this.colliders.length > 0) {
        this.raycaster.set(this._focusPoint, this._rayDir);
        this.raycaster.far = dist + cfg.collisionMargin;
        const hits = this.raycaster.intersectObjects(this.colliders, false);
        if (hits.length > 0) hitDist = hits[0].distance;
      }
      if (hitDist > 0 && hitDist < dist) {
        const pullDist = Math.max(1.2, hitDist - cfg.collisionMargin);
        this.controls.dollyTo(pullDist, true);
        this._wasBlocked = true;
      }
    }

    this.controls.update(dt);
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
}
