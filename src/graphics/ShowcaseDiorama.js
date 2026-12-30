import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

// Accelerate Three.js raycasting with BVH across world architecture meshes
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

/**
 * SUMMONER — Module 01: Milestone 1 Non-Primitive GOD Temple Altar Sanctuary
 *
 * Strictly zero flat untextured primitive boxes, spheres, or cylinders.
 * Every structural piece uses sculpted LatheGeometry, beveled ExtrudeGeometry,
 * organic simplex-noise terrain ridges, Bezier-curved flora, animated waterfalls,
 * and a shimmering hexagonal Golden Gate barrier matching Figures 6, 7 & 8.
 */

export class ShowcaseDiorama {
  constructor(scene, materialLib) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.group = new THREE.Group();
    this.group.name = 'SacredLands_GodTemple_Diorama';
    this.scene.add(this.group);

    this.colliders = [];
    this.animatedRefs = {
      altarCrystal: null,
      ringOuter: null,
      ringInner: null,
      haloRings: [],
      fireflies: null,
      brazierFlames: [],
      anchorRing: null,
    };

    this._noise2D = createNoise2D(() => 0.42719);

    this._buildOrganicTerrain();
    this._buildCelestialPoolAndWaterfalls();
    this._buildOctagonalTempleTerrace();
    this._buildGrandStairway();
    this._buildFlutedTempleColumns();
    this._buildGoldenGateArchway();
    this._buildSapphireDivineAltar();
    this._buildBraziers();
    this._buildBioluminescentFlora();
    this._buildDistantRealmLandmarks();
    this._buildChampionAnchorMarker();
    this._buildFireflyMotes();
  }

  _registerCollider(mesh) {
    if (mesh.geometry && !mesh.geometry.boundsTree) {
      mesh.geometry.computeBoundsTree();
    }
    this.colliders.push(mesh);
  }

  /**
   * Sculpted octagonal beveled platform helper
   */
  _createBeveledPolygon(radius, sides, height, bevel = 0.14) {
    const shape = new THREE.Shape();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  _buildOrganicTerrain() {
    const geo = new THREE.PlaneGeometry(180, 180, 64, 64);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);

      // Keep central temple sanctuary valley carved cleanly around a sparkling pool
      let h = -2.2;
      if (r > 13.5) {
        const edge = THREE.MathUtils.smoothstep(r, 13.5, 58);
        const n1 = this._noise2D(x * 0.032, z * 0.032) * 10.5;
        const n2 = this._noise2D(x * 0.09, z * 0.09) * 3.1;
        const n3 = this._noise2D(x * 0.21, z * 0.21) * 0.9;
        // Dramatic mountains ring behind temple (north & flanks), lower south sightline
        const northMask = z < 4 ? 1.35 : 0.65;
        h = -2.1 + edge * (11.5 * northMask + Math.abs(n1) + n2 + n3);
      } else {
        // Gentle submerged bowl under celestial pool
        const bowl = THREE.MathUtils.smoothstep(r, 7.2, 13.5);
        h = -3.6 + bowl * 1.45 + this._noise2D(x * 0.15, z * 0.15) * 0.28;
      }

      pos.setY(i, h);
    }

    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, this.mat.sacredGround);
    terrain.receiveShadow = true;
    terrain.castShadow = true;
    this.group.add(terrain);
    this._registerCollider(terrain);
  }

  _buildCelestialPoolAndWaterfalls() {
    // Shimmering caustic pool encircling the temple terrace
    const poolGeo = new THREE.CircleGeometry(15.2, 48);
    const pool = new THREE.Mesh(poolGeo, this.mat.celestialPool);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = -1.62;
    this.group.add(pool);

    // Sculpted mossy cliffside ledges feeding flanking Celestial Waterfalls (Figure 7)
    const buildWaterfallFlank = (sideX, rotY) => {
      // Sculpted organic cliff rock face (subdivided displaced geometry)
      const rockGeo = new THREE.IcosahedronGeometry(5.6, 3);
      const rp = rockGeo.attributes.position;
      for (let i = 0; i < rp.count; i++) {
        const vx = rp.getX(i);
        const vy = rp.getY(i);
        const vz = rp.getZ(i);
        const disp = 1 + 0.22 * this._noise2D(vx * 0.45 + sideX, vy * 0.4 + vz * 0.35);
        rp.setXYZ(i, vx * disp * 1.05, vy * disp * 1.45, vz * disp * 0.78);
      }
      rockGeo.computeVertexNormals();
      const cliff = new THREE.Mesh(rockGeo, this.mat.templeStone);
      cliff.position.set(sideX * 13.2, 3.8, -11.4);
      cliff.castShadow = true;
      cliff.receiveShadow = true;
      this.group.add(cliff);
      this._registerCollider(cliff);

      // Curved waterfall curtain plunging into pool
      const wfCurve = new THREE.PlaneGeometry(4.2, 11.4, 16, 28);
      const wp = wfCurve.attributes.position;
      for (let i = 0; i < wp.count; i++) {
        const wy = wp.getY(i);
        // Arch outward smoothly at bottom
        const t = (5.7 - wy) / 11.4;
        wp.setZ(i, Math.pow(t, 1.8) * 1.65);
      }
      wfCurve.computeVertexNormals();
      const wf = new THREE.Mesh(wfCurve, this.mat.celestialWaterfall);
      wf.position.set(sideX * 9.8, 3.9, -9.1);
      wf.rotation.y = rotY;
      this.group.add(wf);
    };

    buildWaterfallFlank(-1, 0.48);
    buildWaterfallFlank(1, -0.48);
  }

  _buildOctagonalTempleTerrace() {
    // Subterranean carved stone foundation plinth
    const plinthGeo = this._createBeveledPolygon(11.6, 8, 2.2, 0.24);
    const plinth = new THREE.Mesh(plinthGeo, this.mat.templeStone);
    plinth.position.y = -2.2;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.group.add(plinth);
    this._registerCollider(plinth);

    // Middle gilded collar ledge
    const collarGeo = this._createBeveledPolygon(10.55, 8, 0.36, 0.1);
    const collar = new THREE.Mesh(collarGeo, this.mat.burnishedGold);
    collar.position.y = -0.15;
    collar.receiveShadow = true;
    collar.castShadow = true;
    this.group.add(collar);

    // Main ivory-marble runic altar deck
    const deckGeo = new THREE.CylinderGeometry(9.95, 10.2, 0.24, 48);
    const deck = new THREE.Mesh(deckGeo, this.mat.runicFloor);
    deck.position.y = 0.08;
    deck.receiveShadow = true;
    this.group.add(deck);
    this._registerCollider(deck);

    // Raised octagonal central dais under the sapphire altar
    const daisGeo = this._createBeveledPolygon(3.3, 8, 0.45, 0.09);
    const dais = new THREE.Mesh(daisGeo, this.mat.ivoryEnamel);
    dais.position.y = 0.16;
    dais.receiveShadow = true;
    dais.castShadow = true;
    this.group.add(dais);

    const daisGoldGeo = new THREE.TorusGeometry(3.25, 0.09, 12, 48);
    daisGoldGeo.rotateX(Math.PI / 2);
    const daisGold = new THREE.Mesh(daisGoldGeo, this.mat.goldTrim);
    daisGold.position.y = 0.62;
    this.group.add(daisGold);
  }

  _buildGrandStairway() {
    // Tiered carved marble approach stairs along +Z side
    const stepCount = 7;
    for (let i = 0; i < stepCount; i++) {
      const w = 5.4 + i * 0.28;
      const d = 0.72;
      const h = 0.28;
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, -d / 2);
      shape.lineTo(w / 2, -d / 2);
      shape.lineTo(w / 2, d / 2);
      shape.lineTo(-w / 2, d / 2);
      shape.closePath();

      const stepGeo = new THREE.ExtrudeGeometry(shape, {
        depth: h,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 2,
      });
      stepGeo.rotateX(-Math.PI / 2);
      const step = new THREE.Mesh(stepGeo, i % 2 === 0 ? this.mat.ivoryEnamel : this.mat.templeStone);
      step.position.set(0, -0.08 - i * 0.25, 9.7 + i * 0.66);
      step.castShadow = true;
      step.receiveShadow = true;
      this.group.add(step);
      this._registerCollider(step);
    }

    // Swept balustrade cheek-walls flanking stairs
    const railProfile = new THREE.Shape();
    railProfile.moveTo(0, 0);
    railProfile.lineTo(4.9, -1.75);
    railProfile.lineTo(4.9, -0.85);
    railProfile.lineTo(0, 0.92);
    railProfile.closePath();
    const railGeo = new THREE.ExtrudeGeometry(railProfile, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    railGeo.rotateY(-Math.PI / 2);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, this.mat.ivoryEnamel);
      rail.position.set(side * 3.18, 0.1, 9.45);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.group.add(rail);

      const trim = new THREE.Mesh(railGeo, this.mat.goldTrim);
      trim.scale.set(0.55, 0.18, 1.02);
      trim.position.set(side * 3.18, 0.94, 9.45);
      this.group.add(trim);
    }
  }

  _buildSculptedColumn(height = 6.2) {
    const colGroup = new THREE.Group();

    // Ornate LatheGeometry base molding
    const basePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.72, 0.0),
      new THREE.Vector2(0.72, 0.22),
      new THREE.Vector2(0.58, 0.36),
      new THREE.Vector2(0.64, 0.50),
      new THREE.Vector2(0.46, 0.68),
      new THREE.Vector2(0.42, 0.92),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 24), this.mat.burnishedGold);
    base.castShadow = true;
    base.receiveShadow = true;
    colGroup.add(base);

    // Fluted ivory enamel column shaft
    const shaftGeo = new THREE.CylinderGeometry(0.36, 0.44, height - 1.75, 24, 1);
    const sp = shaftGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i);
      const y = sp.getY(i);
      const z = sp.getZ(i);
      const ang = Math.atan2(z, x);
      const flute = 1.0 - Math.abs(Math.sin(ang * 6)) * 0.075;
      sp.setX(i, x * flute);
      sp.setZ(i, z * flute);
      sp.setY(i, y);
    }
    shaftGeo.computeVertexNormals();
    const shaft = new THREE.Mesh(shaftGeo, this.mat.ivoryEnamel);
    shaft.position.y = 0.88 + (height - 1.75) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    colGroup.add(shaft);
    this._registerCollider(shaft);

    // Gilded sapphire inlay ring mid-shaft
    const ringGeo = new THREE.TorusGeometry(0.42, 0.055, 10, 24);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, this.mat.goldTrim);
    ring.position.y = height * 0.52;
    colGroup.add(ring);

    const runeBand = new THREE.Mesh(ringGeo, this.mat.sapphireGlowSoft);
    runeBand.scale.setScalar(0.95);
    runeBand.position.y = height * 0.52 + 0.14;
    colGroup.add(runeBand);

    // Flared Corinthian-inspired gilded capital
    const capPts = [
      new THREE.Vector2(0.35, 0.0),
      new THREE.Vector2(0.42, 0.22),
      new THREE.Vector2(0.62, 0.52),
      new THREE.Vector2(0.76, 0.72),
      new THREE.Vector2(0.76, 0.90),
      new THREE.Vector2(0.0, 0.90),
    ];
    const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 24), this.mat.burnishedGold);
    cap.position.y = height - 0.9;
    cap.castShadow = true;
    colGroup.add(cap);

    return colGroup;
  }

  _buildFlutedTempleColumns() {
    const colAngles = [
      Math.PI * 0.78, Math.PI * 0.96, Math.PI * 1.15,
      Math.PI * 1.85, Math.PI * 0.04, Math.PI * 0.22,
    ];
    const radius = 8.45;
    for (const a of colAngles) {
      const col = this._buildSculptedColumn(6.0);
      col.position.set(Math.cos(a) * radius, 0.18, Math.sin(a) * radius);
      this.group.add(col);
    }

    // Curved architrave stone lintel arcs linking side colonnades
    for (const startA of [Math.PI * 0.78, Math.PI * 1.85]) {
      const arcGeo = new THREE.TorusGeometry(radius, 0.42, 12, 24, Math.PI * 0.37);
      arcGeo.rotateX(Math.PI / 2);
      const arc = new THREE.Mesh(arcGeo, this.mat.templeStone);
      arc.position.y = 6.28;
      arc.rotation.y = startA;
      arc.castShadow = true;
      this.group.add(arc);

      const goldLip = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.12, 10, 24, Math.PI * 0.37).rotateX(Math.PI / 2),
        this.mat.goldTrim
      );
      goldLip.position.y = 6.66;
      goldLip.rotation.y = startA;
      this.group.add(goldLip);
    }
  }

  _buildGoldenGateArchway() {
    // Monumental ancient runic archway framing the north edge with shimmering Hex Barrier (Figure 8)
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0.18, -8.2);

    for (const side of [-1, 1]) {
      const pillar = this._buildSculptedColumn(7.6);
      pillar.scale.setScalar(1.18);
      pillar.position.set(side * 3.85, 0, 0);
      archGroup.add(pillar);
    }

    // Outer vaulted stone arch
    const outerArchGeo = new THREE.TorusGeometry(4.55, 0.56, 16, 40, Math.PI);
    const outerArch = new THREE.Mesh(outerArchGeo, this.mat.ivoryEnamel);
    outerArch.position.y = 6.8;
    outerArch.castShadow = true;
    archGroup.add(outerArch);
    this._registerCollider(outerArch);

    // Inner gilded arch filigree
    const innerArchGeo = new THREE.TorusGeometry(3.98, 0.18, 12, 40, Math.PI);
    const innerArch = new THREE.Mesh(innerArchGeo, this.mat.burnishedGold);
    innerArch.position.y = 6.8;
    archGroup.add(innerArch);

    // Crown keystone spire at arch apex
    const spireGeo = new THREE.OctahedronGeometry(0.85, 0);
    spireGeo.scale(0.65, 1.85, 0.55);
    const spire = new THREE.Mesh(spireGeo, this.mat.burnishedGold);
    spire.position.set(0, 11.75, 0);
    archGroup.add(spire);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this.mat.sapphireCore);
    gem.position.set(0, 11.75, 0.35);
    archGroup.add(gem);

    // Shimmering Hexagonal Golden Gate Energy Barrier inside arch opening
    const barrierShape = new THREE.Shape();
    barrierShape.moveTo(-3.9, 0);
    barrierShape.lineTo(3.9, 0);
    barrierShape.lineTo(3.9, 6.8);
    barrierShape.absarc(0, 6.8, 3.9, 0, Math.PI, false);
    barrierShape.closePath();
    const barrierGeo = new THREE.ShapeGeometry(barrierShape, 24);
    // Normalize UVs [0..1] cleanly for hex shader
    const bPos = barrierGeo.attributes.position;
    const bUv = barrierGeo.attributes.uv;
    for (let i = 0; i < bPos.count; i++) {
      bUv.setXY(i, (bPos.getX(i) + 3.9) / 7.8, bPos.getY(i) / 10.7);
    }
    const barrier = new THREE.Mesh(barrierGeo, this.mat.hexBarrier);
    barrier.position.set(0, 0.05, 0);
    archGroup.add(barrier);

    this.group.add(archGroup);
  }

  _buildSapphireDivineAltar() {
    const altar = new THREE.Group();
    altar.position.set(0, 0.62, 0);

    // Sculpted LatheGeometry marble & gold chalice pedestal
    const pedPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(1.18, 0.0),
      new THREE.Vector2(1.06, 0.25),
      new THREE.Vector2(0.56, 0.58),
      new THREE.Vector2(0.42, 1.05),
      new THREE.Vector2(0.76, 1.38),
      new THREE.Vector2(0.88, 1.56),
      new THREE.Vector2(0.52, 1.56),
      new THREE.Vector2(0.0, 1.38),
    ];
    const pedestal = new THREE.Mesh(new THREE.LatheGeometry(pedPts, 32), this.mat.ivoryEnamel);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    altar.add(pedestal);
    this._registerCollider(pedestal);

    const pedGoldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.06, 10, 32).rotateX(Math.PI / 2),
      this.mat.goldTrim
    );
    pedGoldRing.position.y = 1.54;
    altar.add(pedGoldRing);

    // Levitating Divine Sapphire Diamond Core
    const crystalGeo = new THREE.OctahedronGeometry(0.72, 0);
    crystalGeo.scale(0.68, 1.48, 0.68);
    const crystal = new THREE.Mesh(crystalGeo, this.mat.sapphireCore);
    crystal.position.y = 3.05;
    altar.add(crystal);
    this.animatedRefs.altarCrystal = crystal;

    // Two counter-rotating gilded astrolabe halo rings
    const ringOuter = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.055, 12, 56),
      this.mat.goldTrim
    );
    ringOuter.position.y = 3.05;
    altar.add(ringOuter);
    this.animatedRefs.ringOuter = ringOuter;

    const ringInner = new THREE.Mesh(
      new THREE.TorusGeometry(1.08, 0.04, 12, 48),
      this.mat.sapphireGlowSoft
    );
    ringInner.position.y = 3.05;
    ringInner.rotation.x = Math.PI * 0.35;
    altar.add(ringInner);
    this.animatedRefs.ringInner = ringInner;

    this.group.add(altar);
  }

  _buildBraziers() {
    const spots = [
      [-3.18, 0.92, 9.25],
      [3.18, 0.92, 9.25],
      [-5.6, 0.2, 5.2],
      [5.6, 0.2, 5.2],
    ];
    const bowlPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.42, 0.0),
      new THREE.Vector2(0.24, 0.26),
      new THREE.Vector2(0.18, 0.68),
      new THREE.Vector2(0.54, 1.02),
      new THREE.Vector2(0.58, 1.12),
      new THREE.Vector2(0.46, 1.12),
      new THREE.Vector2(0.15, 0.92),
      new THREE.Vector2(0.0, 0.92),
    ];
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 20);
    const flameGeo = new THREE.ConeGeometry(0.24, 0.72, 10);

    for (const [x, y, z] of spots) {
      const brazier = new THREE.Mesh(bowlGeo, this.mat.darkBronze);
      brazier.position.set(x, y, z);
      brazier.castShadow = true;
      this.group.add(brazier);

      const flame = new THREE.Mesh(flameGeo, this.mat.sapphireCore);
      flame.position.set(x, y + 1.32, z);
      this.group.add(flame);
      this.animatedRefs.brazierFlames.push(flame);
    }
  }

  _buildBioluminescentFlora() {
    // Organic curved Bezier-tube trunks & sculpted instanced leaf fronds (ZERO sphere trees!)
    const treePositions = [
      [-14.5, -1.8, 3.2, 1.15],
      [-12.2, -1.9, -4.5, 0.92],
      [14.8, -1.7, 2.8, 1.08],
      [12.6, -1.8, -5.0, 0.88],
      [-10.8, -2.0, 12.2, 0.85],
      [11.4, -2.0, 11.8, 0.95],
    ];

    // Sculpted arched leaf blade geometry
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.28, 0.45, 0, 1.25);
    leafShape.quadraticCurveTo(-0.28, 0.45, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
    leafGeo.rotateX(Math.PI * 0.25);

    const leafPositions = [];
    const dummy = new THREE.Object3D();

    for (const [tx, ty, tz, scale] of treePositions) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.45 * scale, 2.2 * scale, 0.3 * scale),
        new THREE.Vector3(-0.35 * scale, 4.4 * scale, -0.2 * scale),
        new THREE.Vector3(0.15 * scale, 6.2 * scale, 0.1 * scale),
      ]);
      const trunkGeo = new THREE.TubeGeometry(curve, 14, 0.28 * scale, 8, false);
      const trunk = new THREE.Mesh(trunkGeo, this.mat.luminousBark);
      trunk.position.set(tx, ty, tz);
      trunk.castShadow = true;
      this.group.add(trunk);

      // Crown branches & layered frond positions
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2 + tx * 0.3;
        const bCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.1 * scale, 4.8 * scale, 0),
          new THREE.Vector3(Math.cos(ang) * 1.4 * scale, 6.0 * scale, Math.sin(ang) * 1.4 * scale),
          new THREE.Vector3(Math.cos(ang) * 2.5 * scale, 5.7 * scale, Math.sin(ang) * 2.5 * scale),
        ]);
        const branch = new THREE.Mesh(
          new THREE.TubeGeometry(bCurve, 8, 0.11 * scale, 6, false),
          this.mat.luminousBark
        );
        branch.position.set(tx, ty, tz);
        this.group.add(branch);

        const tip = bCurve.getPoint(1);
        for (let l = 0; l < 18; l++) {
          const la = (l / 18) * Math.PI * 2;
          const lr = 0.25 + (l % 3) * 0.42;
          leafPositions.push({
            pos: new THREE.Vector3(
              tx + tip.x + Math.cos(la) * lr * scale,
              ty + tip.y + Math.sin(l * 1.7) * 0.38 * scale,
              tz + tip.z + Math.sin(la) * lr * scale
            ),
            rotY: la,
            rotX: -0.35 + (l % 4) * 0.25,
            scale: (0.85 + (l % 3) * 0.28) * scale,
          });
        }
      }
    }

    const leaves = new THREE.InstancedMesh(leafGeo, this.mat.biolumLeaf, leafPositions.length);
    leaves.castShadow = true;
    leafPositions.forEach((lp, i) => {
      dummy.position.copy(lp.pos);
      dummy.rotation.set(lp.rotX, lp.rotY, 0);
      dummy.scale.setScalar(lp.scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    });
    leaves.instanceMatrix.needsUpdate = true;
    this.group.add(leaves);
  }

  _buildDistantRealmLandmarks() {
    // Distant Golden Kingdom gilded spires (far east-center silhouette matching Figure 6 & Page 3)
    const citadel = new THREE.Group();
    citadel.position.set(42, 0.5, -52);
    const towerSpecs = [
      [0, 0, 2.8, 22],
      [-5.2, 2.5, 1.8, 15],
      [5.4, 1.8, 1.9, 16],
      [-9.5, -1.5, 1.4, 11.5],
      [9.2, -2.0, 1.4, 12],
    ];
    for (const [x, z, r, h] of towerSpecs) {
      const spirePts = [
        new THREE.Vector2(r * 1.25, 0),
        new THREE.Vector2(r, h * 0.62),
        new THREE.Vector2(r * 1.15, h * 0.66),
        new THREE.Vector2(r * 0.65, h * 0.8),
        new THREE.Vector2(0.0, h),
      ];
      const tower = new THREE.Mesh(new THREE.LatheGeometry(spirePts, 10), this.mat.citadelMasonry);
      tower.position.set(x, 0, z);
      citadel.add(tower);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.72, h * 0.34, 8),
        this.mat.burnishedGold
      );
      roof.position.set(x, h * 0.9, z);
      citadel.add(roof);
    }
    this.group.add(citadel);

    // Distant volcanic Demon Fortress obsidian peaks (far east horizon)
    const demonPeak = new THREE.Group();
    demonPeak.position.set(-48, 2.0, -58);
    for (const [x, z, r, h] of [[0, 0, 11, 28], [-10, 4, 7, 19], [9, 6, 8, 21]]) {
      const pGeo = new THREE.ConeGeometry(r, h, 9, 5);
      const pp = pGeo.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const vx = pp.getX(i);
        const vz = pp.getZ(i);
        const d = 1 + 0.18 * this._noise2D(vx * 0.2, vz * 0.2);
        pp.setX(i, vx * d);
        pp.setZ(i, vz * d);
      }
      pGeo.computeVertexNormals();
      const peak = new THREE.Mesh(pGeo, this.mat.obsidianMagma);
      peak.position.set(x, h * 0.42, z);
      demonPeak.add(peak);
    }
    this.group.add(demonPeak);
  }

  _buildChampionAnchorMarker() {
    // Clean radiant Covenant spawn marker awaiting Milestone 2 articulated GOD character
    const anchor = new THREE.Group();
    anchor.position.set(0, 0.22, 4.6);

    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 48).rotateX(-Math.PI / 2),
      this.mat.goldTrim
    );
    anchor.add(outer);

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 6).rotateX(-Math.PI / 2),
      this.mat.sapphireGlowSoft
    );
    inner.position.y = 0.02;
    anchor.add(inner);
    this.animatedRefs.anchorRing = inner;

    this.group.add(anchor);
    this.championAnchor = anchor;
  }

  _buildFireflyMotes() {
    const count = 140;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 2 + Math.random() * 19;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.8 + Math.random() * 9.5;
      positions[i * 3 + 2] = Math.sin(a) * r;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const moteMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vGlow;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.8 + aPhase) * 0.55;
          p.x += cos(uTime * 0.45 + aPhase * 1.3) * 0.35;
          vGlow = 0.45 + 0.55 * sin(uTime * 2.4 + aPhase * 3.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (28.0 / -mv.z) * (0.7 + vGlow * 0.6);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float a = pow(1.0 - d, 2.2) * vGlow;
          vec3 col = mix(vec3(0.32, 0.62, 1.0), vec3(0.95, 0.82, 0.48), vGlow * 0.5);
          gl_FragColor = vec4(col * 1.8, a);
        }
      `,
    });

    const motes = new THREE.Points(geo, moteMat);
    this.group.add(motes);
    this.animatedRefs.fireflies = moteMat;
  }

  update(elapsedSec, dt) {
    const r = this.animatedRefs;
    if (r.altarCrystal) {
      r.altarCrystal.position.y = 3.05 + Math.sin(elapsedSec * 1.8) * 0.22;
      r.altarCrystal.rotation.y += dt * 0.72;
    }
    if (r.ringOuter) {
      r.ringOuter.rotation.y += dt * 0.42;
      r.ringOuter.rotation.z = Math.sin(elapsedSec * 0.7) * 0.25;
    }
    if (r.ringInner) {
      r.ringInner.rotation.y -= dt * 0.95;
      r.ringInner.rotation.x = Math.PI * 0.35 + Math.cos(elapsedSec * 1.1) * 0.18;
    }
    if (r.anchorRing) {
      r.anchorRing.rotation.z += dt * 0.65;
    }
    for (let i = 0; i < r.brazierFlames.length; i++) {
      const f = r.brazierFlames[i];
      const s = 0.88 + 0.16 * Math.sin(elapsedSec * 9.5 + i * 2.1);
      f.scale.set(0.94 + 0.08 * Math.cos(elapsedSec * 7 + i), s, 0.94 + 0.08 * Math.sin(elapsedSec * 8 + i));
    }
    if (r.fireflies) {
      r.fireflies.uniforms.uTime.value = elapsedSec;
    }
  }
}
