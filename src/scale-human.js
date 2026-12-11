// Scale-reference person shared by the 2D plan and 3D viewer.
// Position lives in state.scaleHuman (room metres: x along length, y along width).
// It's a viewing aid only: not saved into proposals and not part of undo history.
import { state, getActivePreset } from './state.js';

export const HUMAN_CLEAR_RADIUS = 0.28;

function furnitureRect(item) {
  const rot = (((item.rot || 0) % 360) + 360) % 360;
  const cx = item.x + item.w / 2;
  const cy = item.y + item.d / 2;
  const rad = (rot * Math.PI) / 180;
  const hw = (Math.abs(Math.cos(rad)) * item.w + Math.abs(Math.sin(rad)) * item.d) / 2;
  const hd = (Math.abs(Math.sin(rad)) * item.w + Math.abs(Math.cos(rad)) * item.d) / 2;
  return { x0: cx - hw, x1: cx + hw, y0: cy - hd, y1: cy + hd };
}

function obstacles(preset) {
  const rects = [];
  for (const item of preset.furniture || []) {
    if (item.type === 'rug') continue;
    rects.push(furnitureRect(item));
  }
  const part = preset.partition;
  if (part && part.type && part.type !== 'none' && Number.isFinite(part.x)) {
    rects.push({ x0: part.x - 0.06, x1: part.x + 0.06, y0: -1, y1: 99 });
  }
  return rects;
}

function isClear(rects, x, y, r) {
  return !rects.some((b) => x > b.x0 - r && x < b.x1 + r && y > b.y0 - r && y < b.y1 + r);
}

// Clear floor spot nearest the front-zone centre.
export function findClearHumanSpot(room, preset) {
  const rects = obstacles(preset);
  const L = room.length;
  const W = room.width;
  const part = preset.partition;
  const prefX = part && part.type !== 'none' && part.x ? part.x * 0.5 : L * 0.3;
  const prefY = W / 2;
  let best = null;
  let bestD = Infinity;
  for (let x = 0.4; x <= L - 0.4; x += 0.1) {
    for (let y = 0.35; y <= W - 0.35; y += 0.1) {
      if (!isClear(rects, x, y, HUMAN_CLEAR_RADIUS)) continue;
      const d = (x - prefX) ** 2 + (y - prefY) ** 2;
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best || { x: Math.min(1, L / 2), y: W / 2 };
}

export function clampHumanToRoom(pos, room) {
  return {
    x: Math.min(room.length - 0.2, Math.max(0.2, pos.x)),
    y: Math.min(room.width - 0.2, Math.max(0.2, pos.y))
  };
}

// Push the current position to the 3D viewer (no-op when 3D isn't loaded).
export function syncHumanTo3D() {
  const v = state.viewer3d;
  if (!v || !v.setHuman) return;
  v.setHuman(state.scaleHuman.on ? state.scaleHuman : null);
}

export function setScaleHumanOn(on) {
  const h = state.scaleHuman;
  h.on = Boolean(on);
  if (h.on && state.config) {
    const room = state.config.room;
    if (h.x == null || h.y == null) Object.assign(h, findClearHumanSpot(room, getActivePreset()));
    else Object.assign(h, clampHumanToRoom(h, room));
  }
  for (const id of ['btn-scale-human', 'btn-scale-human-2d']) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    btn.setAttribute('aria-pressed', String(h.on));
    btn.classList.toggle('active', h.on);
  }
  syncHumanTo3D();
  return h.on;
}
