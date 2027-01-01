import * as THREE from 'three';

/**
 * SUMMONER — Module 01: Combat VFX System
 *  - Sweeping sapphire-gold sword slash crescent ribbons
 *  - Arcane sapphire pistol energy bolts & muzzle flare flashes
 *  - Radiant Divine Power pillar & expanding ground rune shockwave
 *  - Subtle boot dust puffs during sprinting
 */

export class CombatVFX {
  constructor(scene, materialLib, quarksVfx = null) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.quarksVfx = quarksVfx;
    this.slashes = [];
    this.bolts = [];
    this.rings = [];
    this.pillars = [];
    this.dust = [];

    this._boltGeo = new THREE.CylinderGeometry(0.032, 0.055, 0.72, 8).rotateX(Math.PI / 2);
    this._flashGeo = new THREE.OctahedronGeometry(0.16, 0);
    this._ringGeo = new THREE.RingGeometry(0.75, 1.0, 36).rotateX(-Math.PI / 2);
    this._dustGeo = new THREE.DodecahedronGeometry(0.12, 0);
    this._slashGeo = new THREE.RingGeometry(1.1, 1.95, 24, 1, -Math.PI * 0.65, Math.PI * 1.3);
  }

  setQuarksVFX(quarksVfx) {
    this.quarksVfx = quarksVfx;
  }

  spawnSwordSlash(origin, yaw, comboStep = 1) {
    const isFinisher = comboStep === 4;
    this.quarksVfx?.spawnSwordSparks(origin, isFinisher);
    const slashColor = new THREE.Color(isFinisher ? 0xffe9a8 : 0xbfe3ff).multiplyScalar(isFinisher ? 2.4 : 1.9);
    const mat = new THREE.MeshBasicMaterial({
      color: slashColor,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this._slashGeo, mat);
    mesh.position.set(origin.x, origin.y + 1.25, origin.z);
    mesh.rotation.order = 'YXZ';
    if (comboStep === 1) {
      mesh.rotation.set(-Math.PI * 0.42, yaw, -0.45);
    } else if (comboStep === 2) {
      mesh.rotation.set(-Math.PI * 0.45, yaw, 0.55);
    } else if (comboStep === 3) {
      mesh.rotation.set(-Math.PI * 0.12, yaw, 0);
      mesh.scale.set(0.65, 1.55, 1);
    } else {
      mesh.rotation.set(-Math.PI * 0.5, yaw, 0);
      mesh.scale.setScalar(1.38);
      this.spawnShockwaveRing(origin, 0x3b82f6, 3.8);
    }
    this.scene.add(mesh);
    this.slashes.push({ mesh, age: 0, maxAge: isFinisher ? 0.34 : 0.22, startScale: mesh.scale.x });
  }

  spawnPistolBolt(origin, dir) {
    this.quarksVfx?.spawnPistolSparks(origin);
    // Muzzle flash flare (HDR > 0.85 for selective mipmap bloom)
    const flash = new THREE.Mesh(
      this._flashGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffe9a8).multiplyScalar(2.6),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    flash.position.copy(origin);
    this.scene.add(flash);
    this.slashes.push({ mesh: flash, age: 0, maxAge: 0.08, startScale: 1.0 });

    // Energy bolt projectile (fantasy sapphire-gold HDR core)
    const boltMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x93c5fd).multiplyScalar(2.4),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const bolt = new THREE.Mesh(this._boltGeo, boltMat);
    bolt.position.copy(origin);
    bolt.lookAt(origin.x + dir.x, origin.y + dir.y, origin.z + dir.z);
    this.scene.add(bolt);
    this.bolts.push({
      mesh: bolt,
      vel: dir.clone().normalize().multiplyScalar(32),
      age: 0,
      maxAge: 0.95,
    });
  }

  spawnShockwaveRing(origin, color = 0x3b82f6, targetScale = 6.5) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, mat);
    ring.position.set(origin.x, origin.y + 0.08, origin.z);
    ring.scale.setScalar(0.5);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, age: 0, maxAge: 0.58, targetScale });
  }

  spawnDivinePowerBurst(origin) {
    this.quarksVfx?.spawnCovenantSparks(origin);
    // Skyward sapphire-gold light pillar + dual shockwave rings
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 16, 20, 1, true), pillarMat);
    pillar.position.set(origin.x, origin.y + 8, origin.z);
    this.scene.add(pillar);
    this.pillars.push({ mesh: pillar, age: 0, maxAge: 0.78 });

    this.spawnShockwaveRing(origin, 0x3b82f6, 8.0);
    this.spawnShockwaveRing(origin, 0xf5d68a, 5.4);
  }

  spawnBootDust(origin) {
    const mat = new THREE.MeshBasicMaterial({
      color: this.dustColor ?? 0xd9d2c4,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(this._dustGeo, mat);
    puff.position.set(origin.x + (Math.random() - 0.5) * 0.25, origin.y + 0.08, origin.z + (Math.random() - 0.5) * 0.25);
    puff.scale.setScalar(0.6 + Math.random() * 0.5);
    this.scene.add(puff);
    this.dust.push({ mesh: puff, age: 0, maxAge: 0.42 });
  }

  update(dt) {
    const tickList = (list, fn) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        it.age += dt;
        const k = Math.min(1, it.age / it.maxAge);
        if (k >= 1) {
          this.scene.remove(it.mesh);
          it.mesh.material.dispose();
          list.splice(i, 1);
        } else {
          fn(it, k);
        }
      }
    };

    tickList(this.slashes, (it, k) => {
      it.mesh.material.opacity = (1 - k) * 0.92;
      it.mesh.scale.multiplyScalar(1 + dt * 1.4);
    });
    tickList(this.bolts, (it, k) => {
      it.mesh.position.addScaledVector(it.vel, dt);
      if (k > 0.75) it.mesh.material.opacity = (1 - k) * 4;
    });
    tickList(this.rings, (it, k) => {
      const s = 0.5 + it.targetScale * (1 - Math.pow(1 - k, 3));
      it.mesh.scale.setScalar(s);
      it.mesh.material.opacity = (1 - k) * 0.85;
    });
    tickList(this.pillars, (it, k) => {
      it.mesh.material.opacity = (1 - k) * 0.72;
      const sx = 1 + k * 1.4;
      it.mesh.scale.set(sx, 1, sx);
    });
    tickList(this.dust, (it, k) => {
      it.mesh.position.y += dt * 0.45;
      it.mesh.scale.addScalar(dt * 1.4);
      it.mesh.material.opacity = (1 - k) * 0.36;
    });
  }
}
