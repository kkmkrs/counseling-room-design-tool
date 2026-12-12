import { clamp, round2 } from './utils.js';

export function getColumnFaceY(room, x) {
  let y = room.width;
  for (const col of room.columns || []) {
    if (x >= col.x && x <= col.x + col.w) {
      y = Math.min(y, col.y);
    }
  }
  return y;
}

export function getBottomWallSpans(room) {
  const L = room.length;
  const cols = [...(room.columns || [])]
    .filter((c) => c.w > 0 && c.y + c.d >= room.width - 0.15)
    .sort((a, b) => a.x - b.x);
  const spans = [];
  let cursor = 0;
  for (const col of cols) {
    const start = clamp(col.x, 0, L);
    const end = clamp(col.x + col.w, 0, L);
    if (start - cursor > 0.02) {
      spans.push([round2(cursor), round2(start)]);
    }
    cursor = Math.max(cursor, end);
  }
  if (L - cursor > 0.02) {
    spans.push([round2(cursor), round2(L)]);
  }
  return spans;
}

export function getZoneAreas(room, partition) {
  const L = room.length;
  const W = room.width;
  const cols = room.columns || [];

  const rectOverlapArea = (x1, x2) => {
    let colArea = 0;
    for (const c of cols) {
      const ox = Math.max(0, Math.min(x2, c.x + c.w) - Math.max(x1, c.x));
      colArea += ox * c.d;
    }
    return round2(Math.max(0, (x2 - x1) * W - colArea));
  };

  if (partition && partition.type !== 'none') {
    const splitX = clamp(partition.x, 1.5, L - 1.5);
    return {
      splitX,
      frontArea: rectOverlapArea(0, splitX),
      backArea: rectOverlapArea(splitX, L),
      totalArea: rectOverlapArea(0, L)
    };
  }
  return {
    splitX: null,
    frontArea: rectOverlapArea(0, L),
    backArea: 0,
    totalArea: rectOverlapArea(0, L)
  };
}

export const SOUNDPROOF_THICKNESS = 0.075;

export function getFurnitureFootprint(item) {
  const rad = ((item.rot || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    bw: item.w * c + item.d * s,
    bd: item.w * s + item.d * c
  };
}

const COLLISION_CORE_SCALE = {
  'floor-lamp': 0.52,
  plant: 0.62,
  'coffee-table': 0.86
};

export function getCollisionFootprint(item) {
  const { bw, bd } = getFurnitureFootprint(item);
  const scale = COLLISION_CORE_SCALE[item.type] ?? 1;
  return { bw: bw * scale, bd: bd * scale };
}

export function getRoomInnerBounds(room, soundproofing = null) {
  const spWalls = (soundproofing && Array.isArray(soundproofing.walls)) ? soundproofing.walls : [];
  return {
    minX: spWalls.includes('left') ? SOUNDPROOF_THICKNESS : 0,
    maxX: room.length,
    minY: spWalls.includes('top') ? SOUNDPROOF_THICKNESS : 0,
    maxY: spWalls.includes('bottom') ? Math.max(0, room.width - SOUNDPROOF_THICKNESS) : room.width
  };
}

export function clampFurnitureToRoom(item, room, soundproofing = null) {
  const { bw, bd } = getFurnitureFootprint(item);
  const halfW = bw / 2;
  const halfD = bd / 2;
  const bounds = getRoomInnerBounds(room, soundproofing);
  const loX = bounds.minX + halfW;
  const hiX = Math.max(loX, bounds.maxX - halfW);
  const loY = bounds.minY + halfD;
  const hiY = Math.max(loY, bounds.maxY - halfD);
  const cx = clamp(item.x + item.w / 2, loX, hiX);
  const cy = clamp(item.y + item.d / 2, loY, hiY);
  let rx = round2(cx - item.w / 2);
  let ry = round2(cy - item.d / 2);
  const eps = 1e-6;
  if (rx + item.w / 2 - halfW < bounds.minX - eps) rx = round2(rx + 0.01);
  if (rx + item.w / 2 + halfW > bounds.maxX + eps) rx = round2(rx - 0.01);
  if (ry + item.d / 2 - halfD < bounds.minY - eps) ry = round2(ry + 0.01);
  if (ry + item.d / 2 + halfD > bounds.maxY + eps) ry = round2(ry - 0.01);
  item.x = rx;
  item.y = ry;
  return item;
}

function makeItemOBB(item, x, y, useCoreScale = true) {
  const scale = useCoreScale ? (COLLISION_CORE_SCALE[item.type] ?? 1) : 1;
  const rad = ((item.rot || 0) * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  return {
    cx: x + item.w / 2,
    cy: y + item.d / 2,
    hx: (item.w * scale) / 2,
    hy: (item.d * scale) / 2,
    ux,
    uy,
    vx: -uy,
    vy: ux
  };
}

function makeColumnOBB(col) {
  return {
    cx: col.x + col.w / 2,
    cy: col.y + col.d / 2,
    hx: col.w / 2,
    hy: col.d / 2,
    ux: 1,
    uy: 0,
    vx: 0,
    vy: 1
  };
}

function obbOverlapMTV(a, b, eps = 0.004) {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const axes = [
    [a.ux, a.uy],
    [a.vx, a.vy],
    [b.ux, b.uy],
    [b.vx, b.vy]
  ];
  let minOverlap = Infinity;
  let bestAx = 0;
  let bestAy = 0;

  for (let i = 0; i < 4; i++) {
    const ax = axes[i][0];
    const ay = axes[i][1];
    const dist = dx * ax + dy * ay;
    const projA = a.hx * Math.abs(a.ux * ax + a.uy * ay) + a.hy * Math.abs(a.vx * ax + a.vy * ay);
    const projB = b.hx * Math.abs(b.ux * ax + b.uy * ay) + b.hy * Math.abs(b.vx * ax + b.vy * ay);
    const overlap = projA + projB - Math.abs(dist);
    if (overlap <= eps) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = dist >= 0 ? -1 : 1;
      bestAx = ax * sign;
      bestAy = ay * sign;
    }
  }
  return { dx: bestAx * minOverlap, dy: bestAy * minOverlap };
}

const CHAIR_TYPES = new Set(['modular-chair', 'office-chair', 'guest-chair']);

function doesFurnitureConflict(item, other) {
  if (!other || other.id === item.id) return false;
  if (item.type === 'rug') return other.type === 'rug';
  if (other.type === 'rug') return false;
  if (item.type === 'curtain' || other.type === 'curtain') return false;
  if (
    (item.type === 'desk' && CHAIR_TYPES.has(other.type)) ||
    (other.type === 'desk' && CHAIR_TYPES.has(item.type))
  ) {
    return false;
  }
  const isPanel = item.type === 'acoustic-panel';
  const otherPanel = other.type === 'acoustic-panel';
  if (isPanel && otherPanel) return true;
  if (isPanel) return (other.h || 0) >= 1.2;
  if (otherPanel) return (item.h || 0) >= 1.2;
  return true;
}

function collectSolidObstacles(item, room, preset) {
  const obbs = [];
  for (const col of room.columns || []) {
    obbs.push(makeColumnOBB(col));
  }
  for (const other of (preset && preset.furniture) || []) {
    if (!doesFurnitureConflict(item, other)) continue;
    obbs.push(makeItemOBB(other, other.x, other.y, true));
  }
  return obbs;
}

export function resolveFurnitureCollision(item, prevX, prevY, room, preset) {
  const sp = preset ? preset.soundproofing : null;
  clampFurnitureToRoom(item, room, sp);
  const clampedTargetX = item.x;
  const clampedTargetY = item.y;

  const obstacles = collectSolidObstacles(item, room, preset);
  if (!obstacles.length) return item;

  const eps = 0.004;

  const overlapsAny = (x, y) => {
    const a = makeItemOBB(item, x, y, true);
    for (const b of obstacles) {
      if (obbOverlapMTV(a, b, eps)) return true;
    }
    return false;
  };

  if (!overlapsAny(clampedTargetX, clampedTargetY)) return item;

  // Axis-slide: try preserving prevY or prevX so dragged furniture glides smoothly along edges.
  const prevCopy = { ...item, x: prevX, y: prevY };
  clampFurnitureToRoom(prevCopy, room, sp);
  const slideXClear = !overlapsAny(clampedTargetX, prevCopy.y);
  const slideYClear = !overlapsAny(prevCopy.x, clampedTargetY);
  if (slideXClear || slideYClear) {
    if (slideXClear && slideYClear) {
      const dx = Math.hypot(0, prevCopy.y - clampedTargetY);
      const dy = Math.hypot(prevCopy.x - clampedTargetX, 0);
      if (dx <= dy) {
        item.x = clampedTargetX;
        item.y = prevCopy.y;
      } else {
        item.x = prevCopy.x;
        item.y = clampedTargetY;
      }
    } else if (slideXClear) {
      item.x = clampedTargetX;
      item.y = prevCopy.y;
    } else {
      item.x = prevCopy.x;
      item.y = clampedTargetY;
    }
    return item;
  }

  // Minimum-translation push-out using rotated SAT MTV.
  let px = clampedTargetX;
  let py = clampedTargetY;
  for (let pass = 0; pass < 3; pass++) {
    let pushed = false;
    for (const b of obstacles) {
      const a = makeItemOBB(item, px, py, true);
      const mtv = obbOverlapMTV(a, b, eps);
      if (mtv) {
        px += mtv.dx;
        py += mtv.dy;
        pushed = true;
      }
    }
    const tmp = { ...item, x: round2(px), y: round2(py) };
    clampFurnitureToRoom(tmp, room, sp);
    px = tmp.x;
    py = tmp.y;
    if (!pushed) break;
  }

  if (!overlapsAny(px, py)) {
    item.x = round2(px);
    item.y = round2(py);
    return item;
  }

  // If the previous position was valid, stay there rather than overlapping; otherwise allow moving out.
  if (!overlapsAny(prevCopy.x, prevCopy.y)) {
    item.x = prevCopy.x;
    item.y = prevCopy.y;
  }
  return item;
}

export function resolveGroupFurnitureMove(entries, targetDx, targetDy, room, preset) {
  if (!entries || !entries.length) return;
  const sp = preset ? preset.soundproofing : null;
  const bounds = getRoomInnerBounds(room, sp);
  const eps = 0.004;

  let minDx = -Infinity;
  let maxDx = Infinity;
  let minDy = -Infinity;
  let maxDy = Infinity;

  const footprints = entries.map((e) => {
    const { bw, bd } = getFurnitureFootprint(e.item);
    const halfW = bw / 2;
    const halfD = bd / 2;
    const scx = e.startX + e.item.w / 2;
    const scy = e.startY + e.item.d / 2;
    minDx = Math.max(minDx, bounds.minX + halfW - scx);
    maxDx = Math.min(maxDx, bounds.maxX - halfW - scx);
    minDy = Math.max(minDy, bounds.minY + halfD - scy);
    maxDy = Math.min(maxDy, bounds.maxY - halfD - scy);
    return { entry: e, halfW, halfD };
  });

  if (minDx > maxDx) {
    minDx = maxDx = 0;
  }
  if (minDy > maxDy) {
    minDy = maxDy = 0;
  }

  const dx = clamp(targetDx, minDx, maxDx);
  const dy = clamp(targetDy, minDy, maxDy);
  const prevDx = clamp(entries[0].item.x - entries[0].startX, minDx, maxDx);
  const prevDy = clamp(entries[0].item.y - entries[0].startY, minDy, maxDy);

  const groupIds = new Set(entries.map((e) => e.item.id));
  const staticCols = (room.columns || []).map(makeColumnOBB);
  const externalItems = ((preset && preset.furniture) || []).filter((other) => !groupIds.has(other.id));
  const extBoxes = externalItems.map((other) => ({
    item: other,
    obb: makeItemOBB(other, other.x, other.y, true)
  }));

  const isDeltaClear = (testDx, testDy) => {
    for (const fp of footprints) {
      const obbFull = makeItemOBB(fp.entry.item, fp.entry.startX + testDx, fp.entry.startY + testDy, false);
      for (const b of staticCols) {
        if (obbOverlapMTV(obbFull, b, eps)) return false;
      }
      const obbCore = makeItemOBB(fp.entry.item, fp.entry.startX + testDx, fp.entry.startY + testDy, true);
      for (const b of extBoxes) {
        if (!doesFurnitureConflict(fp.entry.item, b.item)) continue;
        if (obbOverlapMTV(obbCore, b.obb, eps)) return false;
      }
    }
    return true;
  };

  let finalDx = prevDx;
  let finalDy = prevDy;
  if (isDeltaClear(dx, dy)) {
    finalDx = dx;
    finalDy = dy;
  } else {
    const slideXClear = isDeltaClear(dx, prevDy);
    const slideYClear = isDeltaClear(prevDx, dy);
    if (slideXClear && !slideYClear) {
      finalDx = dx;
      finalDy = prevDy;
    } else if (slideYClear && !slideXClear) {
      finalDx = prevDx;
      finalDy = dy;
    } else if (slideXClear && slideYClear) {
      if (Math.abs(dx - prevDx) >= Math.abs(dy - prevDy)) {
        finalDx = dx;
        finalDy = prevDy;
      } else {
        finalDx = prevDx;
        finalDy = dy;
      }
    }
  }

  for (const e of entries) {
    e.item.x = round2(e.startX + finalDx);
    e.item.y = round2(e.startY + finalDy);
  }
  const boundEps = 1e-6;
  const anyLeftOut = footprints.some((fp) => fp.entry.item.x + fp.entry.item.w / 2 - fp.halfW < bounds.minX - boundEps);
  const anyRightOut = footprints.some((fp) => fp.entry.item.x + fp.entry.item.w / 2 + fp.halfW > bounds.maxX + boundEps);
  const anyTopOut = footprints.some((fp) => fp.entry.item.y + fp.entry.item.d / 2 - fp.halfD < bounds.minY - boundEps);
  const anyBotOut = footprints.some((fp) => fp.entry.item.y + fp.entry.item.d / 2 + fp.halfD > bounds.maxY + boundEps);
  if (anyLeftOut && !anyRightOut) for (const e of entries) e.item.x = round2(e.item.x + 0.01);
  else if (anyRightOut && !anyLeftOut) for (const e of entries) e.item.x = round2(e.item.x - 0.01);
  if (anyTopOut && !anyBotOut) for (const e of entries) e.item.y = round2(e.item.y + 0.01);
  else if (anyBotOut && !anyTopOut) for (const e of entries) e.item.y = round2(e.item.y - 0.01);
}

export function getElectricalWorldPos(item, room, partition) {
  const L = room.length;
  const W = room.width;
  if (item.wall === 'top') {
    return { x: clamp(item.pos ?? 1, 0.05, L - 0.05), y: 0, nx: 0, ny: 1, rotY: 0 };
  }
  if (item.wall === 'bottom') {
    const x = clamp(item.pos ?? 1, 0.05, L - 0.05);
    return { x, y: getColumnFaceY(room, x), nx: 0, ny: -1, rotY: Math.PI };
  }
  if (item.wall === 'left') {
    return { x: 0, y: clamp(item.pos ?? 0.2, 0.05, W - 0.05), nx: 1, ny: 0, rotY: Math.PI / 2 };
  }
  if (item.wall === 'right') {
    return { x: L, y: clamp(item.pos ?? 0.2, 0.05, W - 0.05), nx: -1, ny: 0, rotY: -Math.PI / 2 };
  }
  if (item.wall === 'partition') {
    const pxPos = partition && partition.type !== 'none' ? partition.x : L * 0.5;
    return { x: pxPos, y: clamp(item.pos ?? 1.2, 0.05, W - 0.05), nx: 1, ny: 0, rotY: Math.PI / 2 };
  }
  return {
    x: clamp(item.x ?? L * 0.5, 0.15, L - 0.15),
    y: clamp(item.y ?? W * 0.5, 0.15, W - 0.15),
    nx: 0,
    ny: 0,
    rotY: 0
  };
}

export function getSurfaceLampOffset(item, slot) {
  if (slot === 'center') return { lx: 0, ly: 0 };
  if (item.type === 'coffee-table' && item.variant !== 'rect') {
    const rx = item.variant === 'oval' ? item.w / 2 : Math.min(item.w, item.d) / 2;
    const ry = item.variant === 'oval' ? item.d / 2 : Math.min(item.w, item.d) / 2;
    const ox = Math.max(0, rx - 0.115) * 0.707;
    const oy = Math.max(0, ry - 0.115) * 0.707;
    if (slot === 'back-left') return { lx: -ox, ly: -oy };
    if (slot === 'back-right') return { lx: ox, ly: -oy };
    if (slot === 'front-left') return { lx: -ox, ly: oy };
    if (slot === 'front-right') return { lx: ox, ly: oy };
    return { lx: 0, ly: 0 };
  }
  const padX = Math.min(item.w * 0.34, 0.14);
  const padY = Math.min(item.d * 0.3, 0.13);
  const ox = Math.max(0, item.w / 2 - padX);
  let oy = Math.max(0, item.d / 2 - padY);
  if (item.type === 'bookshelf' && (item.lampLevel || 'mid') === 'mid') {
    oy = Math.min(oy, Math.max(0, item.d / 2 - 0.11));
  }
  if (slot === 'back-left') return { lx: -ox, ly: -oy };
  if (slot === 'back-right') return { lx: ox, ly: -oy };
  if (slot === 'front-left') return { lx: -ox, ly: oy };
  if (slot === 'front-right') return { lx: ox, ly: oy };
  return { lx: 0, ly: 0 };
}

export function getPendantCenters(room, partition) {
  const L = room.length;
  const hasPart = partition && partition.type !== 'none';
  const splitX = hasPart ? clamp(partition.x, 1.5, L - 1.5) : L * 0.5;
  return hasPart ? [splitX / 2, splitX + (L - splitX) / 2] : [L * 0.3, L * 0.72];
}

export function getMidColumnX(room) {
  const cols = [...(room.columns || [])].filter((c) => c.x > 0.5 && c.x < room.length - 0.5);
  if (!cols.length) return round2(room.length * 0.59);
  const col = cols[0];
  return round2(col.x + col.w / 2);
}

export function getCurtainWindowSnap(item, room) {
  const win = room.window || { offsetFromTop: 0, width: room.width };
  const beamBottom = (room.beams || []).find((b) => b.id === 'beam-bottom' || (b.y > room.width * 0.6 && b.x + b.w >= room.length - 0.2));
  const startY = Math.max(0.03, (win.offsetFromTop ?? 0) + 0.03);
  let endY = Math.min(room.width - 0.03, (win.offsetFromTop ?? 0) + (win.width ?? room.width) - 0.03);
  if (beamBottom && endY > beamBottom.y - 0.02) {
    endY = beamBottom.y - 0.02;
  }
  const span = round2(Math.max(0.6, endY - startY));
  const d = round2(clamp((item && item.d) || 0.14, 0.06, 0.35));
  const h = round2(clamp((item && item.h) || Math.min(2.80, room.height - 0.08), 1.2, room.height));
  const cy = startY + span / 2;
  const cx = room.length - d / 2;
  return {
    w: span,
    d,
    h,
    rot: 90,
    x: round2(cx - span / 2),
    y: round2(cy - d / 2),
    mount: 'window'
  };
}

export function getCurtainPartitionSnap(item, room, partition) {
  if (!partition || partition.type === 'none') return null;
  const px = clamp(partition.x ?? room.length * 0.59, 1.5, room.length - 1.5);
  const bottomZ = getColumnFaceY(room, px);
  const hasDoor = partition.type === 'fixed-glass' || partition.type === 'glass-brick';
  const prefFit = (item && item.partFit) || 'clear-door';
  const effectiveFit = hasDoor && prefFit !== 'full' ? 'clear-door' : 'full';

  let startY = 0.04;
  if (effectiveFit === 'clear-door') {
    const doorZ = clamp(partition.doorY ?? 0.25, 0.1, bottomZ - 1.0);
    const doorW = partition.doorWidth ?? 0.85;
    const postClearance = partition.type === 'glass-brick' ? 0.06 : 0.04;
    startY = Math.min(bottomZ - 0.64, doorZ + doorW + postClearance);
  }
  const endY = Math.max(startY + 0.6, bottomZ - 0.04);
  const span = round2(endY - startY);
  const d = round2(clamp((item && item.d) || 0.14, 0.06, 0.35));
  const maxRodH = partition.type === 'folding'
    ? Math.min(2.42, room.height - 0.12)
    : Math.min(2.80, room.height - 0.08);
  const cx = px + 0.06 + d / 2;
  const cy = startY + span / 2;
  return {
    w: span,
    d,
    h: round2(clamp(maxRodH, 1.2, room.height)),
    rot: 270,
    x: round2(cx - span / 2),
    y: round2(cy - d / 2),
    mount: 'partition',
    partFit: prefFit
  };
}

export function getCurtainPanelSpans(width, drape = 'parted') {
  const pad = Math.min(0.03, width * 0.04);
  const usable = Math.max(0.1, width - pad * 2);
  const leftEdge = -width / 2 + pad;
  const rightEdge = width / 2 - pad;
  if (drape === 'closed') {
    const gap = Math.min(0.006, usable * 0.02);
    return [
      [leftEdge, -gap / 2],
      [gap / 2, rightEdge]
    ];
  }
  if (drape === 'single') {
    const panelW = Math.max(0.20, Math.min(usable * 0.34, 0.72));
    return [[leftEdge, leftEdge + panelW]];
  }
  const panelW = drape === 'open'
    ? Math.max(0.16, Math.min(usable * 0.16, usable * 0.42))
    : usable * 0.28;
  return [
    [leftEdge, leftEdge + panelW],
    [rightEdge - panelW, rightEdge]
  ];
}

export function syncPartitionCurtains(preset, room) {
  if (!preset || !room) return false;
  const part = preset.partition;
  let changed = false;
  for (const item of preset.furniture || []) {
    if (item.type !== 'curtain' || item.mount !== 'partition') continue;
    if (!part || part.type === 'none') {
      item.mount = 'free';
      changed = true;
      continue;
    }
    const snap = getCurtainPartitionSnap(item, room, part);
    if (snap) {
      Object.assign(item, snap);
      changed = true;
    }
  }
  return changed;
}
