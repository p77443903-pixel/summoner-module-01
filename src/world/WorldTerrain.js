import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';

/**
 * SUMMONER — Module 01: Gold Arena Full Cardinal Heightmap Terrain (Figure 6)
 *
 * Exact Locked Cardinal Coordinates:
 *  - WEST   (X: -145..-52): Sacred Lands (lush forest hills, waterfall cliffs, temple plateau)
 *  - CENTER (X: -52..+22):  Golden Kingdom (raised gilded citadel plateau)
 *  - NORTH  (Z: -105..-58): Frostfang Mountains (snow-capped alpine peaks)
 *  - SOUTH  (Z: +46..+105): Grand Sea (animated sapphire ocean shader)
 *  - BORDER (X: +22..+68):  Ashen Frontier (battlefield trenches & canyon flank route)
 *  - EAST   (X: +72..+160): Demon Territory (separated by molten chasm, obsidian peaks)
 */

const noise2D = createNoise2D(() => 0.314159);

/**
 * Fast deterministic world ground height sampler used by props, NPCs, chests,
 * player, allies, and mercenaries so nothing ever floats or sinks!
 */
export function getTerrainHeight(x, z) {
  let h = 0.0;

  // Base organic rolling fantasy relief
  const roll =
    noise2D(x * 0.022, z * 0.022) * 2.1 +
    noise2D(x * 0.065, z * 0.065) * 0.72;
  h += roll * 0.55;

  // North: Frostfang Mountains alpine wall (Z < -48)
  if (z < -42) {
    const t = THREE.MathUtils.smoothstep(-z, 42, 92);
    const ridge = Math.abs(noise2D(x * 0.038, z * 0.038)) * 18 + Math.abs(noise2D(x * 0.09, z * 0.09)) * 7;
    h += t * (16 + ridge);
  }

  // South: Grand Sea coastal slope (Z > 36)
  if (z > 32) {
    const coastal = THREE.MathUtils.smoothstep(z, 34, 58);
    // Keep Southern hidden flank aqueduct ledge walkable around X: 20..76, Z: 28..35
    h = THREE.MathUtils.lerp(h, -4.6, coastal);
  }

  // West: Sacred Lands gentle terraced hills + carved Celestial Waterfall cliff
  if (x < -52) {
    const templeDist = Math.hypot(x - -92, z - -6);
    if (templeDist < 19) {
      const blend = THREE.MathUtils.smoothstep(templeDist, 12, 19);
      h = THREE.MathUtils.lerp(2.4, h, blend);
    }
    // Ruins flat courtyard
    const ruinsDist = Math.hypot(x - -72, z - 24);
    if (ruinsDist < 14) {
      const blend = THREE.MathUtils.smoothstep(ruinsDist, 9, 14);
      h = THREE.MathUtils.lerp(0.6, h, blend);
    }
    // Guardian Grounds flat courtyard
    const guardDist = Math.hypot(x - -68, z - -26);
    if (guardDist < 14) {
      const blend = THREE.MathUtils.smoothstep(guardDist, 9, 14);
      h = THREE.MathUtils.lerp(0.9, h, blend);
    }
    // Waterfall cliff backdrop around (-120, -40)
    const wfDist = Math.hypot((x - -120) * 0.8, z - -44);
    if (wfDist < 18) {
      const wfBlend = THREE.MathUtils.smoothstep(wfDist, 6, 18);
      h = THREE.MathUtils.lerp(13.5, h, wfBlend);
    }
    // Waterfall plunge pool basin (-118, -28)
    const poolDist = Math.hypot(x - -118, z - -28);
    if (poolDist < 11) {
      const pBlend = THREE.MathUtils.smoothstep(poolDist, 5, 11);
      h = THREE.MathUtils.lerp(-1.4, h, pBlend);
    }
  }

  // Center: Golden Kingdom raised royal citadel plateau
  if (x >= -50 && x <= 24 && z >= -36 && z <= 32) {
    const dx = Math.max(0, Math.abs(x - -14) - 24) / 10;
    const dz = Math.max(0, Math.abs(z - -2) - 20) / 12;
    const edge = Math.min(1, Math.hypot(dx, dz));
    const plateau = 1.65;
    h = THREE.MathUtils.lerp(plateau, h, THREE.MathUtils.smoothstep(edge, 0, 1));
  }

  // Border: Ashen Frontier slightly depressed scarred warzone trenches
  if (x > 24 && x < 67) {
    const flankMask = z > 24 && z < 36 ? 0.2 : 1.0;
    h -= Math.abs(noise2D(x * 0.11, z * 0.11)) * 1.15 * flankMask;
    // Keep Eastern Watchtower ridge high (-24)
    const wtDist = Math.hypot(x - 48, z - -24);
    if (wtDist < 11) {
      h = THREE.MathUtils.lerp(3.2, h, THREE.MathUtils.smoothstep(wtDist, 6, 11));
    }
  }

  // Physical Molten Lava Chasm separating Ashen Frontier from Demon Territory (X: 66..78)
  if (x > 64 && x < 80 && z < 26) {
    const center = 72;
    const d = Math.abs(x - center);
    if (d < 7.5) {
      const chasmBlend = THREE.MathUtils.smoothstep(d, 2.5, 7.5);
      h = THREE.MathUtils.lerp(-6.2, h, chasmBlend);
    }
  }

  // East: Demon Territory rugged volcanic shelf & fortress plateau
  if (x >= 78) {
    const fortDist = Math.hypot(x - 138, z);
    if (fortDist < 24) {
      h = THREE.MathUtils.lerp(3.6, h, THREE.MathUtils.smoothstep(fortDist, 14, 24));
    } else {
      h += Math.abs(noise2D(x * 0.045, z * 0.045)) * 2.8;
    }
    // Far eastern volcanic horizon wall
    if (x > 142) {
      h += THREE.MathUtils.smoothstep(x, 142, 162) * 20;
    }
  }

  // Outer west cliff wall
  if (x < -140) {
    h += THREE.MathUtils.smoothstep(-x, 140, 160) * 18;
  }

  return h;
}

/**
 * Classifies world position into exact biome region matching Figure 6
 */
export function getRegionAt(x, z) {
  if (z < -50) return { id: 'sacred_lands', label: 'Frostfang Mountains' };
  if (z > 42) return { id: 'golden_kingdom', label: 'Grand Sea' };
  if (x < -48) {
    if (Math.hypot(x - -92, z - -6) < 22) return { id: 'sacred_lands', label: 'Sacred Lands · GOD Temple' };
    if (Math.hypot(x - -118, z - -30) < 18) return { id: 'sacred_lands', label: 'Sacred Lands · Celestial Waterfalls' };
    if (Math.hypot(x - -72, z - 24) < 18) return { id: 'sacred_lands', label: 'Sacred Lands · Ancient Ruins' };
    if (Math.hypot(x - -68, z - -26) < 18) return { id: 'sacred_lands', label: 'Sacred Lands · Guardian Grounds' };
    return { id: 'sacred_lands', label: 'Sacred Lands · Luminous Forest' };
  }
  if (x < 24) return { id: 'golden_kingdom', label: 'Golden Kingdom · Royal Citadel' };
  if (x < 72) {
    if (z > 24) return { id: 'ashen_frontier', label: 'Ashen Frontier · Hidden Flank' };
    if (Math.hypot(x - 48, z - -24) < 14) return { id: 'ashen_frontier', label: 'Ashen Frontier · Eastern Watchtower' };
    if (Math.hypot(x - 62, z - 2) < 14) return { id: 'ashen_frontier', label: 'Ashen Frontier · Demon Outpost' };
    return { id: 'ashen_frontier', label: 'Ashen Frontier · War Border' };
  }
  if (x < 98) return { id: 'demon_territory', label: 'Demon Territory · Corrupted Wilds' };
  if (x < 126) return { id: 'demon_territory', label: 'Demon Territory · Infernal Wastes' };
  if (x >= 226) return { id: 'demon_territory', label: 'Demon Fortress · Throne Hall' };
  if (x >= 198) return { id: 'demon_territory', label: z < 0 ? 'Demon Fortress · Ritual Chamber' : 'Demon Fortress · Royal Treasure Vault' };
  if (x >= 164) return { id: 'demon_territory', label: z < -4 ? 'Demon Fortress · Soul Prison' : 'Demon Fortress · Bloodstone Courtyard' };
  if (x >= 138) return { id: 'demon_territory', label: "Demon Fortress · Demon King's Gate" };
  return { id: 'demon_territory', label: 'Demon Fortress · Gate Approach' };
}

export class WorldTerrain {
  constructor(scene, materialLib) {
    this.scene = scene;
    this.mat = materialLib.materials;
    this.colliders = [];

    this._buildContinentMesh();
    this._buildGrandSea();
    this._buildMoltenChasmRiver();
    this._buildFrostfangPeaks();
  }

  _buildContinentMesh() {
    // 320m x 210m high-fantasy continent with smooth blended vertex biome colors
    const geo = new THREE.PlaneGeometry(320, 210, 128, 84);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cTmp = new THREE.Color();

    const cSacred = new THREE.Color(0x3a6149);
    const cSacredMoss = new THREE.Color(0x28565d);
    const cGolden = new THREE.Color(0x9a8f6f);
    const cAshen = new THREE.Color(0x4b4340);
    const cDemon = new THREE.Color(0x231618);
    const cSnow = new THREE.Color(0xe6eef6);
    const cSand = new THREE.Color(0xb8a378);
    const cRock = new THREE.Color(0x52525b);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getTerrainHeight(x, z);
      pos.setY(i, h);

      // Biome vertex color blend
      if (x < -46) {
        const m = 0.5 + 0.5 * noise2D(x * 0.08, z * 0.08);
        cTmp.copy(cSacred).lerp(cSacredMoss, m * 0.65);
      } else if (x < 24) {
        const blendW = THREE.MathUtils.smoothstep(x, -46, -34);
        cTmp.copy(cSacred).lerp(cGolden, blendW);
      } else if (x < 70) {
        const blendB = THREE.MathUtils.smoothstep(x, 22, 34);
        cTmp.copy(cGolden).lerp(cAshen, blendB);
      } else {
        const blendD = THREE.MathUtils.smoothstep(x, 68, 84);
        cTmp.copy(cAshen).lerp(cDemon, blendD);
      }

      // Coastal sand & snow-capped Frostfang alpine blend
      if (z > 30 && h < 0.8) {
        cTmp.lerp(cSand, THREE.MathUtils.smoothstep(z, 28, 40));
      }
      if (h > 9.5) {
        const snowAmt = THREE.MathUtils.smoothstep(h, 9.5, 16.5);
        cTmp.lerp(x > 72 ? cRock : cSnow, snowAmt);
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Reuse procedural stone/moss bump & roughness maps for crisp micro-detail
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: this.mat.sacredGround.bumpMap,
      bumpScale: 0.14,
      roughnessMap: this.mat.sacredGround.roughnessMap,
      roughness: 0.9,
      metalness: 0.06,
    });
    terrainMat.bumpMap.repeat.set(22, 16);
    terrainMat.roughnessMap.repeat.set(22, 16);

    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    terrain.name = 'GoldArena_Terrain';
    this.scene.add(terrain);
    this.terrainMesh = terrain;
  }

  _buildGrandSea() {
    // Expansive animated sapphire ocean bordering the South (Figure 6)
    const seaGeo = new THREE.PlaneGeometry(360, 120, 32, 12);
    const sea = new THREE.Mesh(seaGeo, this.mat.celestialPool);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -1.85, 88);
    sea.name = 'GrandSea_Ocean';
    this.scene.add(sea);
  }

  _buildMoltenChasmRiver() {
    // Glowing magma fissure floor separating Ashen Frontier from Demon Territory (X ≈ 72)
    const riverGeo = new THREE.PlaneGeometry(16, 76, 8, 24);
    const river = new THREE.Mesh(riverGeo, this.mat.magmaFlow);
    river.rotation.x = -Math.PI / 2;
    river.position.set(72, -3.4, -10);
    river.name = 'DemonChasm_MagmaRiver';
    this.scene.add(river);
  }

  _buildFrostfangPeaks() {
    // Dramatic sculpted snow-capped alpine spires along northern rim
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xeaf2fa,
      bumpMap: this.mat.templeStone.bumpMap,
      bumpScale: 0.12,
      roughness: 0.72,
      metalness: 0.08,
    });
    const peakGroup = new THREE.Group();
    peakGroup.name = 'Frostfang_Mountains';
    for (let i = -7; i <= 7; i++) {
      const px = i * 20 + noise2D(i * 1.4, 3) * 6;
      const pz = -74 - Math.abs(noise2D(i, 7)) * 18;
      const rad = 14 + Math.abs(noise2D(i, 11)) * 10;
      const ht = 28 + Math.abs(noise2D(i, 19)) * 22;
      const pGeo = new THREE.ConeGeometry(rad, ht, 7, 4);
      const pp = pGeo.attributes.position;
      for (let v = 0; v < pp.count; v++) {
        const vx = pp.getX(v);
        const vz = pp.getZ(v);
        const d = 1 + 0.18 * noise2D(vx * 0.15 + i, vz * 0.15);
        pp.setX(v, vx * d);
        pp.setZ(v, vz * d);
      }
      pGeo.computeVertexNormals();
      const peak = new THREE.Mesh(pGeo, i > 4 ? this.mat.obsidianMagma : snowMat);
      peak.position.set(px, ht * 0.42 + 2, pz);
      peakGroup.add(peak);
    }
    this.scene.add(peakGroup);
  }
}
