import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { IS_MOBILE_GPU } from '../graphics/EnginePipeline.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

/**
 * SUMMONER — Module 01: BGMI-SCALE 1000 x 1000 Gold Arena Open World Terrain (Figure 6)
 *
 * Exact Locked Cardinal Coordinates (X, Z in [-500, +500]):
 *  - WEST   (X: -500..-180): Sacred Lands (rolling emerald valleys, cliffs, elevated GOD Temple hill)
 *  - CENTER (X: -180..+140): Golden Kingdom (grand raised citadel plateau & wide stone roads)
 *  - NORTH  (Z: -500..-260): Frostfang Mountains (towering 120–220 unit snow-capped alpine range!)
 *  - SOUTH  (Z: +260..+500): Grand Sea (animated deep-sapphire ocean #0F294A + coastal cliffs)
 *  - BORDER (X: +140..+240): Ashen Frontier (60-unit medieval stone wall, Golden Gate, Battlefield)
 *  - EAST   (X: +240..+500): Separated Demon Territory (chasm + obsidian bridge + Corrupted Wilds + Fortress)
 */

const noise2D = createNoise2D(() => 0.314159);

function fbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 1.0;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.08;
  }
  return sum / norm;
}

/**
 * Shared key landmark coordinates (single source of truth for world builders & minimap!)
 */
export const WORLD_LANDMARKS = {
  godTemple: { x: -290, z: -20 },
  playerSpawn: { x: -262, z: -20 }, // Facing West toward grand Acropolis staircase
  luminousForest: { x: -355, z: 58 },
  ancientRuins: { x: -232, z: 88 },
  celestialWaterfalls: { x: -365, z: -135 },
  guardianGrounds: { x: -222, z: -102 },
  goldenKingdom: { x: -35, z: 0 },
  kingAldric: { x: -35, z: -36 },
  queenElara: { x: -68, z: -12 },
  seraphina: { x: -4, z: 14 },
  forge: { x: -68, z: 32 },
  guild: { x: 6, z: -42 },
  goldenGate: { x: 146, z: 0 },
  westernBastion: { x: 138, z: -78 },
  easternWatchtower: { x: 196, z: -72 },
  ashenBattlefield: { x: 188, z: 12 },
  demonOutpost: { x: 224, z: 4 },
  flankLaneZ: 126,
  chasmCenterX: 248,
  demonWilds: { x: 282, z: -42 },
  infernalWastes: { x: 312, z: 42 },
  demonFortressGate: { x: 342, z: 0 },
  fortressFloorY: 8.5,
};

/**
 * Analytic elevated bridge deck height (single source of truth for player & AI!).
 * Returns bridge top Y if (x, z) sits over either bridge deck, or -Infinity otherwise.
 */
export function getBridgeFloorY(x, z) {
  // Main Chained Obsidian Bridge (deck center X=248, size 46x14, Y=5.2 -> topY=6.1)
  if (z >= -7.4 && z <= 7.4) {
    if (x >= 224.5 && x <= 271.5) return 6.1;
    // Smooth west approach ramp (X: 218.5 -> 224.5)
    if (x >= 218.5 && x < 224.5) {
      const t = THREE.MathUtils.smoothstep(x, 218.5, 224.5);
      return THREE.MathUtils.lerp(getTerrainHeight(218.5, z), 6.1, t);
    }
    // Smooth east exit ramp (X: 271.5 -> 277.5)
    if (x > 271.5 && x <= 277.5) {
      const t = THREE.MathUtils.smoothstep(x, 271.5, 277.5);
      return THREE.MathUtils.lerp(6.1, getTerrainHeight(277.5, z), t);
    }
  }
  // Southern Canyon Flank Bridge (center X=248, Z=126, size 44x10, Y=5.2 -> topY=5.9)
  if (z >= 120.5 && z <= 131.5) {
    if (x >= 225.5 && x <= 270.5) return 5.9;
    if (x >= 219.5 && x < 225.5) {
      const t = THREE.MathUtils.smoothstep(x, 219.5, 225.5);
      return THREE.MathUtils.lerp(getTerrainHeight(219.5, z), 5.9, t);
    }
    if (x > 270.5 && x <= 276.5) {
      const t = THREE.MathUtils.smoothstep(x, 270.5, 276.5);
      return THREE.MathUtils.lerp(5.9, getTerrainHeight(276.5, z), t);
    }
  }
  return -Infinity;
}

/**
 * Continuous heightmap sampler for 1000 x 1000 Gold Arena
 */
export function getTerrainHeight(x, z) {
  let h = 2.0 + fbm(x * 0.0045, z * 0.0045, 4) * 14.0;

  // Gentle winding West->East highway flattening (Z ≈ 0)
  const roadDist = Math.abs(z - Math.sin(x * 0.008) * 18);
  if (x > -275 && x < 235 && roadDist < 16) {
    const rb = THREE.MathUtils.smoothstep(roadDist, 6, 16);
    h = THREE.MathUtils.lerp(4.0, h, rb);
  }

  // WEST — Sacred Lands elevated GOD Temple Hill (-290, -20)
  if (x < -175) {
    const templeDist = Math.hypot(x - WORLD_LANDMARKS.godTemple.x, z - WORLD_LANDMARKS.godTemple.z);
    if (templeDist < 62) {
      const tb = THREE.MathUtils.smoothstep(templeDist, 28, 62);
      h = THREE.MathUtils.lerp(18.0, h, tb);
    }
    // Celestial Waterfalls tall cliff face (-365, -135)
    const wfCliff = Math.hypot((x - -365) * 0.72, z - -165);
    if (wfCliff < 68) {
      const cb = THREE.MathUtils.smoothstep(wfCliff, 24, 68);
      h = THREE.MathUtils.lerp(66.0, h, cb);
    }
    // Plunge pool basin directly in front of waterfalls
    const wfPool = Math.hypot(x - -365, z - -118);
    if (wfPool < 34) {
      const pb = THREE.MathUtils.smoothstep(wfPool, 12, 34);
      h = THREE.MathUtils.lerp(-3.5, h, pb);
    }
    // Ancient Ruins amphitheater terrace
    const rDist = Math.hypot(x - WORLD_LANDMARKS.ancientRuins.x, z - WORLD_LANDMARKS.ancientRuins.z);
    if (rDist < 42) {
      h = THREE.MathUtils.lerp(6.5, h, THREE.MathUtils.smoothstep(rDist, 22, 42));
    }
    // Guardian Grounds courtyard
    const gDist = Math.hypot(x - WORLD_LANDMARKS.guardianGrounds.x, z - WORLD_LANDMARKS.guardianGrounds.z);
    if (gDist < 38) {
      h = THREE.MathUtils.lerp(7.5, h, THREE.MathUtils.smoothstep(gDist, 20, 38));
    }
  }

  // CENTER — Golden Kingdom grand raised citadel plateau
  if (x > -145 && x < 75 && z > -115 && z < 110) {
    const dx = Math.max(0, Math.abs(x - -35) - 66) / 42;
    const dz = Math.max(0, Math.abs(z - 0) - 58) / 48;
    const edge = Math.min(1, Math.hypot(dx, dz));
    h = THREE.MathUtils.lerp(11.0, h, THREE.MathUtils.smoothstep(edge, 0, 1));
  }

  // BORDER — Ashen Frontier scarred battlefield + Watchtower ridge (smoothly blended across x=124..148!)
  if (x >= 124 && x < 240) {
    const blendIn = THREE.MathUtils.smoothstep(x, 124, 148);
    const ridge = Math.abs(fbm(x * 0.015, z * 0.015, 3)) * 6.5;
    let ah = 4.0 + ridge * 0.5;
    const wtDist = Math.hypot(x - WORLD_LANDMARKS.easternWatchtower.x, z - WORLD_LANDMARKS.easternWatchtower.z);
    if (wtDist < 32) {
      ah = THREE.MathUtils.lerp(18.0, ah, THREE.MathUtils.smoothstep(wtDist, 14, 32));
    }
    if (z > 112 && z < 140) {
      ah = THREE.MathUtils.lerp(4.5, ah, 0.85);
    }
    h = THREE.MathUtils.lerp(h, ah, blendIn);
  }

  // Physical Molten Chasm separating Ashen Frontier from Demon Territory (X ≈ 248)
  if (x > 232 && x < 268 && z < 110) {
    const d = Math.abs(x - WORLD_LANDMARKS.chasmCenterX);
    if (d < 16) {
      h = THREE.MathUtils.lerp(-22.0, h, THREE.MathUtils.smoothstep(d, 5, 16));
    }
  }

  // EAST — Demon Territory rugged volcanic shelf & fortress plateau
  if (x >= 260) {
    const fDist = Math.hypot(x - 395, z);
    if (fDist < 95) {
      h = THREE.MathUtils.lerp(WORLD_LANDMARKS.fortressFloorY, h, THREE.MathUtils.smoothstep(fDist, 62, 95));
    } else {
      h = 6.0 + Math.abs(fbm(x * 0.012, z * 0.012, 3)) * 22.0;
    }
    // Far eastern volcanic cliffs
    if (x > 460) {
      h += THREE.MathUtils.smoothstep(x, 460, 500) * 85.0;
    }
  }

  // Keep BOTH Demon Bridge approaches & landing corridors completely clear of terrain ridges!
  if (x >= 216 && x <= 296) {
    // Main Chained Obsidian Bridge corridor (Z near 0)
    const dzMain = Math.abs(z);
    if (dzMain < 22) {
      const zBlend = THREE.MathUtils.smoothstep(dzMain, 8.5, 22);
      const xBlend = x < 272 ? 0.0 : THREE.MathUtils.smoothstep(x, 272, 296);
      const targetY = x <= 268 ? -16.0 : 6.0;
      const corridorBlend = Math.max(zBlend, xBlend);
      if (x <= 268) {
        if (x >= 232) h = Math.min(h, THREE.MathUtils.lerp(targetY, h, zBlend));
      } else {
        const lipY = THREE.MathUtils.lerp(-16.0, 6.0, THREE.MathUtils.smoothstep(x, 268, 273));
        h = THREE.MathUtils.lerp(lipY, h, corridorBlend);
      }
    }
    // South Canyon Flank Bridge landing (Z near 126)
    const dzFlank = Math.abs(z - 126);
    if (dzFlank < 18 && x >= 260) {
      const zBlend = THREE.MathUtils.smoothstep(dzFlank, 6.5, 18);
      const xBlend = THREE.MathUtils.smoothstep(x, 272, 296);
      h = THREE.MathUtils.lerp(5.85, h, Math.max(zBlend, xBlend));
    }
  }

  // NORTH — Frostfang Mountains (120–220 unit tall snow-capped jagged alpine wall!)
  if (z < -210) {
    const t = THREE.MathUtils.smoothstep(-z, 210, 440);
    const jag = Math.abs(fbm(x * 0.0085, z * 0.0085, 4));
    const crest = Math.abs(noise2D(x * 0.019, z * 0.019));
    h += t * (120.0 + jag * 95.0 + crest * 32.0);
  }

  // SOUTH — Grand Sea coastline sloping smoothly underwater
  if (z > 195) {
    const seaSlope = THREE.MathUtils.smoothstep(z, 195, 290);
    h = THREE.MathUtils.lerp(h, -18.0, seaSlope);
  }

  // Far western alpine cliffs
  if (x < -435) {
    h += THREE.MathUtils.smoothstep(-x, 435, 500) * 75.0;
  }

  return h;
}

/**
 * Exact Figure 6 cardinal classification for 1000x1000 world
 */
export function getRegionAt(x, z) {
  if (z < -250) return { id: 'sacred_lands', label: 'Frostfang Mountains' };
  if (z > 240) return { id: 'golden_kingdom', label: 'Grand Sea' };
  if (x < -180) {
    if (Math.hypot(x - WORLD_LANDMARKS.godTemple.x, z - WORLD_LANDMARKS.godTemple.z) < 55) {
      return { id: 'sacred_lands', label: 'Sacred Lands · GOD Temple' };
    }
    if (Math.hypot(x - WORLD_LANDMARKS.celestialWaterfalls.x, z - WORLD_LANDMARKS.celestialWaterfalls.z) < 55) {
      return { id: 'sacred_lands', label: 'Sacred Lands · Celestial Waterfalls' };
    }
    if (Math.hypot(x - WORLD_LANDMARKS.ancientRuins.x, z - WORLD_LANDMARKS.ancientRuins.z) < 48) {
      return { id: 'sacred_lands', label: 'Sacred Lands · Ancient Ruins' };
    }
    if (Math.hypot(x - WORLD_LANDMARKS.guardianGrounds.x, z - WORLD_LANDMARKS.guardianGrounds.z) < 44) {
      return { id: 'sacred_lands', label: 'Sacred Lands · Guardian Grounds' };
    }
    return { id: 'sacred_lands', label: 'Sacred Lands · Luminous Forest' };
  }
  if (x < 140) return { id: 'golden_kingdom', label: 'Golden Kingdom · Royal Citadel' };
  if (x < 246) {
    if (z > 108) return { id: 'ashen_frontier', label: 'Ashen Frontier · Hidden Canyon Flank' };
    if (Math.hypot(x - WORLD_LANDMARKS.easternWatchtower.x, z - WORLD_LANDMARKS.easternWatchtower.z) < 40) {
      return { id: 'ashen_frontier', label: 'Ashen Frontier · Eastern Watchtower' };
    }
    if (Math.hypot(x - WORLD_LANDMARKS.demonOutpost.x, z - WORLD_LANDMARKS.demonOutpost.z) < 24) {
      return { id: 'ashen_frontier', label: 'Ashen Frontier · Demon Outpost' };
    }
    return { id: 'ashen_frontier', label: 'Ashen Frontier · War Border' };
  }
  if (x < 298) return { id: 'demon_territory', label: 'Demon Territory · Corrupted Wilds' };
  if (x < 338) return { id: 'demon_territory', label: 'Demon Territory · Infernal Wastes' };
  if (x >= 428) return { id: 'demon_territory', label: 'Demon Fortress · Throne Hall' };
  if (x >= 400) return { id: 'demon_territory', label: z < 0 ? 'Demon Fortress · Ritual Chamber' : 'Demon Fortress · Royal Treasure Vault' };
  if (x >= 366) return { id: 'demon_territory', label: z < -4 ? 'Demon Fortress · Soul Prison' : 'Demon Fortress · Bloodstone Courtyard' };
  return { id: 'demon_territory', label: "Demon Fortress · Demon King's Gate" };
}

export const TERRAIN_SIZE = 1000;
export const TERRAIN_SEGMENTS = 108;

/**
 * Exact triangle interpolation matching THREE.PlaneGeometry(size, size, segs, segs)
 * rotated by -PI/2 around X (indices [0, stride, 1], [stride, stride + 1, 1]).
 * Zero per-call allocations!
 */
export function sampleTerrainGridHeight(posArray, x, z, size = TERRAIN_SIZE, segs = TERRAIN_SEGMENTS) {
  const half = size * 0.5;
  const cellSize = size / segs;
  const fx = (x + half) / cellSize;
  const fz = (z + half) / cellSize;
  const ix = Math.max(0, Math.min(segs - 1, Math.floor(fx)));
  const iz = Math.max(0, Math.min(segs - 1, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - ix));
  const v = Math.max(0, Math.min(1, fz - iz));
  const stride = segs + 1;
  const i00 = (iz * stride + ix) * 3 + 1;
  const i10 = (iz * stride + ix + 1) * 3 + 1;
  const i01 = ((iz + 1) * stride + ix) * 3 + 1;
  const i11 = ((iz + 1) * stride + ix + 1) * 3 + 1;
  const h00 = posArray[i00];
  const h10 = posArray[i10];
  const h01 = posArray[i01];
  const h11 = posArray[i11];
  if (u + v <= 1.0) {
    return h00 + u * (h10 - h00) + v * (h01 - h00);
  }
  return h11 + (1.0 - u) * (h01 - h11) + (1.0 - v) * (h10 - h11);
}

export class WorldTerrain {
  constructor(scene, materialLib) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this._terrainPosArray = null;
    this._buildContinentMesh();
    this._buildGrandSea();
    this._buildGrandSeaCoastalCliffs();
    this._buildFrostfangAlpineRing();
    this._buildMoltenChasmRiver();
  }

  /**
   * Returns exact rendered terrainMesh triangle surface Y at (x, z) (zero-GC, < 5us).
   * Eliminates B06 mismatch between 108x108 mesh facets and analytic getTerrainHeight.
   */
  getVisualTerrainHeight(x, z) {
    if (!this._terrainPosArray) return getTerrainHeight(x, z);
    return sampleTerrainGridHeight(this._terrainPosArray, x, z, TERRAIN_SIZE, TERRAIN_SEGMENTS);
  }

  _buildContinentMesh() {
    // BGMI-Scale 1000 x 1000 continuous sculpted heightmap (mobile-balanced 108x108 = 23k tris vs 65k!)
    const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    this._terrainPosArray = pos.array;
    const colors = new Float32Array(pos.count * 3);
    const cTmp = new THREE.Color();

    // Rich darkened grounded albedos (ZERO blinding white!)
    const cEmeraldA = new THREE.Color(0x1e3a24);
    const cEmeraldB = new THREE.Color(0x27472e);
    const cDirtPath = new THREE.Color(0x4a3f32);
    const cKingdomSlate = new THREE.Color(0x4b463f);
    const cKingdomGrass = new THREE.Color(0x3a4a2e);
    const cAshen = new THREE.Color(0x2e2b2a);
    const cDemon = new THREE.Color(0x151318);
    const cAlpineRock = new THREE.Color(0x474a54);
    const cSnow = new THREE.Color(0xcfdbe6); // Slightly toned snow so ACESFilmic never clips!
    const cShore = new THREE.Color(0x5d5240);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getTerrainHeight(x, z);
      pos.setY(i, h);

      if (x < -175) {
        const m = 0.5 + 0.5 * fbm(x * 0.025, z * 0.025, 2);
        cTmp.copy(cEmeraldA).lerp(cEmeraldB, m);
      } else if (x < 140) {
        const blendW = THREE.MathUtils.smoothstep(x, -180, -135);
        const m = 0.5 + 0.5 * noise2D(x * 0.018, z * 0.018);
        cTmp.copy(cEmeraldB).lerp(cKingdomGrass.clone().lerp(cKingdomSlate, 0.55 + m * 0.25), blendW);
      } else if (x < 246) {
        const blendB = THREE.MathUtils.smoothstep(x, 138, 162);
        cTmp.copy(cKingdomSlate).lerp(cAshen, blendB);
      } else {
        const blendD = THREE.MathUtils.smoothstep(x, 240, 272);
        cTmp.copy(cAshen).lerp(cDemon, blendD);
      }

      // Procedural dirt highway ribbon
      const roadDist = Math.abs(z - Math.sin(x * 0.008) * 18);
      if (x > -275 && x < 235 && roadDist < 12) {
        cTmp.lerp(cDirtPath, 1 - THREE.MathUtils.smoothstep(roadDist, 4, 12));
      }

      // Coastal shore cliff sand
      if (z > 185 && h < 4.5) {
        cTmp.lerp(cShore, THREE.MathUtils.smoothstep(z, 180, 235));
      }

      // Frostfang alpine rocky cliff strata + snow-line shading (NEVER flat white!)
      if (h > 42) {
        const rockAmt = THREE.MathUtils.smoothstep(h, 42, 78);
        cTmp.lerp(x > 250 ? cDemon : cAlpineRock, rockAmt);
      }
      if (h > 92 && x < 250) {
        const snowAmt = THREE.MathUtils.smoothstep(h, 92, 138);
        cTmp.lerp(cSnow, snowAmt);
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    // Instant 60 FPS raycasting & collision queries via three-mesh-bvh!
    geo.computeBoundsTree();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: this.mat.sacredGround.bumpMap,
      bumpScale: 0.22,
      roughnessMap: this.mat.sacredGround.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.14,
    });
    terrainMat.bumpMap.repeat.set(48, 48);
    terrainMat.roughnessMap.repeat.set(48, 48);

    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    mesh.name = 'GoldArena_1000x1000_Terrain';
    this.scene.add(mesh);
    this.terrainMesh = mesh;
  }

  _buildWaterNormalTexture(size = 256) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const nx = Math.sin(u * 3 + v * 2) * 0.35 + Math.cos(u * 7 - v * 5) * 0.2;
        const ny = Math.cos(v * 4 + u * 2) * 0.35 + Math.sin(v * 6 + u * 5) * 0.2;
        const i = (y * size + x) * 4;
        img.data[i] = Math.floor((nx * 0.5 + 0.5) * 255);
        img.data[i + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        img.data[i + 2] = 235;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  _buildGrandSea() {
    const seaGeo = new THREE.PlaneGeometry(1280, 420);
    if (IS_MOBILE_GPU) {
      // Zero extra reflection render pass on Android — animated caustic shader at 60 FPS!
      this.grandSea = new THREE.Mesh(seaGeo, this.mat.celestialPool);
      this.grandSea.rotation.x = -Math.PI / 2;
      this.grandSea.position.set(0, -4.5, 405);
      this.grandSea.name = 'GrandSea_Water_Mobile';
      this.scene.add(this.grandSea);
      return;
    }
    this.grandSea = new Water(seaGeo, {
      textureWidth: 256,
      textureHeight: 256,
      waterNormals: this._buildWaterNormalTexture(256),
      sunDirection: new THREE.Vector3(0.45, 0.55, 0.42).normalize(),
      sunColor: 0xffe4b8,
      waterColor: 0x0f294a,
      distortionScale: 3.2,
      fog: true,
    });
    this.grandSea.rotation.x = -Math.PI / 2;
    this.grandSea.position.set(0, -4.5, 405);
    this.grandSea.name = 'GrandSea_Water';
    const origSeaRender = this.grandSea.onBeforeRender;
    this.grandSea.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
      if (camera.position.z < 10) return;
      origSeaRender.call(this, renderer, scene, camera, geometry, material, group);
    };
    this.scene.add(this.grandSea);
  }

  _buildGrandSeaCoastalCliffs() {
    // Sculpted rocky coastal cliffs framing the southern Grand Sea shoreline (InstancedMesh, no shadow cost)
    const geo = new THREE.DodecahedronGeometry(14, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const j = 1 + 0.22 * Math.sin(vx * 0.35 + vz * 0.28);
      p.setXYZ(i, vx * j * 1.45, vy * j * 0.92, vz * j * 0.95);
    }
    geo.computeVertexNormals();

    const count = 34;
    const cliffs = new THREE.InstancedMesh(geo, this.mat.obsidianRock, count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const x = -475 + (i / (count - 1)) * 930;
      const z = 222 + Math.sin(i * 1.7) * 14;
      const y = getTerrainHeight(x, z) - 4.0 + Math.abs(Math.cos(i * 0.9)) * 7.5;
      d.position.set(x, y, z);
      d.rotation.set(i * 0.15, i * 1.1, 0.08);
      d.scale.set(0.85 + (i % 4) * 0.38, 0.7 + (i % 3) * 0.45, 0.8 + (i % 3) * 0.28);
      d.updateMatrix();
      cliffs.setMatrixAt(i, d.matrix);
    }
    cliffs.instanceMatrix.needsUpdate = true;
    cliffs.castShadow = false;
    cliffs.receiveShadow = false;
    cliffs.name = 'GrandSea_CoastalCliffs';
    this.scene.add(cliffs);
  }

  _buildFrostfangAlpineRing() {
    // Towering jagged snow-capped alpine peaks ringing the entire northern horizon!
    const peakGeo = new THREE.ConeGeometry(46, 175, 7, 3);
    const p = peakGeo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const cRock = new THREE.Color(0x3f4552);
    const cSnow = new THREE.Color(0xc8d6e6);
    const cTmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const t = (vy + 87.5) / 175;
      const ridge = 1 + 0.24 * Math.sin(Math.atan2(vz, vx) * 5.0 + t * 4.0);
      p.setXYZ(i, vx * ridge, vy, vz * ridge);
      cTmp.copy(cRock).lerp(cSnow, THREE.MathUtils.smoothstep(t, 0.44, 0.78));
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }
    peakGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    peakGeo.computeVertexNormals();
    const peakMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
      envMapIntensity: 0.16,
    });

    const count = 22;
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const x = -520 + (i / (count - 1)) * 1020;
      const z = -435 - (i % 3) * 32;
      const sy = 0.85 + Math.abs(Math.sin(i * 1.43)) * 0.85;
      d.position.set(x, 82 * sy, z);
      d.rotation.set(0, i * 0.95, (i % 2 === 0 ? 1 : -1) * 0.04);
      d.scale.set(1.0 + (i % 3) * 0.35, sy, 0.95 + (i % 2) * 0.3);
      d.updateMatrix();
      peaks.setMatrixAt(i, d.matrix);
    }
    peaks.instanceMatrix.needsUpdate = true;
    peaks.name = 'Frostfang_AlpinePeaks';
    this.scene.add(peaks);
  }

  updateWater(dt) {
    if (this.grandSea?.material?.uniforms?.time) {
      this.grandSea.material.uniforms.time.value += dt * 0.45;
    }
  }

  _buildMoltenChasmRiver() {
    const riverGeo = new THREE.PlaneGeometry(34, 340, 12, 36);
    const river = new THREE.Mesh(riverGeo, this.mat.magmaFlow);
    river.rotation.x = -Math.PI / 2;
    river.position.set(WORLD_LANDMARKS.chasmCenterX, -14.5, -55);
    river.name = 'DemonChasm_MagmaRiver';
    this.scene.add(river);
    this.lavaZones = [
      {
        id: 'molten_chasm_river',
        x: WORLD_LANDMARKS.chasmCenterX,
        y: -14.5,
        z: -55,
        halfW: 17,
        halfD: 170,
        rotY: 0,
        maxAboveY: 3.0,
      },
    ];
  }
}
