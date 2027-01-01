import { BALANCE_CONFIG } from '../config/balanceConfig.js';
import { MERCENARY_ROSTER } from '../world/WorldState.js';
import { getTerrainHeight, WORLD_LANDMARKS } from '../world/WorldTerrain.js';

/**
 * SUMMONER — Module 01: Illustrated Fantasy Tactical Minimap + Full World Map Modal
 *  - Pre-renders a rich 512x512 offscreen <canvas> terrain map from actual heightmap contours:
 *    Frostfang ridge hachures (North), Grand Sea wave texture (South), winding stone roads,
 *    rivers/waterfalls, Golden Kingdom circular citadel icon, Ashen Frontier 60u wall line,
 *    and Demon Fortress horned obsidian emblem (East).
 *  - Tap minimap to expand Full World Map modal!
 *  - Includes clean Skip button for cinematic 6-Step GOD Temple Ritual.
 */

export class WorldHudPanels {
  constructor(worldState, callbacks = {}) {
    this.state = worldState;
    this.callbacks = callbacks;
    this.lastRegionLabel = '';
    this._bannerTimer = null;

    this._baseMapCanvas = this._renderIllustratedBaseMap(512, 340);
    this._injectDOM();
  }

  _renderIllustratedBaseMap(W, H) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const toX = (wx) => ((wx + 500) / 1000) * W;
    const toY = (wz) => ((wz + 500) / 1000) * H;

    // 1. Sample real 1000x1000 heightmap contours & hill-shading!
    const img = ctx.createImageData(W, H);
    const data = img.data;
    for (let py = 0; py < H; py++) {
      const wz = (py / H) * 1000 - 500;
      for (let px = 0; px < W; px++) {
        const wx = (px / W) * 1000 - 500;
        const h = getTerrainHeight(wx, wz);
        const hE = getTerrainHeight(wx + 6, wz);
        const hN = getTerrainHeight(wx, wz - 6);
        const shade = Math.max(-0.35, Math.min(0.35, (hE - hN) * 0.015));

        let r = 36, g = 66, b = 44; // Sacred deep emerald
        if (wz > 240 || h < -2) {
          r = 15; g = 41; b = 74; // Grand Sea deep sapphire
        } else if (wx < -180) {
          r = 32; g = 62; b = 44;
        } else if (wx < 146) {
          r = 92; g = 82; b = 58; // Golden Kingdom warm slate/sandstone
        } else if (wx < 244) {
          r = 56; g = 49; b = 46; // Ashen Frontier volcanic ash
        } else {
          r = 34; g = 21; b = 26; // Demon Territory obsidian
        }

        // Rocky & snow-capped Frostfang contours
        if (h > 42 && wx < 250) { r = 88; g = 92; b = 104; }
        if (h > 92 && wx < 250) { r = 198; g = 212; b = 226; }

        // Subtle topographic contour lines
        const band = Math.abs((h % 14) - 7) < 0.7;
        const mul = (1 + shade) * (band ? 0.86 : 1.0);
        const i = (py * W + px) * 4;
        data[i] = Math.max(0, Math.min(255, r * mul));
        data[i + 1] = Math.max(0, Math.min(255, g * mul));
        data[i + 2] = Math.max(0, Math.min(255, b * mul));
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // 2. Winding Sea Wave Highlights & Shoreline Foam
    ctx.strokeStyle = 'rgba(130, 185, 232, 0.35)';
    ctx.lineWidth = 1.2;
    for (let y = toY(255); y < H; y += 14) {
      ctx.beginPath();
      for (let x = 0; x < W; x += 24) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 12, y - 3, x + 24, y);
      }
      ctx.stroke();
    }

    // 3. Celestial Waterfall River (Sacred Lands)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(toX(-365), toY(-150));
    ctx.quadraticCurveTo(toX(-350), toY(-95), toX(-320), toY(-30));
    ctx.stroke();

    // 4. Molten Chasm Lava Divider (Ashen <-> Demon)
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(toX(248), toY(-220));
    ctx.lineTo(toX(248), toY(110));
    ctx.stroke();

    // 5. Winding Dirt/Stone Royal Highway (GOD Temple -> Golden Kingdom -> Golden Gate -> Demon Fortress)
    ctx.strokeStyle = '#d4a446';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(toX(WORLD_LANDMARKS.godTemple.x), toY(WORLD_LANDMARKS.godTemple.z));
    for (let x = -260; x <= 235; x += 20) {
      ctx.lineTo(toX(x), toY(Math.sin(x * 0.008) * 18));
    }
    ctx.lineTo(toX(WORLD_LANDMARKS.demonFortressGate.x), toY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // 6. Colossal 60u Ashen Frontier Fortified Wall Line
    ctx.strokeStyle = '#e6be6a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(toX(146), toY(-220));
    ctx.lineTo(toX(146), toY(205));
    ctx.stroke();

    // 7. Ornate Landmark Emblems (Figure 6!)
    // Golden Kingdom Circular Walled Citadel
    const gx = toX(WORLD_LANDMARKS.goldenKingdom.x), gy = toY(WORLD_LANDMARKS.goldenKingdom.z);
    ctx.fillStyle = 'rgba(212, 164, 70, 0.35)';
    ctx.strokeStyle = '#f4d383';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(gx, gy, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // GOD Temple Star Emblem
    const tx = toX(WORLD_LANDMARKS.godTemple.x), ty = toY(WORLD_LANDMARKS.godTemple.z);
    ctx.fillStyle = '#60a5fa'; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Demon Fortress Horned Obsidian Emblem
    const fx = toX(398), fy = toY(0);
    ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(fx, fy - 12); ctx.lineTo(fx + 10, fy + 8); ctx.lineTo(fx - 10, fy + 8); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Subtle Region Calligraphy Labels on Full Map Canvas
    ctx.font = 'bold 13px Cinzel, Georgia, serif';
    ctx.fillStyle = 'rgba(248, 246, 240, 0.88)';
    ctx.textAlign = 'center';
    ctx.fillText('FROSTFANG MOUNTAINS', W * 0.48, 28);
    ctx.fillText('GRAND SEA', W * 0.48, H - 14);
    ctx.font = 'bold 11px Cinzel, Georgia, serif';
    ctx.fillText('SACRED LANDS', toX(-320), toY(145));
    ctx.fillText('GOLDEN KINGDOM', gx, gy + 34);
    ctx.fillText('ASHEN', toX(194), toY(-120));
    ctx.fillText('DEMON REALM', toX(340), toY(140));

    return c;
  }

  _injectDOM() {
    const hud = document.getElementById('live-hud');
    if (!hud) return;

    // 1. Illustrated Tactical Minimap (Tap to expand Full World Map!)
    const mapWrap = document.createElement('div');
    mapWrap.className = 'world-minimap';
    mapWrap.style.cursor = 'pointer';
    mapWrap.title = 'Tap to expand Full Gold Arena Map';
    mapWrap.innerHTML = `
      <canvas id="world-minimap-canvas" width="176" height="116" aria-label="Gold Arena Illustrated Tactical Minimap"></canvas>
      <div class="minimap-caption">
        <span id="minimap-region">SACRED LANDS</span>
        <span>MAP ⤢</span>
      </div>
    `;
    mapWrap.addEventListener('click', () => this.openFullWorldMapModal());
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
      if (this._activeInteractable) this.callbacks.onInteract?.(this._activeInteractable);
    });
    hud.appendChild(this.interactBtn);

    // 4. Clean Skip Ritual Button (shown only during 10s cinematic GOD Temple ritual)
    this.skipRitualBtn = document.createElement('button');
    this.skipRitualBtn.type = 'button';
    this.skipRitualBtn.id = 'skip-ritual-btn';
    this.skipRitualBtn.className = 'interact-pill hidden';
    this.skipRitualBtn.style.bottom = '46px';
    this.skipRitualBtn.textContent = 'SKIP RITUAL ›';
    this.skipRitualBtn.addEventListener('click', () => this.callbacks.onSkipRitual?.());
    document.body.appendChild(this.skipRitualBtn);

    // 5. Compact Mercenary Command Pill
    this.mercPill = document.createElement('div');
    this.mercPill.className = 'merc-cmd-pill hidden';
    this.mercPill.id = 'merc-cmd-pill';
    ['Follow', 'Attack', 'Hold', 'Retreat'].forEach((cmd) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = cmd.toUpperCase(); b.dataset.cmd = cmd;
      if (cmd === 'Follow') b.classList.add('active');
      b.addEventListener('click', () => {
        this.state.setMercCommand(cmd);
        this.mercPill.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.cmd === cmd));
        this.callbacks.onToast?.(`MERCENARIES · ${cmd.toUpperCase()}`);
      });
      this.mercPill.appendChild(b);
    });
    hud.appendChild(this.mercPill);

    // 6. Modal container
    this.modalRoot = document.createElement('div');
    this.modalRoot.id = 'world-modal-root';
    document.body.appendChild(this.modalRoot);
  }

  setRitualSkipVisible(show) {
    this.skipRitualBtn?.classList.toggle('hidden', !show);
  }

  setRegionLabel(label) {
    if (this.mapRegionEl) this.mapRegionEl.textContent = label.split('·')[0].trim().toUpperCase();
    if (label && label !== this.lastRegionLabel) {
      this.lastRegionLabel = label;
      this.banner.textContent = label;
      this.banner.classList.add('visible');
      clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => this.banner.classList.remove('visible'), 2800);
    }
  }

  setActiveInteractable(item) {
    const nextId = item ? item.id : null;
    if (this._lastInteractId === nextId) {
      this._activeInteractable = item;
      return;
    }
    this._lastInteractId = nextId;
    this._activeInteractable = item;
    if (item) {
      this.interactBtn.textContent = item.label;
      this.interactBtn.classList.remove('hidden');
    } else {
      this.interactBtn.classList.add('hidden');
    }
  }

  updateMercPillVisibility() {
    this.mercPill.classList.toggle('hidden', this.state.getLivingMercs().length === 0);
  }

  _drawOverlayMarkers(ctx, W, H, playerPos, playerYaw, allies = [], bosses = []) {
    const toX = (wx) => ((wx + 500) / 1000) * W;
    const toY = (wz) => ((wz + 500) / 1000) * H;

    // Active Boss Skull Dots
    for (const b of bosses) {
      if (!b.alive) continue;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(toX(b.pos.x), toY(b.pos.z), W > 250 ? 5.2 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Objective Waypoint
    const wp = this.state.activeObjective.waypoint;
    if (wp) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = W > 250 ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.arc(toX(wp.x), toY(wp.z), W > 250 ? 9 : 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3 Squadmate Dots
    ctx.fillStyle = '#60a5fa';
    for (const a of allies) {
      ctx.beginPath();
      ctx.arc(toX(a.pos.x), toY(a.pos.z), W > 250 ? 3.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Directional Arrow Cone
    const px = toX(playerPos.x), py = toY(playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.sin(playerYaw), -Math.cos(playerYaw)));
    ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, W > 250 ? 22 : 13, -Math.PI * 0.72, -Math.PI * 0.28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.moveTo(0, W > 250 ? -7 : -4.5); ctx.lineTo(W > 250 ? 5 : 3.2, W > 250 ? 5 : 3.2); ctx.lineTo(W > 250 ? -5 : -3.2, W > 250 ? 5 : 3.2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawMinimap(playerPos, playerYaw, allies = [], bosses = []) {
    const ctx = this.mapCtx;
    if (!ctx) return;
    const W = 176, H = 116;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this._baseMapCanvas, 0, 0, W, H);

    // Subtle fog cover east of chasm until Watchtower or Bridge opens
    if (!this.state.watchtowerClaimed && !this.state.demonBridgeOpen) {
      ctx.fillStyle = 'rgba(7, 10, 18, 0.48)';
      ctx.fillRect((252 + 500) / 1000 * W, 0, W, H);
    }

    // Crisp N/E/S/W compass ticks
    ctx.fillStyle = '#f8f6f0';
    ctx.font = 'bold 8px Inter, sans-serif';
    ctx.fillText('N', W * 0.5 - 3, 9);
    ctx.fillText('W', 4, H * 0.5 + 3);
    ctx.fillText('E', W - 10, H * 0.5 + 3);
    ctx.fillText('S', W * 0.5 - 3, H - 3);

    this._drawOverlayMarkers(ctx, W, H, playerPos, playerYaw, allies, bosses);
    this._lastMapState = { playerPos: playerPos.clone(), playerYaw, allies, bosses };
  }

  openFullWorldMapModal() {
    this.openModal(
      `
      <h2>Gold Arena — Tactical World Map</h2>
      <div class="modal-sub">1000 &times; 1000 OPEN WORLD &middot; OBJECTIVE: ${this.state.activeObjective.title.toUpperCase()}</div>
      <canvas id="full-world-map-canvas" width="512" height="340" style="width:100%;height:auto;border-radius:10px;border:1px solid #d4a446;margin-bottom:10px;"></canvas>
      <div class="modal-actions">
        <button class="modal-btn close-btn" data-close="1">Close Map</button>
      </div>
      `,
      (root) => {
        const fc = root.querySelector('#full-world-map-canvas');
        const fctx = fc.getContext('2d');
        fctx.drawImage(this._baseMapCanvas, 0, 0);
        if (this._lastMapState) {
          this._drawOverlayMarkers(fctx, 512, 340, this._lastMapState.playerPos, this._lastMapState.playerYaw, this._lastMapState.allies, this._lastMapState.bosses);
        }
        root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
      }
    );
  }

  closeModal() { this.modalRoot.innerHTML = ''; }

  openModal(html, bindFn) {
    this.modalRoot.innerHTML = `<div class="world-modal-backdrop" id="modal-backdrop"><div class="world-modal" role="dialog">${html}</div></div>`;
    this.modalRoot.querySelector('#modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') this.closeModal();
    });
    bindFn?.(this.modalRoot.querySelector('.world-modal'));
  }

  openNpcModal(npcId) {
    if (npcId === 'aldric') {
      this.openModal(
        `<h2>King Aldric Solvar</h2><div class="modal-sub">WARRIOR KING &middot; FATE: ${this.state.kingAldricFate}</div>
        <p>"Champion, the Ashen Frontier holds by a thread. How shall Golden Kingdom spend its royal strength?"</p>
        <div class="modal-actions">
          <button class="modal-btn" data-choice="DEFEND_CIVILIANS">Shield the Civilians (+1 Merc Slot, +Mercy)</button>
          <button class="modal-btn" data-choice="SWIFT_SIEGE">Strike the Outpost Swiftly (+100 Gold, +Valor)</button>
          <button class="modal-btn" data-choice="BALANCED_VICTORY">Balance Victory &amp; Protection (+Valor &amp; +Mercy)</button>
          <button class="modal-btn close-btn" data-close="1">Close</button>
        </div>`,
        (root) => {
          root.querySelectorAll('[data-choice]').forEach((b) => b.addEventListener('click', () => {
            this.state.chooseKingAldricPolicy(b.dataset.choice);
            this.callbacks.onStateChange?.(`KING ALDRIC · ${b.dataset.choice.replace('_', ' ')}`);
            this.closeModal();
          }));
          root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
        }
      );
    } else if (npcId === 'elara') {
      this.callbacks.onQueenHeal?.();
      this.openModal(
        `<h2>Queen Elara Solvar</h2><div class="modal-sub">DIVINE HEALER &middot; SANCTUARY SUPPORT ONLY</div>
        <p>"Rest within the royal sanctuary. I never march to frontline battle, yet my blessing restores your entire Divine Covenant."</p>
        <div class="modal-actions"><button class="modal-btn close-btn" data-close="1">Thank the Queen (Squad Restored)</button></div>`,
        (root) => root.querySelector('[data-close]').addEventListener('click', () => this.closeModal())
      );
    } else if (npcId === 'seraphina') {
      this.openModal(
        `<h2>Commander Seraphina</h2><div class="modal-sub">ROYAL KNIGHT &middot; STANDING: ${this.state.seraphinaRelation}/100</div>
        <p>"Command remains solely yours, Captain. Eastward through the 60-unit Golden Gate lies the Watchtower, Demon Outpost, and the hidden southern canyon flank."</p>
        <div class="modal-actions"><button class="modal-btn close-btn" data-close="1">Understood, Commander</button></div>`,
        (root) => root.querySelector('[data-close]').addEventListener('click', () => this.closeModal())
      );
    }
  }

  openForgeModal() {
    const cost = Math.round(BALANCE_CONFIG.economy.forgeUpgradeBaseCost * Math.pow(BALANCE_CONFIG.economy.forgeUpgradeScale, this.state.forgeLevel - 1));
    this.openModal(
      `<h2>Royal Upgrade Forge</h2><div class="modal-sub">HYBRID PREPARATION &middot; TIER ${this.state.forgeLevel}</div>
      <p>Temper your Royal Divine Sword and Arcane Dual Pistols. Next upgrade: <strong>${cost} Gold</strong>.</p>
      <div class="modal-actions">
        <button class="modal-btn" id="forge-up-btn">Upgrade Arsenal (${cost} Gold)</button>
        <button class="modal-btn close-btn" data-close="1">Leave Forge</button>
      </div>`,
      (root) => {
        root.querySelector('#forge-up-btn').addEventListener('click', () => {
          const res = this.state.upgradeForge();
          if (res.ok) this.callbacks.onStateChange?.(`FORGE UPGRADED · TIER ${res.newLevel}`);
          else this.callbacks.onToast?.(`NEED ${res.cost} GOLD`);
          this.closeModal();
        });
        root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
      }
    );
  }

  openGuildAndCouncilModal() {
    const activeCount = this.state.getLivingMercs().length;
    const sc = BALANCE_CONFIG.economy.shortTermContractCost;
    const ec = BALANCE_CONFIG.economy.extendedContractCost;
    const rows = MERCENARY_ROSTER.map((m) => `
      <div class="merc-row">
        <div class="merc-row-info"><strong>${m.name}</strong><small>${m.role}</small></div>
        <div class="merc-row-btns">
          <button type="button" data-hire="${m.id}" data-type="short">Short (${sc}g)</button>
          <button type="button" data-hire="${m.id}" data-type="extended">Ext (${ec}g)</button>
        </div>
      </div>`).join('');
    this.openModal(
      `<h2>Mercenary Guild &amp; Royal Council</h2>
      <div class="modal-sub">SLOTS: ${activeCount}/${this.state.companionSlots} &middot; GOLD: ${this.state.gold}</div>
      ${rows}
      <div style="margin-top:12px;">
        <div class="council-meter"><label><span>Valor Approval</span><span>${this.state.royalCouncil.valorApproval}%</span></label><div class="track"><div class="fill" style="width:${this.state.royalCouncil.valorApproval}%"></div></div></div>
        <div class="council-meter"><label><span>Mercy Approval</span><span>${this.state.royalCouncil.mercyApproval}%</span></label><div class="track"><div class="fill" style="width:${this.state.royalCouncil.mercyApproval}%"></div></div></div>
      </div>
      <div class="modal-actions" style="margin-top:10px;"><button class="modal-btn close-btn" data-close="1">Close</button></div>`,
      (root) => {
        root.querySelectorAll('[data-hire]').forEach((btn) => btn.addEventListener('click', () => {
          const tpl = MERCENARY_ROSTER.find((t) => t.id === btn.dataset.hire);
          const res = this.state.hireMercenary(tpl, btn.dataset.type);
          if (res.ok) { this.updateMercPillVisibility(); this.callbacks.onStateChange?.(`HIRED ${tpl.name.toUpperCase()}`); this.openGuildAndCouncilModal(); }
          else if (res.reason === 'slots_full') this.callbacks.onToast?.('ALL COMPANION SLOTS FULL');
          else this.callbacks.onToast?.(`NEED ${res.cost} GOLD`);
        }));
        root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
      }
    );
  }

  openSettingsModal(debugEnabled = false, onToggleDebug = null) {
    this.openModal(
      `<h2>Settings</h2>
      <div class="modal-sub">DISPLAY &amp; PERFORMANCE OPTIONS</div>
      <div class="merc-row" style="margin-bottom:14px;">
        <div class="merc-row-info">
          <strong>Debug Metrics Overlay</strong>
          <small style="color:var(--muted);">Show FPS, Draw Calls &amp; BVH collider count</small>
        </div>
        <div class="merc-row-btns">
          <button type="button" id="toggle-debug-metrics-btn" style="min-width:68px;">${debugEnabled ? 'ON' : 'OFF'}</button>
        </div>
      </div>
      <div class="modal-actions">
        <button class="modal-btn close-btn" data-close="1">Close</button>
      </div>`,
      (root) => {
        let state = !!debugEnabled;
        const btn = root.querySelector('#toggle-debug-metrics-btn');
        btn.addEventListener('click', () => {
          state = !state;
          btn.textContent = state ? 'ON' : 'OFF';
          onToggleDebug?.(state);
        });
        root.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
      }
    );
  }
}
