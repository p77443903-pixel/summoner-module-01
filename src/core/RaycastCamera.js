import * as THREE from 'three';
import { BALANCE_CONFIG } from '../config/balanceConfig.js';

/**
 * SUMMONER — Module 01: Spring-Damped Third-Person Raycast Camera
 *
 * Uses THREE.Raycaster against world geometry (walls, pillars, arches, terrain,
 * bosses) so the camera smoothly pulls forward on obstruction and NEVER clips
 * inside geometry. Supports both pointer drag and touch-drag look + wheel zoom.
 */

export class RaycastCamera {
  constructor(camera, domElement, colliders = []) {
    this.camera = camera;
    this.domElement = domElement;
    this.colliders = colliders;

    const cfg = BALANCE_CONFIG.camera;
    this.yaw = cfg.defaultYaw;
    this.pitch = cfg.defaultPitch;
    this.distance = cfg.defaultDistance;
    this.targetDistance = cfg.defaultDistance;

    this.target = new THREE.Vector3(0, 0, 2.2);
    this.currentFocus = new THREE.Vector3(0, cfg.heightOffset, 2.2);
    this.currentPos = new THREE.Vector3(0, 4.5, 11);

    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true; // Accelerated when three-mesh-bvh is attached

    this._desiredPos = new THREE.Vector3();
    this._focusPoint = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._isDragging = false;
    this._activePointerId = null;
    this._lastX = 0;
    this._lastY = 0;
    this._autoOrbit = true;
    this._idleTimer = 0;
    this._wasBlocked = false;

    this._bindEvents();
  }

  setColliders(meshes) {
    this.colliders = meshes;
  }

  setTarget(positionVector) {
    this.target.copy(positionVector);
  }

  setAngles(yaw, pitch, distance) {
    this.yaw = yaw;
    this.pitch = THREE.MathUtils.clamp(pitch, BALANCE_CONFIG.camera.minPitch, BALANCE_CONFIG.camera.maxPitch);
    if (typeof distance === 'number') {
      this.targetDistance = THREE.MathUtils.clamp(
        distance,
        BALANCE_CONFIG.camera.minDistance,
        BALANCE_CONFIG.camera.maxDistance
      );
    }
  }

  _bindEvents() {
    const cfg = BALANCE_CONFIG.camera;

    this.domElement.addEventListener('pointerdown', (e) => {
      // Allow UI buttons/thumbstick to capture their own pointers without rotating camera
      if (e.target !== this.domElement) return;
      this._isDragging = true;
      this._activePointerId = e.pointerId;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._autoOrbit = false;
      this._idleTimer = 0;
      this.domElement.setPointerCapture?.(e.pointerId);
    });

    this.domElement.addEventListener('pointermove', (e) => {
      if (!this._isDragging || e.pointerId !== this._activePointerId) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;

      this.yaw -= dx * cfg.rotationSensitivity;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + dy * cfg.rotationSensitivity,
        cfg.minPitch,
        cfg.maxPitch
      );
      this._idleTimer = 0;
    });

    const endDrag = (e) => {
      if (e.pointerId === this._activePointerId) {
        this._isDragging = false;
        this._activePointerId = null;
      }
    };
    this.domElement.addEventListener('pointerup', endDrag);
    this.domElement.addEventListener('pointercancel', endDrag);

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetDistance = THREE.MathUtils.clamp(
          this.targetDistance + e.deltaY * 0.0045,
          cfg.minDistance,
          cfg.maxDistance
        );
        this._autoOrbit = false;
        this._idleTimer = 0;
      },
      { passive: false }
    );
  }

  update(dt, elapsedSec, isPlayerMoving = false) {
    const cfg = BALANCE_CONFIG.camera;

    // Gentle heroic showcase orbit while idle before player takes control
    if (!this._isDragging && !isPlayerMoving) {
      this._idleTimer += dt;
      if (this._autoOrbit || this._idleTimer > 10.0) {
        this.yaw += dt * 0.09;
      }
    } else if (isPlayerMoving) {
      this._autoOrbit = false;
      this._idleTimer = 0;
    }

    // Smooth shoulder-offset focus point
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this._focusPoint.set(
      this.target.x + this._right.x * cfg.shoulderOffsetX,
      this.target.y + cfg.heightOffset,
      this.target.z + this._right.z * cfg.shoulderOffsetX
    );

    const springAlpha = 1 - Math.exp(-cfg.springStiffness * dt);
    this.currentFocus.lerp(this._focusPoint, springAlpha);

    // Spherical orbit offset from focus
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    this._rayDir.set(Math.sin(this.yaw) * cosP, sinP, Math.cos(this.yaw) * cosP).normalize();

    let resolvedDist = this.targetDistance;
    this._wasBlocked = false;

    // Raycast collision detection against world pillars/walls/terrain
    if (this.colliders.length > 0) {
      this.raycaster.set(this.currentFocus, this._rayDir);
      this.raycaster.far = this.targetDistance + cfg.collisionMargin;
      const hits = this.raycaster.intersectObjects(this.colliders, false);
      if (hits.length > 0) {
        resolvedDist = Math.max(cfg.minDistance * 0.7, hits[0].distance - cfg.collisionMargin);
        this._wasBlocked = true;
      }
    }

    // Fast pull-in when occluded, gentle ease-out when clear
    const distRate = resolvedDist < this.distance ? 20.0 : 6.5;
    this.distance += (resolvedDist - this.distance) * (1 - Math.exp(-distRate * dt));

    // Subtle cinematic breathing motion
    const breatheY = Math.sin(elapsedSec * 1.1) * 0.04;
    this._desiredPos.copy(this.currentFocus).addScaledVector(this._rayDir, this.distance);
    this._desiredPos.y = Math.max(this.target.y + 0.65, this._desiredPos.y + breatheY);

    const posAlpha = 1 - Math.exp(-cfg.springStiffness * 1.15 * dt);
    this.currentPos.lerp(this._desiredPos, posAlpha);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentFocus);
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
