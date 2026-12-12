import {
  ELEC_CATALOG,
  FURNITURE_DEFAULTS,
  WALL_FEATURE_VARIANTS,
  CHAIR_VARIANTS,
  SOFA_VARIANTS,
  COFFEE_TABLE_VARIANTS,
  DESK_VARIANTS,
  BOOKSHELF_VARIANTS,
  CURTAIN_DRAPE_STATES,
  CURTAIN_PART_FITS,
  CURTAIN_FABRICS,
  FURNITURE_COLOR_SWATCHES,
  THEME_STORAGE_KEY,
  CONTRACTOR_LANG_STORAGE_KEY,
  EMPTY_ROOM_PRESET_ID,
  PROPOSAL_PRESET_ID,
  SHARED_PRESET_ID
} from './constants.js';
import { getContractorStrings, normalizeContractorLang } from './i18n.js';
import { startTutorial } from './tutorial.js';
import { $, clamp, round2, escapeHtml, cloneData, showToast } from './utils.js';
import {
  getZoneAreas,
  getMidColumnX,
  clampFurnitureToRoom,
  getCurtainWindowSnap,
  getCurtainPartitionSnap,
  syncPartitionCurtains
} from './geometry.js';
import {
  state,
  getActivePreset,
  getActiveFinishes,
  getModularChairDefaults,
  isBuiltInPreset,
  isPresetModified,
  markPresetModified,
  markRoomModified,
  resetActiveTemplate,
  startEmptyRoom,
  registerSaveProposalHandler,
  setDirty,
  pushHistory,
  undo,
  redo,
  updateHistoryButtons,
  saveConfig,
  exportConfigJson,
  resetLocalDraft
} from './state.js';
import {
  applyDeskArrangement,
  applyCounselingLayout,
  clearDeskArrangement,
  clearCounselingLayout
} from './layouts.js';
import { renderPlanSVG, exportSVG } from './plan2d.js';
import { findPlacement } from './furniture-placement.js';
import { setScaleHumanOn } from './scale-human.js';
import {
  renderElevationsSVG,
  renderScheduleTable,
  renderScopeAndFurniture,
  buildPrintPack
} from './elevations.js';
import {
  createSnapshot,
  updateActiveSnapshot,
  exportSnapshots,
  importSnapshots,
  renderSnapshotsUI
} from './snapshots.js';
import {
  buildSharePayloadFromCurrent,
  copyShareUrl
} from './share.js';

export function updateAppBanner() {
  const banner = $('app-banner');
  const exportBtn = $('btn-export-config');
  const resetBtn = $('btn-reset-draft');
  if (exportBtn) exportBtn.classList.toggle('hidden', state.hasBackend);
  if (resetBtn) resetBtn.classList.toggle('hidden', state.hasBackend || !state.usingLocalDraft);
  if (!banner) return;

  const active = getActivePreset();
  if (state.sharedLinkMeta && active && active.id === SHARED_PRESET_ID) {
    const byStr = state.sharedLinkMeta.author ? ` (by ${escapeHtml(state.sharedLinkMeta.author)})` : '';
    banner.innerHTML = `Opened shared layout: <strong>${escapeHtml(state.sharedLinkMeta.name)}</strong>${byStr} — open the <strong>Proposals</strong> tab or <strong>⋯</strong> menu to save it to your browser, or switch templates anytime.`;
    banner.classList.remove('hidden');
  } else if (active && active.id === PROPOSAL_PRESET_ID) {
    const snap = state.snapshots.find((s) => s.id === state.activeSnapshotId);
    const propName = snap ? snap.name : active.name;
    banner.innerHTML = `Editing saved proposal: <strong>${escapeHtml(propName)}</strong> — click <strong>Save</strong> to update this proposal, or switch templates anytime without overwriting them.`;
    banner.classList.remove('hidden');
  } else if (!state.hasBackend && state.usingLocalDraft) {
    banner.innerHTML = 'Viewing your <strong>browser-saved draft</strong> on this online link. Use the <strong>⋯</strong> menu to reset or export, or save under <strong>Proposals</strong> to share.';
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

export function refreshAll(options = {}) {
  const opts = typeof options === 'boolean'
    ? { inspector: options, dirty: arguments.length > 1 ? arguments[1] : true }
    : options;
  const {
    inspector = true,
    dirty = true,
    groups = null,
    furnitureTransformOnly = null
  } = opts;

  const activePreset = getActivePreset();
  if (activePreset && state.config) {
    state.config.finishes = getActiveFinishes(activePreset);
  }
  if (dirty) markPresetModified();
  else setDirty(state.unsavedPresetIds.size > 0 || state.roomUnsaved);

  renderPlanSVG($('plan-svg'), { interactive: true });
  renderElevationsSVG($('elevations-svg'));
  renderScheduleTable($('schedule-table'), { onSelectItem: selectItem, onSwitchTab: switchTab });
  renderScopeAndFurniture($('scope-list'), $('furniture-table'), { onSelectItem: selectItem, onSwitchTab: switchTab });
  if (inspector) renderSidebarUI();
  updateAppBanner();
  updateHistoryButtons();

  if (state.viewer3d) {
    if (furnitureTransformOnly) {
      const ok = Array.isArray(furnitureTransformOnly)
        ? furnitureTransformOnly.every((it) => state.viewer3d.updateFurnitureTransform(it))
        : state.viewer3d.updateFurnitureTransform(furnitureTransformOnly);
      if (ok) return;
    }
    state.viewer3d.sync({
      config: state.config,
      preset: activePreset,
      showElectrical3D: state.stage === 'engineer' && state.layers.electrical3d,
      groups
    });
    if (state.viewer3d.setTheme) state.viewer3d.setTheme(state.theme);
  }
}

export function selectItem(kind, id, { keepMulti = false } = {}) {
  state.selected = kind && id ? { kind, id } : null;
  if (!keepMulti) {
    state.selectedIds = (kind === 'furniture' && id) ? [id] : [];
  }
  renderPlanSVG($('plan-svg'), { interactive: true });
  renderScheduleTable($('schedule-table'), { onSelectItem: selectItem, onSwitchTab: switchTab });
  renderScopeAndFurniture($('scope-list'), $('furniture-table'), { onSelectItem: selectItem, onSwitchTab: switchTab });
  renderInspector();
}

export function switchTab(tabName) {
  state.activeTab = tabName;
  document.body.dataset.tab = tabName;
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const isActive = b.dataset.tab === tabName;
    b.classList.toggle('active', isActive);
    b.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

export function setContractorLang(lang, { persist = true } = {}) {
  const next = normalizeContractorLang(lang);
  state.contractorLang = next;
  if (persist) {
    try {
      localStorage.setItem(CONTRACTOR_LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage issues
    }
  }
  document.querySelectorAll('[data-contractor-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.contractorLang === next);
  });
  if (state.config) {
    refreshAll({ inspector: false, dirty: false, groups: {} });
  }
}

export function setTheme(theme, { persist = true } = {}) {
  const next = theme === 'dark' ? 'dark' : 'light';
  state.theme = next;
  document.body.dataset.theme = next;
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage issues
    }
  }
  const btn = $('btn-toggle-theme');
  if (btn) {
    const label = next === 'dark' ? 'Switch to Day mode' : 'Switch to Night mode';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    const txt = btn.querySelector('.btn-label');
    if (txt) txt.textContent = next === 'dark' ? 'Night' : 'Day';
  }
  if (state.viewer3d && state.viewer3d.setTheme) {
    state.viewer3d.setTheme(next);
  }
  if (state.config) {
    renderPlanSVG($('plan-svg'), { interactive: true });
    renderElevationsSVG($('elevations-svg'));
  }
}

let walkRestoreLayout = null;

export function updateWalkthroughButton(active, restoredPreset = null) {
  const btn = $('btn-walkthrough');
  if (btn) {
    btn.classList.toggle('active', active);
    btn.classList.toggle('is-playing', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.title = active ? 'Stop walkthrough (Esc)' : 'Play eye-level walkthrough through the room';
    const label = btn.querySelector('.walk-label');
    if (label) label.textContent = active ? 'Stop' : 'Walk';
  }
  const shell = document.querySelector('.app-shell');
  if (active) {
    document.querySelectorAll('#cam-presets button[data-cam]').forEach((b) => b.classList.remove('active'));
    if (!walkRestoreLayout) {
      walkRestoreLayout = {
        viewMode: state.viewMode,
        sidebarCollapsed: Boolean(shell && shell.classList.contains('sidebar-collapsed'))
      };
      if (!walkRestoreLayout.sidebarCollapsed) setSidebarCollapsed(true);
      if (walkRestoreLayout.viewMode !== '3d') setViewMode('3d');
      requestAnimationFrame(() => {
        if (state.viewer3d) state.viewer3d.resize();
      });
    }
  } else {
    if (restoredPreset) {
      document.querySelectorAll('#cam-presets button[data-cam]').forEach((b) => {
        b.classList.toggle('active', b.dataset.cam === restoredPreset);
      });
    }
    if (walkRestoreLayout) {
      const prev = walkRestoreLayout;
      walkRestoreLayout = null;
      if (state.viewMode !== prev.viewMode) setViewMode(prev.viewMode);
      if (shell && shell.classList.contains('sidebar-collapsed') !== prev.sidebarCollapsed) {
        setSidebarCollapsed(prev.sidebarCollapsed);
      }
      requestAnimationFrame(() => {
        if (state.viewer3d) state.viewer3d.resize();
      });
    }
  }
}

export function isMobileViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches;
}

export function setSidebarCollapsed(collapsed) {
  const shell = document.querySelector('.app-shell');
  const btn = $('btn-toggle-sidebar');
  if (shell) shell.classList.toggle('sidebar-collapsed', collapsed);
  if (btn) {
    btn.classList.toggle('active', !collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.title = collapsed ? 'Show sidebar' : 'Hide sidebar';
  }
  if (state.viewer3d) state.viewer3d.resize();
}

function syncOrientationButton() {
  const btn = $('btn-toggle-orientation');
  if (!btn) return;
  const text = state.planPortrait ? 'Portrait' : 'Landscape';
  const lbl = btn.querySelector('.btn-label');
  if (lbl) lbl.textContent = text;
  else btn.textContent = text;
}

export function setViewMode(mode) {
  state.viewMode = mode;
  document.querySelectorAll('#view-mode-group button').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === mode);
  });
  const ws = $('workspace');
  if (ws) ws.className = `workspace view-${mode}`;
  if (mode === '2d' && state.planPortrait) {
    state.planPortrait = false;
    syncOrientationButton();
    renderPlanSVG($('plan-svg'), { interactive: true });
  } else if (mode === 'split' && !state.planPortrait) {
    state.planPortrait = true;
    syncOrientationButton();
    renderPlanSVG($('plan-svg'), { interactive: true });
  }
  if (state.viewer3d) state.viewer3d.resize();
}

export function updateCanvasHintBar() {
  const hintBar = $('canvas-hint-bar');
  const hint = $('plan-hint');
  const cancelOverlay = $('btn-cancel-place-overlay');
  const selActions = $('canvas-selection-actions');
  const rotBtn = $('btn-canvas-rotate');
  if (!hintBar) return;

  if (state.placementType) {
    hintBar.classList.remove('hidden', 'has-selection');
    hintBar.classList.add('placing');
    if (hint) hint.textContent = `Tap or click a wall or ceiling to place ${ELEC_CATALOG[state.placementType].label}`;
    if (cancelOverlay) cancelOverlay.classList.remove('hidden');
    if (selActions) selActions.classList.add('hidden');
    return;
  }

  const preset = getActivePreset();
  let selectedItem = null;
  if (state.selected && preset) {
    if (state.selected.kind === 'furniture') {
      selectedItem = (preset.furniture || []).find((f) => f.id === state.selected.id) || null;
    } else if (state.selected.kind === 'electrical') {
      selectedItem = (preset.electrical || []).find((e) => e.id === state.selected.id) || null;
    }
  }

  if (selectedItem) {
    hintBar.classList.remove('hidden', 'placing');
    hintBar.classList.add('has-selection');
    if (hint) {
      hint.textContent = state.selected.kind === 'furniture'
        ? (selectedItem.label || 'Furniture')
        : (selectedItem.code || 'Electrical');
    }
    if (cancelOverlay) cancelOverlay.classList.add('hidden');
    if (selActions) selActions.classList.remove('hidden');
    if (rotBtn) rotBtn.classList.toggle('hidden', state.selected.kind !== 'furniture');
    return;
  }

  hintBar.classList.add('hidden');
  hintBar.classList.remove('placing', 'has-selection');
  if (hint) hint.textContent = '';
  if (cancelOverlay) cancelOverlay.classList.add('hidden');
  if (selActions) selActions.classList.add('hidden');
}

export function setPlacementType(type) {
  state.placementType = type;
  document.querySelectorAll('#elec-palette .elec-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.placeElec === type);
  });
  const cancelBtn = $('btn-cancel-place');
  if (cancelBtn) cancelBtn.classList.toggle('hidden', !type);
  if (type && isMobileViewport()) {
    setSidebarCollapsed(true);
    if (state.viewMode !== '2d' && state.viewMode !== 'split') {
      setViewMode('2d');
    }
  }
  updateCanvasHintBar();
  const svg = $('plan-svg');
  if (svg) svg.style.cursor = type ? 'crosshair' : 'default';
}

export function setStage(stage) {
  const next = stage === 'engineer' ? 'engineer' : 'design';
  state.stage = next;
  document.body.dataset.stage = next;

  document.querySelectorAll('#stage-switcher [data-stage]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.stage === next);
  });

  const quickSnapBtn = $('btn-quick-snapshot');
  if (quickSnapBtn) {
    const lbl = quickSnapBtn.querySelector('.menu-label');
    if (lbl) lbl.textContent = next === 'design' ? 'Save Proposal' : 'Save Snapshot';
    else quickSnapBtn.textContent = next === 'design' ? '+ Save Proposal' : '+ Snapshot';
  }

  const planTitle = $('plan-title');
  if (planTitle) {
    planTitle.textContent = next === 'design' ? '2D Floor Plan' : '2D Architectural & Electrical Plan';
  }

  setPlacementType(null);

  if (next === 'design') {
    if (state.selected && state.selected.kind === 'electrical') {
      state.selected = null;
    }
    if (state.viewMode === 'elevations') {
      setViewMode(isMobileViewport() ? '3d' : 'split');
    }
    if (!['design', 'snapshots', 'inspector'].includes(state.activeTab)) {
      switchTab('design');
    }
  } else if (state.activeTab === 'design') {
    switchTab('electrical');
  }

  refreshAll({ inspector: true, dirty: false, groups: { electrical: true } });
  if (state.viewer3d) state.viewer3d.resize();
}

export function setPartitionType(type) {
  const p = getActivePreset();
  if (!p) return;
  pushHistory();
  const prevType = p.partition && p.partition.type;
  const colX = state.config ? getMidColumnX(state.config.room) : 5.06;
  p.partition = p.partition || { x: colX, open: false, frosted: true, panelCount: 5, doorY: 0.25, doorWidth: 0.85 };
  p.partition.type = type;
  if (type === 'glass-brick') {
    p.partition.frosted = false;
  } else if (prevType === 'glass-brick' && (type === 'folding' || type === 'fixed-glass')) {
    p.partition.frosted = true;
  }
  if (!p.partition.x) p.partition.x = colX;
  if (type === 'none' && (p.electrical || []).some((e) => e.wall === 'partition')) {
    showToast('Partition-mounted switches remain in Engineer mode so you can relocate or delete them.', 'warn');
  }
  const syncedCurtains = syncPartitionCurtains(p, state.config && state.config.room);
  refreshAll({
    inspector: true,
    dirty: true,
    groups: { partition: true, pendants: true, electrical: true, ...(syncedCurtains ? { furniture: true } : {}) }
  });
}

function syncPaletteButtons(selector, activeVal) {
  document.querySelectorAll(selector).forEach((btn) => {
    const key = btn.dataset.deskArrange || btn.dataset.counselingSeating;
    const isActive = Boolean(activeVal && key === activeVal);
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    if (btn.dataset.baseTitle === undefined) {
      btn.dataset.baseTitle = btn.title || '';
    }
    const base = btn.dataset.baseTitle;
    btn.title = isActive ? (base ? `${base} (click again to clear)` : 'Click again to clear') : base;
  });
}

export function renderSidebarUI() {
  if (!state.config) return;
  const { room, presets } = state.config;
  const preset = getActivePreset();
  const finishes = getActiveFinishes(preset);

  $('room-subtitle').textContent = `${room.length.toFixed(2)} m* × ${room.width.toFixed(2)} m × ${room.height.toFixed(2)} m H`;
  const elevHeightNote = $('elev-height-note');
  if (elevHeightNote) elevHeightNote.textContent = `0.00 m – ${room.height.toFixed(2)} m`;
  const furnWidthNote = $('furn-width-note');
  if (furnWidthNote) furnWidthNote.textContent = `${room.width.toFixed(2)} m room width`;

  const foldBtn = $('btn-toggle-folding');
  if (foldBtn) {
    if (preset.partition && preset.partition.type === 'folding') {
      foldBtn.classList.remove('hidden');
      const foldLabel = foldBtn.querySelector('.btn-label');
      const text = preset.partition.open ? 'Fold: Open' : 'Fold: Closed';
      if (foldLabel) foldLabel.textContent = text;
      else foldBtn.textContent = text;
    } else {
      foldBtn.classList.add('hidden');
    }
  }

  const sel = $('preset-select');
  sel.innerHTML = '';
  for (const p of presets) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    if (p.id === preset.id) opt.selected = true;
    sel.appendChild(opt);
  }
  const emptyRoomBtn = $('btn-empty-room');
  if (emptyRoomBtn) {
    emptyRoomBtn.classList.toggle('hidden', preset.id === EMPTY_ROOM_PRESET_ID);
  }
  const resetTplBtn = $('btn-reset-template');
  if (resetTplBtn) {
    resetTplBtn.classList.toggle('hidden', !(isBuiltInPreset(preset.id) && isPresetModified(preset.id)));
  }

  syncPaletteButtons('#desk-arrange-palette [data-desk-arrange]', preset.deskArrangement || null);
  const deskLaptopToggle = $('toggle-desk-laptops');
  const deskLaptopsWrap = $('desk-laptops-wrap');
  if (deskLaptopToggle) {
    const frontDesks = (preset.furniture || []).filter((f) => f.type === 'desk');
    deskLaptopToggle.disabled = frontDesks.length === 0;
    deskLaptopToggle.checked = frontDesks.length > 0 && frontDesks.some((d) => d.showLaptop !== false);
    if (deskLaptopsWrap) deskLaptopsWrap.classList.toggle('hidden', frontDesks.length === 0);
  }

  const activeLiving = preset.counselingSeating || null;
  syncPaletteButtons('#counseling-seating-palette [data-counseling-seating]', activeLiving);

  const part = preset.partition || { type: 'none', x: getMidColumnX(room) };
  const statsEl = $('zone-stats');
  const areas = getZoneAreas(room, part);
  if (part.type !== 'none' && areas.splitX !== null) {
    statsEl.innerHTML = `
      <div class="zone-stat-card"><span>Front Zone</span><strong>${areas.frontArea.toFixed(1)} m²</strong></div>
      <div class="zone-stat-card"><span>Back Zone</span><strong>${areas.backArea.toFixed(1)} m²</strong></div>
    `;
  } else {
    statsEl.innerHTML = `<div class="zone-stat-card" style="grid-column:span 2"><span>Single Open Room</span><strong>${areas.totalArea.toFixed(1)} m²</strong></div>`;
  }

  const pType = part.type || 'none';
  document.querySelectorAll('#quick-partition-group [data-part-type]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.partType === pType);
  });
  const showPartControls = pType !== 'none';
  $('partition-controls').classList.toggle('hidden', !showPartControls);
  if (showPartControls) {
    const pxSlider = $('partition-x');
    pxSlider.max = Math.max(3.5, round2(room.length - 1.5));
    pxSlider.value = part.x;
    $('partition-frosted').checked = pType === 'glass-brick' ? part.frosted === true : part.frosted !== false;
    $('partition-open').checked = Boolean(part.open);
    $('partition-open-wrap').classList.toggle('hidden', pType !== 'folding');
    $('partition-door-frosted').checked = Boolean(part.doorFrosted);
    $('partition-door-frosted-wrap').classList.toggle('hidden', pType === 'folding' || pType === 'none');
  }

  // Accordion summary badges
  const deskTitles = {
    'coaching-wall': 'Coaching',
    'welcome-reception': 'Reception',
    'art-craft-island': 'Art Island',
    'workshop-6': 'Workshop',
    'peninsula-4': 'Peninsula'
  };
  const isEmptyRoom = (preset.furniture || []).length === 0;
  const badgeDesk = $('badge-desk-mode');
  if (badgeDesk) {
    badgeDesk.textContent = deskTitles[preset.deskArrangement] || (isEmptyRoom ? 'Empty' : (!preset.deskArrangement ? 'None' : 'Custom'));
  }

  const counselTitles = {
    'one-to-one-angled': '1:1 (120°)',
    'window-lounge': 'Window Trio',
    'couples-family': 'Co-Therapy',
    'equal-triad': '3-Chair Triad',
    'group-circle-5': 'Group Circle',
    'alcove-refuge': 'Alcove',
    'creative-play-lounge': 'Open Rug'
  };
  const badgeCounsel = $('badge-counseling-mode');
  if (badgeCounsel) {
    badgeCounsel.textContent = counselTitles[preset.counselingSeating] || (isEmptyRoom ? 'Empty' : (!preset.counselingSeating ? 'None' : 'Custom'));
  }

  const partLabels = {
    folding: 'Folding',
    'fixed-glass': 'Glass',
    'glass-brick': 'Bricks',
    none: 'Open Plan'
  };
  const badgePart = $('badge-partition-type');
  if (badgePart) {
    badgePart.textContent = pType === 'none'
      ? 'Open Plan'
      : (partLabels[pType] || pType);
  }

  const floorLabels = {
    terrazzo: 'Terrazzo',
    oak: 'Oak',
    birch: 'Birch'
  };
  const badgeFinishes = $('badge-finishes');
  if (badgeFinishes) badgeFinishes.textContent = floorLabels[finishes.floorType || 'terrazzo'] || 'Custom';

  const badgeFurn = $('badge-furn-count');
  if (badgeFurn) badgeFurn.textContent = `${(preset.furniture || []).length} in room`;
  const clearFurn = $('btn-clear-furniture');
  if (clearFurn) clearFurn.hidden = !(preset.furniture || []).length;

  const currentWall = (finishes.wallColor || '#E8E2D5').toUpperCase();
  document.querySelectorAll('#wall-swatches .swatch').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.color || '').toUpperCase() === currentWall);
  });
  const wallPicker = $('wall-color-picker');
  const wallHex = $('wall-color-hex');
  if (wallPicker) wallPicker.value = /^#[0-9A-F]{6}$/.test(currentWall) ? currentWall.toLowerCase() : '#e8e2d5';
  if (wallHex) wallHex.textContent = currentWall;
  $('floor-type').value = finishes.floorType || 'terrazzo';

  const pendantsOn = preset.showPendants !== false;
  const pStyle = preset.pendantStyle || 'linen-dome';
  $('toggle-ceiling-pendants').checked = pendantsOn;
  $('pendant-controls').classList.toggle('hidden', !pendantsOn);
  $('pendant-style').value = pStyle;
  const heightWrap = $('pendant-height-wrap');
  if (heightWrap) heightWrap.classList.toggle('hidden', pStyle === 'flush-drum');
  const pH = clamp(Number(preset.pendantHeight ?? 2.10), 1.70, 2.55);
  $('pendant-height').value = pH;
  $('pendant-height-val').textContent = `${pH.toFixed(2)} m`;
  const ledCoveToggle = $('toggle-led-cove');
  if (ledCoveToggle) {
    ledCoveToggle.checked = preset.showLedCove !== undefined
      ? Boolean(preset.showLedCove)
      : (preset.electrical || []).some((e) => e.type === 'LED');
  }

  const sp = preset.soundproofing || { walls: [] };
  const spWalls = sp.walls || [];
  $('scope-sp-top').checked = spWalls.includes('top');
  $('scope-sp-bottom').checked = spWalls.includes('bottom');
  $('scope-sp-left').checked = spWalls.includes('left');
  $('scope-ceiling-clouds').checked = Boolean(sp.ceilingClouds);
  $('scope-door-window').checked = Boolean(sp.doorAcoustic || sp.windowAcoustic);

  const elec = preset.electrical || [];
  const outletDataCount = elec.filter((e) => ['DP', 'SP', 'NET', 'TV'].includes(e.type)).length;
  const switchLightCount = elec.filter((e) => ['SW1', 'SW2', 'CL', 'LED', 'WL', 'AC', 'INT'].includes(e.type)).length;
  $('elec-counts').innerHTML = `
    <div class="elec-count-box"><strong>${outletDataCount}</strong><span>Outlets &amp; Data</span></div>
    <div class="elec-count-box"><strong>${switchLightCount}</strong><span>Switches &amp; Lights</span></div>
    <div class="elec-count-box"><strong>${elec.length}</strong><span>Total Points</span></div>
  `;

  const str = getContractorStrings(state.contractorLang || 'en');
  const elTitle = $('elevations-card-title');
  if (elTitle) elTitle.innerHTML = str.elevationsTitle;
  const schTitle = $('schedule-card-title');
  if (schTitle) schTitle.innerHTML = str.scheduleTitle;
  const scTitle = $('scope-card-title');
  if (scTitle) scTitle.innerHTML = str.scopeTitle;
  const fuTitle = $('furniture-card-title');
  if (fuTitle) fuTitle.innerHTML = str.furnitureTitle;
  const elHeightNote = $('elev-height-note');
  if (elHeightNote) elHeightNote.textContent = str.elevationsSubtitle(room.height);
  const printElevBtn = $('btn-print-elevations');
  if (printElevBtn) printElevBtn.textContent = str.printButton;
  document.querySelectorAll('[data-contractor-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.contractorLang === (state.contractorLang || 'en'));
  });

  $('room-verify-note').textContent = room.notes || '';
  $('room-length').value = room.length;
  $('room-straight-sketch').value = room.straightWallSketched;
  $('room-width').value = room.width;
  $('room-height').value = room.height;
  $('room-door-w').value = room.door.width;
  $('room-door-h').value = room.door.height;
  $('room-win-sill').value = room.window.sillHeight;
  $('room-win-w').value = room.window.width;

  renderInspector();
}

export function renderInspector() {
  const emptyEl = $('inspector-empty');
  const box = $('inspector-content');
  const tabDot = $('inspector-tab-dot');
  if (tabDot) tabDot.classList.toggle('hidden', !state.selected);
  if (!emptyEl || !box) {
    updateCanvasHintBar();
    return;
  }
  if (!state.selected) {
    emptyEl.classList.remove('hidden');
    box.classList.add('hidden');
    updateCanvasHintBar();
    return;
  }
  const preset = getActivePreset();
  const { room } = state.config;

  if (state.selected.kind === 'furniture') {
    const item = (preset.furniture || []).find((f) => f.id === state.selected.id);
    if (!item) {
      state.selected = null;
      if (tabDot) tabDot.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      box.classList.add('hidden');
      updateCanvasHintBar();
      return;
    }
    emptyEl.classList.add('hidden');
    box.classList.remove('hidden');

    const curCol = (item.color || FURNITURE_DEFAULTS[item.type]?.color || '#B68D65').toUpperCase();
    const colPickerVal = /^#[0-9A-F]{6}$/.test(curCol) ? curCol.toLowerCase() : '#b68d65';
    const colLabel = item.type === 'modular-chair' ? 'Color / Upholstery (All Modular Chairs)' : 'Color / Finish';
    const activeSlots = Array.isArray(item.tableLamps) ? item.tableLamps : [];
    const hasSlot = (s) => (activeSlots.includes(s) ? ' active' : '');

    box.innerHTML = `
      <div class="panel-group">
        <div class="inspector-header">
          <h3>Selected Furniture</h3>
          <button id="ins-deselect" class="btn-icon" type="button" title="Deselect (Esc)" aria-label="Deselect">×</button>
        </div>
        <label class="field"><span>Label</span><input id="ins-label" type="text" value="${escapeHtml(item.label)}" /></label>
        <div class="form-grid-3">
          <label class="field"><span>X (m)</span><input id="ins-x" type="number" step="0.02" value="${Number(item.x)}" /></label>
          <label class="field"><span>Y (m)</span><input id="ins-y" type="number" step="0.02" value="${Number(item.y)}" /></label>
          <label class="field"><span>Rot (°)</span><input id="ins-rot" type="number" step="15" value="${Number(item.rot || 0)}" /></label>
          <label class="field"><span>Width (m)</span><input id="ins-w" type="number" step="0.02" min="0.1" value="${Number(item.w)}" /></label>
          <label class="field"><span>Depth (m)</span><input id="ins-d" type="number" step="0.02" min="0.02" value="${Number(item.d)}" /></label>
          <label class="field"><span>Height (m)</span><input id="ins-h" type="number" step="0.02" min="0.01" value="${Number(item.h)}" /></label>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <button id="ins-rot-45" class="btn btn-sm" type="button">Rot +45°</button>
          <button id="ins-rot-90" class="btn btn-sm" type="button">Rot +90°</button>
          <button id="ins-duplicate" class="btn btn-sm" type="button" title="Duplicate (Ctrl+D)">Duplicate</button>
          <button id="ins-delete" class="btn btn-sm btn-danger" type="button">Delete</button>
        </div>
        ${item.type === 'desk' ? `
          <label class="checkbox-inline" style="margin-top:8px;"><input id="ins-show-laptop" type="checkbox" ${item.showLaptop !== false ? 'checked' : ''} /> Show Laptop on Desk</label>
          <div class="field" style="margin-top:8px;">
            <span>Table Style</span>
            <div class="segmented segmented-2" id="ins-desk-style" role="group" aria-label="Desk or table style">
              ${Object.entries(DESK_VARIANTS).map(([k, lbl]) => `<button type="button" data-desk-style="${escapeHtml(k)}" class="${(item.variant || 'rect') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${item.type === 'coffee-table' ? `
          <div class="field" style="margin-top:8px;">
            <span>Table Shape</span>
            <div class="segmented segmented-3" id="ins-coffee-shape" role="group" aria-label="Coffee table shape">
              ${Object.entries(COFFEE_TABLE_VARIANTS).map(([k, lbl]) => `<button type="button" data-coffee-shape="${escapeHtml(k)}" class="${(item.variant || 'round') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${item.type === 'sofa' ? `
          <div class="field" style="margin-top:8px;">
            <span>Sofa Style</span>
            <div class="segmented segmented-3" id="ins-sofa-style" role="group" aria-label="Sofa style">
              ${Object.entries(SOFA_VARIANTS).map(([k, lbl]) => `<button type="button" data-sofa-style="${escapeHtml(k)}" class="${(item.variant || 'tailored') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${item.type === 'bookshelf' ? `
          <div class="field" style="margin-top:8px;">
            <span>Shelf Style</span>
            <div class="segmented segmented-2" id="ins-bookshelf-style" role="group" aria-label="Bookshelf style">
              ${Object.entries(BOOKSHELF_VARIANTS).map(([k, lbl]) => `<button type="button" data-bookshelf-style="${escapeHtml(k)}" class="${(item.variant || 'cabinet') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${item.type === 'modular-chair' ? `
          <label class="field" style="margin-top:8px;">
            <span>Chair Style (All Modular Chairs)</span>
            <select id="ins-variant">
              ${Object.entries(CHAIR_VARIANTS).map(([k, lbl]) => `<option value="${escapeHtml(k)}" ${(item.variant || 'scandi-oak') === k ? 'selected' : ''}>${escapeHtml(lbl)}</option>`).join('')}
            </select>
          </label>
        ` : ''}
        ${item.type === 'rug' ? `
          <div class="field" style="margin-top:8px;">
            <span>Rug Shape</span>
            <div class="segmented segmented-3" id="ins-rug-shape" role="group" aria-label="Rug shape">
              <button type="button" data-rug-shape="rect" class="${(!item.variant || item.variant === 'rect') ? 'active' : ''}">Rectangle</button>
              <button type="button" data-rug-shape="round" class="${item.variant === 'round' ? 'active' : ''}">Round</button>
              <button type="button" data-rug-shape="oval" class="${item.variant === 'oval' ? 'active' : ''}">Oval</button>
            </div>
          </div>
        ` : ''}
        ${item.type === 'curtain' ? `
          <div class="field" style="margin-top:8px;">
            <span>Snap Location</span>
            <div class="segmented segmented-2" id="ins-curtain-snap" role="group" aria-label="Curtain mount location">
              <button type="button" data-curtain-snap="window" class="${item.mount === 'window' ? 'active' : ''}" title="Snap rod and curtain against exterior window">Window</button>
              <button type="button" data-curtain-snap="partition" class="${item.mount === 'partition' ? 'active' : ''}" ${(!preset.partition || preset.partition.type === 'none') ? 'disabled title="Enable a partition first"' : 'title="Mount on counseling-space side of partition"'}>Partition (Inside)</button>
            </div>
          </div>
          ${(item.mount === 'partition' && preset.partition && (preset.partition.type === 'fixed-glass' || preset.partition.type === 'glass-brick')) ? `
            <div class="field" style="margin-top:8px;">
              <span>Partition Door Clearance</span>
              <div class="segmented segmented-2" id="ins-curtain-partfit" role="group" aria-label="Partition curtain door clearance">
                ${Object.entries(CURTAIN_PART_FITS).map(([k, lbl]) => `<button type="button" data-curtain-partfit="${escapeHtml(k)}" class="${(item.partFit || 'clear-door') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
              </div>
            </div>
          ` : ''}
          <div class="field" style="margin-top:8px;">
            <span>Curtain Drape</span>
            <div class="segmented segmented-full" id="ins-curtain-drape" role="group" aria-label="Curtain drape state">
              ${Object.entries(CURTAIN_DRAPE_STATES).map(([k, lbl]) => `<button type="button" data-curtain-drape="${escapeHtml(k)}" class="${(item.variant || 'parted') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
          </div>
          <div class="field" style="margin-top:8px;">
            <span>Fabric</span>
            <div class="segmented segmented-2" id="ins-curtain-fabric" role="group" aria-label="Curtain fabric">
              ${Object.entries(CURTAIN_FABRICS).map(([k, lbl]) => `<button type="button" data-curtain-fabric="${escapeHtml(k)}" class="${(item.fabric || 'opaque') === k ? 'active' : ''}">${escapeHtml(lbl)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        ${item.type === 'acoustic-panel' ? `
          <label class="field" style="margin-top:8px;">
            <span>Wall Feature Type</span>
            <select id="ins-variant">
              ${Object.entries(WALL_FEATURE_VARIANTS).map(([k, lbl]) => `<option value="${escapeHtml(k)}" ${(item.variant || 'art') === k ? 'selected' : ''}>${escapeHtml(lbl)}</option>`).join('')}
            </select>
          </label>
        ` : ''}
        <div class="field" style="margin-top:8px;">
          <span>${escapeHtml(colLabel)}</span>
          <div class="swatch-row" id="ins-color-swatches">
            ${FURNITURE_COLOR_SWATCHES.map((s) => `<button type="button" class="swatch${s.color.toUpperCase() === curCol ? ' active' : ''}" data-furn-color="${escapeHtml(s.color)}" title="${escapeHtml(s.title)}" style="background:${escapeHtml(s.color)}"></button>`).join('')}
            <label class="color-picker-wrap" title="Pick custom furniture color">
              <input id="ins-color-picker" type="color" value="${escapeHtml(colPickerVal)}" />
              <span id="ins-color-hex">${escapeHtml(curCol)}</span>
            </label>
          </div>
        </div>
        ${['desk', 'credenza', 'coffee-table', 'bookshelf'].includes(item.type) ? `
          <div class="lamp-slot-section">
            <div class="lamp-slot-head">
              <span>Small Table Lamps</span>
              ${activeSlots.length ? '<button id="ins-lamps-clear" class="btn-link" type="button">Clear</button>' : ''}
            </div>
            <div class="lamp-pad">
              <button type="button" class="lamp-slot${hasSlot('back-left')}" data-lamp-slot="back-left">Back-Left</button>
              <button type="button" class="lamp-slot${hasSlot('back-right')}" data-lamp-slot="back-right">Back-Right</button>
              <button type="button" class="lamp-slot lamp-slot-center${hasSlot('center')}" data-lamp-slot="center">Center</button>
              <button type="button" class="lamp-slot${hasSlot('front-left')}" data-lamp-slot="front-left">Front-Left</button>
              <button type="button" class="lamp-slot${hasSlot('front-right')}" data-lamp-slot="front-right">Front-Right</button>
            </div>
            ${item.type === 'bookshelf' ? `
              <label class="field" style="margin-top:6px;">
                <span>Shelf Level</span>
                <select id="ins-lamp-level">
                  <option value="mid" ${(item.lampLevel || 'mid') === 'mid' ? 'selected' : ''}>Mid Counter Shelf (~0.81 m)</option>
                  <option value="top" ${item.lampLevel === 'top' ? 'selected' : ''}>Top of Bookcase</option>
                </select>
              </label>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;

    const deselectBtn = $('ins-deselect');
    if (deselectBtn) deselectBtn.addEventListener('click', () => selectItem(null, null));

    const bindNum = (id, key) => {
      $(id).addEventListener('change', (e) => {
        pushHistory();
        const raw = Number(e.target.value);
        const val = Number.isFinite(raw) ? raw : 0;
        if (item.type === 'rug' && item.variant === 'round' && (key === 'w' || key === 'd')) {
          const maxDim = Math.min(room.length, room.width);
          const size = clamp(round2(val), 0.2, maxDim);
          const cx = item.x + item.w / 2;
          const cy = item.y + item.d / 2;
          item.w = size;
          item.d = size;
          item.x = round2(cx - size / 2);
          item.y = round2(cy - size / 2);
          clampFurnitureToRoom(item, room, preset.soundproofing);
        } else {
          if (key === 'w') item.w = clamp(round2(val), 0.1, room.length);
          else if (key === 'd') item.d = clamp(round2(val), 0.02, room.width);
          else if (key === 'h') item.h = clamp(round2(val), 0.01, room.height);
          else if (key === 'rot') item.rot = ((Math.round(val) % 360) + 360) % 360;
          else item[key] = round2(val);
          if (item.type === 'curtain' && (key === 'x' || key === 'y' || key === 'rot')) {
            item.mount = 'free';
          }
          if (key !== 'h') clampFurnitureToRoom(item, room, preset.soundproofing);
        }
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    };
    let labelPushed = false;
    $('ins-label').addEventListener('input', (e) => {
      if (!labelPushed) { pushHistory(); labelPushed = true; }
      item.label = e.target.value;
      refreshAll({ inspector: false, dirty: true, furnitureTransformOnly: item });
    });
    bindNum('ins-x', 'x');
    bindNum('ins-y', 'y');
    bindNum('ins-w', 'w');
    bindNum('ins-d', 'd');
    bindNum('ins-h', 'h');
    bindNum('ins-rot', 'rot');

    $('ins-rot-45').addEventListener('click', () => {
      pushHistory();
      item.rot = ((item.rot || 0) + 45) % 360;
      if (item.type === 'curtain') item.mount = 'free';
      clampFurnitureToRoom(item, room, preset.soundproofing);
      refreshAll({ inspector: true, dirty: true, furnitureTransformOnly: item });
    });
    $('ins-rot-90').addEventListener('click', () => {
      pushHistory();
      item.rot = ((item.rot || 0) + 90) % 360;
      if (item.type === 'curtain') item.mount = 'free';
      clampFurnitureToRoom(item, room, preset.soundproofing);
      refreshAll({ inspector: true, dirty: true, furnitureTransformOnly: item });
    });
    const dupBtn = $('ins-duplicate');
    if (dupBtn) {
      dupBtn.addEventListener('click', () => duplicateSelectedFurniture());
    }
    $('ins-delete').addEventListener('click', () => {
      pushHistory();
      preset.furniture = preset.furniture.filter((f) => f.id !== item.id);
      state.selected = null;
      refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
    });
    const laptopCb = $('ins-show-laptop');
    if (laptopCb) {
      laptopCb.addEventListener('change', (e) => {
        pushHistory();
        item.showLaptop = e.target.checked;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    }
    box.querySelectorAll('[data-lamp-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        const slot = btn.dataset.lampSlot;
        const curr = Array.isArray(item.tableLamps) ? [...item.tableLamps] : [];
        const idx = curr.indexOf(slot);
        if (idx >= 0) curr.splice(idx, 1);
        else curr.push(slot);
        if (curr.length) item.tableLamps = curr;
        else delete item.tableLamps;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    const lampsClear = $('ins-lamps-clear');
    if (lampsClear) {
      lampsClear.addEventListener('click', () => {
        pushHistory();
        delete item.tableLamps;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    }
    const lampLevelSel = $('ins-lamp-level');
    if (lampLevelSel) {
      lampLevelSel.addEventListener('change', (e) => {
        pushHistory();
        item.lampLevel = e.target.value;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    }
    const insVariantSel = $('ins-variant');
    if (insVariantSel) {
      insVariantSel.addEventListener('change', (e) => {
        pushHistory();
        const val = e.target.value;
        if (item.type === 'modular-chair') {
          for (const f of preset.furniture || []) {
            if (f.type === 'modular-chair') f.variant = val;
          }
        } else if (item.type === 'acoustic-panel') {
          const defaultTitles = new Set([...Object.values(WALL_FEATURE_VARIANTS), 'Wall Feature']);
          item.variant = val;
          if (defaultTitles.has(item.label) && WALL_FEATURE_VARIANTS[val]) {
            item.label = WALL_FEATURE_VARIANTS[val];
          }
        }
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    }
    const applyShapeVariant = (shape, { elongateFromSquare = false } = {}) => {
      const cx = item.x + item.w / 2;
      const cy = item.y + item.d / 2;
      item.variant = shape;
      if (shape === 'round') {
        const size = Math.max(0.2, round2(Math.min(item.w, item.d)));
        item.w = size;
        item.d = size;
      } else if (elongateFromSquare && Math.abs(item.w - item.d) < 0.02) {
        item.w = round2(Math.min(1.6, Math.max(1.05, item.d * 1.55)));
      }
      item.x = round2(cx - item.w / 2);
      item.y = round2(cy - item.d / 2);
      clampFurnitureToRoom(item, room, preset.soundproofing);
    };
    box.querySelectorAll('#ins-rug-shape [data-rug-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        applyShapeVariant(btn.dataset.rugShape);
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    box.querySelectorAll('#ins-coffee-shape [data-coffee-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        applyShapeVariant(btn.dataset.coffeeShape, { elongateFromSquare: true });
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    box.querySelectorAll('#ins-sofa-style [data-sofa-style], #ins-desk-style [data-desk-style], #ins-bookshelf-style [data-bookshelf-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        item.variant = btn.dataset.sofaStyle || btn.dataset.deskStyle || btn.dataset.bookshelfStyle;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    box.querySelectorAll('#ins-curtain-snap [data-curtain-snap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetMount = btn.dataset.curtainSnap;
        const snap = targetMount === 'partition'
          ? getCurtainPartitionSnap(item, room, preset.partition)
          : getCurtainWindowSnap(item, room);
        if (!snap) {
          showToast('Select a partition divider first before mounting a curtain on it.', 'warn');
          return;
        }
        pushHistory();
        Object.assign(item, snap);
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    box.querySelectorAll('#ins-curtain-partfit [data-curtain-partfit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        item.partFit = btn.dataset.curtainPartfit;
        const snap = getCurtainPartitionSnap(item, room, preset.partition);
        if (snap) Object.assign(item, snap);
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    box.querySelectorAll('#ins-curtain-drape [data-curtain-drape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        item.variant = btn.dataset.curtainDrape;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    box.querySelectorAll('#ins-curtain-fabric [data-curtain-fabric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        item.fabric = btn.dataset.curtainFabric;
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      });
    });
    let colorPushed = false;
    const applyFurnColor = (col, rebuild = true) => {
      if (!colorPushed) { pushHistory(); colorPushed = true; }
      const hex = (col || '#B68D65').toUpperCase();
      if (item.type === 'modular-chair') {
        for (const f of preset.furniture || []) {
          if (f.type === 'modular-chair') f.color = hex;
        }
      } else {
        item.color = hex;
      }
      const hexEl = $('ins-color-hex');
      if (hexEl) hexEl.textContent = hex;
      box.querySelectorAll('#ins-color-swatches [data-furn-color]').forEach((b) => {
        b.classList.toggle('active', b.dataset.furnColor.toUpperCase() === hex);
      });
      refreshAll({ inspector: rebuild, dirty: true, groups: { furniture: true } });
      if (rebuild) colorPushed = false;
    };
    box.querySelectorAll('#ins-color-swatches [data-furn-color]').forEach((btn) => {
      btn.addEventListener('click', () => applyFurnColor(btn.dataset.furnColor, true));
    });
    const insColPicker = $('ins-color-picker');
    if (insColPicker) {
      insColPicker.addEventListener('input', (e) => applyFurnColor(e.target.value, false));
      insColPicker.addEventListener('change', (e) => applyFurnColor(e.target.value, true));
    }
    updateCanvasHintBar();
  } else if (state.selected.kind === 'electrical') {
    const item = (preset.electrical || []).find((e) => e.id === state.selected.id);
    if (!item) {
      state.selected = null;
      if (tabDot) tabDot.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      box.classList.add('hidden');
      updateCanvasHintBar();
      return;
    }
    emptyEl.classList.add('hidden');
    box.classList.remove('hidden');
    const isFree = item.wall === 'ceiling';
    const maxAffCm = Math.round(room.height * 100);
    const typeOptions = Object.entries(ELEC_CATALOG)
      .map(([k, v]) => `<option value="${escapeHtml(k)}" ${k === item.type ? 'selected' : ''}>${escapeHtml(v.label)}</option>`)
      .join('');
    const wallOptions = ['top', 'bottom', 'left', 'right', 'partition', 'ceiling']
      .map((w) => `<option value="${escapeHtml(w)}" ${w === item.wall ? 'selected' : ''}>${escapeHtml(w.toUpperCase())}</option>`)
      .join('');

    const isLight = item.type === 'CL' || item.type === 'WL' || item.type === 'LED';
    const switches = (preset.electrical || []).filter((e) => e.type === 'SW1' || e.type === 'SW2');
    const switchOptions = `<option value="">None (Direct / Unlinked)</option>` + switches.map((sw) =>
      `<option value="${escapeHtml(sw.id)}" ${sw.id === item.switchId ? 'selected' : ''}>${escapeHtml(sw.code)} (${escapeHtml(sw.wall.toUpperCase())})</option>`
    ).join('');

    box.innerHTML = `
      <div class="panel-group">
        <div class="inspector-header">
          <h3>Selected Electrical Point</h3>
          <button id="ins-deselect" class="btn-icon" type="button" title="Deselect (Esc)" aria-label="Deselect">×</button>
        </div>
        <div class="form-grid">
          <label class="field"><span>Code</span><input id="ins-code" type="text" value="${escapeHtml(item.code)}" /></label>
          <label class="field">
            <span>Status</span>
            <select id="ins-status">
              <option value="new" ${item.status !== 'existing' ? 'selected' : ''}>Planned (New)</option>
              <option value="existing" ${item.status === 'existing' ? 'selected' : ''}>Existing (Keep)</option>
            </select>
          </label>
        </div>
        <label class="field"><span>Symbol Type</span><select id="ins-type">${typeOptions}</select></label>
        <div class="form-grid">
          <label class="field"><span>Wall</span><select id="ins-wall">${wallOptions}</select></label>
          <label class="field"><span>Height AFF (cm)</span><input id="ins-aff" type="number" step="5" min="0" max="${maxAffCm}" value="${Math.round((item.heightAff ?? 0.3) * 100)}" /></label>
        </div>
        ${isFree ? `
          <div class="form-grid">
            <label class="field"><span>Ceiling X (m)</span><input id="ins-cx" type="number" step="0.05" value="${(item.x ?? 2).toFixed(2)}" /></label>
            <label class="field"><span>Ceiling Y (m)</span><input id="ins-cy" type="number" step="0.05" value="${(item.y ?? 1.6).toFixed(2)}" /></label>
          </div>
        ` : `
          <label class="field"><span>Position Along Wall (m)</span><input id="ins-pos" type="number" step="0.05" value="${(item.pos ?? 1).toFixed(2)}" /></label>
        `}
        ${isLight ? `
          <label class="field"><span>Controlled By Switch</span><select id="ins-switch">${switchOptions}</select></label>
        ` : ''}
        <label class="field"><span>Circuit ID</span><input id="ins-circuit" type="text" value="${escapeHtml(item.circuit || '')}" /></label>
        <label class="field"><span>Contractor Notes</span><textarea id="ins-notes" rows="2">${escapeHtml(item.notes || '')}</textarea></label>
        <label class="field"><span>Greek Contractor Notes (ΕΛ)</span><textarea id="ins-notes-el" rows="2">${escapeHtml(item.notesEl || '')}</textarea></label>
        <button id="ins-delete" class="btn btn-sm btn-danger" type="button" style="width:100%;">Delete Point</button>
      </div>
    `;

    const elecDeselectBtn = $('ins-deselect');
    if (elecDeselectBtn) elecDeselectBtn.addEventListener('click', () => selectItem(null, null));

    let codePushed = false;
    $('ins-code').addEventListener('input', (e) => {
      if (!codePushed) { pushHistory(); codePushed = true; }
      item.code = e.target.value;
      refreshAll({ inspector: false, dirty: true, groups: { electrical: true } });
    });
    $('ins-status').addEventListener('change', (e) => {
      pushHistory();
      item.status = e.target.value;
      refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    });
    $('ins-type').addEventListener('change', (e) => {
      pushHistory();
      item.type = e.target.value;
      refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    });
    $('ins-wall').addEventListener('change', (e) => {
      pushHistory();
      item.wall = e.target.value;
      if (item.wall === 'ceiling') {
        item.x = item.x ?? room.length / 2;
        item.y = item.y ?? room.width / 2;
        item.heightAff = room.height;
      } else {
        item.pos = item.pos ?? 1.5;
      }
      refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    });
    $('ins-aff').addEventListener('change', (e) => {
      pushHistory();
      item.heightAff = clamp((Number(e.target.value) || 0) / 100, 0, room.height);
      refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    });
    if (isFree) {
      $('ins-cx').addEventListener('change', (e) => {
        pushHistory();
        item.x = round2(clamp(Number(e.target.value) || 0, 0.15, room.length - 0.15));
        refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
      });
      $('ins-cy').addEventListener('change', (e) => {
        pushHistory();
        item.y = round2(clamp(Number(e.target.value) || 0, 0.15, room.width - 0.15));
        refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
      });
    } else {
      $('ins-pos').addEventListener('change', (e) => {
        pushHistory();
        const maxLen = (item.wall === 'left' || item.wall === 'right' || item.wall === 'partition') ? room.width : room.length;
        item.pos = round2(clamp(Number(e.target.value) || 0, 0.05, Math.max(0.1, maxLen - 0.05)));
        refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
      });
    }
    const switchSel = $('ins-switch');
    if (switchSel) {
      switchSel.addEventListener('change', (e) => {
        pushHistory();
        if (e.target.value) item.switchId = e.target.value;
        else delete item.switchId;
        refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
      });
    }
    let circuitPushed = false;
    $('ins-circuit').addEventListener('input', (e) => {
      if (!circuitPushed) { pushHistory(); circuitPushed = true; }
      item.circuit = e.target.value;
      refreshAll({ inspector: false, dirty: true, groups: { electrical: true } });
    });
    let notesPushed = false;
    $('ins-notes').addEventListener('input', (e) => {
      if (!notesPushed) { pushHistory(); notesPushed = true; }
      item.notes = e.target.value;
      refreshAll({ inspector: false, dirty: true, groups: { electrical: true } });
    });
    let notesElPushed = false;
    $('ins-notes-el').addEventListener('input', (e) => {
      if (!notesElPushed) { pushHistory(); notesElPushed = true; }
      item.notesEl = e.target.value;
      refreshAll({ inspector: false, dirty: true, groups: { electrical: true } });
    });
    $('ins-delete').addEventListener('click', () => {
      pushHistory();
      preset.electrical = preset.electrical.filter((e) => e.id !== item.id);
      for (const e of preset.electrical) {
        if (e.switchId === item.id) delete e.switchId;
      }
      state.selected = null;
      refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    });
    updateCanvasHintBar();
  }
}

export function rotateSelectedFurniture(deltaDeg = 45) {
  if (!state.selected || state.selected.kind !== 'furniture') return false;
  const preset = getActivePreset();
  const item = preset && (preset.furniture || []).find((f) => f.id === state.selected.id);
  if (!item) return false;
  pushHistory();
  item.rot = (((item.rot || 0) + deltaDeg) % 360 + 360) % 360;
  clampFurnitureToRoom(item, state.config.room, preset.soundproofing);
  refreshAll({ inspector: true, dirty: true, furnitureTransformOnly: item });
  return true;
}

export function deleteSelectedItem() {
  if (!state.selected) return false;
  const preset = getActivePreset();
  if (!preset) return false;
  pushHistory();
  if (state.selected.kind === 'furniture') {
    preset.furniture = preset.furniture.filter((f) => f.id !== state.selected.id);
    state.selected = null;
    refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
    return true;
  }
  if (state.selected.kind === 'electrical') {
    const delId = state.selected.id;
    preset.electrical = preset.electrical.filter((p) => p.id !== delId);
    for (const p of preset.electrical) {
      if (p.switchId === delId) delete p.switchId;
    }
    state.selected = null;
    refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    return true;
  }
  return false;
}

export function duplicateSelectedFurniture() {
  const preset = getActivePreset();
  if (!preset || !state.selected || state.selected.kind !== 'furniture') return false;
  const orig = (preset.furniture || []).find((f) => f.id === state.selected.id);
  if (!orig) return false;
  pushHistory();
  const copy = cloneData(orig);
  copy.id = `f-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  copy.x = round2(copy.x + 0.25);
  copy.y = round2(copy.y + 0.25);
  clampFurnitureToRoom(copy, state.config.room, preset.soundproofing);
  preset.furniture.push(copy);
  selectItem('furniture', copy.id);
  refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
  return true;
}

function openProposalsTab() {
  const shell = document.querySelector('.app-shell');
  if (shell && shell.classList.contains('sidebar-collapsed')) {
    setSidebarCollapsed(false);
  }
  switchTab('snapshots');
  const authorInput = $('snap-author');
  const nameInput = $('snap-name');
  if (authorInput && !authorInput.value.trim()) authorInput.focus();
  else if (nameInput) nameInput.focus();
}

export function bindUIEvents() {
  registerSaveProposalHandler(() =>
    updateActiveSnapshot(() => refreshAll({ inspector: true, dirty: false }))
  );
  document.querySelectorAll('#stage-switcher [data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => setStage(btn.dataset.stage));
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('#view-mode-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (walkRestoreLayout) walkRestoreLayout.viewMode = btn.dataset.view;
      setViewMode(btn.dataset.view);
      if (btn.dataset.view !== '3d' && state.viewer3d && state.viewer3d.isWalkthroughActive && state.viewer3d.isWalkthroughActive()) {
        state.viewer3d.stopWalkthrough();
      }
    });
  });

  $('preset-select').addEventListener('change', (e) => {
    state.config.activePresetId = e.target.value;
    state.selected = null;
    state.selectedIds = [];
    refreshAll({ inspector: true, dirty: false });
  });

  const resetTplBtn = $('btn-reset-template');
  if (resetTplBtn) {
    resetTplBtn.addEventListener('click', () => {
      const preset = getActivePreset();
      if (!preset) return;
      if (!confirm(`Reset "${preset.name}" back to its original baseline? Unsaved changes on this template will be lost.`)) return;
      if (resetActiveTemplate()) {
        refreshAll({ inspector: true, dirty: false });
      }
    });
  }

  const emptyRoomBtn = $('btn-empty-room');
  if (emptyRoomBtn) {
    emptyRoomBtn.addEventListener('click', () => {
      if (isPresetModified(EMPTY_ROOM_PRESET_ID)) {
        if (!confirm('Clear your previous edits in Option 0: Empty Room and start from a blank room?')) return;
      }
      if (startEmptyRoom()) {
        refreshAll({ inspector: true, dirty: false });
      }
    });
  }

  document.querySelectorAll('#desk-arrange-palette [data-desk-arrange]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = getActivePreset();
      pushHistory();
      if (preset && preset.deskArrangement === btn.dataset.deskArrange) {
        clearDeskArrangement();
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
        showToast('Cleared workspace desks & chairs (Ctrl+Z to undo).', 'info');
        return;
      }
      applyDeskArrangement(btn.dataset.deskArrange);
      refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
    });
  });
  $('toggle-desk-laptops').addEventListener('change', (e) => {
    const preset = getActivePreset();
    if (!preset) return;
    pushHistory();
    for (const f of preset.furniture || []) {
      if (f.type === 'desk') f.showLaptop = e.target.checked;
    }
    refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
  });

  document.querySelectorAll('#counseling-seating-palette [data-counseling-seating]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = getActivePreset();
      pushHistory();
      if (preset && preset.counselingSeating === btn.dataset.counselingSeating) {
        clearCounselingLayout();
        refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
        showToast('Cleared counseling seating & tables (Ctrl+Z to undo).', 'info');
        return;
      }
      applyCounselingLayout(btn.dataset.counselingSeating);
      refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
    });
  });

  $('btn-toggle-sidebar').addEventListener('click', () => {
    const shell = document.querySelector('.app-shell');
    const collapsed = !(shell && shell.classList.contains('sidebar-collapsed'));
    if (walkRestoreLayout) walkRestoreLayout.sidebarCollapsed = collapsed;
    setSidebarCollapsed(collapsed);
  });
  const closeSidebarMobileBtn = $('btn-close-sidebar-mobile');
  if (closeSidebarMobileBtn) closeSidebarMobileBtn.addEventListener('click', () => setSidebarCollapsed(true));
  const sidebarBackdrop = $('sidebar-backdrop');
  if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', () => setSidebarCollapsed(true));

  const canvasRotateBtn = $('btn-canvas-rotate');
  if (canvasRotateBtn) canvasRotateBtn.addEventListener('click', () => rotateSelectedFurniture(45));
  const canvasEditBtn = $('btn-canvas-edit');
  if (canvasEditBtn) {
    canvasEditBtn.addEventListener('click', () => {
      switchTab('inspector');
      setSidebarCollapsed(false);
    });
  }
  const canvasDeleteBtn = $('btn-canvas-delete');
  if (canvasDeleteBtn) canvasDeleteBtn.addEventListener('click', () => deleteSelectedItem());

  $('btn-toggle-orientation').addEventListener('click', () => {
    state.planPortrait = !state.planPortrait;
    syncOrientationButton();
    renderPlanSVG($('plan-svg'), { interactive: true });
  });

  $('btn-toggle-folding').addEventListener('click', () => {
    const p = getActivePreset();
    if (p.partition && p.partition.type === 'folding') {
      pushHistory();
      p.partition.open = !p.partition.open;
      refreshAll({ inspector: true, dirty: true, groups: { partition: true } });
    }
  });

  document.querySelectorAll('#quick-partition-group [data-part-type]').forEach((btn) => {
    btn.addEventListener('click', () => setPartitionType(btn.dataset.partType));
  });

  let partSlidePushed = false;
  $('partition-x').addEventListener('input', (e) => {
    if (!partSlidePushed) { pushHistory(); partSlidePushed = true; }
    const p = getActivePreset();
    p.partition.x = Number(e.target.value);
    const syncedCurtains = syncPartitionCurtains(p, state.config.room);
    refreshAll({
      inspector: false,
      dirty: true,
      groups: { partition: true, pendants: true, electrical: true, ...(syncedCurtains ? { furniture: true } : {}) }
    });
  });
  $('partition-x').addEventListener('change', () => {
    partSlidePushed = false;
    const p = getActivePreset();
    const syncedCurtains = syncPartitionCurtains(p, state.config.room);
    refreshAll({
      inspector: true,
      dirty: true,
      groups: { partition: true, pendants: true, electrical: true, ...(syncedCurtains ? { furniture: true } : {}) }
    });
  });

  $('btn-snap-column').addEventListener('click', () => {
    const p = getActivePreset();
    pushHistory();
    p.partition.x = getMidColumnX(state.config.room);
    const syncedCurtains = syncPartitionCurtains(p, state.config.room);
    refreshAll({
      inspector: true,
      dirty: true,
      groups: { partition: true, pendants: true, electrical: true, ...(syncedCurtains ? { furniture: true } : {}) }
    });
  });

  $('partition-frosted').addEventListener('change', (e) => {
    pushHistory();
    getActivePreset().partition.frosted = e.target.checked;
    refreshAll({ inspector: true, dirty: true, groups: { partition: true } });
  });
  $('partition-open').addEventListener('change', (e) => {
    pushHistory();
    getActivePreset().partition.open = e.target.checked;
    refreshAll({ inspector: true, dirty: true, groups: { partition: true } });
  });
  $('partition-door-frosted').addEventListener('change', (e) => {
    pushHistory();
    getActivePreset().partition.doorFrosted = e.target.checked;
    refreshAll({ inspector: true, dirty: true, groups: { partition: true } });
  });

  $('toggle-ceiling-pendants').addEventListener('change', (e) => {
    const p = getActivePreset();
    pushHistory();
    p.showPendants = e.target.checked;
    if (p.pendantHeight == null) p.pendantHeight = 2.10;
    refreshAll({ inspector: true, dirty: true, groups: { pendants: true } });
  });

  const ledCoveToggle = $('toggle-led-cove');
  if (ledCoveToggle) {
    ledCoveToggle.addEventListener('change', (e) => {
      pushHistory();
      getActivePreset().showLedCove = e.target.checked;
      refreshAll({ inspector: true, dirty: true, groups: { pendants: true } });
    });
  }

  $('pendant-style').addEventListener('change', (e) => {
    pushHistory();
    getActivePreset().pendantStyle = e.target.value;
    refreshAll({ inspector: true, dirty: true, groups: { pendants: true } });
  });

  let pendSlidePushed = false;
  $('pendant-height').addEventListener('input', (e) => {
    if (!pendSlidePushed) { pushHistory(); pendSlidePushed = true; }
    const p = getActivePreset();
    p.pendantHeight = Number(e.target.value);
    $('pendant-height-val').textContent = `${p.pendantHeight.toFixed(2)} m`;
    refreshAll({ inspector: false, dirty: true, groups: { pendants: true } });
  });
  $('pendant-height').addEventListener('change', () => {
    pendSlidePushed = false;
    refreshAll({ inspector: true, dirty: true, groups: { pendants: true } });
  });

  document.querySelectorAll('#wall-swatches .swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushHistory();
      const finishes = getActiveFinishes();
      finishes.wallColor = btn.dataset.color;
      if (state.viewer3d && state.viewer3d.setWallColor) {
        state.viewer3d.setWallColor(finishes.wallColor);
        refreshAll({ inspector: true, dirty: true, groups: {} });
      } else {
        refreshAll({ inspector: true, dirty: true, groups: { room: true, partition: true } });
      }
    });
  });

  let wallColPushed = false;
  $('wall-color-picker').addEventListener('input', (e) => {
    if (!wallColPushed) { pushHistory(); wallColPushed = true; }
    const col = (e.target.value || '#E8E2D5').toUpperCase();
    getActiveFinishes().wallColor = col;
    $('wall-color-hex').textContent = col;
    document.querySelectorAll('#wall-swatches .swatch').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.color || '').toUpperCase() === col);
    });
    if (state.viewer3d && state.viewer3d.setWallColor) {
      state.viewer3d.setWallColor(col);
      refreshAll({ inspector: false, dirty: true, groups: {} });
    } else {
      refreshAll({ inspector: false, dirty: true, groups: { room: true, partition: true } });
    }
  });
  $('wall-color-picker').addEventListener('change', () => {
    wallColPushed = false;
    refreshAll({ inspector: true, dirty: true, groups: {} });
  });

  $('floor-type').addEventListener('change', (e) => {
    pushHistory();
    getActiveFinishes().floorType = e.target.value;
    refreshAll({ inspector: true, dirty: true, groups: { room: true } });
  });

  const ensureSp = () => {
    const p = getActivePreset();
    p.soundproofing = p.soundproofing || { walls: [], ceilingClouds: false, doorAcoustic: false, windowAcoustic: false };
    p.soundproofing.walls = p.soundproofing.walls || [];
    return p;
  };
  const bindSpWall = (id, wallName) => {
    $(id).addEventListener('change', (e) => {
      pushHistory();
      const p = ensureSp();
      const set = new Set(p.soundproofing.walls);
      if (e.target.checked) set.add(wallName);
      else set.delete(wallName);
      p.soundproofing.walls = [...set];
      refreshAll({ inspector: true, dirty: true, groups: { room: true } });
    });
  };
  bindSpWall('scope-sp-top', 'top');
  bindSpWall('scope-sp-bottom', 'bottom');
  bindSpWall('scope-sp-left', 'left');
  $('scope-ceiling-clouds').addEventListener('change', (e) => {
    pushHistory();
    ensureSp().soundproofing.ceilingClouds = e.target.checked;
    refreshAll({ inspector: true, dirty: true, groups: { room: true } });
  });
  $('scope-door-window').addEventListener('change', (e) => {
    pushHistory();
    const p = ensureSp();
    p.soundproofing.doorAcoustic = e.target.checked;
    p.soundproofing.windowAcoustic = e.target.checked;
    refreshAll({ inspector: true, dirty: true, groups: { room: true } });
  });

  const FURNITURE_VARIANT_PRESETS = {
    'acoustic-panel': {
      mirror: { label: WALL_FEATURE_VARIANTS.mirror, w: 0.7, h: 1.15 },
      art: { label: WALL_FEATURE_VARIANTS.art, w: 1.4, h: 1.0 },
      tv: { label: WALL_FEATURE_VARIANTS.tv, w: 1.25, h: 0.72 },
      whiteboard: { label: WALL_FEATURE_VARIANTS.whiteboard, w: 1.8, h: 1.0 }
    },
    'coffee-table': {
      round: { label: 'Round Coffee Table', w: 0.7, d: 0.7 },
      rect: { label: 'Rectangle Coffee Table', w: 1.1, d: 0.6 },
      oval: { label: 'Oval Coffee Table', w: 1.1, d: 0.65 }
    },
    desk: {
      'rounded-pedestal': { label: 'Rounded Pedestal Table', w: 1.4, d: 0.75, showLaptop: false }
    },
    sofa: {
      rounded: { label: 'Rounded Sofa' },
      armless: { label: 'Armless Sofa' }
    },
    bookshelf: {
      open: { label: 'Open Shelf', w: 0.9, d: 0.36 }
    },
    curtain: {
      window: { label: 'Window Curtain & Rod', variant: 'parted', fabric: 'opaque', mount: 'window' },
      partition: { label: 'Partition Curtain & Rod', variant: 'parted', fabric: 'opaque', mount: 'partition', partFit: 'clear-door' }
    }
  };
  document.querySelectorAll('[data-add-furniture]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushHistory();
      const type = btn.dataset.addFurniture;
      const variant = btn.dataset.variant || null;
      const def = FURNITURE_DEFAULTS[type];
      const preset = getActivePreset();
      const room = state.config.room;
      const id = `f-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const item = {
        id,
        type,
        label: def.label,
        x: 0,
        y: 0,
        w: def.w,
        d: def.d,
        h: def.h,
        rot: 0,
        color: def.color
      };
      const varSpec = variant && FURNITURE_VARIANT_PRESETS[type] && FURNITURE_VARIANT_PRESETS[type][variant];
      if (varSpec) {
        if (type !== 'curtain') item.variant = variant;
        Object.assign(item, varSpec);
      }
      if (type === 'modular-chair') {
        const chairDefs = getModularChairDefaults(preset);
        item.variant = chairDefs.variant;
        item.color = chairDefs.color;
      }
      const noPartitionForCurtain = type === 'curtain' && variant === 'partition' && (!preset.partition || preset.partition.type === 'none');
      Object.assign(item, findPlacement(item, room, preset));
      clampFurnitureToRoom(item, room, preset.soundproofing);
      preset.furniture.push(item);
      // Stay on the Layout tab so several items can be added in a row.
      state.selected = { kind: 'furniture', id };
      state.selectedIds = [id];
      refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      btn.classList.add('just-added');
      setTimeout(() => btn.classList.remove('just-added'), 450);
      if (noPartitionForCurtain) {
        showToast('No active partition — placed curtain by the window instead (click Partition in Inspector once enabled).', 'warn');
      } else {
        showToast(`Added ${item.label} — drag it on the plan, double-click to edit.`, 'info');
      }
    });
  });

  const clearFurnBtn = $('btn-clear-furniture');
  if (clearFurnBtn) {
    clearFurnBtn.addEventListener('click', () => {
      const preset = getActivePreset();
      if (!preset || !preset.furniture || !preset.furniture.length) return;
      if (!confirm(`Clear all ${preset.furniture.length} furniture items from "${preset.name}"?`)) return;
      pushHistory();
      preset.furniture = [];
      preset.deskArrangement = null;
      preset.counselingSeating = null;
      if (state.selected && state.selected.kind === 'furniture') state.selected = null;
      state.selectedIds = [];
      refreshAll({ inspector: true, dirty: true, groups: { furniture: true } });
      showToast('Cleared all furniture.', 'info');
    });
  }

  const bindLayer = (id, key) => {
    $(id).addEventListener('change', (e) => {
      state.layers[key] = e.target.checked;
      refreshAll({
        inspector: false,
        dirty: false,
        groups: key === 'electrical3d' ? { electrical: true } : {}
      });
    });
  };
  bindLayer('layer-electrical', 'electrical');
  bindLayer('layer-dimensions', 'dimensions');
  bindLayer('layer-zones', 'zones');
  bindLayer('layer-furniture', 'furniture');
  bindLayer('layer-3d-electrical', 'electrical3d');

  document.querySelectorAll('[data-contractor-lang]').forEach((btn) => {
    btn.addEventListener('click', () => setContractorLang(btn.dataset.contractorLang));
  });

  document.querySelectorAll('[data-place-elec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.placeElec;
      setPlacementType(state.placementType === t ? null : t);
    });
  });
  $('btn-cancel-place').addEventListener('click', () => setPlacementType(null));
  const cancelOverlayBtn = $('btn-cancel-place-overlay');
  if (cancelOverlayBtn) cancelOverlayBtn.addEventListener('click', () => setPlacementType(null));
  $('btn-clear-electrical').addEventListener('click', () => {
    const preset = getActivePreset();
    if (!preset || !preset.electrical || !preset.electrical.length) return;
    if (!confirm(`Clear all ${preset.electrical.length} electrical points from "${preset.name}" to design from scratch?`)) return;
    pushHistory();
    preset.electrical = [];
    setPlacementType(null);
    if (state.selected && state.selected.kind === 'electrical') state.selected = null;
    refreshAll({ inspector: true, dirty: true, groups: { electrical: true } });
    showToast('Cleared all electrical points.', 'info');
  });

  $('btn-apply-room').addEventListener('click', () => {
    pushHistory();
    const r = state.config.room;
    r.length = clamp(Number($('room-length').value) || r.length, 4, 20);
    r.straightWallSketched = Number($('room-straight-sketch').value) || r.straightWallSketched;
    r.width = clamp(Number($('room-width').value) || r.width, 2, 10);
    r.height = clamp(Number($('room-height').value) || r.height, 2.0, 5.0);
    r.door.width = clamp(Number($('room-door-w').value) || r.door.width, 0.6, r.width - 0.3);
    r.door.height = clamp(Number($('room-door-h').value) || r.door.height, 1.8, r.height - 0.1);
    r.door.offsetFromTop = round2(clamp(r.door.offsetFromTop, 0.05, Math.max(0.05, r.width - r.door.width - 0.05)));
    r.window.sillHeight = clamp(Number($('room-win-sill').value) || r.window.sillHeight, 0.2, r.height - 0.5);
    r.window.width = clamp(Number($('room-win-w').value) || r.width, 0.8, r.width);
    r.window.offsetFromTop = round2(Math.max(0, (r.width - r.window.width) / 2));
    r.window.height = round2(Math.max(0.5, r.height - r.window.sillHeight));

    const bottomBeam = (r.beams || []).find((b) => b.id === 'beam-bottom');
    if (bottomBeam) {
      bottomBeam.w = r.length;
      bottomBeam.y = round2(r.width - bottomBeam.d);
    }
    for (const col of r.columns || []) {
      col.y = round2(r.width - col.d);
      col.x = round2(clamp(col.x, 0, Math.max(0, r.length - col.w)));
    }
    markRoomModified();
    refreshAll({ inspector: true, dirty: true });
    showToast('Updated room shell dimensions.', 'success');
  });

  document.querySelectorAll('#cam-presets button[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#cam-presets button[data-cam]').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.viewer3d) state.viewer3d.setCameraPreset(btn.dataset.cam);
    });
  });

  const walkBtn = $('btn-walkthrough');
  if (walkBtn) {
    walkBtn.addEventListener('click', () => {
      if (state.viewer3d) state.viewer3d.toggleWalkthrough();
    });
  }

  const humanBtn2d = $('btn-scale-human-2d');
  const onHumanToggle = () => {
    setScaleHumanOn(!state.scaleHuman.on);
    renderPlanSVG($('plan-svg'), { interactive: true });
  };
  if (humanBtn2d) humanBtn2d.addEventListener('click', onHumanToggle);

  // Split-pane horizontal resizer
  const resizer = $('split-resizer');
  const workspace = $('workspace');
  if (resizer && workspace) {
    resizer.addEventListener('pointerdown', (e) => {
      if (state.viewMode !== 'split') return;
      e.preventDefault();
      resizer.setPointerCapture(e.pointerId);
      document.body.classList.add('is-resizing');

      const onMove = (ev) => {
        const rect = workspace.getBoundingClientRect();
        if (!rect.width) return;
        const pct = clamp(((ev.clientX - rect.left) / rect.width) * 100, 22, 74);
        workspace.style.setProperty('--split-2d', `${pct.toFixed(1)}%`);
        if (state.viewer3d) state.viewer3d.resize();
      };
      const onUp = () => {
        document.body.classList.remove('is-resizing');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (state.viewer3d) state.viewer3d.resize();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    resizer.addEventListener('dblclick', () => {
      workspace.style.removeProperty('--split-2d');
      if (state.viewer3d) state.viewer3d.resize();
    });
  }

  // Topbar overflow popover menu
  const moreBtn = $('btn-more-menu');
  const moreMenu = $('more-menu-dropdown');
  const closeMoreMenu = () => {
    if (!moreMenu || !moreBtn) return;
    moreMenu.classList.add('hidden');
    moreBtn.setAttribute('aria-expanded', 'false');
  };
  if (moreBtn && moreMenu) {
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !moreMenu.classList.contains('hidden');
      moreMenu.classList.toggle('hidden', isOpen);
      moreBtn.setAttribute('aria-expanded', String(!isOpen));
    });
    moreMenu.querySelectorAll('.menu-item').forEach((item) => {
      item.addEventListener('click', closeMoreMenu);
    });
    document.addEventListener('click', (e) => {
      if (!moreMenu.classList.contains('hidden') && !moreMenu.contains(e.target) && e.target !== moreBtn) {
        closeMoreMenu();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !moreMenu.classList.contains('hidden')) {
        closeMoreMenu();
      }
    });
  }

  const tourBtn = $('btn-start-tour');
  if (tourBtn) {
    tourBtn.addEventListener('click', () => startTutorial({ force: true }));
  }

  document.querySelectorAll('#lens-presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#lens-presets button').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.viewer3d) state.viewer3d.setLensFov(Number(btn.dataset.fov));
    });
  });

  $('btn-toggle-theme').addEventListener('click', () => {
    setTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  $('btn-undo').addEventListener('click', () => {
    if (undo()) refreshAll({ inspector: true, dirty: true });
  });
  $('btn-redo').addEventListener('click', () => {
    if (redo()) refreshAll({ inspector: true, dirty: true });
  });

  $('btn-quick-snapshot').addEventListener('click', openProposalsTab);

  const onSnapshotApplied = (opts = {}) => refreshAll({ inspector: true, dirty: opts.dirty !== undefined ? opts.dirty : true });
  $('btn-save-snapshot').addEventListener('click', createSnapshot);
  $('snap-author-filter').addEventListener('change', (e) => {
    state.snapshotAuthorFilter = e.target.value;
    renderSnapshotsUI(onSnapshotApplied);
  });
  $('btn-export-snapshots').addEventListener('click', exportSnapshots);
  $('btn-import-snapshots').addEventListener('click', () => {
    $('snap-import-file').click();
  });
  $('snap-import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) importSnapshots(file, onSnapshotApplied);
    e.target.value = '';
  });

  $('btn-save').addEventListener('click', async () => {
    await saveConfig({ onOpenProposals: openProposalsTab });
    renderSidebarUI();
    updateAppBanner();
  });
  const shareBtn = $('btn-share-link');
  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      const preset = getActivePreset();
      copyShareUrl(buildSharePayloadFromCurrent(), (preset && preset.name) || 'Current layout');
    });
  }
  const exportCfgBtn = $('btn-export-config');
  if (exportCfgBtn) exportCfgBtn.addEventListener('click', exportConfigJson);
  const resetDraftBtn = $('btn-reset-draft');
  if (resetDraftBtn) {
    resetDraftBtn.addEventListener('click', () => {
      if (!confirm('Discard your browser-saved changes and restore the published online layout?')) return;
      if (resetLocalDraft()) {
        refreshAll({ inspector: true, dirty: false });
      }
    });
  }

  $('btn-export-svg').addEventListener('click', exportSVG);
  $('btn-print').addEventListener('click', () => {
    buildPrintPack();
    window.print();
  });
  const printElevBtn = $('btn-print-elevations');
  if (printElevBtn) {
    printElevBtn.addEventListener('click', () => {
      buildPrintPack();
      window.print();
    });
  }

  window.addEventListener('beforeprint', buildPrintPack);

  window.addEventListener('beforeunload', (e) => {
    if (state.dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
    const mod = e.ctrlKey || e.metaKey;

    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveConfig({ onOpenProposals: openProposalsTab }).then(() => {
        renderSidebarUI();
        updateAppBanner();
      });
      return;
    }

    if (e.key === 'Escape') {
      if (state.viewer3d && state.viewer3d.isWalkthroughActive && state.viewer3d.isWalkthroughActive()) {
        state.viewer3d.stopWalkthrough({ returnToPreset: 'overview' });
        return;
      }
      if (state.placementType) {
        setPlacementType(null);
      } else if (isMobileViewport()) {
        const shell = document.querySelector('.app-shell');
        if (shell && !shell.classList.contains('sidebar-collapsed')) {
          setSidebarCollapsed(true);
          return;
        }
        if (state.selected && !isTyping) selectItem(null, null);
      } else if (state.selected && !isTyping) {
        selectItem(null, null);
      }
      return;
    }

    if (isTyping) return;

    if (mod && e.key.toLowerCase() === 'd' && state.selected && state.selected.kind === 'furniture') {
      e.preventDefault();
      duplicateSelectedFurniture();
      return;
    }

    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (undo()) refreshAll({ inspector: true, dirty: true });
      return;
    }
    if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      if (redo()) refreshAll({ inspector: true, dirty: true });
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected) {
      e.preventDefault();
      deleteSelectedItem();
      return;
    }

    if (e.key.toLowerCase() === 'r' && state.selected && state.selected.kind === 'furniture') {
      e.preventDefault();
      rotateSelectedFurniture(45);
    }
  });
}
