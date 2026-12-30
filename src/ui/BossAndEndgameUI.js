import { BALANCE_CONFIG } from '../config/balanceConfig.js';

/**
 * SUMMONER — Module 01: Cinematic Boss Bar, Final Divine Covenant Overdrive,
 * Floating Damage Numbers & AAA Victory / Defeat Endgame Screens
 */

export class BossAndEndgameUI {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this._injectDOM();
  }

  _injectDOM() {
    // 1. Boss Bar (top-center)
    this.bossBar = document.createElement('div');
    this.bossBar.className = 'boss-hud-wrap hidden';
    this.bossBar.id = 'boss-hud-wrap';
    this.bossBar.innerHTML = `
      <div class="boss-hud-header">
        <strong id="boss-name-label">FINAL DEMON LORD</strong>
        <span id="boss-phase-label">PHASE 1/4</span>
      </div>
      <div class="boss-hp-track"><div class="boss-hp-fill" id="boss-hp-fill" style="width:100%"></div></div>
      <div class="boss-stagger-track"><div class="boss-stagger-fill" id="boss-stagger-fill" style="width:0%"></div></div>
    `;
    document.body.appendChild(this.bossBar);

    // 2. Final Divine Covenant Overdrive Button (Phase 4 Climax!)
    this.overdriveBtn = document.createElement('button');
    this.overdriveBtn.type = 'button';
    this.overdriveBtn.id = 'final-covenant-btn';
    this.overdriveBtn.className = 'overdrive-btn hidden';
    this.overdriveBtn.textContent = 'ACTIVATE FINAL DIVINE COVENANT (4/4)';
    this.overdriveBtn.addEventListener('click', () => {
      this.overdriveBtn.classList.add('hidden');
      this.callbacks.onFinalCovenant?.();
    });
    document.body.appendChild(this.overdriveBtn);

    // 3. Damage numbers layer
    this.dmgLayer = document.createElement('div');
    this.dmgLayer.className = 'dmg-pop-layer';
    document.body.appendChild(this.dmgLayer);

    // 4. Victory / Defeat overlay root
    this.endgameRoot = document.createElement('div');
    this.endgameRoot.id = 'endgame-root';
    document.body.appendChild(this.endgameRoot);
  }

  updateBossHud(boss, bossesDefeatedCount = 0) {
    if (!boss || !boss.alive) {
      this.bossBar.classList.add('hidden');
      this.overdriveBtn.classList.add('hidden');
      return;
    }
    this.bossBar.classList.remove('hidden');
    const nameEl = this.bossBar.querySelector('#boss-name-label');
    const phaseEl = this.bossBar.querySelector('#boss-phase-label');
    const hpEl = this.bossBar.querySelector('#boss-hp-fill');
    const stEl = this.bossBar.querySelector('#boss-stagger-fill');

    const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    nameEl.textContent = boss.name.toUpperCase();
    if (boss.id === 'finalDemonLord') {
      const barrierTxt = bossesDefeatedCount > 0 ? ` · BARRIER -${bossesDefeatedCount * 16}%` : '';
      phaseEl.textContent = `PHASE ${boss.phase}/4${barrierTxt}`;
      const showOverdrive = boss.phase === 4 && boss.hp / boss.maxHp <= BALANCE_CONFIG.bosses.finalDemonLord.finalCovenantTriggerHpRatio;
      this.overdriveBtn.classList.toggle('hidden', !showOverdrive);
    } else {
      phaseEl.textContent = boss.staggered ? 'STAGGERED!' : 'GUARDIAN BOSS';
      this.overdriveBtn.classList.add('hidden');
    }
    hpEl.style.width = `${pct}%`;
    stEl.style.width = `${Math.min(100, boss.stagger || 0)}%`;
  }

  spawnDamageNumber(worldPos, amount, camera, isCrit = false) {
    const v = worldPos.clone().project(camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('span');
    el.className = isCrit ? 'dmg-pop crit' : 'dmg-pop';
    el.textContent = isCrit ? `${Math.round(amount)}!` : `${Math.round(amount)}`;
    el.style.left = `${x + (Math.random() - 0.5) * 24}px`;
    el.style.top = `${y - 16}px`;
    this.dmgLayer.appendChild(el);
    setTimeout(() => el.remove(), 840);
  }

  showVictoryScreen(worldState, bossesDefeated) {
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
