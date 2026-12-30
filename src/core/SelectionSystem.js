import { CHARACTER_REGISTRY, ARENA_REGISTRY } from '../config/moduleConfig.js';

/**
 * SUMMONER — Module 01: Independent Character & Arena Selection System (DEC-007 LOCKED)
 *
 * Character Selection and Arena Selection are completely decoupled registries so
 * future modules (Assassin, Ghost, Soldier, Martial Artist, other Arenas) plug in
 * seamlessly without altering Module 01 core logic.
 */

export class SelectionSystem {
  constructor() {
    this.characters = [...CHARACTER_REGISTRY];
    this.arenas = [...ARENA_REGISTRY];
    this.selectedCharacterId = 'god';
    this.selectedArenaId = 'gold_arena';
    this._listeners = new Set();
  }

  registerCharacter(characterDef) {
    if (this.characters.some((c) => c.id === characterDef.id)) return;
    this.characters.push(characterDef);
    this._emit();
  }

  registerArena(arenaDef) {
    if (this.arenas.some((a) => a.id === arenaDef.id)) return;
    this.arenas.push(arenaDef);
    this._emit();
  }

  selectCharacter(id) {
    const found = this.characters.find((c) => c.id === id && c.enabled);
    if (!found) return false;
    this.selectedCharacterId = id;
    this._emit();
    return true;
  }

  selectArena(id) {
    const found = this.arenas.find((a) => a.id === id && a.enabled);
    if (!found) return false;
    this.selectedArenaId = id;
    this._emit();
    return true;
  }

  getActiveLoadout() {
    return {
      character: this.characters.find((c) => c.id === this.selectedCharacterId) || this.characters[0],
      arena: this.arenas.find((a) => a.id === this.selectedArenaId) || this.arenas[0],
    };
  }

  onChange(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _emit() {
    const loadout = this.getActiveLoadout();
    for (const cb of this._listeners) cb(loadout);
  }
}
