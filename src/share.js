import { SHARED_PRESET_ID } from './constants.js';
import { $, cloneData, showToast } from './utils.js';
import { state, getActivePreset, getActiveFinishes } from './state.js';

export { SHARED_PRESET_ID };

export function bytesToBase64Url(bytes) {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(str) {
  let b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function runByteStream(bytes, streamInstance) {
  const writer = streamInstance.writable.getWriter();
  const reader = streamInstance.readable.getReader();

  const writePromise = (async () => {
    await writer.write(bytes);
    await writer.close();
  })();

  const readPromise = (async () => {
    const chunks = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return chunks;
  })();

  const [, chunks] = await Promise.all([writePromise, readPromise]);
  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export async function encodeSharePayload(payload, { forceUncompressed = false } = {}) {
  const json = JSON.stringify(payload);
  const rawBytes = new TextEncoder().encode(json);
  if (!forceUncompressed && typeof CompressionStream === 'function') {
    try {
      const compressed = await runByteStream(rawBytes, new CompressionStream('deflate-raw'));
      return 'z1.' + bytesToBase64Url(compressed);
    } catch {
      // Fall back to uncompressed JSON token
    }
  }
  return 'j1.' + bytesToBase64Url(rawBytes);
}

export async function decodeSharePayload(token) {
  if (typeof token !== 'string' || token.length < 4) return null;
  try {
    let rawBytes;
    if (token.startsWith('z1.')) {
      if (typeof DecompressionStream !== 'function') return null;
      const compressed = base64UrlToBytes(token.slice(3));
      rawBytes = await runByteStream(compressed, new DecompressionStream('deflate-raw'));
    } else if (token.startsWith('j1.')) {
      rawBytes = base64UrlToBytes(token.slice(3));
    } else {
      return null;
    }
    const json = new TextDecoder().decode(rawBytes);
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function compactFurnitureForShare(list) {
  return (list || []).map((item) => {
    const { buyingTip, ...rest } = item;
    return rest;
  });
}

export function buildSharePayloadFromCurrent() {
  const preset = getActivePreset();
  if (!preset || !state.config) return null;
  const authorEl = $('snap-author');
  const author = authorEl ? authorEl.value.trim() : '';
  const data = {
    description: preset.description || '',
    partition: cloneData(preset.partition),
    furniture: compactFurnitureForShare(preset.furniture),
    electrical: cloneData(preset.electrical || []),
    soundproofing: cloneData(preset.soundproofing || {}),
    deskArrangement: preset.deskArrangement || null,
    counselingSeating: preset.counselingSeating || null,
    showPendants: preset.showPendants !== false,
    pendantStyle: preset.pendantStyle || 'linen-dome',
    pendantHeight: preset.pendantHeight ?? 2.10,
    showLedCove: preset.showLedCove !== undefined ? Boolean(preset.showLedCove) : (preset.electrical || []).some((e) => e.type === 'LED'),
    finishes: cloneData(getActiveFinishes(preset))
  };
  if (state.roomModified && state.config.room) {
    data.room = {
      length: state.config.room.length,
      width: state.config.room.width,
      height: state.config.room.height,
      door: cloneData(state.config.room.door),
      window: cloneData(state.config.room.window)
    };
  }
  return {
    v: 1,
    name: preset.name || 'Shared Layout',
    author,
    notes: '',
    basePresetId: preset.id,
    data
  };
}

export function buildSharePayloadFromSnapshot(snap) {
  if (!snap || !snap.data) return null;
  const d = snap.data;
  return {
    v: 1,
    name: snap.name || 'Shared Proposal',
    author: snap.author || '',
    notes: snap.notes || '',
    basePresetId: snap.basePresetId || '',
    data: {
      description: d.description || '',
      partition: cloneData(d.partition),
      furniture: compactFurnitureForShare(d.furniture),
      electrical: cloneData(d.electrical || []),
      soundproofing: cloneData(d.soundproofing || {}),
      deskArrangement: d.deskArrangement || 'custom',
      counselingSeating: d.counselingSeating || 'custom',
      showPendants: d.showPendants !== undefined ? d.showPendants : true,
      pendantStyle: d.pendantStyle || 'linen-dome',
      pendantHeight: d.pendantHeight ?? 2.10,
      showLedCove: d.showLedCove !== undefined ? Boolean(d.showLedCove) : (d.electrical || []).some((e) => e.type === 'LED'),
      finishes: cloneData(d.finishes || {})
    }
  };
}

export async function buildShareUrl(payload) {
  const token = await encodeSharePayload(payload);
  return `${location.origin}${location.pathname}#share=${token}`;
}

export async function copyShareUrl(payload, label = 'layout') {
  if (!payload) return false;
  try {
    const url = await buildShareUrl(payload);
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        // Fallback below
      }
    }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(ta);
    }
    if (!copied) {
      window.prompt('Copy this shareable link:', url);
      return true;
    }
    showToast(`Share link copied for "${label}"`, 'success');
    return true;
  } catch (err) {
    showToast('Could not build share link: ' + err.message, 'error');
    return false;
  }
}

export async function parseShareFromHash(hash = location.hash) {
  if (!hash || typeof hash !== 'string') return null;
  const match = hash.match(/^#share=([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  return decodeSharePayload(match[1]);
}

export function applySharedPayload(payload) {
  if (!payload || !payload.data || !state.config) return false;
  const d = cloneData(payload.data);
  const labelName = payload.name || 'Shared Layout';
  const suffix = payload.author ? `Shared by ${payload.author}` : 'Shared Link';
  const presetFinishes = cloneData(
    d.finishes && Object.keys(d.finishes).length
      ? d.finishes
      : (state.config.finishes || { wallColor: '#E8E2D5', floorType: 'terrazzo', woodTone: '#B68D65' })
  );
  const sharedPreset = {
    id: SHARED_PRESET_ID,
    name: `${labelName} (${suffix})`,
    description: d.description || `Shared layout "${labelName}"${payload.author ? ` by ${payload.author}` : ''}`,
    partition: d.partition || { type: 'none', x: 5.06 },
    furniture: d.furniture || [],
    electrical: d.electrical || [],
    soundproofing: d.soundproofing || {},
    deskArrangement: d.deskArrangement || null,
    counselingSeating: d.counselingSeating || null,
    showPendants: d.showPendants !== undefined ? d.showPendants : true,
    pendantStyle: d.pendantStyle || 'linen-dome',
    pendantHeight: d.pendantHeight ?? 2.10,
    showLedCove: d.showLedCove !== undefined ? Boolean(d.showLedCove) : (d.electrical || []).some((e) => e.type === 'LED'),
    finishes: presetFinishes
  };

  if (d.room && typeof d.room === 'object' && state.config.room) {
    const r = state.config.room;
    if (d.room.length) r.length = d.room.length;
    if (d.room.width) r.width = d.room.width;
    if (d.room.height) r.height = d.room.height;
    if (d.room.door) r.door = d.room.door;
    if (d.room.window) r.window = d.room.window;
  }

  const existingIdx = state.config.presets.findIndex((p) => p.id === SHARED_PRESET_ID);
  if (existingIdx >= 0) {
    state.config.presets[existingIdx] = sharedPreset;
  } else {
    state.config.presets.push(sharedPreset);
  }

  state.config.activePresetId = SHARED_PRESET_ID;
  state.selected = null;
  state.sharedLinkMeta = {
    name: labelName,
    author: payload.author || '',
    notes: payload.notes || ''
  };
  return true;
}
