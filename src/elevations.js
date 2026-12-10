import { ELEC_CATALOG } from './constants.js';
import { $, clamp, escapeHtml, svgEl } from './utils.js';
import { getColumnFaceY } from './geometry.js';
import { state, getActivePreset, getActiveFinishes } from './state.js';
import { renderPlanSVG } from './plan2d.js';

export function renderElevationsSVG(svgTarget) {
  if (!svgTarget || !state.config) return;
  const { room } = state.config;
  const preset = getActivePreset();
  const L = room.length;
  const W = room.width;
  const H = room.height;
  const S = 78; // px per meter in elevations

  const part = preset.partition;
  const hasPartitionElec = Boolean(
    part && part.type !== 'none' && (preset.electrical || []).some((e) => e.wall === 'partition')
  );
  const partLen = hasPartitionElec ? getColumnFaceY(room, clamp(part.x, 1.5, L - 1.5)) : 0;

  const walls = [
    { id: 'top', title: `WALL A — Top Straight Wall (0 → ${L.toFixed(2)} m)`, len: L, x: 48, y: 38 },
    { id: 'bottom', title: `WALL B — Bottom Stepped Column Wall (0 → ${L.toFixed(2)} m)`, len: L, x: 48 + L * S + 70, y: 38 },
    { id: 'left', title: `WALL C — Left Door Wall (0 → ${W.toFixed(2)} m)`, len: W, x: 48, y: 38 + H * S + 78 },
    { id: 'right', title: `WALL D — Right Window Wall (0 → ${W.toFixed(2)} m)`, len: W, x: 48 + L * S + 70, y: 38 + H * S + 78 }
  ];

  if (hasPartitionElec) {
    walls.push({
      id: 'partition',
      title: `WALL E — Interior Partition @ ${part.x.toFixed(2)} m (0 → ${partLen.toFixed(2)} m)`,
      len: partLen,
      x: 48,
      y: 38 + (H * S + 78) * 2
    });
  }

  const totalW = 48 + L * S + 70 + L * S + 40;
  const rowCount = hasPartitionElec ? 3 : 2;
  const totalH = 38 + rowCount * (H * S) + (rowCount - 1) * 78 + 56;
  svgTarget.innerHTML = '';
  svgTarget.setAttribute('viewBox', `0 0 ${totalW} ${totalH}`);

  const dark = svgTarget.id === 'elevations-svg' && state.theme === 'dark';
  const spWalls = (preset.soundproofing && preset.soundproofing.walls) || [];

  for (const w of walls) {
    const g = svgEl('g', {}, svgTarget);
    const title = svgEl('text', {
      x: w.x, y: w.y - 12, 'font-size': 13, 'font-weight': '700',
      fill: dark ? '#e2e8f0' : '#1f2937'
    }, g);
    const spBadge = spWalls.includes(w.id) ? '  [SOUNDPROOFED SURFACE: 50mm Rockwool + 2×Gypsum]' : '';
    title.textContent = w.title + spBadge;

    svgEl('rect', {
      x: w.x, y: w.y, width: w.len * S, height: H * S,
      fill: w.id === 'partition' ? '#eef4f7' : (getActiveFinishes(preset).wallColor || '#E8E2D5'),
      stroke: '#1f2937', 'stroke-width': 2
    }, g);

    if (w.id === 'bottom') {
      const bottomBeam = (room.beams || []).find((b) => b.id === 'beam-bottom');
      const drop = bottomBeam ? bottomBeam.drop : 0.26;
      svgEl('rect', {
        x: w.x, y: w.y, width: w.len * S, height: drop * S,
        fill: '#d6cfc2', stroke: '#6b7280', 'stroke-width': 1, 'stroke-dasharray': '4,3'
      }, g);
      for (const col of room.columns || []) {
        svgEl('rect', {
          x: w.x + col.x * S, y: w.y, width: col.w * S, height: H * S,
          fill: '#cbbba4', 'fill-opacity': 0.55, stroke: '#4b5563', 'stroke-width': 1.2
        }, g);
      }
    } else if (w.id === 'left') {
      const d = room.door;
      svgEl('rect', {
        x: w.x + d.offsetFromTop * S,
        y: w.y + (H - d.height) * S,
        width: d.width * S,
        height: d.height * S,
        fill: '#9a6f48', stroke: '#3f2a17', 'stroke-width': 1.8
      }, g);
      const dt = svgEl('text', {
        x: w.x + (d.offsetFromTop + d.width / 2) * S,
        y: w.y + (H - d.height / 2) * S,
        'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'font-weight': '700'
      }, g);
      dt.textContent = `DOOR ${d.width.toFixed(2)}×${d.height.toFixed(2)}m`;
    } else if (w.id === 'right') {
      const win = room.window;
      const winX = w.x + win.offsetFromTop * S;
      const winY = w.y + (H - win.sillHeight - win.height) * S;
      const winW = win.width * S;
      const winH = win.height * S;
      svgEl('rect', {
        x: winX, y: winY, width: winW, height: winH,
        fill: '#dbeafe', stroke: '#1e3a8a', 'stroke-width': 2
      }, g);
      for (const r of [0.19, 0.50, 0.81]) {
        const mx = winX + r * winW;
        svgEl('line', { x1: mx, y1: winY, x2: mx, y2: winY + winH, stroke: '#1e3a8a', 'stroke-width': 1.2 }, g);
      }
      const ty = w.y + (H - (win.sillHeight + win.height * 0.72)) * S;
      svgEl('line', { x1: winX, y1: ty, x2: winX + winW, y2: ty, stroke: '#1e3a8a', 'stroke-width': 1.2 }, g);
      const wt = svgEl('text', {
        x: winX + winW / 2,
        y: winY + winH * 0.6,
        'text-anchor': 'middle', fill: '#1e3a8a', 'font-size': 11, 'font-weight': '700'
      }, g);
      wt.textContent = `WINDOW ${win.width.toFixed(2)}×${win.height.toFixed(2)}m (Sill ${win.sillHeight.toFixed(2)}m)`;
    } else if (w.id === 'partition' && part) {
      if (part.type === 'fixed-glass' || part.type === 'glass-brick') {
        const doorZ = clamp(part.doorY ?? 0.25, 0.1, w.len - 1.0);
        const doorW = part.doorWidth ?? 0.85;
        const doorH = Math.min(2.21, H - 0.05);
        svgEl('rect', {
          x: w.x + doorZ * S,
          y: w.y + (H - doorH) * S,
          width: doorW * S,
          height: doorH * S,
          fill: part.doorFrosted ? '#bae6fd' : '#9a6f48',
          stroke: '#3f2a17', 'stroke-width': 1.6
        }, g);
        const pDoorTxt = svgEl('text', {
          x: w.x + (doorZ + doorW / 2) * S,
          y: w.y + (H - doorH / 2) * S,
          'text-anchor': 'middle', fill: part.doorFrosted ? '#1e3a8a' : '#fff', 'font-size': 10, 'font-weight': '700'
        }, g);
        pDoorTxt.textContent = `DOOR ${doorW.toFixed(2)}m`;

        const glassStart = doorZ + doorW + 0.05;
        if (w.len - glassStart > 0.1) {
          svgEl('rect', {
            x: w.x + glassStart * S, y: w.y,
            width: (w.len - glassStart) * S, height: H * S,
            fill: '#dbeafe', 'fill-opacity': 0.55, stroke: '#475569', 'stroke-width': 1.2
          }, g);
        }
      }
    }

    if ((w.id === 'top' || w.id === 'bottom') && part && part.type !== 'none') {
      const pxPart = w.x + part.x * S;
      svgEl('line', {
        x1: pxPart, y1: w.y, x2: pxPart, y2: w.y + H * S,
        stroke: '#1d4ed8', 'stroke-width': 2, 'stroke-dasharray': '6,3'
      }, g);
    }

    const affFill = dark ? '#9ca3af' : '#4b5563';
    const fl = svgEl('text', { x: w.x - 6, y: w.y + H * S, 'text-anchor': 'end', 'font-size': 10, fill: affFill }, g);
    fl.textContent = '0.00';
    const cl = svgEl('text', { x: w.x - 6, y: w.y + 8, 'text-anchor': 'end', 'font-size': 10, fill: affFill }, g);
    cl.textContent = `${H.toFixed(2)}m`;

    const pts = (preset.electrical || []).filter((e) => e.wall === w.id);
    for (const item of pts) {
      const ix = w.x + clamp(item.pos ?? 0.5, 0, w.len) * S;
      const aff = clamp(item.heightAff ?? 0.3, 0, H);
      const iy = w.y + (H - aff) * S;
      const color = item.status === 'existing' ? '#4b5563' : '#c83e2b';

      svgEl('line', { x1: ix, y1: iy, x2: ix, y2: w.y + H * S, stroke: color, 'stroke-width': 0.8, 'stroke-dasharray': '2,2', opacity: 0.65 }, g);
      svgEl('circle', { cx: ix, cy: iy, r: 5.5, fill: '#fff', stroke: color, 'stroke-width': 2 }, g);

      const lbl = svgEl('text', {
        x: ix, y: iy - 9, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': '700', fill: color
      }, g);
      lbl.textContent = `${item.code} (${Math.round(aff * 100)}cm)`;
    }
  }
}

export function renderScheduleTable(tableEl, { onSelectItem, onSwitchTab } = {}) {
  if (!tableEl || !state.config) return;
  const preset = getActivePreset();
  const tbody = tableEl.querySelector('tbody');
  tbody.innerHTML = '';

  const rows = [...(preset.electrical || [])].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'new' ? -1 : 1;
    return a.code.localeCompare(b.code);
  });

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);">No electrical points defined in this layout.</td></tr>';
    return;
  }

  for (const item of rows) {
    const tr = document.createElement('tr');
    if (state.selected && state.selected.kind === 'electrical' && state.selected.id === item.id) {
      tr.classList.add('selected');
    }
    const meta = ELEC_CATALOG[item.type] || { label: item.type };
    const posStr =
      item.wall === 'ceiling'
        ? `X=${(item.x ?? 0).toFixed(2)}m, Y=${(item.y ?? 0).toFixed(2)}m`
        : `${(item.pos ?? 0).toFixed(2)} m`;
    const affCm = Math.round((item.heightAff ?? 0.3) * 100);
    const statusCls = item.status === 'existing' ? 'badge-existing' : 'badge-new';
    const statusLbl = item.status === 'existing' ? 'existing' : 'new';
    const orphanedPart = item.wall === 'partition' && (!preset.partition || preset.partition.type === 'none');
    const wallDisplay = orphanedPart
      ? '<span style="color:#d97706;font-weight:700;">PARTITION (NO DIVIDER)</span>'
      : escapeHtml(item.wall.toUpperCase());

    tr.innerHTML = `
      <td><strong>${escapeHtml(item.code)}</strong></td>
      <td>${escapeHtml(meta.label)}</td>
      <td><span class="badge ${statusCls}">${statusLbl}</span></td>
      <td>${wallDisplay}</td>
      <td>${escapeHtml(posStr)}</td>
      <td>${affCm} cm</td>
      <td>${escapeHtml(item.circuit || '—')}</td>
      <td>${escapeHtml(item.notes || '')}</td>
    `;
    if (onSelectItem) {
      tr.addEventListener('click', () => {
        onSelectItem('electrical', item.id);
        if (onSwitchTab) onSwitchTab('inspector');
      });
    }
    tbody.appendChild(tr);
  }
}

export function getFallbackBuyingTip(type) {
  const tips = {
    desk: 'Max 75 cm depth recommended; include cable grommet.',
    'modular-chair': 'Scandinavian sculpted bent-oak & upholstered wrap-back chair (~54×54 cm, low 65 cm arms to tuck under 75 cm desks, felt glides).',
    'office-chair': 'Ergonomic task chair with soft-floor casters safe for terrazzo/wood.',
    sofa: 'MAX 85 cm depth recommended to keep central circulation comfortable.',
    armchair: '78–82 cm supportive armchair with 43–45 cm seat height.',
    'guest-chair': 'Compact 60–65 cm wide chair in wipeable commercial upholstery.',
    'coffee-table': 'Round table avoids sharp corners and eases flow around seating.',
    bookshelf: 'Half-closed slim bookcase (34–36 cm deep fits flush in stepped bay): locked lower cabinet for files/art supplies + curated open shelves above.',
    wardrobe: 'Max 50 cm depth to align neatly inside the 46 cm stepped wall bay.',
    credenza: 'Slim 38–45 cm depth console for tea station or sound-masking unit.',
    plant: 'Medium-light indoor planter (≤42 cm diameter).',
    'floor-lamp': 'Warm 2700K dimmable linen-shade floor lamp.',
    rug: 'Thick low-pile wool/cotton rug + felt pad to dampen room echo.',
    'acoustic-panel': 'Linen/wool-wrapped acoustic art panel (40–50 mm mineral wool core) hung at eye level.'
  };
  return tips[type] || 'Verify clearance against door swing & adjacent walkway.';
}

function buildDynamicScopeItems(room, preset) {
  const sp = preset.soundproofing || { walls: [] };
  const part = preset.partition || { type: 'none', x: 5.06 };
  const wallLabels = {
    top: 'Top Straight Wall',
    bottom: 'Bottom Stepped Wall',
    left: 'Left Door Wall',
    right: 'Right Window Wall'
  };
  const activeWalls = (sp.walls || []).map((w) => wallLabels[w] || w.toUpperCase());
  const soundDetails = [
    activeWalls.length
      ? `Install 50 mm high-density rockwool + decoupled resilient channel + double acoustic gypsum board (~7.5 cm build-out) on: ${activeWalls.join(', ')}.`
      : 'No wall soundproofing lining selected.',
    sp.ceilingClouds
      ? 'Suspend 2× acoustic ceiling clouds in the counseling zone.'
      : 'No ceiling acoustic clouds selected; rely on soft textiles & framed acoustic art.'
  ].join(' ');

  const dwDetails = (sp.doorAcoustic || sp.windowAcoustic)
    ? `Replace window with acoustic laminated double-glazed thermal-break unit (sill ${room.window.sillHeight.toFixed(2)} m); replace entrance door (${room.door.width.toFixed(2)} × ${room.door.height.toFixed(2)} m) with solid-core acoustic door (≥38–42 dB Rw) + automatic drop-down threshold seal & perimeter gaskets.`
    : 'Retain existing entrance door and exterior window (no acoustic replacement selected).';

  const partLabels = {
    folding: `Acoustic bi-fold glass wall at ${Number(part.x || 5.06).toFixed(2)} m (2.50 m max panel height + ceiling bulkhead).`,
    'fixed-glass': `Floor-to-ceiling acoustic glass partition with ${(part.doorWidth || 0.85).toFixed(2)} m door at ${Number(part.x || 5.06).toFixed(2)} m.`,
    'glass-brick': `Floor-to-ceiling 19×19 cm acoustic glass-brick wall with ${(part.doorWidth || 0.85).toFixed(2)} m door at ${Number(part.x || 5.06).toFixed(2)} m.`,
    none: 'No interior zone partition (single open-plan layout).'
  };

  return (room.contractorScope || []).map((item) => {
    const cat = (item.category || '').toLowerCase();
    if (cat.includes('window & door')) {
      return { category: item.category, details: dwDetails };
    }
    if (cat.includes('soundproofing')) {
      return { category: item.category, details: soundDetails };
    }
    if (cat.includes('partition')) {
      return { category: item.category, details: partLabels[part.type] || item.details };
    }
    return item;
  });
}

export function renderScopeAndFurniture(scopeContainer, furnitureTable, { onSelectItem, onSwitchTab } = {}) {
  if (!state.config) return;
  const { room } = state.config;
  const preset = getActivePreset();
  const sp = preset.soundproofing || { walls: [] };

  if (scopeContainer) {
    const activeWallNames = (sp.walls || []).map((w) => w.toUpperCase()).join(', ') || 'None';
    const cloudsText = sp.ceilingClouds ? '2× Counseling ceiling acoustic clouds' : 'No ceiling clouds';
    const dwText = sp.doorAcoustic || sp.windowAcoustic ? 'Acoustic door + double-glazed window' : 'Existing door/window';

    let html = `
      <div class="scope-active-banner">
        <strong>Active Acoustic &amp; Opening Scope:</strong>
        Soundproofed walls: <strong>${escapeHtml(activeWallNames)}</strong> • ${escapeHtml(cloudsText)} • ${escapeHtml(dwText)}
      </div>
    `;
    for (const item of buildDynamicScopeItems(room, preset)) {
      html += `<div class="scope-item"><strong>${escapeHtml(item.category)}</strong>${escapeHtml(item.details)}</div>`;
    }
    scopeContainer.innerHTML = html;
  }

  if (furnitureTable) {
    const tbody = furnitureTable.querySelector('tbody');
    tbody.innerHTML = '';
    const part = preset.partition || { type: 'none', x: 5.06 };
    const items = preset.furniture || [];
    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);">No furniture in this baseline preset.</td></tr>';
      return;
    }

    const sorted = [...items].sort((a, b) => a.x - b.x);
    for (const f of sorted) {
      const tr = document.createElement('tr');
      if (state.selected && state.selected.kind === 'furniture' && state.selected.id === f.id) {
        tr.classList.add('selected');
      }
      const zone =
        part.type === 'none'
          ? 'Open Room'
          : f.x + f.w / 2 < part.x
            ? 'Front (Welcome/Desk)'
            : 'Back (Counseling)';
      const dims = f.type === 'rug' && f.variant === 'round'
        ? `Ø ${Math.round(Math.min(f.w, f.d) * 100)} × ${Math.round(f.h * 100)} cm (Round)`
        : `${Math.round(f.w * 100)} × ${Math.round(f.d * 100)} × ${Math.round(f.h * 100)} cm`;
      tr.innerHTML = `
        <td>${escapeHtml(zone)}</td>
        <td><strong>${escapeHtml(f.label)}</strong></td>
        <td>${escapeHtml(dims)}</td>
        <td>${escapeHtml(f.buyingTip || getFallbackBuyingTip(f.type))}</td>
      `;
      if (onSelectItem) {
        tr.addEventListener('click', () => {
          onSelectItem('furniture', f.id);
          if (onSwitchTab) onSwitchTab('inspector');
        });
      }
      tbody.appendChild(tr);
    }
  }
}

export function buildPrintPack() {
  if (!state.config) return;
  const { room } = state.config;
  const preset = getActivePreset();
  const printPack = $('print-pack');
  if (!printPack) return;
  const dateStr = new Date().toISOString().slice(0, 10);

  printPack.innerHTML = `
    <div class="print-page">
      <div class="print-titleblock">
        <div>
          <h2>CONTRACTOR FLOOR &amp; ELECTRICAL PLAN — ${escapeHtml(room.name)}</h2>
          <div><strong>Layout:</strong> ${escapeHtml(preset.name)} — ${escapeHtml(preset.description)}</div>
        </div>
        <div class="print-meta">
          <div><strong>Scale:</strong> Dimensioned Plan (meters)</div>
          <div><strong>Ceiling Height:</strong> ${room.height.toFixed(2)} m | <strong>Door:</strong> ${room.door.width.toFixed(2)}×${room.door.height.toFixed(2)} m | <strong>Sill:</strong> ${room.window.sillHeight.toFixed(2)} m</div>
          <div><strong>Date:</strong> ${escapeHtml(dateStr)}</div>
        </div>
      </div>
      <div class="print-warning"><strong>SITE CHECK:</strong> ${escapeHtml(room.notes)}</div>
      <div class="print-plan-wrap"><svg id="print-plan-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="print-legend">
        <span><strong>Legend (Red = Planned, Gray = Existing):</strong></span>
        <span>● <strong>DP/SP:</strong> Power Outlet (30 cm AFF unless noted)</span>
        <span>▲ <strong>NET:</strong> Dual RJ45 Data</span>
        <span>○— <strong>S1/S2:</strong> Wall Switch / Dimmer (115 cm AFF)</span>
        <span>⊗ <strong>L1/L2:</strong> Ceiling Light (${Math.round(room.height * 100)} cm AFF)</span>
        <span>◐ <strong>WL:</strong> Wall Sconce (185 cm AFF)</span>
        <span>[AC] <strong>AC1:</strong> Dedicated 16A Spur (235 cm AFF)</span>
        <span>▣ <strong>INT:</strong> Intercom / Entry Stub (135 cm AFF)</span>
      </div>
    </div>

    <div class="print-page">
      <div class="print-titleblock">
        <div>
          <h2>WALL ELEVATIONS, ELECTRICAL SCHEDULE &amp; SCOPE — ${escapeHtml(preset.name)}</h2>
          <div>Heights shown Above Finished Floor (AFF). Confirm exact switch &amp; sconce alignment on site prior to chasing walls.</div>
        </div>
        <div class="print-meta"><div><strong>Page 2 of 3</strong></div></div>
      </div>
      <div class="print-elevations"><svg id="print-elev-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <table class="schedule-table" id="print-schedule-table">
        <thead>
          <tr>
            <th>Code</th><th>Type</th><th>Status</th><th>Wall</th><th>Pos Along Wall</th><th>Height AFF</th><th>Circuit</th><th>Contractor Notes</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
      <div id="print-scope-list" class="scope-list" style="margin-top:8px;"></div>
    </div>

    <div class="print-page">
      <div class="print-titleblock">
        <div>
          <h2>FURNITURE ORDERING &amp; SIZING GUIDE — ${escapeHtml(preset.name)}</h2>
          <div>Recommended maximum dimensions &amp; clearances tailored to this ${room.width.toFixed(2)} m wide room.</div>
        </div>
        <div class="print-meta"><div><strong>Page 3 of 3</strong></div></div>
      </div>
      <table class="schedule-table" id="print-furniture-table">
        <thead>
          <tr>
            <th>Zone</th><th>Item</th><th>Size (W × D × H cm)</th><th>Ordering &amp; Clearance Guidance</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>
  `;

  renderPlanSVG($('print-plan-svg'), { forceDimensions: true, forceElectrical: true, interactive: false, portrait: false });
  renderElevationsSVG($('print-elev-svg'));
  renderScheduleTable($('print-schedule-table'));
  renderScopeAndFurniture($('print-scope-list'), $('print-furniture-table'));
}
