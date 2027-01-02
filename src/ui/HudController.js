import { BALANCE_CONFIG } from '../config/balanceConfig.js';

/**
 * SUMMONER — Module 01: Clean Mobile-Friendly HUD Controller (Figures 4 & 5)
 * Zero exposed debug buttons (MTR, GFX, SFX, RESET, LOBBY strictly excluded).
 */

export class HudController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.moveInput = { x: 0, y: 0 };
    this.activeWeapon = 'sword'; // 'sword' | 'pistols'
    this.hp = BALANCE_CONFIG.godCharacter.maxHp;
    this.maxHp = BALANCE_CONFIG.godCharacter.maxHp;
    this.energy = 68;
    this.gold = BALANCE_CONFIG.economy.startingGold;

    this._toastTimer = null;
    this._bindElements();
    this._bindSelection();
    this._bindThumbstick();
    this._bindRadialWheel();
    this._bindCombatArc();
    this._syncBars();
  }

  _bindElements() {
    this.overlay = document.getElementById('selection-overlay');
    this.liveHud = document.getElementById('live-hud');
    this.enterBtn = document.getElementById('enter-arena-btn');
    this.hpFill = document.getElementById('hp-bar-fill');
    this.hpText = document.getElementById('hp-bar-text');
    this.xpFill = document.getElementById('xp-bar-fill');
    this.xpText = document.getElementById('xp-bar-text');
    this.goldValue = document.getElementById('gold-value');
    this.toastEl = document.getElementById('hud-toast');
    this.thumbZone = document.getElementById('thumbstick-zone');
    this.thumbKnob = document.getElementById('thumbstick-knob');
    this.radial = document.getElementById('covenant-radial');
    this.shareCoreBtn = document.getElementById('share-core-btn');
    this.atkIcon = document.getElementById('atk-icon');
    this.swapIcon = document.getElementById('swap-icon');
    this.atkLabel = document.getElementById('atk-label');
  }

  _bindSelection() {
    this.enterBtn?.addEventListener('click', () => {
      this.overlay.classList.add('hidden');
      this.liveHud.classList.remove('hidden');
      this.liveHud.setAttribute('aria-hidden', 'false');
      this.showToast('GOD TEMPLE SANCTUARY · COVENANT 4/4 ACTIVE');
      this.callbacks.onEnterArena?.();
    });
  }

  _bindThumbstick() {
    if (!this.thumbZone || !this.thumbKnob) return;
    let activeId = null;
    const maxRadius = 38;

    const updateStick = (clientX, clientY) => {
      const rect = this.thumbZone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      this.thumbKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.moveInput.x = dx / maxRadius;
      this.moveInput.y = dy / maxRadius;
    };

    const resetStick = () => {
      activeId = null;
      this.thumbKnob.style.transform = 'translate(0px, 0px)';
      this.moveInput.x = 0;
      this.moveInput.y = 0;
    };

    this.thumbZone.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      activeId = e.pointerId;
      this.thumbZone.setPointerCapture?.(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    this.thumbZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateStick(e.clientX, e.clientY);
    });
    this.thumbZone.addEventListener('pointerup', (e) => {
      if (e.pointerId === activeId) resetStick();
    });
    this.thumbZone.addEventListener('pointercancel', resetStick);
  }

  _bindRadialWheel() {
    if (!this.radial || !this.shareCoreBtn) return;

    this.shareCoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.radial.classList.toggle('open');
    });

    this.radial.querySelectorAll('.radial-petal').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const type = btn.dataset.share;
        this.radial.classList.remove('open');

        if (type === 'hp') {
          this.hp = Math.max(240, this.hp - Math.round(this.maxHp * 0.08));
          this.showToast('COVENANT HP PULSE · SHARED TO SQUAD');
        } else if (type === 'xp') {
          this.energy = Math.max(12, this.energy - 16);
          this.showToast('COVENANT XP ECHO · 4/4 SCALING');
        } else if (type === 'link') {
          this.showToast('DIVINE COVENANT LINK REINFORCED');
        } else if (type === 'loot') {
          this.showToast('ALLY RESOURCE RETURN REQUESTED');
        }
        this._syncBars();
        this.callbacks.onCovenantShare?.(type);
      });
    });

    document.addEventListener('pointerdown', (e) => {
      if (this.radial.classList.contains('open') && !this.radial.contains(e.target)) {
        this.radial.classList.remove('open');
      }
    });
  }

  _bindCombatArc() {
    const pulse = (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.add('pulse');
      setTimeout(() => el.classList.remove('pulse'), 160);
    };

    document.getElementById('btn-atk')?.addEventListener('pointerdown', () => {
      pulse('btn-atk');
      this.energy = Math.min(100, this.energy + 6);
      this._syncBars();
      this.showToast(
        this.activeWeapon === 'sword'
          ? 'ROYAL DIVINE SWORD SLASH'
          : 'ARCANE SAPPHIRE PISTOL VOLLEY'
      );
      this.callbacks.onAttack?.(this.activeWeapon);
    });

    document.getElementById('btn-swap')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pulse('btn-swap');
      this.activeWeapon = this.activeWeapon === 'sword' ? 'pistols' : 'sword';
      if (this.activeWeapon === 'sword') {
        this.atkIcon.src = './assets/icons/sword_attack.png';
        this.swapIcon.src = './assets/icons/dual_pistols.png';
        this.atkLabel.textContent = 'ATK';
        this.showToast('EQUIPPED · ROYAL DIVINE SWORD');
      } else {
        this.atkIcon.src = './assets/icons/dual_pistols.png';
        this.swapIcon.src = './assets/icons/sword_attack.png';
        this.atkLabel.textContent = 'FIRE';
        this.showToast('EQUIPPED · ROYAL DUAL PISTOLS');
      }
      this.callbacks.onSwapWeapon?.(this.activeWeapon);
    });

    document.getElementById('btn-def')?.addEventListener('pointerdown', () => {
      pulse('btn-def');
      this.showToast('HEXAGONAL SAPPHIRE WARD ACTIVE');
      this.callbacks.onDefence?.();
    });

    document.getElementById('btn-sup')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pulse('btn-sup');
      this.hp = Math.min(this.maxHp, this.hp + 140);
      this._syncBars();
      this.showToast('DIVINE COVENANT SUPPORT PULSE');
      this.callbacks.onSupport?.();
    });
  }

  _syncBars(force = false) {
    const hpInt = Math.round(this.hp);
    const enInt = Math.round(this.energy);
    if (this.hpFill && this.hpText && (force || hpInt !== this._lastHpInt)) {
      this._lastHpInt = hpInt;
      const pct = Math.max(0, Math.min(100, (this.hp / this.maxHp) * 100));
      this.hpFill.style.width = `${pct}%`;
      this.hpText.textContent = `${hpInt} / ${this.maxHp}`;
    }
    if (this.xpFill && this.xpText && (force || enInt !== this._lastEnInt)) {
      this._lastEnInt = enInt;
      const epct = Math.max(0, Math.min(100, this.energy));
      this.xpFill.style.width = `${epct}%`;
      this.xpText.textContent = `DIVINE ENERGY · ${enInt}%`;
    }
    if (this.goldValue && (force || this.gold !== this._lastGold)) {
      this._lastGold = this.gold;
      this.goldValue.textContent = String(this.gold);
    }
  }

  showToast(message) {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('visible');
    }, 2000);
  }

  updateSquadBars(summary = []) {
    if (!this._allyBarEls) {
      this._allyBarEls = [0, 1, 2].map((i) => document.getElementById(`ally-bar-${i}`));
      this._lastAllyPcts = [-1, -1, -1];
    }
    for (let i = 0; i < summary.length; i++) {
      const pct = Math.round(summary[i].hpRatio * 100);
      if (this._allyBarEls[i] && pct !== this._lastAllyPcts[i]) {
        this._lastAllyPcts[i] = pct;
        this._allyBarEls[i].style.width = `${pct}%`;
      }
    }
  }

  grantAllyReturn() {
    this.hp = Math.min(this.maxHp, this.hp + BALANCE_CONFIG.covenant.allyReturnPotionHeal);
    this.energy = Math.min(100, this.energy + BALANCE_CONFIG.covenant.allyReturnManaGain);
    this.gold += BALANCE_CONFIG.covenant.allyReturnGoldBonus;
    this._syncBars(true);
  }

  syncWorldStatus(worldState) {
    this.gold = worldState.gold;
    this._syncBars();
    const mercEl = document.getElementById('merc-value');
    if (mercEl) {
      mercEl.textContent = `${worldState.getLivingMercs().length}/${worldState.companionSlots}`;
    }
    const objTitle = document.querySelector('.objective-copy strong');
    const objRegion = document.querySelector('.objective-copy small');
    if (objTitle) objTitle.textContent = worldState.activeObjective.title;
    if (objRegion) objRegion.textContent = worldState.currentRegionLabel.split('·')[0].trim().toUpperCase();
  }

  healFullSquad() {
    this.hp = this.maxHp;
    this.energy = 100;
    this._syncBars(true);
  }

  applyHazardDamage(amount, allowLethal = false) {
    this.hp = Math.max(allowLethal ? 0 : 80, this.hp - amount);
    this._syncBars();
    return this.hp <= 0;
  }

  applyCombatDamage(amount) {
    this.hp = Math.max(0, this.hp - amount);
    this._syncBars();
    return this.hp <= 0;
  }

  update(dt) {
    // Passive energy recharge throttled to ~6 Hz DOM writes (zero per-frame style thrash!)
    if (this.energy < 100) {
      this.energy = Math.min(100, this.energy + dt * 4.5);
    }
    this._uiSyncAccum = (this._uiSyncAccum || 0) + dt;
    if (this._uiSyncAccum >= 0.16) {
      this._uiSyncAccum = 0;
      this._syncBars();
    }
  }
}
