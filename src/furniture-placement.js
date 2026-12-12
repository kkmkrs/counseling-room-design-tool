// Smart placement for newly added furniture: wall pieces snap to an open stretch of wall,
// floor pieces go to the nearest free spot so repeated clicks never stack items.
import { round2 } from './utils.js';
import {
  getFurnitureFootprint,
  getColumnFaceY,
  getCurtainWindowSnap,
  getCurtainPartitionSnap,
  SOUNDPROOF_THICKNESS
} from './geometry.js';

// Items that belong against a wall (rot 0 = top wall, rot 180 = bottom wall).
export const WALL_MOUNTED_TYPES = new Set(['acoustic-panel', 'bookshelf', 'wardrobe', 'credenza']);
const TALL_H = 1.2;

function rectOf(item) {
  const { bw, bd } = getFurnitureFootprint(item);
  const cx = item.x + item.w / 2;
  const cy = item.y + item.d / 2;
  return { x0: cx - bw / 2, x1: cx + bw / 2, y0: cy - bd / 2, y1: cy + bd / 2, item };
}

function overlaps(a, b, gap) {
  return a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.y0 < b.y1 + gap && a.y1 > b.y0 - gap;
}

// Which existing items can a new item of this type not overlap?
function conflictsWith(newItem, other) {
  if (newItem.type === 'rug') return other.type === 'rug';
  if (other.type === 'rug') return false;
  const newPanel = newItem.type === 'acoustic-panel';
  const otherPanel = other.type === 'acoustic-panel';
  if (newPanel && otherPanel) return true;
  // Wall-hung panels only clash with tall pieces on the same wall.
  if (newPanel) return (other.h || 0) >= TALL_H;
  if (otherPanel) return (newItem.h || 0) >= TALL_H;
  return true;
}

function staticObstacles(room, partition, soundproofing) {
  const rects = [];
  for (const c of room.columns || []) {
    rects.push({ x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + c.d });
  }
  const spWalls = (soundproofing && Array.isArray(soundproofing.walls)) ? soundproofing.walls : [];
  if (spWalls.includes('left')) {
    rects.push({ x0: 0, x1: SOUNDPROOF_THICKNESS, y0: 0, y1: room.width });
  }
  if (spWalls.includes('top')) {
    rects.push({ x0: 0, x1: room.length, y0: 0, y1: SOUNDPROOF_THICKNESS });
  }
  if (spWalls.includes('bottom')) {
    rects.push({ x0: 0, x1: room.length, y0: room.width - SOUNDPROOF_THICKNESS, y1: room.width });
  }
  const door = room.door;
  if (door && door.wall === 'left') {
    // Keep the door swing clear.
    rects.push({ x0: 0, x1: door.width, y0: door.offsetFromTop, y1: door.offsetFromTop + door.width });
  }
  if (partition && partition.type && partition.type !== 'none' && Number.isFinite(partition.x)) {
    rects.push({ x0: partition.x - 0.08, x1: partition.x + 0.08, y0: -1, y1: room.width + 1 });
  }
  return rects;
}

function isFree(candidate, newItem, existing, fixed, gap) {
  const r = rectOf(candidate);
  for (const f of fixed) if (overlaps(r, f, gap)) return false;
  for (const e of existing) {
    if (!conflictsWith(newItem, e.item)) continue;
    if (overlaps(r, e, gap)) return false;
  }
  return true;
}

function placeOnWall(item, room, existing, fixed, prefX, soundproofing) {
  const L = room.length;
  const spWalls = (soundproofing && Array.isArray(soundproofing.walls)) ? soundproofing.walls : [];
  const topSp = spWalls.includes('top') ? SOUNDPROOF_THICKNESS : 0;
  const botSp = spWalls.includes('bottom') ? SOUNDPROOF_THICKNESS : 0;
  const leftSp = spWalls.includes('left') ? SOUNDPROOF_THICKNESS : 0;
  const isPanel = item.type === 'acoustic-panel';
  const inset = isPanel ? 0 : 0.02;
  const gap = isPanel ? 0.1 : 0.04;
  let best = null;
  let bestD = Infinity;
  const consider = (x, y, rot) => {
    const cand = { ...item, x: round2(x), y: round2(y), rot };
    if (!isFree(cand, item, existing, isPanel ? fixed.filter((f) => f.y1 - f.y0 > 3) : fixed, gap)) return;
    const d = Math.abs(x + item.w / 2 - prefX) + (rot ? 0.6 : 0); // slight preference for the straight top wall
    if (d < bestD) { bestD = d; best = cand; }
  };
  for (let x = Math.max(0.05, leftSp + 0.02); x <= L - item.w - 0.05; x += 0.05) {
    consider(x, topSp + inset, 0);
    // Bottom (stepped) wall: sit against the nearest wall face across the item's span.
    const face = Math.min(getColumnFaceY(room, x), getColumnFaceY(room, x + item.w / 2), getColumnFaceY(room, x + item.w));
    consider(x, Math.min(face, room.width - botSp) - item.d - inset, 180);
  }
  return best;
}

function placeOnFloor(item, room, existing, fixed, prefX, prefY) {
  const L = room.length;
  const W = room.width;
  const { bw, bd } = getFurnitureFootprint(item);
  const gap = item.type === 'rug' ? 0.05 : 0.08;
  let best = null;
  let bestD = Infinity;
  for (let cx = bw / 2 + 0.1; cx <= L - bw / 2 - 0.1; cx += 0.1) {
    for (let cy = bd / 2 + 0.1; cy <= W - bd / 2 - 0.1; cy += 0.1) {
      const d = (cx - prefX) ** 2 + (cy - prefY) ** 2;
      if (d >= bestD) continue;
      const cand = { ...item, x: round2(cx - item.w / 2), y: round2(cy - item.d / 2) };
      if (!isFree(cand, item, existing, fixed, gap)) continue;
      bestD = d;
      best = cand;
    }
  }
  return best;
}

/**
 * Returns { x, y, rot } for a new item, preferring the zone around (prefX).
 * Falls back to a staggered centre position if the room is packed.
 */
export function findPlacement(item, room, preset) {
  if (item.type === 'curtain') {
    const wantsPart = item.mount === 'partition';
    const partSnap = wantsPart ? getCurtainPartitionSnap(item, room, preset.partition) : null;
    if (partSnap) return partSnap;
    return getCurtainWindowSnap(item, room);
  }
  const existing = (preset.furniture || []).map(rectOf);
  const fixed = staticObstacles(room, preset.partition, preset.soundproofing);
  const part = preset.partition;
  const hasSplit = part && part.type && part.type !== 'none' && Number.isFinite(part.x);
  const prefX = hasSplit ? part.x / 2 : room.length * 0.45;
  const prefY = room.width / 2;

  const spot = WALL_MOUNTED_TYPES.has(item.type)
    ? placeOnWall(item, room, existing, fixed, prefX, preset.soundproofing)
    : placeOnFloor(item, room, existing, fixed, prefX, prefY);
  if (spot) return { x: spot.x, y: spot.y, rot: spot.rot || 0 };

  const n = existing.length % 6;
  return {
    x: round2(prefX - item.w / 2 + n * 0.15),
    y: round2(prefY - item.d / 2 + n * 0.15),
    rot: 0
  };
}
