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

export function getFurnitureFootprint(item) {
  const rad = ((item.rot || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    bw: item.w * c + item.d * s,
    bd: item.w * s + item.d * c
  };
}

export function clampFurnitureToRoom(item, room) {
  const { bw, bd } = getFurnitureFootprint(item);
  const halfW = bw / 2;
  const halfD = bd / 2;
  const cx = clamp(item.x + item.w / 2, halfW, Math.max(halfW, room.length - halfW));
  const cy = clamp(item.y + item.d / 2, halfD, Math.max(halfD, room.width - halfD));
  item.x = round2(cx - item.w / 2);
  item.y = round2(cy - item.d / 2);
  return item;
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
  if (item.type === 'coffee-table') {
    const r = Math.min(item.w, item.d) / 2;
    const dist = Math.max(0, r - 0.115) * 0.707;
    if (slot === 'back-left') return { lx: -dist, ly: -dist };
    if (slot === 'back-right') return { lx: dist, ly: -dist };
    if (slot === 'front-left') return { lx: -dist, ly: dist };
    if (slot === 'front-right') return { lx: dist, ly: dist };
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
