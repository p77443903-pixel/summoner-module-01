/**
 * SUMMONER — Module 01: GOD Character + Gold Arena
 * Single Source of Truth for ALL TBD Numerical Balance Parameters (DEC-011 / M01-GOV-002)
 *
 * Every HP/XP share ratio, damage value, cooldown, economy price, drop rate,
 * camera tuning value, and boss threshold lives here for effortless tuning.
 */

export const BALANCE_CONFIG = {
  // === Rendering & Performance Targets (M01-ART-001 Overexposure Fix) ===
  rendering: {
    maxPixelRatio: 1.5,
    toneMappingExposure: 0.85,
    shadowMapSize: 1024,
    bloomThreshold: 0.96,
    bloomStrength: 0.22,
    bloomRadius: 0.35,
    targetFps: 60,
  },

  // === Raycast Third-Person Action RPG / BGMI Camera ===
  camera: {
    fov: 56,
    near: 0.4,
    far: 1500,
    defaultDistance: 8.6,
    minDistance: 4.0,
    maxDistance: 13.0,
    shoulderOffsetX: 0.65,
    heightOffset: 3.65,
    minGroundClearance: 1.2,
    minPitch: 0.16,   // ~9 deg — stays clear above ground
    maxPitch: 0.62,   // ~35.5 deg — clear overview without flipping top-down
    defaultPitch: 0.38, // ~21.8 deg horizon-framing over-the-shoulder
    defaultYaw: 0.48,
    springStiffness: 11.0,
    collisionMargin: 0.55,
    rotationSensitivity: 0.0046,
  },

  // === GOD Character Base Stats (TBD) ===
  godCharacter: {
    maxHp: 1200, // TBD
    maxEnergy: 100, // TBD
    energyRegenPerSec: 12, // TBD
    moveSpeedWalk: 4.8, // TBD
    moveSpeedRun: 8.2, // TBD
    dashSpeed: 15.5, // TBD
    dashCooldown: 1.8, // TBD
    swordComboDamage: [68, 82, 98, 145], // TBD
    swordComboWindow: 0.72, // TBD
    swordHitStopSec: 0.042, // TBD
    swordRange: 3.1, // TBD
    pistolBoltDamage: 42, // TBD
    pistolFireRatePerSec: 3.2, // TBD
    pistolMagSize: 12, // TBD
    pistolReloadSec: 1.15, // TBD
    pistolRange: 36, // TBD
    defenceDamageReduction: 0.72, // TBD
    parryWindowSec: 0.26, // TBD
    parryStaggerSec: 1.8, // TBD
    divinePowerDamage: 240, // TBD
    divinePowerRadius: 7.5, // TBD
    divinePowerCooldown: 12.0, // TBD
    divinePowerEnergyCost: 45, // TBD
  },

  // === Divine Covenant 4-Player Sharing (LOCKED mechanic / TBD ratios) ===
  covenant: {
    squadSize: 4, // LOCKED
    tetherMaxRange: 38.0, // TBD
    hpShareFraction: 0.18, // TBD — Fraction of Captain max HP channeled per pulse
    hpShareCooldown: 3.2, // TBD
    xpShareRatio: 0.65, // TBD — Portion echoed to each squadmate
    xpPulseCooldown: 5.0, // TBD
    allyReturnPotionHeal: 210, // TBD
    allyReturnManaGain: 30, // TBD
    allyReturnGoldBonus: 35, // TBD
    allyReturnCooldown: 6.5, // TBD
    finalCovenantBeamCount: 4, // LOCKED
    finalCovenantCoreBreakDmg: 950, // TBD
  },

  // === Economy & Mercenary System (DEC-008: LOCKED rules / TBD costs) ===
  economy: {
    startingGold: 450,
    shortTermContractCost: 180,
    extendedContractCost: 480,
    baseCompanionSlots: 2,
    maxCompanionSlots: 5,
    permanentDeathRiskFactor: 0.35, // TBD survival threshold on downed mercs
    forgeUpgradeBaseCost: 150,
    forgeUpgradeScale: 1.55,
  },

  // === All 16 Proposed Bestiary Unit Stats (TBD — Figures 10, 11, 12) ===
  enemies: {
    // Sacred Lands (4)
    corrupted_wolf:  { hp: 160, dmg: 26, speed: 6.2, range: 2.3, gold: 28, tier: 'sacred' }, // TBD
    crystal_beetle:  { hp: 260, dmg: 32, speed: 3.4, range: 2.5, gold: 38, tier: 'sacred' }, // TBD
    ancient_golem:   { hp: 580, dmg: 64, speed: 2.3, range: 4.2, gold: 80, tier: 'sacred' }, // TBD
    fallen_guardian: { hp: 460, dmg: 52, speed: 4.0, range: 3.4, gold: 95, tier: 'sacred' }, // TBD
    // Demon Army (6)
    demon_soldier:   { hp: 290, dmg: 38, speed: 4.1, range: 2.8, gold: 45, tier: 'army' }, // TBD
    demon_archer:    { hp: 210, dmg: 34, speed: 3.9, range: 16.0, gold: 48, tier: 'army' }, // TBD
    demon_berserker: { hp: 490, dmg: 62, speed: 5.1, range: 3.2, gold: 78, tier: 'army' }, // TBD
    demon_mage:      { hp: 230, dmg: 44, speed: 3.2, range: 18.0, gold: 62, tier: 'army' }, // TBD
    demon_flyer:     { hp: 220, dmg: 36, speed: 5.8, range: 12.0, gold: 58, tier: 'army' }, // TBD
    demon_beast:     { hp: 340, dmg: 46, speed: 6.0, range: 2.8, gold: 64, tier: 'army' }, // TBD
    // Demon Fortress Elites (6)
    abyss_knight:    { hp: 620, dmg: 68, speed: 4.2, range: 3.4, gold: 105, tier: 'elite' }, // TBD
    soul_witch:      { hp: 380, dmg: 54, speed: 3.4, range: 16.5, gold: 96, tier: 'elite' }, // TBD
    executioner:     { hp: 820, dmg: 92, speed: 3.1, range: 4.1, gold: 130, tier: 'elite' }, // TBD
    shadow_stalker:  { hp: 390, dmg: 60, speed: 6.6, range: 2.7, gold: 112, tier: 'elite' }, // TBD
    hellbeast:       { hp: 740, dmg: 76, speed: 5.0, range: 5.4, gold: 128, tier: 'elite' }, // TBD
    soul_watcher:    { hp: 260, dmg: 28, speed: 2.5, range: 19.0, gold: 90, tier: 'elite' }, // TBD
  },

  // === Boss Phase Thresholds (TBD) ===
  bosses: {
    dreadMarshal: { name: 'The Dread Marshal', maxHp: 1900, dmg: 74, slamCooldown: 4.2, shockwaveRadius: 8.5, gold: 320 }, // TBD
    soulMatriarch: { name: 'The Soul Matriarch', maxHp: 1700, dmg: 58, drainPerSec: 28, summonCooldown: 11.0, gold: 340 }, // TBD
    abyssalDragon: { name: 'The Abyssal Dragon', maxHp: 2400, dmg: 88, diveCooldown: 6.8, breathRange: 17.0, gold: 420 }, // TBD
    finalDemonLord: {
      name: 'Final Demon Lord',
      maxHp: 3800, // TBD
      baseDmg: 96, // TBD
      phaseThresholds: [1.0, 0.72, 0.45, 0.22], // TBD — 4 Escalating Phases
      finalCovenantTriggerHpRatio: 0.16, // TBD
      barrierReductionPerBoss: 0.16, // TBD — Each defeated Guardian Boss weakens abyssal barrier
      victoryGoldBonus: 1200, // TBD
    },
  },

  // === Endgame Victory Honors & Loot (TBD) ===
  victoryRewards: {
    title: 'Sovereign of the Divine Covenant', // TBD
    mythicLoot: ['Dawnbreaker Signet', 'Abyssal Sovereign Core', 'Crown of Solvar'], // TBD
  },

  // === Loot Drop Rates (TBD) ===
  dropRates: {
    commonShard: 0.75, // TBD
    crystalCore: 0.42, // TBD
    upgradeStone: 0.32, // TBD
    royalFragment: 0.18, // TBD
    mythicRelic: 0.08, // TBD
  },
};
