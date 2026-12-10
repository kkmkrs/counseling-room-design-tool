import { SNAPSHOT_STORAGE_KEY, SNAPSHOT_AUTHOR_KEY } from './constants.js';
import { $, cloneData, escapeHtml, downloadTextFile, showToast } from './utils.js';
import { state, getActivePreset, pushHistory } from './state.js';
import { buildSharePayloadFromSnapshot, copyShareUrl } from './share.js';

function authorColor(name) {
  const palette = [
    { bg: '#e0f2fe', fg: '#0369a1' },
    { bg: '#dcfce7', fg: '#15803d' },
    { bg: '#fef3c7', fg: '#b45309' },
    { bg: '#f3e8ff', fg: '#7e22ce' },
    { bg: '#ffe4e6', fg: '#be123c' },
    { bg: '#e0e7ff', fg: '#4338ca' }
  ];
  let hash = 0;
  const s = String(name || 'Team');
  for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
}

function formatSnapshotTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function mergeSnapshotLists(...lists) {
  const map = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && item.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
  }
  return [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

export async function loadSnapshots() {
  if (state.hasBackend) {
    try {
      const res = await fetch('/api/snapshots', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          state.snapshots = mergeSnapshotLists(data);
          try {
            localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(state.snapshots));
          } catch {}
          return;
        }
      }
    } catch {
      // Fallback below
    }
  }

  let hosted = [];
  try {
    const res = await fetch('./snapshots.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) hosted = data;
    }
  } catch {
    // Ignore fetch error
  }

  let local = [];
  try {
    const cached = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) local = parsed;
    }
  } catch {
    // Ignore storage errors
  }

  state.snapshots = mergeSnapshotLists(local, hosted);
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(state.snapshots));
  } catch {
    // Ignore storage quota issues
  }
}

export async function persistSnapshots() {
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(state.snapshots));
  } catch {
    // Ignore storage issues
  }
  if (!state.hasBackend) return false;
  try {
    const res = await fetch('/api/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.snapshots)
    });
    const data = await res.json();
    return Boolean(res.ok && data.ok);
  } catch (err) {
    console.warn('Could not persist snapshots to server:', err);
    return false;
  }
}

export async function createSnapshot() {
  const preset = getActivePreset();
  if (!preset || !state.config) return;

  const authorInput = $('snap-author');
  const nameInput = $('snap-name');
  const notesInput = $('snap-notes');

  const author = (authorInput.value || '').trim() || 'Team Member';
  const rawName = (nameInput.value || '').trim();
  const name = rawName || `${preset.name} (${formatSnapshotTime(new Date().toISOString())})`;
  const notes = (notesInput.value || '').trim();

  try {
    localStorage.setItem(SNAPSHOT_AUTHOR_KEY, author);
  } catch {
    // Ignore storage issues
  }
  authorInput.value = author;

  const snap = {
    id: `snap-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name,
    author,
    notes,
    createdAt: new Date().toISOString(),
    basePresetId: preset.id,
    basePresetName: preset.name,
    summary: {
      furnitureCount: (preset.furniture || []).length,
      electricalCount: (preset.electrical || []).length,
      deskArrangement: preset.deskArrangement || null,
      counselingSeating: preset.counselingSeating || null,
      partitionType: preset.partition?.type || 'none'
    },
    data: {
      description: preset.description || '',
      partition: cloneData(preset.partition),
      furniture: cloneData(preset.furniture || []),
      electrical: cloneData(preset.electrical || []),
      soundproofing: cloneData(preset.soundproofing || {}),
      deskArrangement: preset.deskArrangement || 'custom',
      counselingSeating: preset.counselingSeating || 'custom',
      showPendants: preset.showPendants !== false,
      pendantStyle: preset.pendantStyle || 'linen-dome',
      pendantHeight: preset.pendantHeight ?? 2.10,
      finishes: cloneData(state.config.finishes || {})
    }
  };

  state.snapshots.unshift(snap);
  state.activeSnapshotId = snap.id;
  if (state.snapshotAuthorFilter !== 'all' && state.snapshotAuthorFilter !== author) {
    state.snapshotAuthorFilter = 'all';
  }

  nameInput.value = '';
  notesInput.value = '';

  const btn = $('btn-save-snapshot');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Saving Snapshot...';
  }
  const serverOk = await persistSnapshots();
  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Save Snapshot';
  }

  renderSnapshotsUI(state._snapshotOnApply);
  if (serverOk) {
    showToast(`Saved snapshot "${name}"`, 'success');
  } else {
    showToast(`Saved "${name}" in browser storage. Use Export JSON to share.`, 'info');
  }
}

export function applySnapshot(snapId, asCopy = false, onApplied = null) {
  const snap = state.snapshots.find((s) => s.id === snapId);
  if (!snap || !snap.data || !state.config) return;

  pushHistory();
  const d = cloneData(snap.data);
  if (asCopy) {
    const newId = `snap-layout-${Date.now()}`;
    const newPreset = {
      id: newId,
      name: `${snap.name} (${snap.author})`,
      description: d.description || `Copied from snapshot "${snap.name}" by ${snap.author}`,
      partition: d.partition,
      furniture: d.furniture || [],
      electrical: d.electrical || [],
      soundproofing: d.soundproofing || {},
      deskArrangement: d.deskArrangement || 'custom',
      counselingSeating: d.counselingSeating || 'custom',
      showPendants: d.showPendants !== undefined ? d.showPendants : true,
      pendantStyle: d.pendantStyle || 'linen-dome',
      pendantHeight: d.pendantHeight ?? 2.10
    };
    state.config.presets.push(newPreset);
    state.config.activePresetId = newId;
  } else {
    const preset = getActivePreset();
    if (!preset) return;
    preset.description = d.description || preset.description;
    if (d.partition) preset.partition = d.partition;
    preset.furniture = d.furniture || [];
    preset.electrical = d.electrical || [];
    preset.soundproofing = d.soundproofing || {};
    preset.deskArrangement = d.deskArrangement || 'custom';
    preset.counselingSeating = d.counselingSeating || 'custom';
    if (d.showPendants !== undefined) preset.showPendants = d.showPendants;
    if (d.pendantStyle) preset.pendantStyle = d.pendantStyle;
    if (d.pendantHeight !== undefined) preset.pendantHeight = d.pendantHeight;
  }

  if (d.finishes) {
    state.config.finishes = { ...(state.config.finishes || {}), ...d.finishes };
  }

  state.activeSnapshotId = snapId;
  state.selected = null;
  if (onApplied) onApplied();
  renderSnapshotsUI(onApplied);
  showToast(`Loaded "${snap.name}"`, 'success');
}

export async function deleteSnapshot(snapId, onApplied = null) {
  const snap = state.snapshots.find((s) => s.id === snapId);
  if (!snap) return;
  if (!confirm(`Delete snapshot "${snap.name}" by ${snap.author}?`)) return;

  state.snapshots = state.snapshots.filter((s) => s.id !== snapId);
  if (state.activeSnapshotId === snapId) state.activeSnapshotId = null;
  await persistSnapshots();
  renderSnapshotsUI(onApplied);
  showToast(`Deleted snapshot "${snap.name}"`, 'info');
}

export function exportSnapshots() {
  downloadTextFile('counseling-room-snapshots.json', JSON.stringify(state.snapshots, null, 2) + '\n');
  showToast('Exported snapshots JSON', 'success');
}

export async function importSnapshots(file, onApplied = null) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const incoming = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' && parsed.data ? [parsed] : null);
    if (!incoming) {
      showToast('Invalid snapshot file. Expected an array of snapshot objects.', 'error');
      return;
    }

    const existingIds = new Set(state.snapshots.map((s) => s.id));
    let added = 0;
    for (const item of incoming) {
      if (!item || !item.data) continue;
      const normalized = {
        ...item,
        id: item.id || `snap-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        name: item.name || 'Imported Snapshot',
        author: item.author || 'Imported',
        createdAt: item.createdAt || new Date().toISOString()
      };
      if (!existingIds.has(normalized.id)) {
        state.snapshots.push(normalized);
        existingIds.add(normalized.id);
        added++;
      }
    }

    state.snapshots.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    await persistSnapshots();
    renderSnapshotsUI(onApplied);
    showToast(`Imported ${added} new snapshot${added === 1 ? '' : 's'}.`, 'success');
  } catch (err) {
    showToast('Failed to import snapshots JSON: ' + err.message, 'error');
  }
}

export function renderSnapshotsUI(onApplied = state._snapshotOnApply) {
  if (onApplied) state._snapshotOnApply = onApplied;
  const listEl = $('snapshot-list');
  const filterEl = $('snap-author-filter');
  const countEl = $('snap-count');
  if (!listEl || !filterEl) return;

  const authors = Array.from(new Set(state.snapshots.map((s) => s.author || 'Team Member'))).sort((a, b) => a.localeCompare(b));
  if (state.snapshotAuthorFilter !== 'all' && !authors.includes(state.snapshotAuthorFilter)) {
    state.snapshotAuthorFilter = 'all';
  }

  filterEl.innerHTML = `<option value="all">All People (${state.snapshots.length})</option>` +
    authors.map((a) => {
      const cnt = state.snapshots.filter((s) => (s.author || 'Team Member') === a).length;
      return `<option value="${escapeHtml(a)}">${escapeHtml(a)} (${cnt})</option>`;
    }).join('');
  filterEl.value = state.snapshotAuthorFilter;

  const visible = state.snapshotAuthorFilter === 'all'
    ? state.snapshots
    : state.snapshots.filter((s) => (s.author || 'Team Member') === state.snapshotAuthorFilter);

  if (countEl) {
    countEl.textContent = state.snapshots.length ? `(${visible.length} of ${state.snapshots.length})` : '';
  }
  const tabBadge = $('snap-tab-badge');
  if (tabBadge) {
    tabBadge.textContent = String(state.snapshots.length);
    tabBadge.classList.toggle('hidden', state.snapshots.length === 0);
  }

  if (!visible.length) {
    listEl.innerHTML = '<p class="muted-note" style="margin:6px 0;">No snapshots saved yet. Enter your name and a version label above to save the current room option.</p>';
    return;
  }

  listEl.innerHTML = visible.map((snap) => {
    const col = authorColor(snap.author);
    const isActive = snap.id === state.activeSnapshotId;
    const sum = snap.summary || {};
    const tags = [
      snap.basePresetName || 'Layout',
      `${sum.furnitureCount ?? (snap.data?.furniture?.length || 0)} items`,
      `${sum.electricalCount ?? (snap.data?.electrical?.length || 0)} elec`
    ];
    if (sum.partitionType && sum.partitionType !== 'none') tags.push(sum.partitionType);

    return `
      <div class="snapshot-card ${isActive ? 'active' : ''}" data-snap-id="${escapeHtml(snap.id)}">
        <div class="snapshot-head">
          <div class="snapshot-title">${escapeHtml(snap.name)}</div>
          <span class="author-pill" style="background:${col.bg};color:${col.fg};">${escapeHtml(snap.author || 'Team')}</span>
        </div>
        <div class="snapshot-meta">${escapeHtml(formatSnapshotTime(snap.createdAt))}${isActive ? ' • Currently Loaded' : ''}</div>
        ${snap.notes ? `<div class="snapshot-notes">${escapeHtml(snap.notes)}</div>` : ''}
        <div class="snapshot-tags">${tags.map((t) => `<span class="snapshot-tag">${escapeHtml(t)}</span>`).join('')}</div>
        <div class="snapshot-actions">
          <button type="button" class="btn btn-sm btn-primary" data-snap-action="load" data-snap-id="${escapeHtml(snap.id)}">Load</button>
          <button type="button" class="btn btn-sm" data-snap-action="copy" data-snap-id="${escapeHtml(snap.id)}" title="Open as a separate layout option in the Layout dropdown">Load as New Layout</button>
          <button type="button" class="btn btn-sm" data-snap-action="share" data-snap-id="${escapeHtml(snap.id)}" title="Copy a shareable URL that opens this proposal in any browser">Copy Link</button>
          <button type="button" class="btn btn-sm btn-danger" data-snap-action="delete" data-snap-id="${escapeHtml(snap.id)}">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-snap-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.snapId;
      const action = btn.dataset.snapAction;
      if (action === 'load') applySnapshot(id, false, onApplied);
      else if (action === 'copy') applySnapshot(id, true, onApplied);
      else if (action === 'share') {
        const snap = state.snapshots.find((s) => s.id === id);
        if (snap) copyShareUrl(buildSharePayloadFromSnapshot(snap), snap.name);
      }
      else if (action === 'delete') deleteSnapshot(id, onApplied);
    });
  });
}
