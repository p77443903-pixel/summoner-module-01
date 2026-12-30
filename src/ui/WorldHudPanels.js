import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { MERCENARY_ROSTER } from '../world/WorldState.js';

/**
 * SUMMONER — Module 01: Tactical Minimap, Region Banner, Royal NPC & Economy Modals
 * Preserves clean mobile-friendly HUD (zero debug buttons!).
 */

export class WorldHudPanels {
  constructor(worldState, callbacks = {}) {
    this.state = worldState;
    this.callbacks = callbacks;
    this.lastRegionLabel = '';
    this._bannerTimer = null;

    this._injectDOM();
  }

  _injectDOM() {
    const hud = document.getElementById('live-hud');
    if (!hud) return;

    // 1. Tactical World Minimap (Figure 6 cardinal geography)
    const mapWrap = document.createElement('div');
    mapWrap.className = 'world-minimap';
    mapWrap.innerHTML = `
      <canvas id="world-minimap-canvas" width="164" height="108" aria-label="Gold Arena Tactical Minimap"></canvas>
      <div class="minimap-caption">
        <span id="minimap-region">SACRED LANDS</span>
        <span id="minimap-step">W·C·E</span>
      </div>
    `;
    hud.appendChild(mapWrap);
    this.mapCanvas = mapWrap.querySelector('#world-minimap-canvas');
    this.mapCtx = this.mapCanvas.getContext('2d');
    this.mapRegionEl = mapWrap.querySelector('#minimap-region');

    // 2. Region Entry Title Banner
    this.banner = document.createElement('div');
    this.banner.className = 'region-banner';
    document.body.appendChild(this.banner);

    // 3. Contextual Interact Pill
    this.interactBtn = document.createElement('button');
    this.interactBtn.type = 'button';
    this.interactBtn.className = 'interact-pill hidden';
    this.interactBtn.id = 'world-interact-btn';
    this.interactBtn.addEventListener('click', () => {
      if (this._activeInteractable) {
        this.callbacks.onInteract?.(this._activeInteractable);
      }
    });
    hud.appendChild(this.interactBtn);

    // 4. Compact Mercenary Command Pill (DEC-008: Follow/Attack/Hold/Retreat)
    this.mercPill = document.createElement('div');
    this.mercPill.className = 'merc-cmd-pill hidden';
    this.mercPill.id = 'merc-cmd-pill';
    ['Follow', 'Attack', 'Hold', 'Retreat'].forEach((cmd) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = cmd.toUpperCase();
      b.dataset.cmd = cmd;
      if (cmd === 'Follow') b.classList.add('active');
      b.addEventListener('click', () => {
        this.state.setMercCommand(cmd);
        this.mercPill.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.cmd === cmd));
        this.callbacks.onToast?.(`MERCENARIES · ${cmd.toUpperCase()}`);
      });
      this.mercPill.appendChild(b);
    });
    hud.appendChild(this.mercPill);

    // 5. Modal container
    this.modalRoot = document.createElement('div');
    this.modalRoot.id = 'world-modal-root';
    document.body.appendChild(this.modalRoot);
  }

  setRegionLabel(label) {
    if (this.mapRegionEl) {
      const short = label.split('·')[0].trim().toUpperCase();
      this.mapRegionEl.textContent = short;
    }
    if (label && label !== this.lastRegionLabel) {
      this.lastRegionLabel = label;
      this.banner.textContent = label;
      this.banner.classList.add('visible');
      clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => this.banner.classList.remove('visible'), 2800);
    }
  }

  setActiveInteractable(item) {
    this._activeInteractable = item;
    if (item) {
      this.interactBtn.textContent = `${item.label}`;
      this.interactBtn.classList.remove('hidden');
    } else {
      this.interactBtn.classList.add('hidden');
    }
  }

  updateMercPillVisibility() {
    const hasMercs = this.state.getLivingMercs().length > 0;
    this.mercPill.classList.toggle('hidden', !hasMercs);
  }

  drawMinimap(playerPos, playerYaw, allies = []) {
    const ctx = this.mapCtx;
    if (!ctx) return;
    const W = 164, H = 108;
    const toX = (wx) => ((wx + 160) / 320) * W;
    const toY = (wz) => ((wz + 105) / 210) * H;

    ctx.clearRect(0, 0, W, H);
    // Cardinal Biome Terrain Map (matches Figure 6!)
    ctx.fillStyle = '#0c1f3f'; // North Frostfang sky/border base
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#dbeafe'; // North: Frostfang Mountains
    ctx.fillRect(0, 0, W, toY(-48));
    ctx.fillStyle = '#1e5b9e'; // South: Grand Sea
    ctx.fillRect(0, toY(42), W, H - toY(42));
    ctx.fillStyle = '#255246'; // West: Sacred Lands
    ctx.fillRect(0, toY(-48), toX(-48), toY(42) - toY(-48));
    ctx.fillStyle = '#8b733d'; // Center: Golden Kingdom
    ctx.fillRect(toX(-48), toY(-48), toX(24) - toX(-48), toY(42) - toY(-48));
    ctx.fillStyle = '#4f433d'; // Border: Ashen Frontier
    ctx.fillRect(toX(24), toY(-48), toX(70) - toX(24), toY(42) - toY(-48));
    ctx.fillStyle = '#3b0f14'; // East (separated): Demon Territory
    ctx.fillRect(toX(72), toY(-48), W - toX(72), toY(42) - toY(-48));

    // Molten chasm divider
    ctx.fillStyle = this.state.demonBridgeOpen ? '#f59e0b' : '#ef4444';
    ctx.fillRect(toX(69), toY(-42), 3, toY(28) - toY(-42));

    // Fog-of-war cover over East Demon Territory until Watchtower claimed or Bridge open!
    if (!this.state.watchtowerClaimed && !this.state.demonBridgeOpen) {
      ctx.fillStyle = 'rgba(7, 10, 18, 0.56)';
      ctx.fillRect(toX(74), toY(-48), W - toX(74), toY(42) - toY(-48));
    }

    // Active Mission Waypoint
    const wp = this.state.activeObjective.waypoint;
    if (wp) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toX(wp.x), toY(wp.z), 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Tiny compass N label
    ctx.fillStyle = '#f8f6f0';
    ctx.font = 'bold 8px Inter, sans-serif';
    ctx.fillText('N', 4, 9);
    ctx.fillText('W', 4, 58);
    ctx.fillText('E', W - 10, 58);
    ctx.fillText('S', 4, H - 4);

    // 3 Covenant Squadmates (cyan dots)
    ctx.fillStyle = '#60a5fa';
    for (const a of allies) {
      ctx.beginPath();
      ctx.arc(toX(a.pos.x), toY(a.pos.z), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Captain Arrow (gold!)
    const px = toX(playerPos.x);
    const py = toY(playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.sin(playerYaw), -Math.cos(playerYaw)));
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(0, -4.2);
    ctx.lineTo(3, 3);
    ctx.lineTo(-3, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  closeModal() {
    this.modalRoot.innerHTML = '';
  }

  openModal(html, bindFn) {
    this.modalRoot.innerHTML = `
      <div class="world-modal-backdrop" id="modal-backdrop">
        <div class="world-modal" role="dialog">
          ${html}
        </div>
      </div>
    `;
    this.modalRoot.querySelector('#modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') this.closeModal();
    });
    bindFn?.(this.modalRoot.querySelector('.world-modal'));
  }

  openNpcModal(npcId) {
    if (npcId === 'aldric') {
      this.openModal(
        `
        <h2>King Aldric Solvar</h2>
        <div class="modal-sub">WARRIOR KING &middot; FATE: ${this.state.kingAldricFate}</div>
        <p>"Champion, the Ashen Frontier holds by a thread. How shall Golden Kingdom spend its royal strength?"</p>
        <div class="modal-actions">
          <button class="modal-btn" data-choice="DEFEND_CIVILIANS">Shield the Civilians (+1 Merc Slot, +Mercy)</button>
          <button class="modal-btn" data-choice="SWIFT_SIEGE">Strike the Outpost Swiftly (+100 Gold, +Valor)</button>
          <button class="modal-btn" data-choice="BALANCED_VICTORY">Balance Victory &amp; Protection (+Valor &amp; +Mercy)</button>
          <button class="modal-btn close-btn" data-close="1">Close</button>
        </div>
        `,
        (root) => {
          root.querySelectorAll('[data-choice]').forEach((b) => {
            b.addEventListener('click', () => {
              this.state.chooseKingAldricPolicy(b.dataset.choice);
              this.callbacks.onStateChange?.(`KING ALDRIC · ${b.dataset.choice.replace('_', ' ')}`);
              this.closeModal();
            });
          });
          root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
        }
      );
    } else if (npcId === 'elara') {
      // HARD GUARDRAIL: Strictly Healing-Only! Never enters frontline combat.
      this.callbacks.onQueenHeal?.();
      this.openModal(
        `
        <h2>Queen Elara Solvar</h2>
        <div class="modal-sub">DIVINE HEALER &middot; SANCTUARY SUPPORT ONLY</div>
        <p>"Rest within the royal sanctuary. I cannot march into frontline battle, yet my blessing restores your entire Divine Covenant."</p>
        <div class="modal-actions">
          <button class="modal-btn close-btn" data-close="1">Thank the Queen (Squad Fully Restored)</button>
        </div>
        `,
        (root) => root.querySelector('[data-close]').addEventListener('click', () => this.closeModal())
      );
    } else if (npcId === 'seraphina') {
      // HARD GUARDRAIL: Commander NPC NEVER overrides player control!
      this.openModal(
        `
        <h2>Commander Seraphina</h2>
        <div class="modal-sub">ROYAL KNIGHT &middot; STANDING: ${this.state.seraphinaRelation}/100</div>
        <p>"Command remains solely yours, Captain. Eastward through the Golden Gate lies the Watchtower and three crimson ward-stones guarding the Obsidian Bridge — or seek the hidden southern aqueduct flank."</p>
        <div class="modal-actions">
          <button class="modal-btn close-btn" data-close="1">Understood, Commander</button>
        </div>
        `,
        (root) => root.querySelector('[data-close]').addEventListener('click', () => this.closeModal())
      );
    }
  }

  openForgeModal() {
    const cost = Math.round(
      BALANCE_CONFIG.economy.forgeUpgradeBaseCost *
        Math.pow(BALANCE_CONFIG.economy.forgeUpgradeScale, this.state.forgeLevel - 1)
    );
    this.openModal(
      `
      <h2>Royal Upgrade Forge</h2>
      <div class="modal-sub">HYBRID PREPARATION &middot; TIER ${this.state.forgeLevel}</div>
      <p>Temper your Royal Divine Sword and Arcane Dual Pistols using earned Gold. Next tier upgrade cost: <strong>${cost} Gold</strong>.</p>
      <div class="modal-actions">
        <button class="modal-btn" id="forge-up-btn">Upgrade Arsenal (${cost} Gold)</button>
        <button class="modal-btn close-btn" data-close="1">Leave Forge</button>
      </div>
      `,
      (root) => {
        root.querySelector('#forge-up-btn').addEventListener('click', () => {
          const res = this.state.upgradeForge();
          if (res.ok) {
            this.callbacks.onStateChange?.(`FORGE UPGRADED · TIER ${res.newLevel}`);
          } else {
            this.callbacks.onToast?.(`NEED ${res.cost} GOLD`);
          }
          this.closeModal();
        });
        root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
      }
    );
  }

  openGuildAndCouncilModal() {
    const activeCount = this.state.getLivingMercs().length;
    const shortCost = BALANCE_CONFIG.economy.shortTermContractCost;
    const extCost = BALANCE_CONFIG.economy.extendedContractCost;
    const rows = MERCENARY_ROSTER.map(
      (m) => `
      <div class="merc-row">
        <div class="merc-row-info">
          <strong>${m.name}</strong>
          <small>${m.role}</small>
        </div>
        <div class="merc-row-btns">
          <button type="button" data-hire="${m.id}" data-type="short">Short (${shortCost}g)</button>
          <button type="button" data-hire="${m.id}" data-type="extended">Ext (${extCost}g)</button>
        </div>
      </div>`
    ).join('');

    this.openModal(
      `
      <h2>Mercenary Guild &amp; Royal Council</h2>
      <div class="modal-sub">COMPANION SLOTS: ${activeCount}/${this.state.companionSlots} &middot; GOLD: ${this.state.gold}</div>
      ${rows}
      <div style="margin-top:12px;">
        <div class="council-meter">
          <label><span>Valor Faction Approval</span><span>${this.state.royalCouncil.valorApproval}%</span></label>
          <div class="track"><div class="fill" style="width:${this.state.royalCouncil.valorApproval}%"></div></div>
        </div>
        <div class="council-meter">
          <label><span>Mercy Faction Approval</span><span>${this.state.royalCouncil.mercyApproval}%</span></label>
          <div class="track"><div class="fill" style="width:${this.state.royalCouncil.mercyApproval}%"></div></div>
        </div>
      </div>
      <div class="modal-actions" style="margin-top:10px;">
        <button class="modal-btn close-btn" data-close="1">Close</button>
      </div>
      `,
      (root) => {
        root.querySelectorAll('[data-hire]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tpl = MERCENARY_ROSTER.find((t) => t.id === btn.dataset.hire);
            const res = this.state.hireMercenary(tpl, btn.dataset.type);
            if (res.ok) {
              this.updateMercPillVisibility();
              this.callbacks.onStateChange?.(`HIRED ${tpl.name.toUpperCase()} (${btn.dataset.type.toUpperCase()})`);
              this.openGuildAndCouncilModal();
            } else if (res.reason === 'slots_full') {
              this.callbacks.onToast?.('ALL COMPANION SLOTS FULL');
            } else {
              this.callbacks.onToast?.(`NEED ${res.cost} GOLD`);
            }
          });
        });
        root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
      }
    );
  }
}
