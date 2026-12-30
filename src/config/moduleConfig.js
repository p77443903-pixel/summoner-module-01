/**
 * SUMMONER — Module 01: GOD Character + Gold Arena
 * Locked Scope, Independent Selection Registries, World Geography,
 * NPC Guardrails, Bestiary & Boss Blueprint (v2.0.0 Reference Bible)
 */

export const MODULE_METADATA = {
  id: 'module-01',
  title: 'SUMMONER: MODULE 01',
  subtitle: 'GOD Character · Gold Arena',
  version: '2.0.0',
  strictFantasyGuardrail: true, // Zero modern military soldiers, guns, tanks, robots
  primaryWinCondition: 'DEFEAT_FINAL_DEMON_LORD', // DEC-006 LOCKED
};

/**
 * Independent Character Selection Registry (DEC-007 LOCKED)
 * Only GOD Character is implemented in Module 01. Future modules plug into this registry.
 */
export const CHARACTER_REGISTRY = [
  {
    id: 'god',
    name: 'GOD',
    role: 'Balanced Champion · Captain',
    status: 'LOCKED',
    enabled: true,
    portrait: './assets/icons/god_portrait.png',
    weapons: {
      primary: 'Royal Divine Sword',
      secondary: 'Royal Dual Pistols',
    },
    powerStyle: 'Attack + Defence + Team Support',
    theme: 'Ivory Enamel · Burnished Gold · Divine Sapphire',
    description:
      'Wields the rune-etched Royal Divine Longsword and matching arcane sapphire Dual Pistols. Leads the 4-player Divine Covenant, channeling HP and XP to allies.',
  },
];

/**
 * Independent Arena Selection Registry (DEC-007 LOCKED)
 * Only Gold Arena is implemented in Module 01. Future arenas plug into this registry.
 */
export const ARENA_REGISTRY = [
  {
    id: 'gold_arena',
    name: 'Gold Arena',
    status: 'LOCKED',
    enabled: true,
    crest: './assets/icons/demon_crest.png',
    winCondition: 'Defeat the Final Demon Lord inside the Throne Hall',
    cardinalGeography: {
      west: 'Sacred Lands (Luminous Forest, Ancient Ruins, Celestial Waterfalls, Guardian Grounds, GOD Temple)',
      center: 'Golden Kingdom (Walled Citadel, Forge, Royal Council, Mercenary Guild)',
      north: 'Frostfang Mountains',
      south: 'Grand Sea',
      border: 'Ashen Frontier (Golden Gate Barrier, Western Bastion, Eastern Watchtower, Demon Outpost)',
      east: 'Demon Territory (Separated — Corrupted Wilds, Infernal Wastes, 6-Zone Demon Fortress)',
    },
  },
];

/**
 * Exact 6-Step GOD Temple Opening Ritual (ESTABLISHED — M01-WLD-003)
 */
export const TEMPLE_OPENING_RITUAL = [
  { step: 1, label: 'Four players arrive at the temple stairs.' },
  { step: 2, label: 'The ancient runic gate opens.' },
  { step: 3, label: 'The central sapphire divine altar activates.' },
  { step: 4, label: 'One player becomes Captain and receives GOD power.' },
  { step: 5, label: 'The Divine Covenant establishes the four-player team connection.' },
  { step: 6, label: 'The team gathers supplies and prepares for the eastern journey.' },
];

/**
 * Locked Economy & Mercenary Rules (DEC-008)
 */
export const ECONOMY_RULES = {
  goldModel: 'EARN_AND_PURCHASE',
  recruitment: 'HIRE_BASED',
  preparation: 'HYBRID_PREMATCH_AND_INWORLD',
  contracts: ['SHORT_TERM_MISSION', 'EXTENDED_CONTRACT'],
  companionSlots: 'VARIABLE_SCALING',
  mercenaryDeath: 'PERMANENT_RISK',
  npcCommandAuthority: 'OWNER_PLAYER_ONLY',
};

/**
 * Established Royal NPC Guardrails (DEC-009)
 */
export const ROYAL_NPCS = {
  kingAldric: {
    name: 'King Aldric Solvar',
    role: 'Warrior King',
    policy: 'Balanced military victory & civilian safety; fate depends on player choices.',
  },
  queenElara: {
    name: 'Queen Elara Solvar',
    role: 'Divine Healer & Civilian Protector',
    strictCombatRule: 'HEALING_ONLY', // Never regular frontline combat
  },
  seraphina: {
    name: 'Seraphina',
    role: 'Royal Knight & Divine Swordmaster',
    strictControlRule: 'NEVER_OVERRIDES_PLAYER',
  },
  royalCouncil: {
    name: 'Royal Council',
    role: 'Secondary dual-approval political faction layer',
  },
};

/**
 * 16 Proposed Bestiary Units (Figures 10, 11, 12 — M01-ENM-001/002/003)
 */
export const BESTIARY_REGISTRY = {
  sacredLands: [
    { id: 'corrupted_wolf', name: 'Corrupted Wolf', size: 1.1, role: 'Pack flanker', weakness: 'Divine slash' },
    { id: 'crystal_beetle', name: 'Crystal Beetle', size: 1.4, role: 'Armoured blocker', weakness: 'Rear flank' },
    { id: 'ancient_golem', name: 'Ancient Golem', size: 3.2, role: 'Slow sentinel', weakness: 'Chest core' },
    { id: 'fallen_guardian', name: 'Fallen Guardian', size: 2.4, role: 'Disciplined duelist', weakness: 'Parry stagger' },
  ],
  demonArmy: [
    { id: 'demon_soldier', name: 'Demon Soldier', size: 2.0, role: 'Frontline infantry', weakness: 'Guard break' },
    { id: 'demon_archer', name: 'Demon Archer', size: 1.8, role: 'Ranged harasser', weakness: 'Gap-close' },
    { id: 'demon_berserker', name: 'Demon Berserker', size: 2.6, role: 'Shock bruiser', weakness: 'Timed parry' },
    { id: 'demon_mage', name: 'Demon Mage', size: 1.9, role: 'Backline caster', weakness: 'Pistol interrupt' },
    { id: 'demon_flyer', name: 'Demon Flyer', size: 2.1, role: 'Air skirmisher', weakness: 'Dual pistols' },
    { id: 'demon_beast', name: 'Demon Beast', size: 1.7, role: 'Fast rusher', weakness: 'Sapphire ward' },
  ],
  fortressElites: [
    { id: 'abyss_knight', name: 'Abyss Knight', size: 2.5, role: 'Elite vanguard', weakness: 'Divine burst' },
    { id: 'soul_witch', name: 'Soul Witch', size: 1.9, role: 'Arcane controller', weakness: 'Dual pistols' },
    { id: 'executioner', name: 'Executioner', size: 3.0, role: 'Heavy punisher', weakness: 'Rear flank' },
    { id: 'shadow_stalker', name: 'Shadow Stalker', size: 1.8, role: 'Stealth ambusher', weakness: 'AoE reveal' },
    { id: 'hellbeast', name: 'Hellbeast', size: 2.4, role: 'Area bruiser', weakness: 'Sapphire defence' },
    { id: 'soul_watcher', name: 'Soul Watcher', size: 1.5, role: 'Recon alarm turret', weakness: 'Focused pistol fire' },
  ],
};

/**
 * 6-Zone Demon Fortress Floorplan & Bosses (Figures 13, 14, 15)
 */
export const DEMON_FORTRESS_ZONES = [
  { id: 1, name: "Demon King's Gate", boss: null },
  { id: 2, name: 'Bloodstone Courtyard', boss: 'The Dread Marshal' },
  { id: 3, name: 'Soul Prison', boss: 'The Soul Matriarch' },
  { id: 4, name: 'Ritual Chamber', boss: 'The Abyssal Dragon' },
  { id: 5, name: 'Royal Treasure Vault', boss: null },
  { id: 6, name: 'Throne Hall', boss: 'Final Demon Lord' },
];

export const FINAL_BOSS_PHASES = [
  { phase: 1, name: 'The Demon King', mechanic: 'Regal greatsword duels & crimson wave slashes' },
  { phase: 2, name: 'Wrath of the Abyss', mechanic: 'Molten fissures & summoned Abyss Knights / Soul Watchers' },
  { phase: 3, name: 'The Fallen Throne', mechanic: 'Shattered obsidian cover & abyssal curses' },
  { phase: 4, name: 'True Demon Form', mechanic: 'Cataclysm attacks & 4-beam Final Divine Covenant climax' },
];
