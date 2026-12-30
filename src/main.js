import * as THREE from 'three';
import { BALANCE_CONFIG } from './config/balanceConfig.js';
import { PBRMaterialLibrary } from './graphics/PBRMaterialLibrary.js';
import { createCharacterMaterials } from './graphics/CharacterMaterials.js';
import { EnginePipeline } from './graphics/EnginePipeline.js';
import { RaycastCamera } from './core/RaycastCamera.js';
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
import { WorldTerrain, getTerrainHeight, getRegionAt } from './world/WorldTerrain.js';
import { SacredLandsBuilder } from './world/SacredLandsBuilder.js';
import { GoldenKingdomBuilder } from './world/GoldenKingdomBuilder.js';
import { AshenAndDemonBuilder } from './world/AshenAndDemonBuilder.js';
import { DemonFortressInterior } from './world/DemonFortressInterior.js';
import { MercenarySquad } from './world/MercenarySquad.js';
import { CombatManager } from './enemies/CombatManager.js';

/**
 * SUMMONER — Module 01: GOD Character + Gold Arena (FINAL COMPLETE BUILD)
 * Combines Milestones 1–4:
 *  - M1: AAA PBR Pipeline, IBL, Selective Bloom, BVH Raycast Camera, Mobile HUD + 9 Gilded Icons
 *  - M2: Articulated GOD Character (Sword + Dual Pistols, Animation FSM, 4-Player Divine Covenant)
 *  - M3: Full Gold Arena Cardinal Geography, 6-Step Temple Ritual, Royal NPCs & 7 Economy Rules
 *  - M4: 16 Role-AI Enemies, 6-Zone Demon Fortress, 3 Guardian Bosses, 4-Phase Final Demon Lord,
 *        Final Divine Covenant Overdrive & AAA Victory / Defeat Endgame Screens
 */

const canvas = document.getElementById('game-canvas');
const materialLib = new PBRMaterialLibrary();
const charMat = createCharacterMaterials();
const engine = new EnginePipeline(canvas, materialLib);
const selection = new SelectionSystem();
const worldState = new WorldState();
const sfx = new SoundEngine();
const vfx = new CombatVFX(engine.scene, materialLib);

// 1. Build Full Gold Arena World + 6-Zone Demon Fortress Interior
new WorldTerrain(engine.scene, materialLib);
const sacredLands = new SacredLandsBuilder(engine.scene, materialLib, charMat);
const goldenKingdom = new GoldenKingdomBuilder(engine.scene, materialLib, charMat);
const ashenDemon = new AshenAndDemonBuilder(engine.scene, materialLib, charMat);
const fortress = new DemonFortressInterior(engine.scene, materialLib);
const mercSquad = new MercenarySquad(engine.scene, materialLib, charMat);

const getGroundY = (x, z) => (x >= 138 ? fortress.floorY : getTerrainHeight(x, z));

const allInteractables = [
  ...sacredLands.interactables,
  ...goldenKingdom.interactables,
  ...ashenDemon.interactables,
  ...fortress.interactables,
];

// 2. Spawn Articulated GOD Character & 4-Player Divine Covenant Squad at GOD Temple Steps
const godRig = new GodCharacterRig(materialLib, charMat);
const playerPos = new THREE.Vector3(-81.5, getGroundY(-81.5, -6.0), -6.0);
let playerYaw = -Math.PI * 0.5;
godRig.root.position.copy(playerPos);
godRig.root.rotation.y = playerYaw;
engine.scene.add(godRig.root);

const animCtrl = new GodAnimationController(godRig, vfx, sfx);
const covenant = new DivineCovenantSystem(engine.scene, godRig, materialLib, charMat);

// 3. Boss & Endgame UI + Combat Manager (16 Enemies + 3 Guardian Bosses + 4-Phase Final Demon Lord)
let gameEnded = false;

const bossUi = new BossAndEndgameUI({
  onFinalCovenant: () => {
    if (gameEnded) return;
    covenant.reinforceLink();
    animCtrl.triggerDivinePower(playerYaw);
    combatManager.triggerFinalDivineCovenant(playerPos, engine.camera);
  },
});

const combatManager = new CombatManager(
  engine.scene,
  materialLib,
  charMat,
  fortress,
  vfx,
  sfx,
  bossUi,
  {
    onToast: (msg) => hud.showToast(msg),
    onEnemyKilled: (enemy) => {
      worldState.gold += enemy.gold;
      hud.syncWorldStatus(worldState);
      hud.showToast(`DEFEATED ${enemy.typeId.replace('_', ' ').toUpperCase()} · +${enemy.gold}g`);
    },
    onBossDefeated: (boss, count) => {
      worldState.gold += boss.gold;
      hud.syncWorldStatus(worldState);
      hud.showToast(`${boss.name.toUpperCase()} SLAIN · BARRIER WEAKENED (${count}/3)`);
    },
    onVictory: (bossesDefeated) => {
      gameEnded = true;
      worldState.gold += BALANCE_CONFIG.bosses.finalDemonLord.victoryGoldBonus;
      hud.syncWorldStatus(worldState);
      covenant.reinforceLink();
      animCtrl.triggerVictorySalute();
      setTimeout(() => bossUi.showVictoryScreen(worldState, bossesDefeated), 900);
    },
    onPlayerHit: (dmg) => {
      if (gameEnded) return;
      const dead = hud.applyCombatDamage(dmg);
      if (dead) {
        gameEnded = true;
        // Apply permanent-risk mercenary death check (DEC-008 LOCKED)
        for (const m of worldState.getLivingMercs()) {
          if (Math.random() < BALANCE_CONFIG.economy.permanentDeathRiskFactor) {
            m.status = 'FALLEN_LOST';
          }
        }
        bossUi.showDefeatScreen(worldState);
      }
    },
  }
);

// Register all world, fortress, pillar & boss meshes with Raycast Camera Collider
const worldColliders = [
  ...sacredLands.colliders,
  ...goldenKingdom.colliders,
  ...ashenDemon.colliders,
  ...fortress.colliders,
];
const raycastCamera = new RaycastCamera(engine.camera, canvas, worldColliders);
raycastCamera.setTarget(playerPos);
raycastCamera.setAngles(Math.PI * 0.52, 0.24, 9.2);

// 4. World Panels (Minimap, Region Banner, Interact Pill, NPC/Economy Modals, Merc Command Pill)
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
    animCtrl.triggerSupport();
    sfx.playCovenantPulse('hp');
  },
  onInteract: (item) => handleInteract(item),
});

let altarPulse = 0;
let hazardCooldown = 0;
let vaultClaimed = false;

function checkWardStoneHits(origin, range = 5.5) {
  for (const ws of ashenDemon.wardStones) {
    if (!ws.alive) continue;
    if (origin.distanceTo(ws.pos) <= range) {
      ws.hp -= 50;
      vfx.spawnShockwaveRing(ws.pos, 0xdc2626, 2.8);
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
  if (gameEnded) return;
  const res = animCtrl.triggerAttack(playerYaw);
  const forgeBonus = 1 + (worldState.forgeLevel - 1) * 0.22;
  if (res?.type === 'sword') {
    altarPulse = res.comboStep === 4 ? 1.35 : 0.7;
    const dmg = BALANCE_CONFIG.godCharacter.swordComboDamage[res.comboStep - 1] * forgeBonus;
    checkWardStoneHits(playerPos, 5.5);
    combatManager.playerAttackHit(playerPos, 4.6, dmg, 'sword', engine.camera, animCtrl.parryWindowTimer > 0);
  } else if (res?.type === 'pistol') {
    altarPulse = 0.45;
    const dmg = BALANCE_CONFIG.godCharacter.pistolBoltDamage * forgeBonus;
    checkWardStoneHits(playerPos, 28);
    combatManager.playerAttackHit(playerPos, 26, dmg, 'pistols', engine.camera, false);
  } else if (res?.type === 'reload') {
    hud.showToast('CRYSTAL CHAMBER RELOAD');
  }
};

function advanceRitualSequence() {
  const stepDef = worldState.advanceTempleRitual();
  if (!stepDef) return;
  hud.showToast(`RITUAL ${stepDef.step}/6 · ${stepDef.label.toUpperCase()}`);
  sfx.playCovenantPulse(stepDef.step >= 3 ? 'xp' : 'hp');
  if (stepDef.step === 3 || stepDef.step === 4) {
    animCtrl.triggerDivinePower(playerYaw);
  } else if (stepDef.step === 5) {
    covenant.reinforceLink();
  }
  hud.syncWorldStatus(worldState);
}

function handleInteract(item) {
  if (!item) return;
  if (item.type === 'ritual') {
    advanceRitualSequence();
  } else if (item.type === 'npc') {
    worldHud.openNpcModal(item.npcId);
  } else if (item.type === 'forge') {
    worldHud.openForgeModal();
  } else if (item.type === 'guild') {
    worldHud.openGuildAndCouncilModal();
  } else if (item.type === 'watchtower') {
    if (worldState.claimWatchtower()) {
      sfx.playDivineShockwave();
      hud.showToast('EASTERN WATCHTOWER RECLAIMED · MAP EXPANDED');
      hud.syncWorldStatus(worldState);
    }
  } else if (item.type === 'secret_wall') {
    if (fortress.openSecretWall(item.ref)) {
      sfx.playDivineShockwave();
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
    const { character, arena } = selection.getActiveLoadout();
    raycastCamera.setAngles(Math.PI * 0.56, 0.22, 8.2);
    if (worldState.templeRitualStep === 0) advanceRitualSequence();
    hud.syncWorldStatus(worldState);
    console.info(`[SUMMONER] Gold Arena LIVE: ${character.name} -> ${arena.name}`);
  },
  onAttack: () => triggerPrimaryAttack(),
  onSwapWeapon: (mode) => {
    godRig.setWeaponMode(mode);
    sfx.playWeaponSwap();
  },
  onDefence: () => {
    animCtrl.triggerDefence();
    altarPulse = 1.15;
  },
  onSupport: () => {
    animCtrl.triggerSupport();
    covenant.shareHP();
    altarPulse = 1.35;
  },
  onCovenantShare: (type) => {
    if (type === 'hp') {
      animCtrl.triggerSupport();
      covenant.shareHP();
    } else if (type === 'xp') {
      animCtrl.triggerSupport();
      covenant.shareXP();
    } else if (type === 'link') {
      covenant.reinforceLink();
      sfx.playCovenantPulse('xp');
    } else if (type === 'loot') {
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

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (keys.has(k)) return;
  keys.add(k);

  if (k === 'j') triggerPrimaryAttack();
  else if (k === 'k' || k === 'f') {
    if (activeInteractable && k === 'f') handleInteract(activeInteractable);
    else {
      animCtrl.triggerDefence();
      hud.showToast('HEXAGONAL SAPPHIRE WARD ACTIVE');
    }
  } else if (k === 'e') {
    if (activeInteractable) handleInteract(activeInteractable);
    else {
      animCtrl.triggerSupport();
      covenant.shareHP();
      hud.showToast('DIVINE COVENANT HP PULSE');
    }
  } else if (k === 'q' || k === ' ') {
    e.preventDefault();
    animCtrl.triggerDivinePower(playerYaw);
    checkWardStoneHits(playerPos, 9.0);
    combatManager.playerAttackHit(playerPos, 9.0, BALANCE_CONFIG.godCharacter.divinePowerDamage, 'sword', engine.camera, true);
    covenant.reinforceLink();
    hud.showToast('DIVINE POWER SHOCKWAVE');
  } else if (k === 'v') {
    animCtrl.triggerVictorySalute();
  } else if (k === 'tab' || k === '1' || k === '2') {
    e.preventDefault();
    const want = k === '1' ? 'sword' : k === '2' ? 'pistols' : null;
    if (!want || godRig.activeWeapon !== want) document.getElementById('btn-swap')?.click();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();
let lastTime = performance.now();
let elapsedSec = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;
  elapsedSec += dt;

  // Input
  let ix = hud.moveInput.x;
  let iy = hud.moveInput.y;
  if (keys.has('w') || keys.has('arrowup')) iy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iy += 1;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
  if (keys.has('d') || keys.has('arrowright')) ix += 1;

  const mag = Math.min(1, Math.hypot(ix, iy));
  const isMoving = !gameEnded && mag > 0.08;
  const sprinting = isMoving && (keys.has('shift') || mag > 0.78);
  let speedRatio = 0;

  if (isMoving) {
    raycastCamera.getForwardXZ(forwardVec);
    raycastCamera.getRightXZ(rightVec);
    moveVec.set(0, 0, 0).addScaledVector(forwardVec, -iy).addScaledVector(rightVec, ix).normalize();
    const moveSpeed = sprinting ? BALANCE_CONFIG.godCharacter.moveSpeedRun * 1.45 : BALANCE_CONFIG.godCharacter.moveSpeedWalk * 1.3;
    speedRatio = sprinting ? 1.0 : Math.min(0.62, mag * 0.62);

    const nextX = THREE.MathUtils.clamp(playerPos.x + moveVec.x * moveSpeed * dt, -142, 262);
    const nextZ = THREE.MathUtils.clamp(playerPos.z + moveVec.z * moveSpeed * dt, -46, 38);

    const inFlankLane = nextZ > 24 && nextZ < 36;
    if (!worldState.demonBridgeOpen && !inFlankLane && nextX > 65.0 && playerPos.x <= 65.5) {
      playerPos.z = nextZ;
      hud.showToast('BRIDGE SEALED · BREAK 3 WARD-STONES OR USE SOUTH FLANK');
    } else {
      playerPos.x = nextX;
      playerPos.z = nextZ;
      if (inFlankLane && nextX > 68 && !worldState.flankRouteDiscovered) {
        worldState.flankRouteDiscovered = true;
        hud.showToast('HIDDEN FLANK ROUTE DISCOVERED');
      }
    }

    const targetYaw = Math.atan2(moveVec.x, moveVec.z);
    let diff = targetYaw - playerYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    playerYaw += diff * Math.min(1, dt * 11);
  }

  playerPos.y = getGroundY(playerPos.x, playerPos.z);
  godRig.root.position.copy(playerPos);
  godRig.root.rotation.y = playerYaw;

  // Dynamic Biome Atmosphere Blending
  const region = getRegionAt(playerPos.x, playerPos.z);
  if (worldState.currentRegionLabel !== region.label) {
    worldState.currentRegion = region.id;
    worldState.currentRegionLabel = region.label;
    engine.setBiome(region.id);
    worldHud.setRegionLabel(region.label);
    hud.syncWorldStatus(worldState);
  }

  // Ancient Ruins Runic Plates
  for (const plate of sacredLands.plates) {
    if (!plate.active && playerPos.distanceTo(plate.pos) < 2.2) {
      plate.active = true;
      plate.mat.emissiveIntensity = 2.4;
      const res = worldState.pressRuinsPlate(plate.idx);
      hud.showToast(res === 'solved' ? 'ANCIENT RUINS SOLVED · RELIC CHEST UNLOCKED' : `RUNIC PLATE ${plate.idx + 1}/3 ACTIVATED`);
      sfx.playCovenantPulse('xp');
      hud.syncWorldStatus(worldState);
    }
  }

  // Hazards (Guardian Grounds + Corrupted Wilds + Fortress Magma/Snare)
  hazardCooldown = Math.max(0, hazardCooldown - dt);
  if (hazardCooldown <= 0 && !gameEnded) {
    for (const tr of sacredLands.traps) {
      if (tr.armed && playerPos.distanceTo(tr.pos) < 1.8) {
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

  // Closest Interactable
  let nearest = null;
  let bestDist = Infinity;
  for (const it of allInteractables) {
    if (it.type === 'chest' && (worldState.openedChests.has(it.ref.id) || it.ref.unlocked === false)) continue;
    if (it.type === 'ritual' && worldState.templeRitualComplete) continue;
    if (it.type === 'watchtower' && worldState.watchtowerClaimed) continue;
    if (it.type === 'secret_wall' && it.ref.open) continue;
    if (it.type === 'vault_loot' && vaultClaimed) continue;
    const d = playerPos.distanceTo(it.pos);
    if (d < it.radius && d < bestDist) {
      bestDist = d;
      nearest = it;
    }
  }
  activeInteractable = nearest;
  worldHud.setActiveInteractable(nearest);

  engine.altarLight.position.set(playerPos.x, playerPos.y + 3.4, playerPos.z);
  if (altarPulse > 0.001) altarPulse = Math.max(0, altarPulse - dt * 1.6);
  engine.altarLight.intensity = 14 + Math.sin(elapsedSec * 2.1) * 2.8 + altarPulse * 20;

  // Update simulation systems
  materialLib.update(elapsedSec);
  sacredLands.update(dt, elapsedSec, worldState);
  goldenKingdom.update(dt, elapsedSec);
  ashenDemon.update(dt, elapsedSec, worldState);
  fortress.update(dt, elapsedSec);
  mercSquad.update(dt, worldState, playerPos, playerYaw, ashenDemon.wardStones);
  animCtrl.update(dt, elapsedSec, speedRatio);
  covenant.update(dt, elapsedSec, playerYaw, getGroundY);
  combatManager.update(dt, elapsedSec, playerPos, animCtrl.isGuarding, animCtrl.parryWindowTimer > 0, engine.camera);
  vfx.update(dt);
  engine.updateBiomeTransition(dt);

  raycastCamera.setTarget(playerPos);
  raycastCamera.update(dt, elapsedSec, isMoving);

  hud.update(dt);
  hud.updateSquadBars(covenant.getSquadSummary());
  worldHud.drawMinimap(playerPos, playerYaw, covenant.allies);

  engine.render();
}

// Read-only / QA inspection API (zero UI debug buttons!)
window.__SUMMONER_STAGE__ = {
  teleportTo: (x, z) => { playerPos.set(x, getGroundY(x, z), z); },
  advanceRitual: () => advanceRitualSequence(),
  loadCharacterModel: (url) => godRig.loadCharacterModel(url),
  getQAStatus: () => ({
    region: worldState.currentRegionLabel,
    enemyCountTotal: combatManager.enemies.length,
    enemyCountAlive: combatManager.enemies.filter((e) => e.alive).length,
    bossCountTotal: combatManager.bosses.length,
    bossesDefeated: combatManager.bossesDefeatedCount,
    finalLordPhase: combatManager.bosses.find((b) => b.id === 'finalDemonLord')?.phase,
    finalLordDefeated: combatManager.finalLordDefeated,
    throneIntact: fortress.throneIntact,
    colliderCount: worldColliders.length,
    character: selection.selectedCharacterId,
    arena: selection.selectedArenaId,
  }),
};

requestAnimationFrame(animate);
