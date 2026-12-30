import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { TEMPLE_OPENING_RITUAL } from '../config/moduleConfig.js';

/**
 * SUMMONER — Module 01: Gold Arena Central World State
 * Tracks 6-step GOD Temple Ritual, Royal NPC guardrails & choices,
 * 7 LOCKED Economy/Mercenary rules, puzzles, frontier objectives & Demon gate unlock.
 */

export class WorldState {
  constructor() {
    this.currentRegion = 'sacred_lands';
    this.currentRegionLabel = 'Sacred Lands · GOD Temple';

    // 6-Step GOD Temple Opening Ritual (ESTABLISHED)
    this.templeRitualStep = 0; // 0 = approaching, 1..6 active steps
    this.templeRitualTimer = 0;
    this.templeRitualComplete = false;
    this.templeGateOpen = false;
    this.altarIgnited = false;
    this.godPowerAwakened = false;

    // Sacred Lands Puzzles & Secrets
    this.ruinsPlates = [false, false, false];
    this.ruinsPuzzleSolved = false;
    this.secretCaveFound = false;

    // Ashen Frontier & Demon Territory Gate (LOCKED physical separation)
    this.watchtowerClaimed = false;
    this.wardStones = [true, true, true]; // 3 crimson ward-stones at Demon Outpost
    this.demonBridgeOpen = false;
    this.flankRouteDiscovered = false;

    // Collected Loot Caches / Chests
    this.openedChests = new Set();

    // Royal Family & Council (DEC-009 ESTABLISHED)
    this.kingAldricFate = 'TRUSTED_ALLY'; // Choice-dependent: 'BALANCED_VICTORY' | 'DEFEND_CIVILIANS' | 'SWIFT_SIEGE'
    this.seraphinaRelation = 65; // Dynamic, NEVER overrides player control
    this.royalCouncil = {
      valorApproval: 52,
      mercyApproval: 58,
      evidenceCollected: 0,
    };

    // 7 LOCKED Economy & Mercenary Rules (DEC-008)
    this.gold = BALANCE_CONFIG.economy.startingGold;
    this.forgeLevel = 1;
    this.companionSlots = BALANCE_CONFIG.economy.baseCompanionSlots;
    this.mercenaries = []; // { id, name, role, contractType, hp, maxHp, status: 'ALIVE'|'FALLEN_LOST', offsetAngle }
    this.mercCommand = 'Follow'; // 'Follow' | 'Attack' | 'Hold' | 'Retreat'

    // Active Primary Mission Objective
    this.activeObjective = {
      title: 'Awaken GOD Temple',
      detail: 'Activate the Divine Altar at the Acropolis sanctuary',
      waypoint: { x: -290, z: -20 },
    };

    this._listeners = new Set();
  }

  onUpdate(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  emit(event = 'state') {
    for (const cb of this._listeners) cb(this, event);
  }

  advanceTempleRitual() {
    if (this.templeRitualComplete) return null;
    this.templeRitualStep += 1;
    const stepDef = TEMPLE_OPENING_RITUAL[this.templeRitualStep - 1];

    if (this.templeRitualStep === 2) this.templeGateOpen = true;
    if (this.templeRitualStep === 3) this.altarIgnited = true;
    if (this.templeRitualStep === 4) this.godPowerAwakened = true;
    if (this.templeRitualStep === 6) {
      this.templeRitualComplete = true;
      this.gold += 120;
      this.activeObjective = {
        title: 'March to Golden Kingdom',
        detail: 'Speak with King Aldric, Queen Elara & Seraphina',
        waypoint: { x: -35, z: -20 },
      };
    }
    this.emit('ritual');
    return stepDef;
  }

  pressRuinsPlate(idx) {
    if (this.ruinsPuzzleSolved || this.ruinsPlates[idx]) return false;
    this.ruinsPlates[idx] = true;
    if (this.ruinsPlates.every(Boolean)) {
      this.ruinsPuzzleSolved = true;
      this.gold += 200;
      this.royalCouncil.evidenceCollected += 1;
      this.royalCouncil.valorApproval = Math.min(100, this.royalCouncil.valorApproval + 10);
      this.emit('ruins_solved');
      return 'solved';
    }
    this.emit('ruins_plate');
    return 'plate';
  }

  openChest(id, goldReward, label) {
    if (this.openedChests.has(id)) return false;
    this.openedChests.add(id);
    this.gold += goldReward;
    if (id === 'waterfall_cave') {
      this.secretCaveFound = true;
      this.royalCouncil.evidenceCollected += 1;
    }
    this.emit('chest');
    return { goldReward, label };
  }

  claimWatchtower() {
    if (this.watchtowerClaimed) return false;
    this.watchtowerClaimed = true;
    this.gold += 150;
    this.seraphinaRelation = Math.min(100, this.seraphinaRelation + 12);
    this.royalCouncil.valorApproval = Math.min(100, this.royalCouncil.valorApproval + 8);
    if (!this.demonBridgeOpen) {
      this.activeObjective = {
        title: 'Breach Demon Outpost',
        detail: 'Break the 3 crimson ward-stones (or find the southern canyon flank)',
        waypoint: { x: 224, z: 4 },
      };
    }
    this.emit('watchtower');
    return true;
  }

  breakWardStone(idx) {
    if (!this.wardStones[idx]) return false;
    this.wardStones[idx] = false;
    this.gold += 75;
    if (this.wardStones.every((w) => !w)) {
      this.demonBridgeOpen = true;
      this.activeObjective = {
        title: 'Enter Demon Territory',
        detail: 'Cross the Chained Obsidian Bridge into Demon Fortress',
        waypoint: { x: 342, z: 0 },
      };
      this.emit('bridge_open');
      return 'bridge_open';
    }
    this.emit('ward_broken');
    return 'broken';
  }

  chooseKingAldricPolicy(choice) {
    this.kingAldricFate = choice;
    if (choice === 'DEFEND_CIVILIANS') {
      this.royalCouncil.mercyApproval = Math.min(100, this.royalCouncil.mercyApproval + 14);
      this.royalCouncil.valorApproval = Math.max(20, this.royalCouncil.valorApproval - 4);
      this.companionSlots = Math.min(BALANCE_CONFIG.economy.maxCompanionSlots, this.companionSlots + 1);
    } else if (choice === 'SWIFT_SIEGE') {
      this.royalCouncil.valorApproval = Math.min(100, this.royalCouncil.valorApproval + 14);
      this.royalCouncil.mercyApproval = Math.max(20, this.royalCouncil.mercyApproval - 5);
      this.gold += 100;
    } else {
      this.royalCouncil.mercyApproval = Math.min(100, this.royalCouncil.mercyApproval + 7);
      this.royalCouncil.valorApproval = Math.min(100, this.royalCouncil.valorApproval + 7);
    }
    this.activeObjective = {
      title: 'Hold Ashen Frontier',
      detail: 'Reclaim Eastern Watchtower & breach Demon Outpost',
      waypoint: { x: 196, z: -72 },
    };
    this.emit('npc_choice');
  }

  upgradeForge() {
    const cost = Math.round(
      BALANCE_CONFIG.economy.forgeUpgradeBaseCost *
        Math.pow(BALANCE_CONFIG.economy.forgeUpgradeScale, this.forgeLevel - 1)
    );
    if (this.gold < cost) return { ok: false, cost };
    this.gold -= cost;
    this.forgeLevel += 1;
    this.royalCouncil.valorApproval = Math.min(100, this.royalCouncil.valorApproval + 5);
    this.emit('forge');
    return { ok: true, cost, newLevel: this.forgeLevel };
  }

  hireMercenary(template, contractType = 'short') {
    const activeCount = this.mercenaries.filter((m) => m.status === 'ALIVE').length;
    if (activeCount >= this.companionSlots) return { ok: false, reason: 'slots_full' };
    const cost =
      contractType === 'extended'
        ? BALANCE_CONFIG.economy.extendedContractCost
        : BALANCE_CONFIG.economy.shortTermContractCost;
    if (this.gold < cost) return { ok: false, reason: 'gold', cost };

    this.gold -= cost;
    const merc = {
      id: `${template.id}_${Date.now()}`,
      templateId: template.id,
      name: template.name,
      role: template.role,
      contractType, // 'short' | 'extended'
      hp: template.maxHp,
      maxHp: template.maxHp,
      status: 'ALIVE', // Permanent-risk death rule
    };
    this.mercenaries.push(merc);
    this.emit('merc_hired');
    return { ok: true, merc, cost };
  }

  setMercCommand(cmd) {
    this.mercCommand = cmd;
    this.emit('merc_cmd');
  }

  getLivingMercs() {
    return this.mercenaries.filter((m) => m.status === 'ALIVE');
  }
}

export const MERCENARY_ROSTER = [
  { id: 'shield_knight', name: 'Gilded Halberdier', role: 'Vanguard · Permanent-Risk', maxHp: 900 },
  { id: 'sun_archer', name: 'Solvar Longbow', role: 'Ranged · Permanent-Risk', maxHp: 640 },
  { id: 'rune_acolyte', name: 'Sapphire Acolyte', role: 'Support · Permanent-Risk', maxHp: 580 },
];
