import { LOCAL_CONFIG_STORAGE_KEY } from './constants.js';
import { $, cloneData, downloadTextFile, showToast } from './utils.js';

export const state = {
  config: null,
  publishedConfig: null,
  hasBackend: false,
  usingLocalDraft: false,
  sharedLinkMeta: null,
  dirty: false,
  theme: 'dark',
  stage: 'design',
  viewMode: 'split',
  planPortrait: true,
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

export function getActivePreset() {
  if (!state.config) return null;
  return (
    state.config.presets.find((p) => p.id === state.config.activePresetId) ||
    state.config.presets[0]
  );
}

export function getModularChairDefaults(preset) {
  const existing = ((preset && preset.furniture) || []).find((f) => f.type === 'modular-chair');
  return {
    variant: (existing && existing.variant) || 'scandi-oak',
    color: (existing && existing.color) || '#6E7F74'
  };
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
  return {
    activePresetId: state.config.activePresetId,
    room: cloneData(state.config.room),
    finishes: cloneData(state.config.finishes || {}),
    preset: cloneData(preset)
  };
}

function restoreSnapshotState(snap) {
  if (!snap || !state.config) return;
  state.config.room = cloneData(snap.room);
  state.config.finishes = cloneData(snap.finishes);
  state.config.activePresetId = snap.activePresetId;
  const idx = state.config.presets.findIndex((p) => p.id === snap.preset.id);
  if (idx >= 0) {
    state.config.presets[idx] = cloneData(snap.preset);
  } else {
    state.config.presets.push(cloneData(snap.preset));
  }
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

export async function loadConfig() {
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.room && Array.isArray(data.presets)) {
        state.hasBackend = true;
        state.publishedConfig = cloneData(data);
        state.config = data;
        state.usingLocalDraft = false;
        return;
      }
    }
  } catch {
    // Static / online hosting fallback below
  }

  state.hasBackend = false;
  const res = await fetch('./room-config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load room-config.json (HTTP ${res.status})`);
  const published = await res.json();
  state.publishedConfig = cloneData(published);

  let loadedDraft = null;
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.room && Array.isArray(parsed.presets)) {
        loadedDraft = parsed;
      }
    }
  } catch {
    // Ignore storage issues
  }

  if (loadedDraft) {
    state.config = loadedDraft;
    state.usingLocalDraft = true;
  } else {
    state.config = cloneData(published);
    state.usingLocalDraft = false;
  }
}

export async function saveConfig() {
  if (!state.config) return;

  if (!state.hasBackend) {
    try {
      localStorage.setItem(LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(state.config));
      state.usingLocalDraft = true;
      setDirty(false);
      showToast('Saved to your browser. Use Export Config or Proposals to share.', 'success');
    } catch (err) {
      showToast('Browser storage save failed: ' + err.message, 'error');
    }
    return;
  }

  const btn = $('btn-save');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Saving...';
  }
  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.config)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Save failed');
    state.publishedConfig = cloneData(state.config);
    setDirty(false);
    showToast('Saved to room-config.json', 'success');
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
  downloadTextFile('room-config.json', JSON.stringify(state.config, null, 2) + '\n');
  showToast('Downloaded room-config.json', 'success');
}

export function resetLocalDraft() {
  if (!state.publishedConfig) return false;
  try {
    localStorage.removeItem(LOCAL_CONFIG_STORAGE_KEY);
  } catch {
    // Ignore storage issues
  }
  state.config = cloneData(state.publishedConfig);
  state.usingLocalDraft = false;
  state.sharedLinkMeta = null;
  state.selected = null;
  state.history = { past: [], future: [] };
  updateHistoryButtons();
  setDirty(false);
  showToast('Restored published online layout.', 'info');
  return true;
}
