import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { BALANCE_CONFIG } from './config/balanceConfig.js';
import { PBRMaterialLibrary } from './graphics/PBRMaterialLibrary.js';
import { createCharacterMaterials } from './graphics/CharacterMaterials.js';
import { EnginePipeline } from './graphics/EnginePipeline.js';
import { QuarksVFXSystem } from './graphics/QuarksVFXSystem.js';
import { batchStaticScenery } from './graphics/StaticBatcher.js';
import { PooledParticleDirector } from './engine/PooledParticleDirector.ts';
import { CharacterPostureController } from './engine/CapeClothAndPosture.js';
import { SwordTrailRibbon, CombatJuiceManager } from './engine/CombatJuiceVFX.js';
import { loadHeroOrFallback } from './engine/GLBCharacterAdapter.js';
import { createInteractiveGrassField, BiomeAmbientParticles, FootstepDustPool } from './engine/WorldFoliageAndAtmosphere.js';
import { FinalCovenantFinisher, BiomeVisibilityCuller } from './engine/BossCinemaAndTelegraphs.js';
import { RaycastCamera } from './core/RaycastCamera.js';
import { CollisionWorld } from './core/CollisionWorld.js';
import { CharacterPhysics } from './core/CharacterPhysics.js';
import { SelectionSystem } from './core/SelectionSystem.js';
import { HudController } from './ui/HudController.js';
import { WorldHudPanels } from './ui/WorldHudPanels.js';
import { BossAndEndgameUI } from './ui/BossAndEndgameUI.js';
import { GodCharacterRig } from './characters/GodCharacterRig.js';
import { GodAnimationController } from './characters/GodAnimationController.js';
import { CombatVFX } from './characters/CombatVFX.js';
import { DivineCovenantSystem } from './covenant/DivineCovenantSystem.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { WorldState } from './world/WorldState.js';
import { WorldTerrain, getTerrainHeight, getBridgeFloorY, getRegionAt, WORLD_LANDMARKS } from './world/WorldTerrain.js';
import { SacredLandsBuilder } from './world/SacredLandsBuilder.js';
import { GoldenKingdomBuilder } from './world/GoldenKingdomBuilder.js';
import { AshenAndDemonBuilder } from './world/AshenAndDemonBuilder.js';
import { DemonFortressInterior } from './world/DemonFortressInterior.js';
import { MercenarySquad } from './world/MercenarySquad.js';
import { CombatManager } from './enemies/CombatManager.js';

/**
 * SUMMONER — Module 01: GOD Character + Gold Arena (Realism Libraries Integrated)
 * Active open-source integrations:
 *  - pmndrs/postprocessing     -> EnginePipeline.js (EffectComposer, BloomEffect, SMAAEffect, ACES_FILMIC, Vignette)
 *  - gkjohnson/three-mesh-bvh  -> CollisionWorld.js + WorldTerrain.js + RaycastCamera.js (Single Merged BVH + shapecast)
 *  - Alchemist0823/three.quarks-> QuarksVFXSystem.js + CombatVFX.js (BatchedRenderer GPU particles)
 *  - yomotsu/camera-controls   -> RaycastCamera.js (damped 3rd-person RPG camera + colliderMeshes)
 *  - yomotsu/meshwalk          -> CharacterPhysics.js (sub-stepped capsule-vs-BVH sliding, slope limit, dodge-roll)
 *  - three-custom-shader-material -> PBRMaterialLibrary.js (pulsing armor runes, lava veins, foliage wind sway, royal banners)
 *  - Three.js official addons  -> Sky, Water, RGBELoader, PMREMGenerator, GLTFLoader, DRACOLoader
 */

const canvas = document.getElementById('game-canvas');
const materialLib = new PBRMaterialLibrary();
const charMat = createCharacterMaterials();
const engine = new EnginePipeline(canvas, materialLib);
const selection = new SelectionSystem();
const worldState = new WorldState();
const sfx = new SoundEngine();

// GPU-batched particle VFX powered by three.quarks BatchedRenderer
const quarksVfx = new QuarksVFXSystem(engine.scene);
const vfx = new CombatVFX(engine.scene, materialLib, quarksVfx);

// Zero-GC 2-draw-call pooled particle director synced to AdaptivePerformanceGovernor
const pooledParticles = new PooledParticleDirector(engine.scene);
pooledParticles.setProjection(engine.camera.fov, engine.renderer.domElement.height);
if (engine.governor) {
  pooledParticles.setBudget(engine.governor.profile.particleBudget);
  engine.governor.onTierChanged((_t, profile) => pooledParticles.setBudget(profile.particleBudget));
  engine.governor.onResize(() => pooledParticles.setProjection(engine.camera.fov, engine.renderer.domElement.height));
}
let ambientParticleAccum = 0;

// Phase 2: Athletic posture/recoil, 3D sapphire-gold sword ribbon & pooled combat juice
const postureCtrl = new CharacterPostureController();
const swordTrail = new SwordTrailRibbon(engine.scene, { segments: 7 });
const combatJuice = new CombatJuiceManager(engine.scene, { maxSparks: engine.isMobile ? 96 : 160 });
const _hiltWorld = new THREE.Vector3();
const _tipWorld = new THREE.Vector3();
const _muzzleTmp = new THREE.Vector3();
const _tracerTarget = new THREE.Vector3();
let _prevSwordActive = false;
let _wasAirborne = false;
let _prevYaw = 0;
let _turnBank = 0;

// 1. Build 1000x1000 BVH-Accelerated Gold Arena World + Three.js Water Grand Sea
const worldTerrain = new WorldTerrain(engine.scene, materialLib);
const sacredLands = new SacredLandsBuilder(engine.scene, materialLib, charMat, quarksVfx);
const goldenKingdom = new GoldenKingdomBuilder(engine.scene, materialLib, charMat, quarksVfx);
const ashenDemon = new AshenAndDemonBuilder(engine.scene, materialLib, charMat);
const fortress = new DemonFortressInterior(engine.scene, materialLib, quarksVfx);
const mercSquad = new MercenarySquad(engine.scene, materialLib, charMat);

// Ensure all nested group matrices are final before merging into the single BVH collider!
engine.scene.updateMatrixWorld(true);

const staticWorldColliders = [
  ...sacredLands.colliders,
  ...goldenKingdom.colliders,
  ...ashenDemon.colliders,
  ...fortress.colliders,
];
const collisionWorld = new CollisionWorld(staticWorldColliders, fortress.dynamicColliders);
fortress.onDynamicColliderRemoved = (mesh) => collisionWorld.removeDynamicCollider(mesh);
const sceneryBatches = batchStaticScenery(engine.scene, [sacredLands, goldenKingdom, ashenDemon, fortress]);

const getGroundY = (x, z) => {
  const fY = fortress.getElevatedFloorY ? fortress.getElevatedFloorY(x, z) : -Infinity;
  if (fY > -Infinity) return fY;
  const bridgeY = getBridgeFloorY(x, z);
  // Flat bridge deck always overrides underlying chasm/shelf heightmap
  if (bridgeY > -Infinity && x >= 224.5 && x <= 271.5) return bridgeY;
  const base = worldTerrain.getVisualTerrainHeight ? worldTerrain.getVisualTerrainHeight(x, z) : getTerrainHeight(x, z);
  const keepY = goldenKingdom.getElevatedFloorY ? goldenKingdom.getElevatedFloorY(x, z, base) : base;
  const templeY = sacredLands.getElevatedFloorY ? sacredLands.getElevatedFloorY(x, z, base) : base;
  return Math.max(base, bridgeY, keepY, templeY);
};

const allInteractables = [
  ...sacredLands.interactables,
  ...goldenKingdom.interactables,
  ...ashenDemon.interactables,
  ...fortress.interactables,
];

// 2. Spawn GOD Character + sub-stepped Capsule-vs-BVH CharacterPhysics controller
const spawn = WORLD_LANDMARKS.playerSpawn;
const playerPos = new THREE.Vector3(spawn.x, getGroundY(spawn.x, spawn.z), spawn.z);
const physics = new CharacterPhysics(playerPos, getGroundY, collisionWorld);
let playerYaw = Math.PI * 0.42;

const godRig = new GodCharacterRig(materialLib, charMat);
godRig.root.position.copy(playerPos);
godRig.root.rotation.y = playerYaw;
engine.scene.add(godRig.root);

// Phase 3: Load Blender-sculpted, rigged, PBR-textured ./assets/models/god.glb (with safe fallback)
let hero = null;
let hurtExprTimer = 0;
loadHeroOrFallback('./assets/models/god.glb').then((loadedHero) => {
  hero = loadedHero;
  godRig.applyHeroModel(loadedHero);
});
godRig.loadBlenderWeapons('./assets/models/god_weapons.glb');

// Phase 3/4: Interactive Sacred Lands grass, ambient biome particles, footstep dust, finisher & biome culler
const REGION_TO_BIOME = {
  sacred_lands: 'sacred',
  golden_kingdom: 'golden',
  ashen_frontier: 'ashen',
  demon_territory: 'demon',
};
const interactiveGrass = createInteractiveGrassField(engine.scene, {
  count: engine.isMobile ? 420 : 600,
  center: new THREE.Vector3(-218, 0, -20),
  radius: 34,
  getGroundHeight: getTerrainHeight,
});
const biomeAmbient = new BiomeAmbientParticles(engine.scene, engine.isMobile ? 90 : 140);
const footstepDust = new FootstepDustPool(engine.scene, 24);
const covenantFinisher = new FinalCovenantFinisher(engine.scene);
const biomeCuller = new BiomeVisibilityCuller();
if (sacredLands.group) biomeCuller.register('sacred', sacredLands.group);
if (interactiveGrass.mesh) biomeCuller.register('sacred', interactiveGrass.mesh);
if (goldenKingdom.group) biomeCuller.register('golden', goldenKingdom.group);
if (ashenDemon.group) biomeCuller.register('ashen', ashenDemon.group);
if (fortress.group) biomeCuller.register('demon', fortress.group);
biomeCuller.setActiveBiome('sacred');
biomeAmbient.setBiome('sacred');
let footstepDustAccum = 0;

// Load Blender 4.0 GLB pedestal via GLTFLoader + DRACOLoader
let lobbyPedestal = null;
const dracoLoader = new DRACOLoader();
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
gltfLoader.load(
  './assets/models/royal_lobby_pedestal.glb',
  (gltf) => {
    lobbyPedestal = gltf.scene;
    lobbyPedestal.position.set(spawn.x, getGroundY(spawn.x, spawn.z) - 0.1, spawn.z);
    lobbyPedestal.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = true;
      }
    });
    engine.scene.add(lobbyPedestal);
  },
  undefined,
  () => { /* Non-fatal if pedestal unavailable */ }
);

const animCtrl = new GodAnimationController(godRig, vfx, sfx);
const covenant = new DivineCovenantSystem(engine.scene, godRig, materialLib, charMat);

// 3. Boss & Endgame UI + Combat Manager (16 Enemies + 4 Bosses)
let gameEnded = false;
let inLobby = true;
let hitStopTimer = 0;
let camShakeTimer = 0;

const bossUi = new BossAndEndgameUI({
  onFinalCovenant: () => {
    if (gameEnded) return;
    covenant.reinforceLink();
    quarksVfx.spawnCovenantSparks(playerPos);
    engine.triggerDivineCovenantGlow(1.35);
    animCtrl.triggerDivinePower(playerYaw);
    const lord = combatManager.bosses.find((b) => b.id === 'finalDemonLord' && b.alive);
    covenantFinisher.trigger(lord ? lord.pos : playerPos, raycastCamera);
    combatManager.triggerFinalDivineCovenant(playerPos, engine.camera);
  },
});

const combatManager = new CombatManager(
  engine.scene, materialLib, charMat, fortress, vfx, sfx, bossUi,
  {
    onToast: (msg) => hud.showToast(msg),
    onBossPhaseShift: () => engine.triggerBossPhaseShift(1.0),
    onHitJuice: (heavy, durationSec = 0.045) => {
      if (heavy) {
        combatJuice.triggerHitstop(durationSec);
        camShakeTimer = 0.18;
      }
    },
    onImpactSparks: (pos, count = 14) => {
      combatJuice.spawnHitSparks(pos, count);
    },
    onBossSlam: (center, radius = 7.4) => {
      combatJuice.spawnBossGroundCrack(center, Math.max(0.9, radius / 6.0));
    },
    onEnemyKilled: (enemy) => {
      worldState.gold += enemy.gold;
      quarksVfx.spawnSwordSparks(enemy.pos, true);
      hud.syncWorldStatus(worldState);
      hud.showToast(`DEFEATED ${enemy.typeId.replace('_', ' ').toUpperCase()} · +${enemy.gold}g`);
    },
    onBossDefeated: (boss, count) => {
      worldState.gold += boss.gold;
      quarksVfx.spawnCovenantSparks(boss.pos);
      engine.triggerBossPhaseShift(0.95);
      engine.triggerDivineCovenantGlow(0.8);
      hud.syncWorldStatus(worldState);
      hud.showToast(`${boss.name.toUpperCase()} SLAIN · BARRIER WEAKENED (${count}/3)`);
    },
    onVictory: (bossesDefeated) => {
      gameEnded = true;
      worldState.gold += BALANCE_CONFIG.bosses.finalDemonLord.victoryGoldBonus;
      hud.syncWorldStatus(worldState);
      covenant.reinforceLink();
      quarksVfx.spawnCovenantSparks(playerPos);
      engine.triggerDivineCovenantGlow(1.35);
      animCtrl.triggerVictorySalute();
      setTimeout(() => bossUi.showVictoryScreen(worldState, bossesDefeated), 900);
    },
    onPlayerHit: (dmg) => {
      if (gameEnded) return;
      camShakeTimer = Math.max(camShakeTimer, 0.12);
      if (worldState.currentRegion === 'demon_territory') {
        engine.triggerLavaBurnTint(0.8);
      }
      if (hud.applyCombatDamage(dmg)) {
        gameEnded = true;
        for (const m of worldState.getLivingMercs()) {
          if (Math.random() < BALANCE_CONFIG.economy.permanentDeathRiskFactor) m.status = 'FALLEN_LOST';
        }
        bossUi.showDefeatScreen(worldState);
      }
    },
  }
);

// Attach single merged BVH CollisionWorld directly to third-person camera!
const raycastCamera = new RaycastCamera(engine.camera, canvas, collisionWorld.getRayTargets());
raycastCamera.setCollisionWorld(collisionWorld);
raycastCamera.setGroundHeightSampler(getGroundY);
raycastCamera.setTarget(playerPos);
function applyLobbyCameraFraming() {
  const isCompactLandscape = window.innerHeight <= 520 || window.innerWidth <= 960;
  const gY = getGroundY(spawn.x, spawn.z);
  const lookShiftZ = isCompactLandscape ? 1.8 : 1.15;
  const camDistX = isCompactLandscape ? 7.2 : 6.0;
  const camDistZ = isCompactLandscape ? 5.8 : 4.6;
  raycastCamera.transitionToLookAt(
    new THREE.Vector3(spawn.x + camDistX, gY + (isCompactLandscape ? 2.8 : 2.55), spawn.z + camDistZ),
    new THREE.Vector3(spawn.x + 1.15, gY + 1.85, spawn.z - (lookShiftZ - 1.15)),
    false
  );
}
applyLobbyCameraFraming();
window.addEventListener('resize', () => {
  if (inLobby) applyLobbyCameraFraming();
});

// Unified authoritative lava hazard zones (single source of truth for player burn + AI avoidance!)
const allLavaZones = [
  ...(worldTerrain.lavaZones || []),
  ...(ashenDemon.lavaZones || []),
  ...(fortress.lavaZones || []),
];
combatManager.setGroundSampler(getGroundY);
combatManager.setLavaZones(allLavaZones);
function isPointInLava(x, y, z) {
  for (let i = 0; i < allLavaZones.length; i++) {
    const lz = allLavaZones[i];
    if (y > lz.y + (lz.maxAboveY ?? 2.0) || y < lz.y - 3.5) continue;
    const dx = x - lz.x;
    const dz = z - lz.z;
    const cos = Math.cos(-(lz.rotY || 0));
    const sin = Math.sin(-(lz.rotY || 0));
    const lx = dx * cos - dz * sin;
    const lzLocal = dx * sin + dz * cos;
    if (Math.abs(lx) <= lz.halfW + 0.35 && Math.abs(lzLocal) <= lz.halfD + 0.35) {
      return lz;
    }
  }
  return null;
}

// Capsule-padded lava contact detection so narrow fissure edges never miss
const PLAYER_LAVA_RADIUS = 0.45;
const _lavaOffsets = [[0, 0], [PLAYER_LAVA_RADIUS, 0], [-PLAYER_LAVA_RADIUS, 0], [0, PLAYER_LAVA_RADIUS], [0, -PLAYER_LAVA_RADIUS]];
function isCapsuleInLava(x, y, z) {
  for (let i = 0; i < _lavaOffsets.length; i++) {
    const hit = isPointInLava(x + _lavaOffsets[i][0], y, z + _lavaOffsets[i][1]);
    if (hit) return hit;
  }
  return null;
}

// Void kill-plane & last-safe checkpoint tracking
const KILL_PLANE_Y = -10;
const lastSafeCheckpoint = playerPos.clone();

// Lightweight persistent torso burning aura displayed whenever player is burning
const burnAura = new THREE.Mesh(
  new THREE.CylinderGeometry(0.55, 0.72, 1.85, 12, 1, true).translate(0, 0.92, 0),
  new THREE.MeshBasicMaterial({
    color: 0xff5a1f,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
);
burnAura.visible = false;
godRig.root.add(burnAura);

// 4. Streamlined Auto-Playing 10s Cinematic 6-Step GOD Temple Ritual (+ Skip)
let ritualCinematicActive = false;
let ritualElapsed = 0;
let lastRitualStepIdx = 0;
const ritualStepTimes = [0, 1.8, 3.6, 5.4, 7.4, 9.6];

function startTempleRitualCinematic() {
  if (worldState.templeRitualComplete || ritualCinematicActive) return;
  ritualCinematicActive = true;
  ritualElapsed = 0;
  lastRitualStepIdx = worldState.templeRitualStep;
  worldHud.setRitualSkipVisible(true);
  advanceRitualStepUI();
}

function skipTempleRitualCinematic() {
  ritualCinematicActive = false;
  worldHud.setRitualSkipVisible(false);
  while (!worldState.templeRitualComplete) worldState.advanceTempleRitual();
  covenant.reinforceLink();
  quarksVfx.spawnCovenantSparks(playerPos);
  engine.triggerDivineCovenantGlow(1.0);
  hud.syncWorldStatus(worldState);
  hud.showToast('DIVINE ALTAR AWAKENED · MARCH TO GOLDEN KINGDOM');
  raycastCamera.setAngles(-Math.PI * 0.5, BALANCE_CONFIG.camera.defaultPitch, BALANCE_CONFIG.camera.defaultDistance, true);
}

function advanceRitualStepUI() {
  const stepDef = worldState.advanceTempleRitual();
  if (!stepDef) return;
  hud.showToast(`RITUAL ${stepDef.step}/6 · ${stepDef.label.toUpperCase()}`);
  if (stepDef.step === 2) sfx.playStoneGateOpen();
  else if (stepDef.step === 3 || stepDef.step === 4) {
    sfx.playDivineShockwave();
    quarksVfx.spawnCovenantSparks(playerPos);
    engine.triggerDivineCovenantGlow(stepDef.step === 4 ? 1.25 : 0.9);
    animCtrl.triggerDivinePower(playerYaw);
  } else if (stepDef.step === 5) {
    sfx.playCovenantPulse('xp');
    covenant.reinforceLink();
    engine.triggerDivineCovenantGlow(0.85);
  } else {
    sfx.playCovenantPulse('hp');
  }
  hud.syncWorldStatus(worldState);
}

const worldHud = new WorldHudPanels(worldState, {
  onToast: (msg) => hud.showToast(msg),
  onStateChange: (msg) => {
    hud.showToast(msg);
    hud.syncWorldStatus(worldState);
    worldHud.updateMercPillVisibility();
  },
  onQueenHeal: () => {
    hud.healFullSquad();
    covenant.shareHP();
    quarksVfx.spawnCovenantSparks(playerPos);
    goldenKingdom.playHealFx(playerPos);
    engine.triggerDivineCovenantGlow(0.85);
    animCtrl.triggerSupport();
    sfx.playCovenantPulse('hp');
  },
  onInteract: (item) => handleInteract(item),
  onSkipRitual: () => skipTempleRitualCinematic(),
});

let altarPulse = 0;
let hazardCooldown = 0;
let lavaBurnTimer = 0;
let lavaTickAccum = 0;
let wasInLava = false;
const _lavaHopDir = new THREE.Vector3();
let vaultClaimed = false;

function checkWardStoneHits(origin, range = 9.0) {
  for (const ws of ashenDemon.wardStones) {
    if (!ws.alive) continue;
    if (origin.distanceTo(ws.pos) <= range) {
      ws.hp -= 50;
      vfx.spawnShockwaveRing(ws.pos, 0xdc2626, 4.2);
      if (ws.hp <= 0) {
        const res = worldState.breakWardStone(ws.idx);
        hud.syncWorldStatus(worldState);
        if (res === 'bridge_open') {
          sfx.playDivineShockwave();
          hud.showToast('OBSIDIAN BRIDGE UNSEALED · DEMON TERRITORY OPEN');
        } else {
          sfx.playSwordSwing(4);
          hud.showToast('CRIMSON WARD-STONE SHATTERED');
        }
      }
    }
  }
}

const triggerPrimaryAttack = () => {
  if (gameEnded || inLobby) return;
  const res = animCtrl.triggerAttack(playerYaw);
  const forgeBonus = 1 + (worldState.forgeLevel - 1) * 0.22;
  if (res?.type === 'sword') {
    altarPulse = res.comboStep === 4 ? 1.35 : 0.7;
    if (res.comboStep === 4) {
      engine.triggerDivineCovenantGlow(1.25);
      combatJuice.triggerHitstop(0.045);
    }
    pooledParticles.burst('runeSpark', playerPos.x, playerPos.y + 1.25, playerPos.z, res.comboStep === 4 ? 18 : 10);
    const dmg = BALANCE_CONFIG.godCharacter.swordComboDamage[res.comboStep - 1] * forgeBonus;
    checkWardStoneHits(playerPos, 7.5);
    forwardVec.set(Math.sin(playerYaw), 0, Math.cos(playerYaw));
    combatManager.playerAttackHit(playerPos, 4.8, dmg, 'sword', engine.camera, animCtrl.parryWindowTimer > 0, forwardVec);
  } else if (res?.type === 'pistol') {
    altarPulse = 0.45;
    postureCtrl.triggerPistolRecoil(res.hand || 'right');
    const pistolObj = res.hand === 'left' ? godRig.weapons.pistolL : godRig.weapons.pistolR;
    if (pistolObj?.userData?.muzzle) {
      pistolObj.userData.muzzle.getWorldPosition(_muzzleTmp);
      _tracerTarget.set(
        _muzzleTmp.x + Math.sin(playerYaw) * 26,
        _muzzleTmp.y + 0.15,
        _muzzleTmp.z + Math.cos(playerYaw) * 26
      );
      combatJuice.spawnPistolTracer(_muzzleTmp, _tracerTarget);
    }
    pooledParticles.burst('muzzle', playerPos.x, playerPos.y + 1.35, playerPos.z, 6);
    const dmg = BALANCE_CONFIG.godCharacter.pistolBoltDamage * forgeBonus;
    checkWardStoneHits(playerPos, 36);
    forwardVec.set(Math.sin(playerYaw), 0, Math.cos(playerYaw));
    combatManager.playerAttackHit(playerPos, 32, dmg, 'pistols', engine.camera, false, forwardVec);
  } else if (res?.type === 'reload') {
    hud.showToast('CRYSTAL CHAMBER RELOAD');
  }
};

function handleInteract(item) {
  if (!item) return;
  if (item.type === 'ritual') startTempleRitualCinematic();
  else if (item.type === 'npc') {
    goldenKingdom.npcTalk(item.npcId);
    worldHud.openNpcModal(item.npcId);
  }
  else if (item.type === 'forge') worldHud.openForgeModal();
  else if (item.type === 'guild') worldHud.openGuildAndCouncilModal();
  else if (item.type === 'watchtower') {
    if (worldState.claimWatchtower()) {
      sfx.playDivineShockwave();
      hud.showToast('EASTERN WATCHTOWER RECLAIMED · MAP EXPANDED');
      hud.syncWorldStatus(worldState);
    }
  } else if (item.type === 'secret_wall') {
    if (fortress.openSecretWall(item.ref)) {
      sfx.playStoneGateOpen();
      hud.showToast('HIDDEN PASSAGE UNSEALED!');
    }
  } else if (item.type === 'vault_loot') {
    if (!vaultClaimed) {
      vaultClaimed = true;
      worldState.gold += 450;
      worldState.forgeLevel += 1;
      sfx.playVictoryFanfare();
      hud.syncWorldStatus(worldState);
      hud.showToast('ROYAL TREASURE VAULT · +450g & WEAPON TIER UP!');
    }
  } else if (item.type === 'chest') {
    const res = worldState.openChest(item.ref.id, item.ref.goldReward, item.ref.label);
    if (res) {
      sfx.playCovenantPulse('xp');
      hud.showToast(`${res.label.toUpperCase()} · +${res.goldReward} GOLD`);
      hud.syncWorldStatus(worldState);
    }
  }
}

const hud = new HudController({
  onEnterArena: () => {
    inLobby = false;
    if (lobbyPedestal) lobbyPedestal.visible = false;
    playerYaw = -Math.PI * 0.5;
    raycastCamera.setTarget(playerPos);
    // Snap (no transition): sweeping from the lobby angle passed through the temple doors
    raycastCamera.setAngles(-Math.PI * 0.5, BALANCE_CONFIG.camera.defaultPitch, BALANCE_CONFIG.camera.defaultDistance, false);
    hud.syncWorldStatus(worldState);
    console.info(`[SUMMONER] Realism Engine live: ${selection.selectedCharacterId} -> ${selection.selectedArenaId}`);
  },
  onAttack: () => triggerPrimaryAttack(),
  onSwapWeapon: (mode) => {
    godRig.setWeaponMode(mode);
    sfx.playWeaponSwap();
  },
  onDefence: () => { animCtrl.triggerDefence(); altarPulse = 1.0; },
  onSupport: () => {
    animCtrl.triggerSupport();
    covenant.shareHP();
    quarksVfx.spawnCovenantSparks(playerPos);
    engine.triggerDivineCovenantGlow(0.75);
    altarPulse = 1.25;
  },
  onCovenantShare: (type) => {
    if (type === 'hp') { animCtrl.triggerSupport(); covenant.shareHP(); quarksVfx.spawnCovenantSparks(playerPos); engine.triggerDivineCovenantGlow(0.7); }
    else if (type === 'xp') { animCtrl.triggerSupport(); covenant.shareXP(); quarksVfx.spawnCovenantSparks(playerPos); engine.triggerDivineCovenantGlow(0.7); }
    else if (type === 'link') { covenant.reinforceLink(); quarksVfx.spawnCovenantSparks(playerPos); engine.triggerDivineCovenantGlow(0.95); sfx.playCovenantPulse('xp'); }
    else if (type === 'loot') {
      covenant.requestAllyReturn();
      sfx.playCovenantPulse('hp');
      setTimeout(() => {
        worldState.gold += BALANCE_CONFIG.covenant.allyReturnGoldBonus;
        hud.grantAllyReturn();
        hud.syncWorldStatus(worldState);
      }, 520);
    }
  },
});

const keys = new Set();
const _viewDir = new THREE.Vector3();
const FOOT_DUST = { sacred_lands: 0x9fd8c0, golden_kingdom: 0xd9d2c4, ashen_frontier: 0x8a7d70, demon_territory: 0x6a4a45 };

function doJump() {
  if (gameEnded || inLobby || ritualCinematicActive) return;
  physics.triggerJump();
}
function doDodge() {
  if (gameEnded || inLobby || ritualCinematicActive) return;
  const dir = new THREE.Vector3(Math.sin(playerYaw), 0, Math.cos(playerYaw));
  if (physics.triggerDodgeRoll(dir)) {
    quarksVfx.spawnSwordSparks(playerPos, false);
    hud.showToast('DODGE ROLL');
  }
}
function triggerDivinePower() {
  if (gameEnded || inLobby) return;
  animCtrl.triggerDivinePower(playerYaw);
  checkWardStoneHits(playerPos, 14);
  combatManager.playerAttackHit(playerPos, 11, BALANCE_CONFIG.godCharacter.divinePowerDamage, 'sword', engine.camera, true);
  covenant.reinforceLink();
  engine.triggerDivineCovenantGlow(1.25);
  hud.showToast('DIVINE POWER SHOCKWAVE');
}
// pointerdown (not click) so a second finger works while the joystick is held
document.getElementById('btn-jump')?.addEventListener('pointerdown', (e) => { e.preventDefault(); doJump(); });
document.getElementById('btn-dash')?.addEventListener('pointerdown', (e) => { e.preventDefault(); doDodge(); });
document.getElementById('btn-ult')?.addEventListener('pointerdown', (e) => { e.preventDefault(); triggerDivinePower(); });

let activeInteractable = null;
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (keys.has(k)) return;
  keys.add(k);
  if (inLobby) return;
  if (k === 'j') triggerPrimaryAttack();
  else if (k === 'c' || k === 'r') doDodge();
  else if (k === 'x') doJump();
  else if (k === 'k' || k === 'f') {
    if (activeInteractable && k === 'f') handleInteract(activeInteractable);
    else { animCtrl.triggerDefence(); hud.showToast('HEXAGONAL SAPPHIRE WARD ACTIVE'); }
  } else if (k === 'e') {
    if (activeInteractable) handleInteract(activeInteractable);
    else { animCtrl.triggerSupport(); covenant.shareHP(); engine.triggerDivineCovenantGlow(0.75); }
  } else if (k === 'q' || k === ' ') {
    e.preventDefault();
    triggerDivinePower();
  } else if (k === 'v') animCtrl.triggerVictorySalute();
  else if (k === 'tab' || k === '1' || k === '2') {
    e.preventDefault();
    const want = k === '1' ? 'sword' : k === '2' ? 'pistols' : null;
    if (!want || godRig.activeWeapon !== want) {
      document.getElementById('btn-swap')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// Toggleable Perf Verification Badge (HIDDEN by default! Toggle via Settings modal or F3)
const perfBadge = document.createElement('div');
perfBadge.id = 'perf-badge';
perfBadge.title = 'Toggle in Settings or press F3';
perfBadge.style.cssText = 'position:fixed;left:12px;bottom:8px;z-index:40;padding:3px 8px;border-radius:6px;background:rgba(10,14,24,0.74);border:1px solid rgba(212,164,70,0.45);color:#e5d9b8;font:600 10px/1.3 monospace;letter-spacing:0.04em;cursor:pointer;pointer-events:auto;backdrop-filter:blur(4px);user-select:none;display:none;';
perfBadge.textContent = `FPS -- · DC -- · BVH ${collisionWorld.getColliderCount()}`;
let debugOverlayVisible = false;
function setDebugOverlayVisible(visible) {
  debugOverlayVisible = !!visible;
  perfBadge.style.display = debugOverlayVisible ? 'block' : 'none';
}
perfBadge.addEventListener('click', () => setDebugOverlayVisible(false));
document.getElementById('hud-settings-btn')?.addEventListener('click', () => {
  worldHud.openSettingsModal(debugOverlayVisible, (next) => setDebugOverlayVisible(next));
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'F3') {
    e.preventDefault();
    setDebugOverlayVisible(!debugOverlayVisible);
  }
});
document.body.appendChild(perfBadge);

let lastTime = performance.now();
let elapsedSec = 0;
let minimapAccum = 0;
let squadHudAccum = 0;
let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 60;
let lastDrawCalls = 0;
const _barrierOut = { x: 0, z: 0 };

let lastGateToastAt = 0;
let fortressUnlockedAnnounced = false;
let throneUnlockedAnnounced = false;

function barrierCheckFn(oldX, oldZ, nextX, nextZ, out = _barrierOut) {
  const inFlankLane = nextZ > 112 && nextZ < 142;
  if (!worldState.demonBridgeOpen && !inFlankLane && nextX > 234 && oldX <= 236) {
    if (elapsedSec - lastGateToastAt > 1.8) {
      lastGateToastAt = elapsedSec;
      hud.showToast('BRIDGE SEALED · BREAK 3 WARD-STONES OR USE SOUTH CANYON FLANK');
    }
    out.x = oldX;
    out.z = nextZ;
    return out;
  }
  if (inFlankLane && nextX > 240 && !worldState.flankRouteDiscovered) {
    worldState.flankRouteDiscovered = true;
    hud.showToast('HIDDEN CANYON FLANK DISCOVERED');
  }
  // Stage 1 Castle Gate: blocks ALL routes (including South Canyon Flank) until outside Demon Army falls!
  if (!combatManager.canEnterFortress() && nextX > 335 && oldX <= 338) {
    if (elapsedSec - lastGateToastAt > 1.8) {
      lastGateToastAt = elapsedSec;
      const rem = combatManager.getRemainingOutsideDemons();
      hud.showToast(`FORTRESS SEALED · DEFEAT ${rem} DEMON ARMY UNITS`);
    }
    out.x = oldX;
    out.z = nextZ;
    return out;
  }
  // Stage 2 Throne Hall Seal: blocks Final Demon Lord until all 3 Guardian Lords + Fortress Elites fall!
  if (!combatManager.canEnterThroneHall() && nextX > 429 && oldX <= 432 && Math.abs(nextZ) < 26) {
    if (elapsedSec - lastGateToastAt > 1.8) {
      lastGateToastAt = elapsedSec;
      const lords = combatManager.getRemainingGuardianLords();
      const elites = combatManager.getRemainingFortressElites();
      hud.showToast(`THRONE SEALED · DEFEAT ${lords} LORDS & ${elites} ELITES`);
    }
    out.x = oldX;
    out.z = nextZ;
    return out;
  }
  out.x = nextX;
  out.z = nextZ;
  return out;
}

function updatePerfBadge(rawDt) {
  fpsFrames++;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    lastDrawCalls = engine.renderer.info.render.calls;
    fpsFrames = 0;
    fpsAccum = 0;
    if (debugOverlayVisible && perfBadge.style.display !== 'none') {
      const modeTag = engine.isMobile ? 'MOB' : 'DESK';
      const gov = engine.getGovernorSnapshot();
      const tierTag = gov ? ` · ${gov.tier.toUpperCase()} ${Math.round(gov.renderScale * 100)}%` : '';
      perfBadge.textContent = `FPS ${currentFps} · DC ${lastDrawCalls} · BVH ${collisionWorld.getColliderCount()} · ${modeTag}${tierTag}`;
    }
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.max(0.0001, (now - lastTime) * 0.001);
  // Strict delta clamp <= 0.033 prevents wall tunneling on frame spikes!
  const dt = Math.min(rawDt, 0.033);
  lastTime = now;
  elapsedSec += dt;

  // Adaptive Performance Governor MUST run first each frame (zero allocations)
  engine.updateGovernor(rawDt);

  // Live 3D Lobby Showcase
  if (inLobby) {
    playerYaw += dt * 0.25;
    godRig.root.position.set(spawn.x, getGroundY(spawn.x, spawn.z) + 0.63, spawn.z);
    godRig.root.rotation.y = playerYaw;
    if (lobbyPedestal) lobbyPedestal.rotation.y = Math.sin(elapsedSec * 0.4) * 0.08;
    raycastCamera.controls.update(dt);
    materialLib.update(elapsedSec);
    worldTerrain.updateWater(dt);
    sacredLands.updateWater?.(dt);
    goldenKingdom.updateWater?.(dt);
    sacredLands.update(dt, elapsedSec, worldState);
    goldenKingdom.update(dt, elapsedSec);
    animCtrl.update(dt, elapsedSec, 0);
    hero?.update(dt);
    covenant.update(dt, elapsedSec, playerYaw, getGroundY, collisionWorld);
    quarksVfx.update(dt, playerPos);
    pooledParticles.update(dt);
    engine.updateBiomeTransition(dt);
    engine.followShadowTarget(playerPos);
    engine.render();
    updatePerfBadge(rawDt);
    return;
  }

  // Auto-playing 10s Cinematic 6-Step GOD Temple Ritual
  if (ritualCinematicActive) {
    ritualElapsed += dt;
    const tPos = WORLD_LANDMARKS.godTemple;
    const ang = ritualElapsed * 0.52;
    raycastCamera.transitionToLookAt(
      _ritualCamPos.set(tPos.x + Math.cos(ang) * 26, getGroundY(tPos.x, tPos.z) + 14 + Math.sin(ritualElapsed * 0.4) * 3, tPos.z + Math.sin(ang) * 26),
      _ritualLookPos.set(tPos.x, getGroundY(tPos.x, tPos.z) + 6, tPos.z),
      true
    );
    raycastCamera.controls.update(dt);
    if (lastRitualStepIdx < 6 && ritualElapsed >= ritualStepTimes[lastRitualStepIdx]) {
      lastRitualStepIdx++;
      advanceRitualStepUI();
    }
    if (ritualElapsed >= 11.2 || worldState.templeRitualComplete) {
      ritualCinematicActive = false;
      worldHud.setRitualSkipVisible(false);
    }
    materialLib.update(elapsedSec);
    worldTerrain.updateWater(dt);
    sacredLands.updateWater?.(dt);
    goldenKingdom.updateWater?.(dt);
    sacredLands.update(dt, elapsedSec, worldState);
    goldenKingdom.update(dt, elapsedSec);
    animCtrl.update(dt, elapsedSec, 0);
    covenant.update(dt, elapsedSec, playerYaw, getGroundY, collisionWorld);
    quarksVfx.update(dt, playerPos);
    pooledParticles.update(dt);
    vfx.update(dt);
    engine.updateBiomeTransition(dt);
    engine.followShadowTarget(playerPos);
    engine.render();
    updatePerfBadge(rawDt);
    return;
  }

  // Smooth sub-stepped Capsule-vs-BVH movement + dodge-roll
  let ix = hud.moveInput.x;
  let iy = hud.moveInput.y;
  if (keys.has('w') || keys.has('arrowup')) iy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iy += 1;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
  if (keys.has('d') || keys.has('arrowright')) ix += 1;

  const mag = Math.min(1, Math.hypot(ix, iy));
  const isMoving = !gameEnded && mag > 0.08;
  const sprinting = isMoving && (keys.has('shift') || mag > 0.78);
  const maxSpeed = sprinting ? 22.0 : 12.5;

  if (isMoving) {
    raycastCamera.getForwardXZ(forwardVec);
    raycastCamera.getRightXZ(rightVec);
    moveVec.set(0, 0, 0).addScaledVector(forwardVec, -iy).addScaledVector(rightVec, ix).normalize();
    const targetYaw = Math.atan2(moveVec.x, moveVec.z);
    let diff = targetYaw - playerYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    playerYaw += diff * Math.min(1, dt * 11);
  } else {
    moveVec.set(0, 0, 0);
  }

  const physRes = physics.update(
    dt,
    isMoving ? moveVec : null,
    maxSpeed,
    WORLD_BOUNDS,
    barrierCheckFn
  );
  playerPos.copy(physRes.position);

  // Solid entity-to-entity separation (B12): prevents walking through enemies, bosses, allies, NPCs & mercs
  const _sepRadius = 0.45;
  const _sepPush = (ox, oz, otherR) => {
    const dx = playerPos.x - ox;
    const dz = playerPos.z - oz;
    const minDist = _sepRadius + otherR;
    const d2 = dx * dx + dz * dz;
    if (d2 < minDist * minDist) {
      const d = Math.sqrt(Math.max(d2, 1e-6));
      const push = minDist - d;
      if (d > 1e-4) {
        playerPos.x += (dx / d) * push;
        playerPos.z += (dz / d) * push;
      } else {
        playerPos.z += push;
      }
    }
  };
  for (let i = 0; i < combatManager.enemies.length; i++) {
    const e = combatManager.enemies[i];
    if (e.alive && !e.dying) _sepPush(e.pos.x, e.pos.z, 0.58);
  }
  for (let i = 0; i < combatManager.bosses.length; i++) {
    const b = combatManager.bosses[i];
    if (b.alive && !b.dying) _sepPush(b.pos.x, b.pos.z, b.id === 'abyssalDragon' ? 1.85 : 1.35);
  }
  for (let i = 0; i < covenant.allies.length; i++) {
    const a = covenant.allies[i];
    if (a.pos) _sepPush(a.pos.x, a.pos.z, 0.44);
  }
  for (let i = 0; i < goldenKingdom.npcs.length; i++) {
    const n = goldenKingdom.npcs[i];
    if (n.root) _sepPush(n.root.position.x, n.root.position.z, 0.52);
  }
  for (const act of mercSquad.actors.values()) {
    if (act.pos) _sepPush(act.pos.x, act.pos.z, 0.40);
  }
  collisionWorld.resolveCapsuleXZ(playerPos, _sepRadius, 1.8);
  physics.controller.position.copy(playerPos);

  godRig.root.position.copy(playerPos);
  godRig.root.rotation.y = playerYaw;

  const speedRatio = Math.min(1, physRes.speed / 22.0);
  let yawDelta = playerYaw - _prevYaw;
  while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  const turnRate = dt > 1e-4 ? THREE.MathUtils.clamp(yawDelta / dt, -6, 6) : 0;
  _prevYaw = playerYaw;
  _turnBank = THREE.MathUtils.clamp(turnRate * 0.25, -1, 1);

  const region = getRegionAt(playerPos.x, playerPos.z);
  if (worldState.currentRegionLabel !== region.label) {
    worldState.currentRegion = region.id;
    worldState.currentRegionLabel = region.label;
    engine.setBiome(region.id);
    const biomeKey = REGION_TO_BIOME[region.id] || 'sacred';
    biomeAmbient.setBiome(biomeKey);
    biomeCuller.setActiveBiome(biomeKey);
    worldHud.setRegionLabel(region.label);
    hud.syncWorldStatus(worldState);
  }

  for (let i = 0; i < sacredLands.plates.length; i++) {
    const plate = sacredLands.plates[i];
    if (!plate.active && playerPos.distanceTo(plate.pos) < 3.6) {
      plate.active = true;
      plate.mat.emissiveIntensity = 2.0;
      const res = worldState.pressRuinsPlate(plate.idx);
      hud.showToast(res === 'solved' ? 'ANCIENT RUINS SOLVED · RELIC CHEST UNLOCKED' : `RUNIC PLATE ${plate.idx + 1}/3 ACTIVATED`);
      sfx.playCovenantPulse('xp');
      hud.syncWorldStatus(worldState);
    }
  }

  // Void Kill-Plane & Last-Safe Checkpoint Guard + Capsule-Padded Lava DoT
  if (!gameEnded) {
    const activeLava = isCapsuleInLava(playerPos.x, playerPos.y, playerPos.z);

    if (!physics.isAirborne && !activeLava && playerPos.y > KILL_PLANE_Y + 1.0 && Number.isFinite(playerPos.y)) {
      lastSafeCheckpoint.copy(playerPos);
    }

    if (playerPos.y < KILL_PLANE_Y || !Number.isFinite(playerPos.y)) {
      const lethal = hud.applyHazardDamage(160, true);
      hud.showToast('FELL INTO THE VOID · RESPAWNED');
      physics.teleport(lastSafeCheckpoint);
      playerPos.copy(lastSafeCheckpoint);
      raycastCamera.addCameraTrauma(0.65);
      if (lethal) {
        gameEnded = true;
        for (const m of worldState.getLivingMercs()) {
          if (Math.random() < BALANCE_CONFIG.economy.permanentDeathRiskFactor) m.status = 'FALLEN_LOST';
        }
        bossUi.showDefeatScreen(worldState);
      }
    }

    if (activeLava) {
      lavaBurnTimer = Math.max(lavaBurnTimer, 2.2);
      if (!wasInLava) {
        wasInLava = true;
        // Immediate entry stagger/hop away from lava centerline
        _lavaHopDir.set(playerPos.x - activeLava.x, 0, playerPos.z - activeLava.z);
        if (_lavaHopDir.lengthSq() > 1e-4) _lavaHopDir.normalize();
        else _lavaHopDir.set(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
        physics.triggerHazardHop(5.2, _lavaHopDir);
        lavaTickAccum = 0.5; // Fire first burn tick right on contact
        hud.showToast('SCORCHING MAGMA · BURNING!');
      }
    } else {
      wasInLava = false;
    }

    if (lavaBurnTimer > 0) {
      burnAura.visible = true;
      burnAura.material.opacity = 0.24 + Math.abs(Math.sin(elapsedSec * 14.0)) * 0.16;
      burnAura.rotation.y += dt * 3.2;

      lavaBurnTimer = Math.max(0, lavaBurnTimer - dt);
      lavaTickAccum += dt;
      if (lavaTickAccum >= 0.5) {
        lavaTickAccum -= 0.5;
        const rawBurn = activeLava ? 44 : 20;
        const burnDmg = animCtrl.isGuarding ? Math.round(rawBurn * 0.45) : rawBurn;
        const lethal = hud.applyHazardDamage(burnDmg, true);
        hurtExprTimer = 0.5;
        quarksVfx.spawnLavaSparks(playerPos);
        quarksVfx.spawnFootFire(playerPos);
        pooledParticles.burst('ember', playerPos.x, playerPos.y + 0.35, playerPos.z, activeLava ? 8 : 4);
        engine.triggerLavaBurnTint?.(activeLava ? 1.0 : 0.55);
        camShakeTimer = Math.max(camShakeTimer, activeLava ? 0.1 : 0.04);
        if (lethal) {
          gameEnded = true;
          for (const m of worldState.getLivingMercs()) {
            if (Math.random() < BALANCE_CONFIG.economy.permanentDeathRiskFactor) m.status = 'FALLEN_LOST';
          }
          bossUi.showDefeatScreen(worldState);
        }
      }
    } else {
      lavaTickAccum = 0;
      burnAura.visible = false;
    }
  }

  hazardCooldown = Math.max(0, hazardCooldown - dt);
  if (hazardCooldown <= 0 && !gameEnded) {
    for (let i = 0; i < sacredLands.traps.length; i++) {
      const tr = sacredLands.traps[i];
      if (tr.armed && playerPos.distanceTo(tr.pos) < 3.0) {
        hud.applyHazardDamage(animCtrl.isGuarding ? 18 : 65);
        hud.showToast(animCtrl.isGuarding ? 'GUARDIAN TRAP BLOCKED' : 'GUARDIAN TRAP HIT');
        hazardCooldown = 1.1;
      }
    }
    for (let i = 0; i < ashenDemon.sporeVents.length; i++) {
      const sv = ashenDemon.sporeVents[i];
      if (playerPos.distanceTo(sv.pos) < sv.radius) {
        hud.applyHazardDamage(animCtrl.isGuarding ? 12 : 42);
        hud.showToast('TOXIC SPORE VENT');
        hazardCooldown = 1.0;
      }
    }
    for (let i = 0; i < fortress.traps.length; i++) {
      const ft = fortress.traps[i];
      if (ft.type === 'magma') continue; // Magma handled exclusively by lavaZones above
      if (playerPos.distanceTo(ft.pos) < ft.radius) {
        hud.applyHazardDamage(animCtrl.isGuarding ? 15 : 48);
        hud.showToast('SOUL-SNARE RUNE!');
        hazardCooldown = 1.0;
      }
    }
  }

  let nearest = null;
  let bestDist = Infinity;
  for (let i = 0; i < allInteractables.length; i++) {
    const it = allInteractables[i];
    if (it.type === 'chest' && (worldState.openedChests.has(it.ref.id) || it.ref.unlocked === false)) continue;
    if (it.type === 'ritual' && worldState.templeRitualComplete) continue;
    if (it.type === 'watchtower' && worldState.watchtowerClaimed) continue;
    if (it.type === 'secret_wall' && it.ref.open) continue;
    if (it.type === 'vault_loot' && vaultClaimed) continue;
    const d = playerPos.distanceTo(it.pos);
    if (d < it.radius && d < bestDist) { bestDist = d; nearest = it; }
  }
  activeInteractable = nearest;
  worldHud.setActiveInteractable(nearest);

  engine.altarLight.position.set(playerPos.x, playerPos.y + 3.6, playerPos.z);
  if (altarPulse > 0.001) altarPulse = Math.max(0, altarPulse - dt * 1.6);
  engine.altarLight.intensity = 8 + Math.sin(elapsedSec * 2.1) * 1.5 + altarPulse * 14;

  // Crisp 40ms hit-stop freeze on heavy sword finishers, parries & boss stagger breaks!
  if (hitStopTimer > 0) {
    hitStopTimer = Math.max(0, hitStopTimer - dt);
    engine.updateBiomeTransition(dt);
    engine.followShadowTarget(playerPos);
    engine.render();
    updatePerfBadge(rawDt);
    return;
  }

  materialLib.update(elapsedSec);
  worldTerrain.updateWater(dt);
  sacredLands.updateWater?.(dt);
  goldenKingdom.updateWater?.(dt);
  sacredLands.update(dt, elapsedSec, worldState);
  goldenKingdom.update(dt, elapsedSec);
  const fortressOpen = combatManager.canEnterFortress();
  const throneOpen = combatManager.canEnterThroneHall();
  if (fortressOpen && !fortressUnlockedAnnounced) {
    fortressUnlockedAnnounced = true;
    sfx.playWardGong?.();
    hud.showToast('DEMON ARMY ROUTED · FORTRESS GATE UNSEALED!');
  }
  if (throneOpen && !throneUnlockedAnnounced) {
    throneUnlockedAnnounced = true;
    sfx.playWardGong?.();
    hud.showToast('ALL LORDS & ELITES FALLEN · THRONE HALL UNSEALED!');
  }
  ashenDemon.update(dt, elapsedSec, worldState, !fortressOpen);
  fortress.update(dt, elapsedSec, !throneOpen);
  mercSquad.update(dt, worldState, playerPos, playerYaw, ashenDemon.wardStones, collisionWorld, getGroundY);
  const finisherScale = covenantFinisher.update(dt);
  const combatDt = combatJuice.getScaledDelta(dt) * finisherScale;
  animCtrl.update(combatDt, elapsedSec, speedRatio, _turnBank);
  const canPostureArms = animCtrl.state === 'idle' || animCtrl.state === 'pistol_fire';
  postureCtrl.update(
    {
      root: godRig.root,
      torso: godRig.bones.spine,
      leftArm: canPostureArms ? godRig.bones.leftShoulder : null,
      rightArm: canPostureArms ? godRig.bones.rightShoulder : null,
    },
    {
      dt,
      moveSpeed: physRes.speed,
      turnRate,
      weaponMode: godRig.activeWeapon,
    }
  );
  covenant.update(combatDt, elapsedSec, playerYaw, getGroundY, collisionWorld, combatManager.getActiveTelegraphs());
  combatManager.update(combatDt, elapsedSec, playerPos, animCtrl.isGuarding, animCtrl.parryWindowTimer > 0, engine.camera, collisionWorld);

  // Dynamic 3D sapphire-gold Sword Ribbon Trail (sampled from exact blade hilt/tip)
  const swordObj = godRig.weapons.sword;
  const swordActive = animCtrl.state === 'sword_combo';
  if (swordObj?.userData?.tip) {
    if (swordActive) {
      godRig.root.updateMatrixWorld(true);
      swordObj.getWorldPosition(_hiltWorld);
      swordObj.userData.tip.getWorldPosition(_tipWorld);
    }
    if (swordActive !== _prevSwordActive) {
      swordTrail.setActive(swordActive, _hiltWorld, _tipWorld);
      _prevSwordActive = swordActive;
    }
    swordTrail.update(_hiltWorld, _tipWorld, dt);
  }
  // Throttled zero-GC biome ambience (0.75s interval, 2 draw calls total)
  ambientParticleAccum += dt;
  if (ambientParticleAccum >= 0.75) {
    ambientParticleAccum = 0;
    const ox = playerPos.x + (Math.random() - 0.5) * 16;
    const oz = playerPos.z + (Math.random() - 0.5) * 16;
    const oy = playerPos.y + 1.5 + Math.random() * 2.5;
    if (worldState.currentRegion === 'demon_territory') pooledParticles.emit('ember', ox, oy, oz, 3);
    else if (worldState.currentRegion === 'ashen_frontier') pooledParticles.emit('ash', ox, oy, oz, 2);
    else if (worldState.currentRegion === 'golden_kingdom') pooledParticles.emit('goldDust', ox, oy, oz, 2);
    else pooledParticles.emit('petal', ox, oy, oz, 2);
  }

  quarksVfx.update(dt, playerPos);
  pooledParticles.update(dt);
  combatJuice.update(dt, playerPos.y);
  interactiveGrass.update(elapsedSec, playerPos);
  biomeAmbient.update(playerPos, dt, elapsedSec);
  if (physRes.speed > 2.5 && !physRes.isAirborne) {
    footstepDustAccum += dt;
    const stepInterval = sprinting ? 0.2 : 0.34;
    if (footstepDustAccum >= stepInterval) {
      footstepDustAccum = 0;
      const surface =
        worldState.currentRegion === 'demon_territory' ? 'demon'
          : worldState.currentRegion === 'ashen_frontier' ? 'ash'
            : worldState.currentRegion === 'golden_kingdom' ? 'stone'
              : 'grass';
      footstepDust.spawn(playerPos, surface);
    }
  } else {
    footstepDustAccum = 0;
  }
  footstepDust.update(dt);
  if (hero) {
    if (hurtExprTimer > 0) hurtExprTimer = Math.max(0, hurtExprTimer - dt);
    if (hero.faceController) {
      if (hurtExprTimer > 0) hero.faceController.setExpression('hurt');
      else if (animCtrl.state === 'divine_power' || (animCtrl.state === 'sword_combo' && animCtrl.comboStep === 4)) hero.faceController.setExpression('ultimate');
      else if (animCtrl.state === 'sword_combo' || animCtrl.state === 'pistol_fire' || animCtrl.state === 'defence') hero.faceController.setExpression('focus');
      else hero.faceController.setExpression('neutral');
    }
    hero.update(dt);
  }
  goldenKingdom.trackPlayer(playerPos);
  vfx.dustColor = FOOT_DUST[worldState.currentRegion] ?? 0xd9d2c4;
  engine.camera.getWorldDirection(_viewDir);
  animCtrl.lookPitch = Math.asin(THREE.MathUtils.clamp(_viewDir.y, -1, 1));
  animCtrl.bank = physRes.speed > 0.4 ? THREE.MathUtils.clamp(_turnBank, -0.2, 0.2) : 0;
  if (_wasAirborne && !physRes.isAirborne) {
    postureCtrl.triggerLanding();
    vfx.spawnShockwaveRing(playerPos, vfx.dustColor, 2.2);
    for (let i = 0; i < 4; i++) vfx.spawnBootDust(playerPos);
  }
  _wasAirborne = physRes.isAirborne;
  vfx.update(dt);
  engine.updateBiomeTransition(dt);
  engine.followShadowTarget(playerPos);

  raycastCamera.setTarget(playerPos);
  raycastCamera.update(dt, { isAirborne: physRes.isAirborne });
  if (camShakeTimer > 0) {
    raycastCamera.addCameraTrauma(camShakeTimer * 3.2);
    camShakeTimer = 0;
  }

  hud.update(dt);

  // Throttled HUD & Minimap updates (6 Hz squad bars, 10 Hz minimap canvas blit — zero 60Hz thrash!)
  squadHudAccum += dt;
  if (squadHudAccum >= 0.16) {
    squadHudAccum = 0;
    hud.updateSquadBars(covenant.getSquadSummary());
  }
  minimapAccum += dt;
  if (minimapAccum >= 0.1) {
    minimapAccum = 0;
    worldHud.drawMinimap(playerPos, playerYaw, covenant.allies, combatManager.bosses);
  }

  engine.render();
  updatePerfBadge(rawDt);
}

const WORLD_BOUNDS = { minX: -470, maxX: 468, minZ: -240, maxZ: 225 };
const _ritualCamPos = new THREE.Vector3();
const _ritualLookPos = new THREE.Vector3();

window.__SUMMONER_STAGE__ = {
  teleportTo: (x, z) => {
    const p = new THREE.Vector3(x, getGroundY(x, z), z);
    physics.teleport(p);
    playerPos.copy(p);
    lastSafeCheckpoint.copy(p);
  },
  getGroundY: (x, z) => getGroundY(x, z),
  getProgressionStatus: () => ({
    totalEnemies: combatManager.enemies.length,
    outsideDemons: combatManager.getRemainingOutsideDemons(),
    fortressElites: combatManager.getRemainingFortressElites(),
    guardianLords: combatManager.getRemainingGuardianLords(),
    canEnterFortress: combatManager.canEnterFortress(),
    canEnterThroneHall: combatManager.canEnterThroneHall(),
  }),
  setPreviewCamera: (px, py, pz, tx, ty, tz) => {
    raycastCamera.transitionToLookAt(new THREE.Vector3(px, py, pz), new THREE.Vector3(tx, ty, tz), true);
  },
  getPlayerPosition: () => ({ x: playerPos.x, y: playerPos.y, z: playerPos.z }),
  getPerfStats: () => ({
    fps: currentFps,
    drawCalls: engine.renderer.info.render.calls,
    triangles: engine.renderer.info.render.triangles,
    colliders: collisionWorld.getColliderCount(),
    bvhTriangles: collisionWorld.triangleCount,
  }),
  testWallPush: (x, z, dx, dz, steps = 12) => {
    const start = new THREE.Vector3(x, getGroundY(x, z), z);
    physics.teleport(start);
    const dir = new THREE.Vector3(dx, 0, dz).normalize();
    let contacts = 0;
    for (let i = 0; i < steps; i++) {
      contacts += physics.update(0.033, dir, 22.0, WORLD_BOUNDS, barrierCheckFn).wallContacts;
    }
    return { x: physics.controller.position.x, y: physics.controller.position.y, z: physics.controller.position.z, contacts };
  },
  loadHDREnvironment: (url) => engine.loadHDREnvironment(url),
  loadCharacterModel: (url, dracoPath) => godRig.loadCharacterModel(url, dracoPath),
  getCameraState: () => ({
    position: { x: engine.camera.position.x, y: engine.camera.position.y, z: engine.camera.position.z },
    groundClearance: raycastCamera.groundClearance,
    isOccluded: raycastCamera.isOccluded,
  }),
  isInLava: () => !!isPointInLava(playerPos.x, playerPos.y, playerPos.z),
  getGovernorSnapshot: () => {
    const s = engine.getGovernorSnapshot();
    return s ? { ...s } : null;
  },
  getParticleStats: () => ({ ...pooledParticles.getStats() }),
  getHeroStatus: () => (hero ? {
    isGLB: !!hero.isGLB,
    hasFaceRig: !!hero.faceController,
    hasCapeAnchor: !!hero.capeAnchor,
    expression: hero.faceController?.expression || null,
    boneKeys: Object.keys(hero.bones || {}),
  } : null),
  getLibrariesStatus: () => ({
    postprocessing: !!(engine.colorDirector || (engine.bloomPass && engine.smaaEffect && engine.vignetteEffect)),
    colorGradingDirector: !!engine.colorDirector,
    adaptivePerformanceGovernor: !!engine.governor,
    pooledParticleDirector: !!pooledParticles,
    threeMeshBvh: !!collisionWorld.mergedMesh?.geometry?.boundsTree && !!worldTerrain.terrainMesh.geometry.boundsTree,
    threeQuarks: !!quarksVfx.batchRenderer,
    cameraControls: !!raycastCamera.controls,
    meshwalk: !!physics.controller,
    customShaderMaterial: !!materialLib.csmTimeUniform,
    threeSky: !!engine.skyDome,
    skyDome: !!engine.skyDome,
    sceneryBatches: sceneryBatches.length,
    threeWater: !!worldTerrain.grandSea,
  }),
};

window.addEventListener('beforeunload', () => {
  pooledParticles.dispose(engine.scene);
  engine.dispose();
});

requestAnimationFrame(animate);
