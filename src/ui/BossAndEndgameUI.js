import { BALANCE_CONFIG } from '../config/balanceConfig.js';

/**
 * SUMMONER — Module 01: AAA Boss HUD, Phase Labels, Stagger Gauge, Pooled Damage Numbers
 * & Victory / Defeat Endgame Screens (Pass C Upgrade — Zero Per-Frame DOM Thrash!)
 */

const PHASE_NAMES = {
  1: 'PHASE 1/4 — THE DEMON KING',
  2: 'PHASE 2/4 — WRATH OF THE ABYSS',
  3: 'PHASE 3/4 — THE FALLEN THRONE',
  4: 'PHASE 4/4 — TRUE DEMON FORM',
};

export class BossAndEndgameUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this._lastHpPct = -1;
    this._lastStaggerPct = -1;
    this._lastPhaseText = '';
    this._lastNameText = '';
    this._lastVisible = false;
    this._lastOverdrive = false;
    this._dmgPool = [];
    this._dmgCursor = 0;
    this._projVec = null;

    this._injectDOM();
    this._initDamagePool(20);
  }

  _injectDOM() {
    this.bossBar = document.createElement('div');
    this.bossBar.className = 'boss-hud-wrap hidden';
    this.bossBar.id = 'boss-hud-wrap';
    this.bossBar.innerHTML = `
      <div class="boss-hud-header">
        <strong id="boss-name-label">FINAL DEMON LORD</strong>
        <span id="boss-phase-label">PHASE 1/4 — THE DEMON KING</span>
      </div>
      <div class="boss-hp-track"><div class="boss-hp-fill" id="boss-hp-fill" style="width:100%"></div></div>
      <div class="boss-stagger-track"><div class="boss-stagger-fill" id="boss-stagger-fill" style="width:0%"></div></div>
    `;
    document.body.appendChild(this.bossBar);
    this._nameEl = this.bossBar.querySelector('#boss-name-label');
    this._phaseEl = this.bossBar.querySelector('#boss-phase-label');
    this._hpEl = this.bossBar.querySelector('#boss-hp-fill');
    this._staggerEl = this.bossBar.querySelector('#boss-stagger-fill');

    this.overdriveBtn = document.createElement('button');
    this.overdriveBtn.type = 'button';
    this.overdriveBtn.id = 'final-covenant-btn';
    this.overdriveBtn.className = 'overdrive-btn hidden';
    this.overdriveBtn.textContent = 'ACTIVATE FINAL DIVINE COVENANT (4/4)';
    this.overdriveBtn.addEventListener('click', () => {
      this.overdriveBtn.classList.add('hidden');
      this._lastOverdrive = false;
      this.callbacks.onFinalCovenant?.();
    });
    document.body.appendChild(this.overdriveBtn);

    this.dmgLayer = document.createElement('div');
    this.dmgLayer.className = 'dmg-pop-layer';
    document.body.appendChild(this.dmgLayer);

    this.endgameRoot = document.createElement('div');
    this.endgameRoot.id = 'endgame-root';
    document.body.appendChild(this.endgameRoot);
  }

  _initDamagePool(size) {
    for (let i = 0; i < size; i++) {
      const el = document.createElement('span');
      el.className = 'dmg-pop';
      el.style.display = 'none';
      this.dmgLayer.appendChild(el);
      this._dmgPool.push({ el, timer: null });
    }
  }

  updateBossHud(boss, bossesDefeatedCount = 0) {
    const visible = !!(boss && boss.alive);
    if (visible !== this._lastVisible) {
      this._lastVisible = visible;
      this.bossBar.classList.toggle('hidden', !visible);
      if (!visible) {
        this._lastOverdrive = false;
        this.overdriveBtn.classList.add('hidden');
      }
    }
    if (!visible) return;

    const nameText = boss.name.toUpperCase();
    if (nameText !== this._lastNameText) {
      this._lastNameText = nameText;
      this._nameEl.textContent = nameText;
    }

    let phaseText;
    let showOverdrive = false;
    if (boss.id === 'finalDemonLord') {
      const barrierTxt = bossesDefeatedCount > 0 ? ` · BARRIER -${bossesDefeatedCount * 16}%` : '';
      const basePhase = PHASE_NAMES[boss.phase] || `PHASE ${boss.phase}/4`;
      phaseText = boss.staggered ? `STAGGERED! · ${basePhase}` : `${basePhase}${barrierTxt}`;
      showOverdrive = boss.phase === 4 && boss.hp / boss.maxHp <= BALANCE_CONFIG.bosses.finalDemonLord.finalCovenantTriggerHpRatio;
    } else if (boss.staggered) {
      phaseText = 'STAGGERED — PUNISH WINDOW!';
    } else {
      phaseText = boss.aiState === 'telegraph' ? 'WIND-UP · INTERRUPT!' : 'GUARDIAN BOSS';
    }
    if (phaseText !== this._lastPhaseText) {
      this._lastPhaseText = phaseText;
      this._phaseEl.textContent = phaseText;
    }
    if (showOverdrive !== this._lastOverdrive) {
      this._lastOverdrive = showOverdrive;
      this.overdriveBtn.classList.toggle('hidden', !showOverdrive);
    }

    const hpPct = Math.round(Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) * 2) / 2;
    if (hpPct !== this._lastHpPct) {
      this._lastHpPct = hpPct;
      this._hpEl.style.width = `${hpPct}%`;
    }
    const stPct = Math.round(Math.min(100, boss.stagger || 0));
    if (stPct !== this._lastStaggerPct) {
      this._lastStaggerPct = stPct;
      this._staggerEl.style.width = `${stPct}%`;
    }
  }

  spawnDamageNumber(worldPos, amount, camera, isCrit = false) {
    if (!this._projVec) this._projVec = worldPos.clone();
    this._projVec.copy(worldPos).project(camera);
    if (this._projVec.z > 1) return;
    const x = (this._projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this._projVec.y * 0.5 + 0.5) * window.innerHeight;

    const slot = this._dmgPool[this._dmgCursor];
    this._dmgCursor = (this._dmgCursor + 1) % this._dmgPool.length;
    clearTimeout(slot.timer);
    const el = slot.el;
    el.className = isCrit ? 'dmg-pop crit' : 'dmg-pop';
    el.textContent = isCrit ? `${Math.round(amount)}!` : `${Math.round(amount)}`;
    el.style.left = `${x + (Math.random() - 0.5) * 26}px`;
    el.style.top = `${y - 18}px`;
    el.style.display = 'block';
    // Restart CSS keyframe cleanly without destroying DOM node
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    slot.timer = setTimeout(() => { el.style.display = 'none'; }, 820);
  }

  showVictoryScreen(worldState, bossesDefeated) {
    this._lastVisible = false;
    this.bossBar.classList.add('hidden');
    this.overdriveBtn.classList.add('hidden');
    const rewards = BALANCE_CONFIG.victoryRewards;
    const epilogueMap = {
      DEFEND_CIVILIANS: 'King Aldric shields Golden Kingdom civilians; Royal Mercy reigns.',
      SWIFT_SIEGE: 'King Aldric honors your lightning victory across the Ashen Frontier.',
      BALANCED_VICTORY: 'King Aldric leads a golden era of balanced Valor & Mercy.',
      TRUSTED_ALLY: 'King Aldric crowns the Champion savior of Gold Arena.',
    };
    const epilogue = epilogueMap[worldState.kingAldricFate] || epilogueMap.TRUSTED_ALLY;
    this.endgameRoot.innerHTML = `
      <div class="endgame-overlay">
        <div class="endgame-card" role="dialog" aria-label="Gold Arena Victory">
          <h1>REALM CONQUERED</h1>
          <div class="endgame-sub">GOLD ARENA VICTORY &middot; FINAL DEMON LORD DEFEATED</div>
          <div class="reward-grid">
            <div class="reward-box"><small>ROYAL TITLE</small><strong>${rewards.title}</strong></div>
            <div class="reward-box"><small>EARNED GOLD</small><strong>${worldState.gold} Gold</strong></div>
            <div class="reward-box"><small>MYTHIC LOOT</small><strong>${rewards.mythicLoot.join(', ')}</strong></div>
            <div class="reward-box"><small>GUARDIANS SLAIN</small><strong>${bossesDefeated}/3 Bosses</strong></div>
          </div>
          <p style="font-size:12px;color:#dbe3f0;margin-bottom:18px;">${epilogue}</p>
          <button class="enter-btn" id="return-lobby-btn" type="button"><span>RETURN TO SELECTION LOBBY</span></button>
        </div>
      </div>
    `;
    this.endgameRoot.querySelector('#return-lobby-btn').addEventListener('click', () => {
      window.location.reload();
    });
  }

  showDefeatScreen(worldState) {
    this._lastVisible = false;
    this.bossBar.classList.add('hidden');
    this.overdriveBtn.classList.add('hidden');
    const lostMercs = worldState.mercenaries.filter((m) => m.status === 'FALLEN_LOST').length;
    this.endgameRoot.innerHTML = `
      <div class="endgame-overlay">
        <div class="endgame-card defeat" role="dialog" aria-label="Champion Fallen">
          <h1>CHAMPION FALLEN</h1>
          <div class="endgame-sub">THE ABYSS PREVAILED &middot; FALLEN MERCENARIES: ${lostMercs}</div>
          <p style="font-size:13px;color:#dbe3f0;margin-bottom:18px;">The Divine Covenant weakens, yet the Gold Arena awaits your return.</p>
          <button class="enter-btn" id="retry-btn" type="button"><span>RETRY GOLD ARENA</span></button>
        </div>
      </div>
    `;
    this.endgameRoot.querySelector('#retry-btn').addEventListener('click', () => {
      window.location.reload();
    });
  }
}
