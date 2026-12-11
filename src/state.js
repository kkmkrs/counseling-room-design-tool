import {
  LOCAL_CONFIG_STORAGE_KEY,
  LOCAL_DRAFT_STORAGE_KEY,
  EMPTY_ROOM_PRESET_ID,
  PROPOSAL_PRESET_ID,
  SHARED_PRESET_ID
} from './constants.js';
import { $, cloneData, downloadTextFile, showToast } from './utils.js';

export const state = {
  config: null,
  publishedConfig: null,
  hasBackend: false,
  usingLocalDraft: false,
  sharedLinkMeta: null,
  dirty: false,
  modifiedPresetIds: new Set(),
  unsavedPresetIds: new Set(),
  roomModified: false,
  roomUnsaved: false,
  theme: 'light',
  stage: 'design',
  contractorLang: 'en',
  viewMode: 'split',
  planPortrait: true,
  scaleHuman: { on: false, x: null, y: null }, // 1.70 m scale person (view aid, not saved)
  activeTab: 'design',
  layers: {
    electrical: true,
    dimensions: true,
    zones: true,
    furniture: true,
    electrical3d: true
  },
  placementType: null,
  selected: null, // { kind: 'furniture' | 'electrical', id: string }
  selectedIds: [], // furniture IDs currently included in multi-selection
  drag: null,
  viewer3d: null,
  snapshots: [],
  activeSnapshotId: null,
  snapshotAuthorFilter: 'all',
  history: {
    past: [],
    future: []
  }
};

const MAX_HISTORY = 50;
let saveActiveProposalHandler = null;

export function registerSaveProposalHandler(fn) {
  saveActiveProposalHandler = fn;
}

export function getActivePreset() {
  if (!state.config) return null;
  return (
    state.config.presets.find((p) => p.id === state.config.activePresetId) ||
    state.config.presets[0]
  );
}

export function getActiveFinishes(preset = getActivePreset()) {
  const fallback = (state.config && state.config.finishes) || {
    wallColor: '#E8E2D5',
    floorType: 'terrazzo',
    woodTone: '#B68D65'
  };
  if (!preset) return fallback;
  if (!preset.finishes || typeof preset.finishes !== 'object') {
    preset.finishes = cloneData(fallback);
  }
  return preset.finishes;
}

export function getModularChairDefaults(preset) {
  const existing = ((preset && preset.furniture) || []).find((f) => f.type === 'modular-chair');
  return {
    variant: (existing && existing.variant) || 'scandi-oak',
    color: (existing && existing.color) || '#6E7F74'
  };
}

export function isBuiltInPreset(presetId) {
  return Boolean(
    state.publishedConfig &&
    Array.isArray(state.publishedConfig.presets) &&
    state.publishedConfig.presets.some((p) => p.id === presetId)
  );
}

export function isPresetModified(presetId = state.config && state.config.activePresetId) {
  return Boolean(presetId && state.modifiedPresetIds.has(presetId));
}

export function markPresetModified(presetId = state.config && state.config.activePresetId) {
  if (presetId) {
    state.modifiedPresetIds.add(presetId);
    state.unsavedPresetIds.add(presetId);
  }
  setDirty(true);
}

export function markRoomModified() {
  state.roomModified = true;
  state.roomUnsaved = true;
  setDirty(true);
}

export function setDirty(flag = true) {
  state.dirty = flag;
  const el = $('save-status');
  if (el) {
    el.textContent = flag ? 'Unsaved*' : (state.hasBackend ? 'Saved' : (state.usingLocalDraft ? 'Local' : 'Synced'));
    el.classList.toggle('dirty', flag);
  }
}

export function captureSnapshotState() {
  const preset = getActivePreset();
  if (!preset || !state.config) return null;
  getActiveFinishes(preset);
  return {
    activePresetId: state.config.activePresetId,
    activeSnapshotId: state.activeSnapshotId,
    room: cloneData(state.config.room),
    finishes: cloneData(state.config.finishes || {}),
    preset: cloneData(preset),
    modifiedPresetIds: [...state.modifiedPresetIds],
    unsavedPresetIds: [...state.unsavedPresetIds],
    roomModified: state.roomModified,
    roomUnsaved: state.roomUnsaved
  };
}

function restoreSnapshotState(snap) {
  if (!snap || !state.config) return;
  state.config.room = cloneData(snap.room);
  state.config.finishes = cloneData(snap.finishes);
  state.config.activePresetId = snap.activePresetId;
  state.activeSnapshotId = snap.activeSnapshotId ?? null;

  const idx = state.config.presets.findIndex((p) => p.id === snap.preset.id);
  if (idx >= 0) {
    state.config.presets[idx] = cloneData(snap.preset);
  } else {
    state.config.presets.push(cloneData(snap.preset));
  }

  // Clean up temporary slots if undoing away from them
  if (snap.activePresetId !== PROPOSAL_PRESET_ID) {
    state.config.presets = state.config.presets.filter((p) => p.id !== PROPOSAL_PRESET_ID);
  }
  if (snap.activePresetId !== SHARED_PRESET_ID) {
    state.config.presets = state.config.presets.filter((p) => p.id !== SHARED_PRESET_ID);
  }

  if (Array.isArray(snap.modifiedPresetIds)) state.modifiedPresetIds = new Set(snap.modifiedPresetIds);
  if (Array.isArray(snap.unsavedPresetIds)) state.unsavedPresetIds = new Set(snap.unsavedPresetIds);
  if (typeof snap.roomModified === 'boolean') state.roomModified = snap.roomModified;
  if (typeof snap.roomUnsaved === 'boolean') state.roomUnsaved = snap.roomUnsaved;

  state.selected = null;
}

export function pushHistory(entry = captureSnapshotState()) {
  if (!entry) return;
  state.history.past.push(entry);
  if (state.history.past.length > MAX_HISTORY) {
    state.history.past.shift();
  }
  state.history.future = [];
  updateHistoryButtons();
}

export function canUndo() {
  return state.history.past.length > 0;
}

export function canRedo() {
  return state.history.future.length > 0;
}

export function undo() {
  if (!canUndo()) return false;
  const current = captureSnapshotState();
  const prev = state.history.past.pop();
  if (current) state.history.future.push(current);
  restoreSnapshotState(prev);
  updateHistoryButtons();
  return true;
}

export function redo() {
  if (!canRedo()) return false;
  const current = captureSnapshotState();
  const next = state.history.future.pop();
  if (current) state.history.past.push(current);
  restoreSnapshotState(next);
  updateHistoryButtons();
  return true;
}

export function updateHistoryButtons() {
  const undoBtn = $('btn-undo');
  const redoBtn = $('btn-redo');
  if (undoBtn) undoBtn.disabled = !canUndo();
  if (redoBtn) redoBtn.disabled = !canRedo();
}

function normalizeConfigFinishes(cfg) {
  const baseFinishes = cfg.finishes || { wallColor: '#E8E2D5', floorType: 'terrazzo', woodTone: '#B68D65' };
  for (const p of cfg.presets || []) {
    if (!p.finishes || typeof p.finishes !== 'object') {
      p.finishes = cloneData(baseFinishes);
    }
  }
  return cfg;
}

function writeOnlineDraftStorage() {
  const overrides = {};
  for (const p of state.config.presets || []) {
    if (state.modifiedPresetIds.has(p.id) || p.id === PROPOSAL_PRESET_ID) {
      overrides[p.id] = cloneData(p);
    }
  }
  const payload = {
    activePresetId: state.config.activePresetId,
    activeSnapshotId: state.activeSnapshotId,
    overrides,
    roomOverride: state.roomModified ? cloneData(state.config.room) : null
  };
  const hasAny = Object.keys(overrides).length > 0 || Boolean(payload.roomOverride);
  if (!hasAny) {
    localStorage.removeItem(LOCAL_DRAFT_STORAGE_KEY);
    state.usingLocalDraft = false;
  } else {
    localStorage.setItem(LOCAL_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    state.usingLocalDraft = true;
  }
}

export async function loadConfig() {
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.room && Array.isArray(data.presets)) {
        normalizeConfigFinishes(data);
        state.hasBackend = true;
        state.publishedConfig = cloneData(data);
        state.config = data;
        state.usingLocalDraft = false;
        state.modifiedPresetIds.clear();
        state.unsavedPresetIds.clear();
        state.roomModified = false;
        state.roomUnsaved = false;
        return;
      }
    }
  } catch {
    // Static / online hosting fallback below
  }

  state.hasBackend = false;
  const res = await fetch('./room-config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load room-config.json (HTTP ${res.status})`);
  const published = normalizeConfigFinishes(await res.json());
  state.publishedConfig = cloneData(published);
  state.config = cloneData(published);
  state.modifiedPresetIds.clear();
  state.unsavedPresetIds.clear();
  state.roomModified = false;
  state.roomUnsaved = false;
  state.usingLocalDraft = false;

  try {
    const rawDraft = localStorage.getItem(LOCAL_DRAFT_STORAGE_KEY);
    if (rawDraft) {
      const draft = JSON.parse(rawDraft);
      if (draft && typeof draft === 'object') {
        if (draft.roomOverride && typeof draft.roomOverride === 'object') {
          state.config.room = draft.roomOverride;
          state.roomModified = true;
          state.usingLocalDraft = true;
        }
        if (draft.overrides && typeof draft.overrides === 'object') {
          for (const [id, ov] of Object.entries(draft.overrides)) {
            if (!ov || typeof ov !== 'object') continue;
            const idx = state.config.presets.findIndex((p) => p.id === id);
            if (idx >= 0) {
              state.config.presets[idx] = ov;
              state.modifiedPresetIds.add(id);
              state.usingLocalDraft = true;
            } else if (id === PROPOSAL_PRESET_ID) {
              state.config.presets.push(ov);
              state.modifiedPresetIds.add(id);
              state.usingLocalDraft = true;
            }
          }
        }
        if (draft.activePresetId && state.config.presets.some((p) => p.id === draft.activePresetId)) {
          state.config.activePresetId = draft.activePresetId;
        }
        if (draft.activeSnapshotId) {
          state.activeSnapshotId = draft.activeSnapshotId;
        }
      }
    }
  } catch {
    // Ignore storage issues
  }
}

export function resetActiveTemplate() {
  const preset = getActivePreset();
  if (!preset || !state.publishedConfig) return false;
  const baseline = (state.publishedConfig.presets || []).find((p) => p.id === preset.id);
  if (!baseline) return false;
  pushHistory();
  const idx = state.config.presets.findIndex((p) => p.id === preset.id);
  if (idx >= 0) {
    state.config.presets[idx] = cloneData(baseline);
  }
  state.modifiedPresetIds.delete(preset.id);
  state.unsavedPresetIds.delete(preset.id);
  state.selected = null;

  if (!state.hasBackend) {
    try {
      writeOnlineDraftStorage();
    } catch {
      // Ignore storage issues
    }
  }
  setDirty(state.unsavedPresetIds.size > 0 || state.roomUnsaved);
  showToast(`Reset "${baseline.name}" to baseline.`, 'info');
  return true;
}

export function startEmptyRoom() {
  if (!state.config || !state.publishedConfig) return false;
  const baseline = (state.publishedConfig.presets || []).find((p) => p.id === EMPTY_ROOM_PRESET_ID);
  if (!baseline) return false;
  pushHistory();
  const idx = state.config.presets.findIndex((p) => p.id === EMPTY_ROOM_PRESET_ID);
  if (idx >= 0) {
    state.config.presets[idx] = cloneData(baseline);
  } else {
    state.config.presets.unshift(cloneData(baseline));
  }
  state.modifiedPresetIds.delete(EMPTY_ROOM_PRESET_ID);
  state.unsavedPresetIds.delete(EMPTY_ROOM_PRESET_ID);
  state.config.activePresetId = EMPTY_ROOM_PRESET_ID;
  state.activeSnapshotId = null;
  state.selected = null;

  if (!state.hasBackend) {
    try {
      writeOnlineDraftStorage();
    } catch {
      // Ignore storage issues
    }
  }
  setDirty(state.unsavedPresetIds.size > 0 || state.roomUnsaved);
  showToast('Switched to Empty Room (Ctrl+Z to undo).', 'info');
  return true;
}

export async function saveConfig({ onOpenProposals } = {}) {
  if (!state.config) return;
  const active = getActivePreset();
  if (!active) return;

  if (active.id === PROPOSAL_PRESET_ID) {
    if (state.activeSnapshotId && saveActiveProposalHandler) {
      await saveActiveProposalHandler();
      return;
    }
    showToast('Name and save this layout under the Proposals tab.', 'info');
    if (onOpenProposals) onOpenProposals();
    return;
  }

  if (active.id === SHARED_PRESET_ID) {
    showToast('Open the Proposals tab to save this shared layout to your list.', 'info');
    if (onOpenProposals) onOpenProposals();
    return;
  }

  if (active.id === EMPTY_ROOM_PRESET_ID) {
    const hasEdits =
      (active.furniture && active.furniture.length > 0) ||
      (active.electrical && active.electrical.length > 0) ||
      (active.partition && active.partition.type !== 'none');
    if (hasEdits) {
      const saveAsProposal = confirm(
        'Option 0 is the Empty Room template.\n\nClick OK to save this as a new Proposal instead (recommended), or Cancel to abort overwriting Empty Room.'
      );
      if (saveAsProposal && onOpenProposals) {
        onOpenProposals();
      }
      return;
    }
  }

  if (!state.hasBackend) {
    try {
      writeOnlineDraftStorage();
      state.unsavedPresetIds.clear();
      state.roomUnsaved = false;
      setDirty(false);
      showToast(`Saved "${active.name}" to your browser. Use Proposals or Share Link to share.`, 'success');
    } catch (err) {
      showToast('Browser storage save failed: ' + err.message, 'error');
    }
    return;
  }

  // Local server: persist ONLY the active built-in preset (plus room if modified) onto publishedConfig
  const payloadToSave = cloneData(state.publishedConfig || state.config);
  payloadToSave.activePresetId = active.id;
  payloadToSave.presets = (payloadToSave.presets || []).filter(
    (p) => p.id !== PROPOSAL_PRESET_ID && p.id !== SHARED_PRESET_ID
  );
  const targetIdx = payloadToSave.presets.findIndex((p) => p.id === active.id);
  const activeClone = cloneData(active);
  if (targetIdx >= 0) payloadToSave.presets[targetIdx] = activeClone;
  else payloadToSave.presets.push(activeClone);

  if (state.roomModified) {
    payloadToSave.room = cloneData(state.config.room);
  }
  payloadToSave.finishes = cloneData(getActiveFinishes(activeClone));

  const btn = $('btn-save');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Saving...';
  }
  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadToSave)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Save failed');
    state.publishedConfig = cloneData(payloadToSave);
    state.modifiedPresetIds.delete(active.id);
    state.unsavedPresetIds.delete(active.id);
    if (state.roomModified) {
      state.roomModified = false;
      state.roomUnsaved = false;
    }
    setDirty(state.unsavedPresetIds.size > 0 || state.roomUnsaved);
    showToast(`Saved "${active.name}" to room-config.json`, 'success');
  } catch (err) {
    showToast('Failed to save room-config.json: ' + err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Save';
    }
  }
}

export function exportConfigJson() {
  if (!state.config) return;
  const exportObj = cloneData(state.config);
  exportObj.presets = (exportObj.presets || []).filter(
    (p) => p.id !== PROPOSAL_PRESET_ID && p.id !== SHARED_PRESET_ID
  );
  if (!exportObj.presets.some((p) => p.id === exportObj.activePresetId) && exportObj.presets[0]) {
    exportObj.activePresetId = exportObj.presets[0].id;
  }
  downloadTextFile('room-config.json', JSON.stringify(exportObj, null, 2) + '\n');
  showToast('Downloaded room-config.json', 'success');
}

export function resetLocalDraft() {
  if (!state.publishedConfig) return false;
  try {
    localStorage.removeItem(LOCAL_DRAFT_STORAGE_KEY);
    localStorage.removeItem(LOCAL_CONFIG_STORAGE_KEY);
  } catch {
    // Ignore storage issues
  }
  state.config = cloneData(state.publishedConfig);
  state.usingLocalDraft = false;
  state.sharedLinkMeta = null;
  state.activeSnapshotId = null;
  state.modifiedPresetIds.clear();
  state.unsavedPresetIds.clear();
  state.roomModified = false;
  state.roomUnsaved = false;
  state.selected = null;
  state.history = { past: [], future: [] };
  updateHistoryButtons();
  setDirty(false);
  showToast('Restored published online layout.', 'info');
  return true;
}
