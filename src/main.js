import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { BALANCE_CONFIG } from './config/balanceConfig.js';
import { PBRMaterialLibrary } from './graphics/PBRMaterialLibrary.js';
import { createCharacterMaterials } from './graphics/CharacterMaterials.js';
import { EnginePipeline } from './graphics/EnginePipeline.js';
import { QuarksVFXSystem } from './graphics/QuarksVFXSystem.js';
import { RaycastCamera } from './core/RaycastCamera.js';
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
import { WorldTerrain, getTerrainHeight, getRegionAt, WORLD_LANDMARKS } from './world/WorldTerrain.js';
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
 *  - gkjohnson/three-mesh-bvh  -> WorldTerrain.js + RaycastCamera.js (BVH trees + accelerated raycasting)
 *  - Alchemist0823/three.quarks-> QuarksVFXSystem.js + CombatVFX.js (BatchedRenderer GPU particles)
 *  - yomotsu/camera-controls   -> RaycastCamera.js (damped 3rd-person RPG camera + colliderMeshes)
 *  - yomotsu/meshwalk          -> CharacterPhysics.js (smooth acceleration, slope snapping, dodge-roll)
 *  - three-custom-shader-material -> PBRMaterialLibrary.js (pulsing armor runes, lava veins, foliage wind sway)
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

// 1. Build 1000x1000 BVH-Accelerated Gold Arena World + Three.js Water Grand Sea
const worldTerrain = new WorldTerrain(engine.scene, materialLib);
const sacredLands = new SacredLandsBuilder(engine.scene, materialLib, charMat);
const goldenKingdom = new GoldenKingdomBuilder(engine.scene, materialLib, charMat);
const ashenDemon = new AshenAndDemonBuilder(engine.scene, materialLib, charMat);
const fortress = new DemonFortressInterior(engine.scene, materialLib);
const mercSquad = new MercenarySquad(engine.scene, materialLib, charMat);

const getGroundY = (x, z) => (x >= 342 ? fortress.floorY : getTerrainHeight(x, z));

const allInteractables = [
  ...sacredLands.interactables,
  ...goldenKingdom.interactables,
  ...ashenDemon.interactables,
  ...fortress.interactables,
];

// 2. Spawn GOD Character + meshwalk CharacterPhysics controller
const spawn = WORLD_LANDMARKS.playerSpawn;
const playerPos = new THREE.Vector3(spawn.x, getGroundY(spawn.x, spawn.z), spawn.z);
const physics = new CharacterPhysics(playerPos, getGroundY, null);
let playerYaw = Math.PI * 0.42;

const godRig = new GodCharacterRig(materialLib, charMat);
godRig.root.position.copy(playerPos);
godRig.root.rotation.y = playerYaw;
engine.scene.add(godRig.root);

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

const bossUi = new BossAndEndgameUI({
  onFinalCovenant: () => {
    if (gameEnded) return;
    covenant.reinforceLink();
    quarksVfx.spawnCovenantSparks(playerPos);
    animCtrl.triggerDivinePower(playerYaw);
    combatManager.triggerFinalDivineCovenant(playerPos, engine.camera);
  },
});

const combatManager = new CombatManager(
  engine.scene, materialLib, charMat, fortress, vfx, sfx, bossUi,
  {
    onToast: (msg) => hud.showToast(msg),
    onEnemyKilled: (enemy) => {
      worldState.gold += enemy.gold;
      quarksVfx.spawnSwordSparks(enemy.pos, true);
      hud.syncWorldStatus(worldState);
      hud.showToast(`DEFEATED ${enemy.typeId.replace('_', ' ').toUpperCase()} · +${enemy.gold}g`);
    },
    onBossDefeated: (boss, count) => {
      worldState.gold += boss.gold;
      quarksVfx.spawnCovenantSparks(boss.pos);
      hud.syncWorldStatus(worldState);
      hud.showToast(`${boss.name.toUpperCase()} SLAIN · BARRIER WEAKENED (${count}/3)`);
    },
    onVictory: (bossesDefeated) => {
      gameEnded = true;
      worldState.gold += BALANCE_CONFIG.bosses.finalDemonLord.victoryGoldBonus;
      hud.syncWorldStatus(worldState);
      covenant.reinforceLink();
      quarksVfx.spawnCovenantSparks(playerPos);
      animCtrl.triggerVictorySalute();
      setTimeout(() => bossUi.showVictoryScreen(worldState, bossesDefeated), 900);
    },
    onPlayerHit: (dmg) => {
      if (gameEnded) return;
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

// Build BVH trees on static world colliders & attach to yomotsu/camera-controls
const worldColliders = [
  ...sacredLands.colliders,
  ...goldenKingdom.colliders,
  ...ashenDemon.colliders,
  ...fortress.colliders,
];
worldColliders.forEach((m) => {
  if (m.geometry && !m.geometry.boundsTree && typeof m.geometry.computeBoundsTree === 'function') {
    m.geometry.computeBoundsTree();
  }
});

const raycastCamera = new RaycastCamera(engine.camera, canvas, worldColliders);
raycastCamera.setTarget(playerPos);
raycastCamera.transitionToLookAt(
  new THREE.Vector3(spawn.x + 5.6, getGroundY(spawn.x, spawn.z) + 2.55, spawn.z + 4.4),
  new THREE.Vector3(spawn.x + 1.15, getGroundY(spawn.x, spawn.z) + 1.85, spawn.z),
  false
);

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
    animCtrl.triggerDivinePower(playerYaw);
  } else if (stepDef.step === 5) {
    sfx.playCovenantPulse('xp');
    covenant.reinforceLink();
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
    animCtrl.triggerSupport();
    sfx.playCovenantPulse('hp');
  },
  onInteract: (item) => handleInteract(item),
  onSkipRitual: () => skipTempleRitualCinematic(),
});

let altarPulse = 0;
let hazardCooldown = 0;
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
    const dmg = BALANCE_CONFIG.godCharacter.swordComboDamage[res.comboStep - 1] * forgeBonus;
    checkWardStoneHits(playerPos, 7.5);
    combatManager.playerAttackHit(playerPos, 4.8, dmg, 'sword', engine.camera, animCtrl.parryWindowTimer > 0);
  } else if (res?.type === 'pistol') {
    altarPulse = 0.45;
    const dmg = BALANCE_CONFIG.godCharacter.pistolBoltDamage * forgeBonus;
    checkWardStoneHits(playerPos, 36);
    combatManager.playerAttackHit(playerPos, 32, dmg, 'pistols', engine.camera, false);
  } else if (res?.type === 'reload') {
    hud.showToast('CRYSTAL CHAMBER RELOAD');
  }
};

function handleInteract(item) {
  if (!item) return;
  if (item.type === 'ritual') startTempleRitualCinematic();
  else if (item.type === 'npc') worldHud.openNpcModal(item.npcId);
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
    raycastCamera.setAngles(-Math.PI * 0.5, BALANCE_CONFIG.camera.defaultPitch, BALANCE_CONFIG.camera.defaultDistance, true);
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
    altarPulse = 1.25;
  },
  onCovenantShare: (type) => {
    if (type === 'hp') { animCtrl.triggerSupport(); covenant.shareHP(); quarksVfx.spawnCovenantSparks(playerPos); }
    else if (type === 'xp') { animCtrl.triggerSupport(); covenant.shareXP(); quarksVfx.spawnCovenantSparks(playerPos); }
    else if (type === 'link') { covenant.reinforceLink(); quarksVfx.spawnCovenantSparks(playerPos); sfx.playCovenantPulse('xp'); }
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
  else if (k === 'c' || k === 'r') {
    const dir = new THREE.Vector3(Math.sin(playerYaw), 0, Math.cos(playerYaw));
    if (physics.triggerDodgeRoll(dir)) {
      quarksVfx.spawnSwordSparks(playerPos, false);
      hud.showToast('DODGE ROLL');
    }
  } else if (k === 'k' || k === 'f') {
    if (activeInteractable && k === 'f') handleInteract(activeInteractable);
    else { animCtrl.triggerDefence(); hud.showToast('HEXAGONAL SAPPHIRE WARD ACTIVE'); }
  } else if (k === 'e') {
    if (activeInteractable) handleInteract(activeInteractable);
    else { animCtrl.triggerSupport(); covenant.shareHP(); }
  } else if (k === 'q' || k === ' ') {
    e.preventDefault();
    animCtrl.triggerDivinePower(playerYaw);
    checkWardStoneHits(playerPos, 14);
    combatManager.playerAttackHit(playerPos, 11, BALANCE_CONFIG.godCharacter.divinePowerDamage, 'sword', engine.camera, true);
    covenant.reinforceLink();
    hud.showToast('DIVINE POWER SHOCKWAVE');
  } else if (k === 'v') animCtrl.triggerVictorySalute();
  else if (k === 'tab' || k === '1' || k === '2') {
    e.preventDefault();
    const want = k === '1' ? 'sword' : k === '2' ? 'pistols' : null;
    if (!want || godRig.activeWeapon !== want) document.getElementById('btn-swap')?.click();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

let lastTime = performance.now();
let elapsedSec = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;
  elapsedSec += dt;

  // Live 3D Lobby Showcase
  if (inLobby) {
    playerYaw += dt * 0.25;
    godRig.root.position.set(spawn.x, getGroundY(spawn.x, spawn.z) + 0.72, spawn.z);
    godRig.root.rotation.y = playerYaw;
    if (lobbyPedestal) lobbyPedestal.rotation.y = Math.sin(elapsedSec * 0.4) * 0.08;
    raycastCamera.transitionToLookAt(
      new THREE.Vector3(spawn.x + 5.6, getGroundY(spawn.x, spawn.z) + 2.55, spawn.z + 4.4),
      new THREE.Vector3(spawn.x + 1.15, getGroundY(spawn.x, spawn.z) + 1.85, spawn.z),
      false
    );
    raycastCamera.controls.update(dt);
    engine.followShadowTarget(playerPos);
    materialLib.update(elapsedSec);
    worldTerrain.updateWater(dt);
    sacredLands.update(dt, elapsedSec, worldState);
    animCtrl.update(dt, elapsedSec, 0);
    covenant.update(dt, elapsedSec, playerYaw, getGroundY);
    quarksVfx.update(dt);
    engine.render();
    return;
  }

  // Auto-playing 10s Cinematic 6-Step GOD Temple Ritual
  if (ritualCinematicActive) {
    ritualElapsed += dt;
    const tPos = WORLD_LANDMARKS.godTemple;
    const ang = ritualElapsed * 0.52;
    raycastCamera.transitionToLookAt(
      new THREE.Vector3(tPos.x + Math.cos(ang) * 26, getGroundY(tPos.x, tPos.z) + 14 + Math.sin(ritualElapsed * 0.4) * 3, tPos.z + Math.sin(ang) * 26),
      new THREE.Vector3(tPos.x, getGroundY(tPos.x, tPos.z) + 6, tPos.z),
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
    engine.followShadowTarget(playerPos);
    materialLib.update(elapsedSec);
    worldTerrain.updateWater(dt);
    sacredLands.update(dt, elapsedSec, worldState);
    animCtrl.update(dt, elapsedSec, 0);
    covenant.update(dt, elapsedSec, playerYaw, getGroundY);
    quarksVfx.update(dt);
    vfx.update(dt);
    engine.render();
    return;
  }

  // Smooth meshwalk-backed movement + dodge-roll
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
    { minX: -470, maxX: 468, minZ: -240, maxZ: 225 },
    (oldX, oldZ, nextX, nextZ) => {
      const inFlankLane = nextZ > 112 && nextZ < 142;
      if (!worldState.demonBridgeOpen && !inFlankLane && nextX > 234 && oldX <= 236) {
        hud.showToast('BRIDGE SEALED · BREAK 3 WARD-STONES OR USE SOUTH CANYON FLANK');
        return { x: oldX, z: nextZ };
      }
      if (inFlankLane && nextX > 240 && !worldState.flankRouteDiscovered) {
        worldState.flankRouteDiscovered = true;
        hud.showToast('HIDDEN CANYON FLANK DISCOVERED');
      }
      return { x: nextX, z: nextZ };
    }
  );
  playerPos.copy(physRes.position);
  godRig.root.position.copy(playerPos);
  godRig.root.rotation.y = playerYaw;

  const speedRatio = Math.min(1, physRes.speed / 22.0);

  const region = getRegionAt(playerPos.x, playerPos.z);
  if (worldState.currentRegionLabel !== region.label) {
    worldState.currentRegion = region.id;
    worldState.currentRegionLabel = region.label;
    engine.setBiome(region.id);
    worldHud.setRegionLabel(region.label);
    hud.syncWorldStatus(worldState);
  }

  for (const plate of sacredLands.plates) {
    if (!plate.active && playerPos.distanceTo(plate.pos) < 3.6) {
      plate.active = true;
      plate.mat.emissiveIntensity = 2.0;
      const res = worldState.pressRuinsPlate(plate.idx);
      hud.showToast(res === 'solved' ? 'ANCIENT RUINS SOLVED · RELIC CHEST UNLOCKED' : `RUNIC PLATE ${plate.idx + 1}/3 ACTIVATED`);
      sfx.playCovenantPulse('xp');
      hud.syncWorldStatus(worldState);
    }
  }

  hazardCooldown = Math.max(0, hazardCooldown - dt);
  if (hazardCooldown <= 0 && !gameEnded) {
    for (const tr of sacredLands.traps) {
      if (tr.armed && playerPos.distanceTo(tr.pos) < 3.0) {
        hud.applyHazardDamage(animCtrl.isGuarding ? 18 : 65);
        hud.showToast(animCtrl.isGuarding ? 'GUARDIAN TRAP BLOCKED' : 'GUARDIAN TRAP HIT');
        hazardCooldown = 1.1;
      }
    }
    for (const sv of ashenDemon.sporeVents) {
      if (playerPos.distanceTo(sv.pos) < sv.radius) {
        hud.applyHazardDamage(animCtrl.isGuarding ? 12 : 42);
        hud.showToast('TOXIC SPORE VENT');
        hazardCooldown = 1.0;
      }
    }
    for (const ft of fortress.traps) {
      if (playerPos.distanceTo(ft.pos) < ft.radius) {
        hud.applyHazardDamage(animCtrl.isGuarding ? 15 : 48);
        hud.showToast(ft.type === 'magma' ? 'MAGMA TRENCH!' : 'SOUL-SNARE RUNE!');
        hazardCooldown = 1.0;
      }
    }
  }

  let nearest = null;
  let bestDist = Infinity;
  for (const it of allInteractables) {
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
  engine.followShadowTarget(playerPos);

  materialLib.update(elapsedSec);
  worldTerrain.updateWater(dt);
  sacredLands.update(dt, elapsedSec, worldState);
  goldenKingdom.update(dt, elapsedSec);
  ashenDemon.update(dt, elapsedSec, worldState);
  fortress.update(dt, elapsedSec);
  mercSquad.update(dt, worldState, playerPos, playerYaw, ashenDemon.wardStones);
  animCtrl.update(dt, elapsedSec, speedRatio);
  covenant.update(dt, elapsedSec, playerYaw, getGroundY);
  combatManager.update(dt, elapsedSec, playerPos, animCtrl.isGuarding, animCtrl.parryWindowTimer > 0, engine.camera);
  quarksVfx.update(dt);
  vfx.update(dt);
  engine.updateBiomeTransition(dt);

  raycastCamera.setTarget(playerPos);
  raycastCamera.update(dt);

  hud.update(dt);
  hud.updateSquadBars(covenant.getSquadSummary());
  worldHud.drawMinimap(playerPos, playerYaw, covenant.allies, combatManager.bosses);

  engine.render();
}

window.__SUMMONER_STAGE__ = {
  teleportTo: (x, z) => {
    const p = new THREE.Vector3(x, getGroundY(x, z), z);
    physics.teleport(p);
    playerPos.copy(p);
  },
  loadHDREnvironment: (url) => engine.loadHDREnvironment(url),
  loadCharacterModel: (url, dracoPath) => godRig.loadCharacterModel(url, dracoPath),
  getLibrariesStatus: () => ({
    postprocessing: !!engine.bloomPass && !!engine.smaaEffect && !!engine.vignetteEffect,
    threeMeshBvh: !!worldTerrain.terrainMesh.geometry.boundsTree,
    threeQuarks: !!quarksVfx.batchRenderer,
    cameraControls: !!raycastCamera.controls,
    meshwalk: !!physics.controller,
    customShaderMaterial: !!materialLib.csmTimeUniform,
    threeSky: !!engine.sky,
    threeWater: !!worldTerrain.grandSea,
  }),
};

requestAnimationFrame(animate);
