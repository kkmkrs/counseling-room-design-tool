const SVG_NS = 'http://www.w3.org/2000/svg';
const SCALE = 100; // 1 meter = 100 SVG units
const ML = 96;
const MT = 88;
const MR = 96;
const MB = 108;

const ELEC_CATALOG = {
  DP: { label: '2× Power Outlet', defaultAff: 0.3, prefix: 'E', defaultCircuit: 'P-NEW' },
  SP: { label: '1× Power Outlet', defaultAff: 0.3, prefix: 'E', defaultCircuit: 'P-NEW' },
  NET: { label: 'Data / RJ45', defaultAff: 0.3, prefix: 'N', defaultCircuit: 'DATA' },
  SW1: { label: '1-Way Switch', defaultAff: 1.15, prefix: 'S', defaultCircuit: 'L-NEW' },
  SW2: { label: 'Dimmer / 2-Way Switch', defaultAff: 1.15, prefix: 'S', defaultCircuit: 'L-NEW' },
  CL: { label: 'Ceiling Light Point', defaultAff: 2.93, prefix: 'L', defaultCircuit: 'L-NEW' },
  WL: { label: 'Wall Sconce', defaultAff: 1.85, prefix: 'WL', defaultCircuit: 'L-BACK' },
  AC: { label: 'AC Dedicated Spur', defaultAff: 2.35, prefix: 'AC', defaultCircuit: 'AC-DED' },
  INT: { label: 'Intercom / Entry Stub', defaultAff: 1.35, prefix: 'INT', defaultCircuit: 'LOW-V' }
};

const FURNITURE_DEFAULTS = {
  desk: { label: 'Workspace Desk', w: 1.4, d: 0.7, h: 0.75, color: '#C49A6C' },
  'modular-chair': { label: 'Modular Chair', w: 0.54, d: 0.54, h: 0.82, color: '#6E7F74' },
  'office-chair': { label: 'Task Chair', w: 0.6, d: 0.6, h: 0.95, color: '#434A52' },
  sofa: { label: 'Client Sofa', w: 1.75, d: 0.85, h: 0.82, color: '#B8A99A' },
  armchair: { label: 'Counseling Armchair', w: 0.8, d: 0.82, h: 0.85, color: '#6E7F74' },
  'guest-chair': { label: 'Welcome Chair', w: 0.65, d: 0.65, h: 0.8, color: '#7E8C7D' },
  'coffee-table': { label: 'Coffee / Side Table', w: 0.7, d: 0.7, h: 0.45, color: '#B68D65' },
  bookshelf: { label: 'Bookshelf', w: 1.1, d: 0.36, h: 1.8, color: '#B68D65' },
  wardrobe: { label: 'Storage Wardrobe', w: 0.95, d: 0.5, h: 2.1, color: '#EDEAE2' },
  credenza: { label: 'Console / Credenza', w: 1.1, d: 0.42, h: 0.85, color: '#C49A6C' },
  plant: { label: 'Potted Plant', w: 0.42, d: 0.42, h: 1.3, color: '#4F7754' },
  'floor-lamp': { label: 'Floor Lamp', w: 0.38, d: 0.38, h: 1.62, color: '#E6B87A' },
  rug: { label: 'Area Rug', w: 2.2, d: 1.9, h: 0.015, color: '#D6CBB9' },
  'acoustic-panel': { label: 'Acoustic Slat Panel', w: 2.0, d: 0.04, h: 2.2, color: '#A3784E' }
};

const state = {
  config: null,
  dirty: false,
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
  snapshotAuthorFilter: 'all'
};

const $ = (id) => document.getElementById(id);

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function getActivePreset() {
  if (!state.config) return null;
  return (
    state.config.presets.find((p) => p.id === state.config.activePresetId) ||
    state.config.presets[0]
  );
}

function getElectricalWorldPos(item, room, partition) {
  const L = room.length;
  const W = room.width;
  if (item.wall === 'top') {
    return { x: clamp(item.pos ?? 1, 0.05, L - 0.05), y: 0, nx: 0, ny: 1 };
  }
  if (item.wall === 'bottom') {
    const x = clamp(item.pos ?? 1, 0.05, L - 0.05);
    let y = W;
    for (const col of room.columns || []) {
      if (x >= col.x && x <= col.x + col.w) {
        y = Math.min(y, col.y);
      }
    }
    return { x, y, nx: 0, ny: -1 };
  }
  if (item.wall === 'left') {
    return { x: 0, y: clamp(item.pos ?? 0.2, 0.05, W - 0.05), nx: 1, ny: 0 };
  }
  if (item.wall === 'right') {
    return { x: L, y: clamp(item.pos ?? 0.2, 0.05, W - 0.05), nx: -1, ny: 0 };
  }
  if (item.wall === 'partition') {
    const px = partition && partition.type !== 'none' ? partition.x : L * 0.5;
    return { x: px, y: clamp(item.pos ?? 1.2, 0.05, W - 0.05), nx: 1, ny: 0 };
  }
  return {
    x: clamp(item.x ?? L * 0.5, 0.15, L - 0.15),
    y: clamp(item.y ?? W * 0.5, 0.15, W - 0.15),
    nx: 0,
    ny: 0
  };
}

function getColumnFaceY(room, x) {
  let y = room.width;
  for (const col of room.columns || []) {
    if (x >= col.x && x <= col.x + col.w) {
      y = Math.min(y, col.y);
    }
  }
  return y;
}

function setDirty(flag = true) {
  state.dirty = flag;
  const el = $('save-status');
  el.textContent = flag ? 'Unsaved*' : 'Saved';
  el.classList.toggle('dirty', flag);
}

function svgEl(tag, attrs = {}, parent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(el);
  return el;
}

function px(m) {
  return m * SCALE;
}

function wx(m) {
  return ML + m * SCALE;
}

function wy(m) {
  return MT + m * SCALE;
}

function getFurnitureFootprint(item) {
  const rad = ((item.rot || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    bw: item.w * c + item.d * s,
    bd: item.w * s + item.d * c
  };
}

function drawDimLine(parent, x1, y1, x2, y2, label, offset = 0, vertical = false, warn = false, portrait = false) {
  const g = svgEl('g', { class: 'dim-group' }, parent);
  const stroke = warn ? '#b45309' : '#4b5563';
  if (!vertical) {
    const yy = y1 + offset;
    svgEl('line', { x1, y1, x2: x1, y2: yy + (offset >= 0 ? 5 : -5), stroke, 'stroke-width': 0.8, 'stroke-dasharray': '2,2' }, g);
    svgEl('line', { x1: x2, y1: y2, x2, y2: yy + (offset >= 0 ? 5 : -5), stroke, 'stroke-width': 0.8, 'stroke-dasharray': '2,2' }, g);
    svgEl('line', { x1, y1: yy, x2, y2: yy, stroke, 'stroke-width': 1 }, g);
    svgEl('circle', { cx: x1, cy: yy, r: 2.2, fill: stroke }, g);
    svgEl('circle', { cx: x2, cy: yy, r: 2.2, fill: stroke }, g);
    const txt = svgEl('text', {
      x: (x1 + x2) / 2,
      y: yy - 4,
      'text-anchor': 'middle',
      fill: stroke,
      'font-size': 10.5,
      'font-weight': warn ? '700' : '600'
    }, g);
    txt.textContent = label;
  } else {
    const xx = x1 + offset;
    svgEl('line', { x1, y1, x2: xx + (offset >= 0 ? 5 : -5), y2: y1, stroke, 'stroke-width': 0.8, 'stroke-dasharray': '2,2' }, g);
    svgEl('line', { x1: x2, y1: y2, x2: xx + (offset >= 0 ? 5 : -5), y2, stroke, 'stroke-width': 0.8, 'stroke-dasharray': '2,2' }, g);
    svgEl('line', { x1: xx, y1, x2: xx, y2, stroke, 'stroke-width': 1 }, g);
    svgEl('circle', { cx: xx, cy: y1, r: 2.2, fill: stroke }, g);
    svgEl('circle', { cx: xx, cy: y2, r: 2.2, fill: stroke }, g);
    const tx = xx + (offset >= 0 ? 12 : -12);
    const ty = (y1 + y2) / 2;
    const txt = svgEl('text', {
      x: tx,
      y: ty,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      transform: `rotate(${portrait ? 90 : -90} ${tx} ${ty})`,
      fill: stroke,
      'font-size': 10.5,
      'font-weight': '600'
    }, g);
    txt.textContent = label;
  }
}

function drawFurniture2D(parent, item, selected, portrait = false) {
  const g = svgEl('g', {
    class: 'furn-item',
    'data-kind': 'furniture',
    'data-id': item.id,
    style: 'cursor: grab;'
  }, parent);

  const cx = wx(item.x + item.w / 2);
  const cy = wy(item.y + item.d / 2);
  const pw = px(item.w);
  const pd = px(item.d);
  const x0 = wx(item.x);
  const y0 = wy(item.y);

  const inner = svgEl('g', {
    transform: item.rot ? `rotate(${item.rot} ${cx} ${cy})` : undefined
  }, g);

  const stroke = selected ? '#1d4ed8' : '#374151';
  const sw = selected ? 2.2 : 1.2;

  if (item.type === 'rug') {
    svgEl('rect', {
      x: x0, y: y0, width: pw, height: pd, rx: 4,
      fill: item.color || '#D6CBB9', 'fill-opacity': 0.45,
      stroke: selected ? '#1d4ed8' : '#a89f91', 'stroke-width': sw, 'stroke-dasharray': '5,3'
    }, inner);
  } else if (item.type === 'plant') {
    const r = Math.min(pw, pd) / 2;
    svgEl('circle', { cx, cy, r, fill: '#dce8dc', stroke: '#3d6b5e', 'stroke-width': sw }, inner);
    for (let a = 0; a < 360; a += 60) {
      const rad = (a * Math.PI) / 180;
      svgEl('ellipse', {
        cx: cx + Math.cos(rad) * (r * 0.42),
        cy: cy + Math.sin(rad) * (r * 0.42),
        rx: r * 0.36, ry: r * 0.18,
        transform: `rotate(${a} ${cx + Math.cos(rad) * (r * 0.42)} ${cy + Math.sin(rad) * (r * 0.42)})`,
        fill: item.color || '#4F7754', 'fill-opacity': 0.78
      }, inner);
    }
  } else if (item.type === 'floor-lamp') {
    const r = Math.min(pw, pd) / 2;
    svgEl('circle', { cx, cy, r, fill: '#fef3c7', stroke: '#b45309', 'stroke-width': sw }, inner);
    svgEl('circle', { cx, cy, r: r * 0.32, fill: '#d97706' }, inner);
  } else if (item.type === 'coffee-table') {
    const r = Math.min(pw, pd) / 2;
    svgEl('circle', { cx, cy, r, fill: item.color || '#B68D65', 'fill-opacity': 0.42, stroke, 'stroke-width': sw }, inner);
  } else if (item.type === 'sofa') {
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 6, fill: item.color || '#B8A99A', 'fill-opacity': 0.65, stroke, 'stroke-width': sw }, inner);
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd * 0.24, rx: 3, fill: '#8e8072', 'fill-opacity': 0.45, stroke, 'stroke-width': 0.9 }, inner);
    svgEl('rect', { x: x0, y: y0, width: pw * 0.1, height: pd, rx: 3, fill: '#8e8072', 'fill-opacity': 0.35, stroke, 'stroke-width': 0.8 }, inner);
    svgEl('rect', { x: x0 + pw * 0.9, y: y0, width: pw * 0.1, height: pd, rx: 3, fill: '#8e8072', 'fill-opacity': 0.35, stroke, 'stroke-width': 0.8 }, inner);
  } else if (item.type === 'armchair' || item.type === 'guest-chair') {
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 5, fill: item.color || '#6E7F74', 'fill-opacity': 0.6, stroke, 'stroke-width': sw }, inner);
    svgEl('rect', { x: x0 + 2, y: y0 + 2, width: pw - 4, height: pd * 0.24, rx: 2, fill: '#374151', 'fill-opacity': 0.25 }, inner);
  } else if (item.type === 'modular-chair') {
    svgEl('rect', { x: x0 + 2, y: y0 + 4, width: pw - 4, height: pd - 6, rx: 6, fill: item.color || '#6E7F74', 'fill-opacity': 0.75, stroke, 'stroke-width': sw }, inner);
    svgEl('rect', { x: x0 + 3, y: y0 + 2, width: pw - 6, height: pd * 0.24, rx: 4, fill: '#374151', 'fill-opacity': 0.4 }, inner);
    for (const [lx, ly] of [[x0 + 4, y0 + 5], [x0 + pw - 4, y0 + 5], [x0 + 4, y0 + pd - 4], [x0 + pw - 4, y0 + pd - 4]]) {
      svgEl('circle', { cx: lx, cy: ly, r: 2, fill: '#8c6239' }, inner);
    }
  } else if (item.type === 'office-chair') {
    const r = Math.min(pw, pd) * 0.42;
    svgEl('circle', { cx, cy, r, fill: '#d1d5db', stroke, 'stroke-width': sw }, inner);
    svgEl('rect', { x: x0 + pw * 0.15, y: y0 + pd * 0.12, width: pw * 0.7, height: pd * 0.22, rx: 3, fill: '#4b5563' }, inner);
  } else if (item.type === 'desk') {
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 2, fill: item.color || '#C49A6C', 'fill-opacity': 0.55, stroke, 'stroke-width': sw }, inner);
    // laptop/monitor silhouette
    svgEl('rect', { x: cx - 18, y: y0 + 8, width: 36, height: 10, rx: 1, fill: '#374151', 'fill-opacity': 0.7 }, inner);
  } else if (item.type === 'acoustic-panel') {
    svgEl('rect', { x: x0, y: y0, width: pw, height: Math.max(pd, 5), fill: '#8b5e34', stroke, 'stroke-width': 1 }, inner);
  } else {
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 2, fill: item.color || '#B68D65', 'fill-opacity': 0.5, stroke, 'stroke-width': sw }, inner);
    if (item.type === 'wardrobe' || item.type === 'bookshelf') {
      svgEl('line', { x1: x0 + 4, y1: y0 + pd / 2, x2: x0 + pw - 4, y2: y0 + pd / 2, stroke, 'stroke-width': 0.7, 'stroke-dasharray': '3,2' }, inner);
    }
  }

  if (item.type !== 'rug' && item.type !== 'acoustic-panel') {
    const ly = portrait ? cy : cy + (item.type === 'desk' ? 7 : 1);
    const lbl = svgEl('text', {
      x: cx,
      y: ly,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': 8.5,
      'font-weight': '600',
      fill: '#1f2937',
      transform: portrait ? `rotate(90 ${cx} ${ly})` : undefined,
      'pointer-events': 'none'
    }, g);
    lbl.textContent = item.label.length > 16 ? item.label.slice(0, 15) + '…' : item.label;
  }

  if (selected) {
    svgEl('rect', {
      x: x0 - 3, y: y0 - 3, width: pw + 6, height: pd + 6,
      fill: 'none', stroke: '#1d4ed8', 'stroke-width': 1.4, 'stroke-dasharray': '4,2',
      transform: item.rot ? `rotate(${item.rot} ${cx} ${cy})` : undefined,
      'pointer-events': 'none'
    }, g);
  }
}

function drawElectricalSymbol2D(parent, item, room, partition, selected, portrait = false) {
  const pos = getElectricalWorldPos(item, room, partition);
  const cx = wx(pos.x);
  const cy = wy(pos.y);
  const isNew = item.status !== 'existing';
  const color = isNew ? '#c83e2b' : '#4b5563';

  const g = svgEl('g', {
    class: 'elec-item',
    'data-kind': 'electrical',
    'data-id': item.id,
    style: 'cursor: grab;'
  }, parent);

  // Invisible larger hit target
  svgEl('circle', { cx, cy, r: 15, fill: 'transparent' }, g);

  if (selected) {
    svgEl('circle', { cx, cy, r: 14, fill: 'rgba(29,78,216,0.12)', stroke: '#1d4ed8', 'stroke-width': 1.8 }, g);
  }

  // Offset symbol slightly into room for wall-mounted items
  const isFree = item.wall === 'ceiling' || item.wall === 'floor';
  const off = isFree ? 0 : 8;
  const sx = cx + pos.nx * off;
  const sy = cy + pos.ny * off;

  if (!isFree) {
    svgEl('line', { x1: cx, y1: cy, x2: sx, y2: sy, stroke: color, 'stroke-width': 1.5 }, g);
  }

  if (item.type === 'DP' || item.type === 'SP') {
    svgEl('circle', { cx: sx, cy: sy, r: 6.5, fill: '#fff', stroke: color, 'stroke-width': 1.8 }, g);
    svgEl('line', { x1: sx - 4, y1: sy - 1.5, x2: sx + 4, y2: sy - 1.5, stroke: color, 'stroke-width': 1.3 }, g);
    if (item.type === 'DP') {
      svgEl('line', { x1: sx - 4, y1: sy + 2.2, x2: sx + 4, y2: sy + 2.2, stroke: color, 'stroke-width': 1.3 }, g);
    }
  } else if (item.type === 'NET') {
    svgEl('polygon', {
      points: `${sx},${sy - 7} ${sx + 7},${sy + 5} ${sx - 7},${sy + 5}`,
      fill: '#fff', stroke: color, 'stroke-width': 1.7
    }, g);
  } else if (item.type === 'SW1' || item.type === 'SW2') {
    svgEl('circle', { cx: sx, cy: sy, r: 4.5, fill: isNew ? color : '#fff', stroke: color, 'stroke-width': 1.8 }, g);
    svgEl('line', { x1: sx + 3, y1: sy - 3, x2: sx + 10, y2: sy - 10, stroke: color, 'stroke-width': 1.6 }, g);
    if (item.type === 'SW2') {
      svgEl('line', { x1: sx + 7, y1: sy - 7, x2: sx + 11, y2: sy - 4, stroke: color, 'stroke-width': 1.4 }, g);
    }
  } else if (item.type === 'CL') {
    svgEl('circle', { cx: sx, cy: sy, r: 9, fill: '#fffbeb', stroke: color, 'stroke-width': 1.8 }, g);
    svgEl('line', { x1: sx - 6, y1: sy - 6, x2: sx + 6, y2: sy + 6, stroke: color, 'stroke-width': 1.4 }, g);
    svgEl('line', { x1: sx + 6, y1: sy - 6, x2: sx - 6, y2: sy + 6, stroke: color, 'stroke-width': 1.4 }, g);
  } else if (item.type === 'WL') {
    svgEl('circle', { cx: sx, cy: sy, r: 6.5, fill: '#fffbeb', stroke: color, 'stroke-width': 1.7 }, g);
    svgEl('line', { x1: sx - 5, y1: sy, x2: sx + 5, y2: sy, stroke: color, 'stroke-width': 1.3 }, g);
  } else if (item.type === 'AC') {
    svgEl('rect', { x: sx - 9, y: sy - 5, width: 18, height: 10, rx: 2, fill: '#eff6ff', stroke: color, 'stroke-width': 1.7 }, g);
    const t = svgEl('text', {
      x: sx, y: sy + 0.5, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-size': 7, 'font-weight': '700', fill: color,
      transform: portrait ? `rotate(90 ${sx} ${sy})` : undefined
    }, g);
    t.textContent = 'AC';
  } else if (item.type === 'FL') {
    svgEl('rect', { x: sx - 8, y: sy - 8, width: 16, height: 16, rx: 1.5, fill: '#fff', stroke: color, 'stroke-width': 1.7 }, g);
    svgEl('rect', { x: sx - 5, y: sy - 5, width: 10, height: 10, fill: '#f3f4f6', stroke: color, 'stroke-width': 1.1 }, g);
    svgEl('line', { x1: sx - 5, y1: sy + 5, x2: sx + 5, y2: sy - 5, stroke: color, 'stroke-width': 1.1 }, g);
  } else {
    svgEl('rect', { x: sx - 6, y: sy - 6, width: 12, height: 12, fill: '#fff', stroke: color, 'stroke-width': 1.7 }, g);
  }

  // Code badge
  const bx = isFree ? sx : sx + pos.nx * 16;
  const by = isFree ? (item.wall === 'floor' ? sy + 16 : sy - 16) : sy + pos.ny * 15;
  const badgeW = Math.max(22, item.code.length * 6.5 + 8);
  const badgeG = svgEl('g', { transform: portrait ? `rotate(90 ${bx} ${by})` : undefined }, g);
  svgEl('rect', {
    x: bx - badgeW / 2, y: by - 7.5, width: badgeW, height: 15, rx: 3,
    fill: '#ffffff', 'fill-opacity': 0.92, stroke: color, 'stroke-width': 1
  }, badgeG);
  const txt = svgEl('text', {
    x: bx, y: by + 0.5,
    'text-anchor': 'middle', 'dominant-baseline': 'central',
    'font-size': 8.5, 'font-weight': '700', fill: color
  }, badgeG);
  txt.textContent = item.code;
}

function drawPartition2D(parent, room, partition) {
  if (!partition || partition.type === 'none') return;
  const x = clamp(partition.x, 1.5, room.length - 1.5);
  const bottomY = getColumnFaceY(room, x);
  const g = svgEl('g', { class: 'partition-2d' }, parent);

  if (partition.type === 'folding') {
    if (partition.open) {
      // Stacked neatly near bottom column/wall
      const stackY = bottomY - 0.55;
      for (let i = 0; i < 5; i++) {
        svgEl('rect', {
          x: wx(x - 0.14 + i * 0.055),
          y: wy(stackY),
          width: 4,
          height: px(0.5),
          fill: '#dbeafe',
          stroke: '#1e3a8a',
          'stroke-width': 1.1
        }, g);
      }
      svgEl('line', {
        x1: wx(x), y1: wy(0), x2: wx(x), y2: wy(bottomY),
        stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '5,4'
      }, g);
    } else {
      const n = partition.panelCount || 5;
      const seg = bottomY / n;
      let d = `M ${wx(x)} ${wy(0)}`;
      for (let i = 1; i <= n; i++) {
        const zig = i % 2 === 1 ? 7 : -7;
        const py = wy(i * seg);
        const pxPos = i === n ? wx(x) : wx(x) + zig;
        d += ` L ${pxPos} ${py}`;
      }
      svgEl('path', { d, fill: 'none', stroke: '#1e40af', 'stroke-width': 3.5 }, g);
      svgEl('path', { d, fill: 'none', stroke: '#bfdbfe', 'stroke-width': 1.5 }, g);
    }
  } else if (partition.type === 'fixed-glass') {
    const doorY = clamp(partition.doorY ?? 0.25, 0.1, bottomY - 1.0);
    const doorW = partition.doorWidth ?? 0.85;
    // Upper solid/glass section above door
    svgEl('rect', { x: wx(x) - 4, y: wy(0), width: 8, height: px(doorY), fill: '#334155' }, g);
    // Lower glazed partition wall below door
    svgEl('rect', { x: wx(x) - 4, y: wy(doorY + doorW), width: 8, height: px(bottomY - (doorY + doorW)), fill: '#cbd5e1', stroke: '#334155', 'stroke-width': 1.2 }, g);
    // Door leaf + swing arc into back zone (+X)
    svgEl('line', { x1: wx(x), y1: wy(doorY), x2: wx(x + doorW), y2: wy(doorY), stroke: '#1e293b', 'stroke-width': 3 }, g);
    svgEl('path', {
      d: `M ${wx(x + doorW)} ${wy(doorY)} A ${px(doorW)} ${px(doorW)} 0 0 1 ${wx(x)} ${wy(doorY + doorW)}`,
      fill: 'none', stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '4,3'
    }, g);
  }
}

function renderPlanSVG(svgTarget, options = {}) {
  const {
    forceDimensions = false,
    forceElectrical = false,
    interactive = true,
    portrait = state.planPortrait
  } = options;
  const { room, finishes } = state.config;
  const preset = getActivePreset();
  const L = room.length;
  const W = room.width;
  const landW = ML + px(L) + MR;
  const landH = MT + px(W) + MB;
  const viewW = portrait ? landH : landW;
  const viewH = portrait ? landW : landH;

  svgTarget.innerHTML = '';
  svgTarget.setAttribute('viewBox', `0 0 ${viewW} ${viewH}`);

  const defs = svgEl('defs', {}, svgTarget);
  const hatch = svgEl('pattern', {
    id: 'col-hatch-' + (interactive ? 'main' : 'print'),
    width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'
  }, defs);
  svgEl('rect', { width: 8, height: 8, fill: '#4b5563' }, hatch);
  svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: '#9ca3af', 'stroke-width': 2 }, hatch);

  // Background paper
  svgEl('rect', { x: 0, y: 0, width: viewW, height: viewH, fill: '#fcfbf8' }, svgTarget);

  const world = svgEl('g', {
    id: interactive ? 'plan-world' : 'print-plan-world',
    transform: portrait ? `translate(0, ${landW}) rotate(-90)` : undefined
  }, svgTarget);

  // Room interior floor fill
  const floorFill =
    finishes.floorType === 'oak' ? '#efe4d2' :
    finishes.floorType === 'birch' ? '#f5efe4' : '#efede8';
  svgEl('rect', {
    x: wx(0), y: wy(0), width: px(L), height: px(W),
    fill: floorFill
  }, world);

  // Subtle 1m grid
  const gridG = svgEl('g', { opacity: 0.25 }, world);
  for (let gx = 1; gx < L; gx += 1) {
    svgEl('line', { x1: wx(gx), y1: wy(0), x2: wx(gx), y2: wy(W), stroke: '#9ca3af', 'stroke-width': 0.7 }, gridG);
  }
  for (let gy = 1; gy < W; gy += 1) {
    svgEl('line', { x1: wx(0), y1: wy(gy), x2: wx(L), y2: wy(gy), stroke: '#9ca3af', 'stroke-width': 0.7 }, gridG);
  }

  // Zones tint overlay
  const part = preset.partition;
  if (state.layers.zones) {
    const zg = svgEl('g', { 'pointer-events': 'none' }, world);
    if (part && part.type !== 'none') {
      const pxSplit = clamp(part.x, 1.5, L - 1.5);
      svgEl('rect', { x: wx(0), y: wy(0), width: px(pxSplit), height: px(W), fill: '#dbeafe', 'fill-opacity': 0.18 }, zg);
      svgEl('rect', { x: wx(pxSplit), y: wy(0), width: px(L - pxSplit), height: px(W), fill: '#dcfce7', 'fill-opacity': 0.2 }, zg);

      const frontArea = round2(pxSplit * W - 0.21 * 0.35);
      const backArea = round2((L - pxSplit) * W - 0.4 * 0.46);
      const tx1 = wx(pxSplit / 2), ty1 = wy(W / 2);
      const t1 = svgEl('text', {
        x: tx1, y: ty1, 'text-anchor': 'middle', fill: '#1e3a8a', 'fill-opacity': 0.42,
        'font-size': 12, 'font-weight': '700',
        transform: portrait ? `rotate(90 ${tx1} ${ty1})` : undefined
      }, zg);
      if (portrait) {
        const s1a = svgEl('tspan', { x: tx1, dy: '-0.3em' }, t1);
        s1a.textContent = 'FRONT: WELCOME & WORKSPACE';
        const s1b = svgEl('tspan', { x: tx1, dy: '1.3em' }, t1);
        s1b.textContent = `(~${frontArea} m²)`;
      } else {
        t1.textContent = `FRONT: WELCOME & WORKSPACE (~${frontArea} m²)`;
      }

      const tx2 = wx(pxSplit + (L - pxSplit) / 2), ty2 = wy(W / 2);
      const t2 = svgEl('text', {
        x: tx2, y: ty2, 'text-anchor': 'middle', fill: '#166534', 'fill-opacity': 0.42,
        'font-size': 12, 'font-weight': '700',
        transform: portrait ? `rotate(90 ${tx2} ${ty2})` : undefined
      }, zg);
      if (portrait) {
        const s2a = svgEl('tspan', { x: tx2, dy: '-0.3em' }, t2);
        s2a.textContent = 'BACK: COUNSELING';
        const s2b = svgEl('tspan', { x: tx2, dy: '1.3em' }, t2);
        s2b.textContent = `(~${backArea} m²)`;
      } else {
        t2.textContent = `BACK: COUNSELING (~${backArea} m²)`;
      }
    } else {
      const tx1 = wx(L / 2), ty1 = wy(W / 2);
      const t1 = svgEl('text', {
        x: tx1, y: ty1, 'text-anchor': 'middle', fill: '#4b5563', 'fill-opacity': 0.4,
        'font-size': 12, 'font-weight': '700',
        transform: portrait ? `rotate(90 ${tx1} ${ty1})` : undefined
      }, zg);
      t1.textContent = `OPEN ROOM (~${round2(L * W - 0.21 * 0.35 - 0.4 * 0.46)} m²)`;
    }
  }

  // Ceiling beams dashed projection
  const beamG = svgEl('g', { 'pointer-events': 'none' }, world);
  for (const b of room.beams || []) {
    svgEl('rect', {
      x: wx(b.x), y: wy(b.y), width: px(b.w), height: px(b.d),
      fill: 'none', stroke: '#9ca3af', 'stroke-width': 0.9, 'stroke-dasharray': '6,4'
    }, beamG);
  }

  // Furniture layer
  if (state.layers.furniture) {
    const fg = svgEl('g', { id: 'furniture-layer' }, world);
    // Draw rugs and acoustic panels first so chairs/sofas render on top
    const ordered = [...(preset.furniture || [])].sort((a, b) => {
      const rank = (t) => (t === 'rug' ? 0 : t === 'acoustic-panel' ? 1 : 2);
      return rank(a.type) - rank(b.type);
    });
    for (const item of ordered) {
      const isSel = interactive && state.selected && state.selected.kind === 'furniture' && state.selected.id === item.id;
      drawFurniture2D(fg, item, isSel, portrait);
    }
  }

  // Perimeter structural walls (drawn outward by 12px)
  const WT = 12;
  const wallG = svgEl('g', { 'pointer-events': 'none' }, world);
  // Top wall
  svgEl('rect', { x: wx(0) - WT, y: wy(0) - WT, width: px(L) + WT * 2, height: WT, fill: '#1f2937' }, wallG);
  // Bottom wall
  svgEl('rect', { x: wx(0) - WT, y: wy(W), width: px(L) + WT * 2, height: WT, fill: '#1f2937' }, wallG);

  // Left wall with Door opening
  const door = room.door;
  svgEl('rect', { x: wx(0) - WT, y: wy(0), width: WT, height: px(door.offsetFromTop), fill: '#1f2937' }, wallG);
  svgEl('rect', {
    x: wx(0) - WT,
    y: wy(door.offsetFromTop + door.width),
    width: WT,
    height: px(W - (door.offsetFromTop + door.width)),
    fill: '#1f2937'
  }, wallG);

  // Door leaf & inward swing arc (hinged at top edge y = 0.42, swinging +X)
  svgEl('line', {
    x1: wx(0), y1: wy(door.offsetFromTop),
    x2: wx(door.width), y2: wy(door.offsetFromTop),
    stroke: '#78350f', 'stroke-width': 4
  }, wallG);
  svgEl('path', {
    d: `M ${wx(door.width)} ${wy(door.offsetFromTop)} A ${px(door.width)} ${px(door.width)} 0 0 1 ${wx(0)} ${wy(door.offsetFromTop + door.width)}`,
    fill: '#fef3c7', 'fill-opacity': 0.25, stroke: '#78350f', 'stroke-width': 1.1, 'stroke-dasharray': '4,3'
  }, wallG);

  // Right wall with Window opening
  const win = room.window;
  svgEl('rect', { x: wx(L), y: wy(0), width: WT, height: px(win.offsetFromTop), fill: '#1f2937' }, wallG);
  svgEl('rect', {
    x: wx(L), y: wy(win.offsetFromTop + win.width),
    width: WT, height: px(W - (win.offsetFromTop + win.width)), fill: '#1f2937'
  }, wallG);
  // Window glazing strip
  svgEl('rect', { x: wx(L), y: wy(win.offsetFromTop), width: WT, height: px(win.width), fill: '#bae6fd', stroke: '#0369a1', 'stroke-width': 1.2 }, wallG);
  svgEl('line', { x1: wx(L) + WT / 2, y1: wy(win.offsetFromTop), x2: wx(L) + WT / 2, y2: wy(win.offsetFromTop + win.width), stroke: '#0369a1', 'stroke-width': 1.5 }, wallG);

  // Radiator under window
  const rad = room.radiator;
  if (rad) {
    if (preset.radiatorRemoved) {
      svgEl('rect', {
        x: wx(L - rad.depth), y: wy(rad.offsetFromTop),
        width: px(rad.depth), height: px(rad.width),
        fill: 'none', stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '3,3'
      }, wallG);
      const rt = svgEl('text', {
        x: wx(L - rad.depth - 0.14), y: wy(rad.offsetFromTop + rad.width / 2),
        'text-anchor': 'middle', 'font-size': 7.5, fill: '#6b7280', 'font-weight': '600',
        transform: `rotate(${portrait ? 90 : -90} ${wx(L - rad.depth - 0.14)} ${wy(rad.offsetFromTop + rad.width / 2)})`
      }, wallG);
      rt.textContent = 'RADIATOR REMOVED — CAP PIPES';
    } else {
      svgEl('rect', {
        x: wx(L - rad.depth), y: wy(rad.offsetFromTop),
        width: px(rad.depth), height: px(rad.width),
        fill: '#f3f4f6', stroke: '#c83e2b', 'stroke-width': 1.2, 'stroke-dasharray': '3,2'
      }, wallG);
      const rt = svgEl('text', {
        x: wx(L - rad.depth - 0.14), y: wy(rad.offsetFromTop + rad.width / 2),
        'text-anchor': 'middle', 'font-size': 8.5, fill: '#c83e2b', 'font-weight': '700',
        transform: `rotate(${portrait ? 90 : -90} ${wx(L - rad.depth - 0.14)} ${wy(rad.offsetFromTop + rad.width / 2)})`
      }, wallG);
      rt.textContent = 'RADIATOR (TO REMOVE)';
    }
  }

  // Soundproofing wall linings (~7.5 cm build-out)
  const sp = preset.soundproofing || {};
  const spWalls = sp.walls || [];
  const spThick = px(0.075);
  const spG = svgEl('g', { 'pointer-events': 'none' }, world);
  if (spWalls.includes('top')) {
    svgEl('rect', { x: wx(0), y: wy(0), width: px(L), height: spThick, fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '4,2' }, spG);
    const t = svgEl('text', { x: wx(L * 0.52), y: wy(0) + spThick + 9, 'font-size': 8, 'font-weight': '700', fill: '#0f766e', 'text-anchor': 'middle' }, spG);
    t.textContent = 'SOUNDPROOFING LINING (~7.5 cm)';
  }
  if (spWalls.includes('bottom')) {
    svgEl('rect', { x: wx(0.21), y: wy(W) - spThick, width: px(4.65), height: spThick, fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '4,2' }, spG);
    svgEl('rect', { x: wx(5.26), y: wy(W) - spThick, width: px(L - 5.26), height: spThick, fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '4,2' }, spG);
  }
  if (spWalls.includes('left')) {
    svgEl('rect', { x: wx(0), y: wy(0), width: spThick, height: px(door.offsetFromTop), fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1 }, spG);
    svgEl('rect', { x: wx(0), y: wy(door.offsetFromTop + door.width), width: spThick, height: px(W - (door.offsetFromTop + door.width)), fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1 }, spG);
  }
  if (sp.ceilingClouds) {
    const cloudX = part && part.type !== 'none' ? Math.max(part.x + 0.45, 5.45) : 5.45;
    if (cloudX + 1.3 < L - 0.3) {
      svgEl('rect', { x: wx(cloudX), y: wy(0.95), width: px(1.25), height: px(0.85), rx: 6, fill: '#0f766e', 'fill-opacity': 0.08, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '5,3' }, spG);
      const cx1 = wx(cloudX + 0.625), cy1 = wy(1.375);
      const ct1 = svgEl('text', {
        x: cx1, y: cy1, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': '700', fill: '#0f766e',
        transform: portrait ? `rotate(90 ${cx1} ${cy1})` : undefined
      }, spG);
      ct1.textContent = 'ACOUSTIC CLOUD';
    }
    if (cloudX + 2.75 < L - 0.15) {
      svgEl('rect', { x: wx(cloudX + 1.45), y: wy(0.95), width: px(1.25), height: px(0.85), rx: 6, fill: '#0f766e', 'fill-opacity': 0.08, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '5,3' }, spG);
      const cx2 = wx(cloudX + 2.075), cy2 = wy(1.375);
      const ct2 = svgEl('text', {
        x: cx2, y: cy2, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': '700', fill: '#0f766e',
        transform: portrait ? `rotate(90 ${cx2} ${cy2})` : undefined
      }, spG);
      ct2.textContent = 'ACOUSTIC CLOUD';
    }
  }
  if (sp.doorAcoustic) {
    const dx = portrait ? wx(0.45) : wx(0.08), dy = portrait ? wy(door.offsetFromTop + door.width + 0.16) : wy(door.offsetFromTop + door.width + 0.18);
    const dt = svgEl('text', {
      x: dx, y: dy, 'font-size': 7.5, 'font-weight': '700', fill: '#0f766e',
      'text-anchor': portrait ? 'middle' : undefined,
      transform: portrait ? `rotate(90 ${dx} ${dy})` : undefined
    }, spG);
    dt.textContent = 'NEW ACOUSTIC DOOR';
  }
  if (sp.windowAcoustic) {
    const wt = svgEl('text', {
      x: wx(L) + 20, y: wy(win.offsetFromTop + win.width / 2),
      'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': '700', fill: '#0369a1',
      transform: `rotate(${portrait ? 90 : -90} ${wx(L) + 20} ${wy(win.offsetFromTop + win.width / 2)})`
    }, spG);
    wt.textContent = 'NEW ACOUSTIC WINDOW';
  }

  // Structural Columns
  for (const col of room.columns || []) {
    svgEl('rect', {
      x: wx(col.x), y: wy(col.y), width: px(col.w), height: px(col.d),
      fill: `url(#col-hatch-${interactive ? 'main' : 'print'})`,
      stroke: '#111827', 'stroke-width': 1.5
    }, wallG);
  }

  // Partition
  drawPartition2D(world, room, part);

  // Electrical layer
  if (forceElectrical || state.layers.electrical) {
    const eg = svgEl('g', { id: 'electrical-layer' }, world);
    const elecItems = preset.electrical || [];

    // Switch-to-light dashed control arcs
    for (const item of elecItems) {
      if (item.switchId) {
        const sw = elecItems.find((e) => e.id === item.switchId);
        if (sw) {
          const p1 = getElectricalWorldPos(sw, room, part);
          const p2 = getElectricalWorldPos(item, room, part);
          const cxCurve = (wx(p1.x) + wx(p2.x)) / 2;
          const cyCurve = Math.min(wy(p1.y), wy(p2.y)) - 28;
          svgEl('path', {
            d: `M ${wx(p1.x)} ${wy(p1.y)} Q ${cxCurve} ${cyCurve} ${wx(p2.x)} ${wy(p2.y)}`,
            fill: 'none',
            stroke: item.status === 'existing' ? '#6b7280' : '#c83e2b',
            'stroke-width': 1.1,
            'stroke-dasharray': '4,4',
            opacity: 0.72
          }, eg);
        }
      }
    }

    for (const item of elecItems) {
      const isSel = interactive && state.selected && state.selected.kind === 'electrical' && state.selected.id === item.id;
      drawElectricalSymbol2D(eg, item, room, part, isSel, portrait);
    }
  }

  // Dimensions layer
  if (forceDimensions || state.layers.dimensions) {
    const dg = svgEl('g', { 'pointer-events': 'none' }, world);
    // Top straight wall (flag discrepancy!)
    drawDimLine(
      dg, wx(0), wy(0) - WT, wx(L), wy(0) - WT,
      `${L.toFixed(2)} m (Sketch: ${room.straightWallSketched.toFixed(2)} m — VERIFY)`,
      -28, false, true, portrait
    );
    // Partition X dimension if active
    if (part && part.type !== 'none') {
      drawDimLine(dg, wx(0), wy(0) - WT, wx(part.x), wy(0) - WT, `${part.x.toFixed(2)} m`, -12, false, false, portrait);
      drawDimLine(dg, wx(part.x), wy(0) - WT, wx(L), wy(0) - WT, `${(L - part.x).toFixed(2)} m`, -12, false, false, portrait);
    }

    // Bottom stepped wall segments
    drawDimLine(dg, wx(0), wy(W) + WT, wx(0.21), wy(W) + WT, '0.21', 24, false, false, portrait);
    drawDimLine(dg, wx(0.21), wy(W) + WT, wx(4.86), wy(W) + WT, '4.65 m', 24, false, false, portrait);
    drawDimLine(dg, wx(4.86), wy(W) + WT, wx(5.26), wy(W) + WT, '0.40', 24, false, false, portrait);
    drawDimLine(dg, wx(5.26), wy(W) + WT, wx(L), wy(W) + WT, `${(L - 5.26).toFixed(2)} m`, 24, false, false, portrait);
    drawDimLine(dg, wx(0), wy(W) + WT, wx(L), wy(W) + WT, `Total: ${L.toFixed(2)} m`, 52, false, false, portrait);

    // Left door wall segments
    drawDimLine(dg, wx(0) - WT, wy(0), wx(0) - WT, wy(door.offsetFromTop), `${door.offsetFromTop.toFixed(2)}`, -24, true, false, portrait);
    drawDimLine(dg, wx(0) - WT, wy(door.offsetFromTop), wx(0) - WT, wy(door.offsetFromTop + door.width), `${door.width.toFixed(2)} Door`, -24, true, false, portrait);
    drawDimLine(dg, wx(0) - WT, wy(door.offsetFromTop + door.width), wx(0) - WT, wy(W - 0.35), '1.50 m', -24, true, false, portrait);
    drawDimLine(dg, wx(0) - WT, wy(W - 0.35), wx(0) - WT, wy(W), '0.35', -24, true, false, portrait);
    drawDimLine(dg, wx(0) - WT, wy(0), wx(0) - WT, wy(W), `${W.toFixed(2)} m`, -54, true, false, portrait);

    // Right window wall
    drawDimLine(dg, wx(L) + WT, wy(0), wx(L) + WT, wy(W), `${W.toFixed(2)} m (Sketch: ${room.windowWallSketched.toFixed(2)} m)`, 32, true, false, portrait);
  }
}

function renderElevationsSVG(svgTarget) {
  const { room } = state.config;
  const preset = getActivePreset();
  const L = room.length;
  const W = room.width;
  const H = room.height;
  const S = 78; // px per meter in elevations

  const walls = [
    { id: 'top', title: 'WALL A — Top Straight Wall (0 → 8.61 m)', len: L, x: 48, y: 38 },
    { id: 'bottom', title: 'WALL B — Bottom Stepped Column Wall (0 → 8.61 m)', len: L, x: 48 + L * S + 70, y: 38 },
    { id: 'left', title: 'WALL C — Left Door Wall (0 → 3.22 m)', len: W, x: 48, y: 38 + H * S + 78 },
    { id: 'right', title: 'WALL D — Right Window & Radiator Wall (0 → 3.22 m)', len: W, x: 48 + L * S + 70, y: 38 + H * S + 78 }
  ];

  const totalW = 48 + L * S + 70 + L * S + 40;
  const totalH = 38 + H * S + 78 + H * S + 56;
  svgTarget.innerHTML = '';
  svgTarget.setAttribute('viewBox', `0 0 ${totalW} ${totalH}`);

  const spWalls = (preset.soundproofing && preset.soundproofing.walls) || [];
  for (const w of walls) {
    const g = svgEl('g', {}, svgTarget);
    const title = svgEl('text', { x: w.x, y: w.y - 12, 'font-size': 13, 'font-weight': '700', fill: '#1f2937' }, g);
    const spBadge = spWalls.includes(w.id) ? '  [SOUNDPROOFED SURFACE: 50mm Rockwool + 2×Gypsum]' : '';
    title.textContent = w.title + spBadge;

    // Wall rectangle
    svgEl('rect', {
      x: w.x, y: w.y, width: w.len * S, height: H * S,
      fill: state.config.finishes.wallColor || '#E8E2D5',
      stroke: '#1f2937', 'stroke-width': 2
    }, g);

    // Ceiling beam soffit line (2.58 m AFF)
    if (w.id !== 'top') {
      const drop = w.id === 'right' ? 0.33 : 0.35;
      svgEl('rect', {
        x: w.x, y: w.y, width: w.len * S, height: drop * S,
        fill: '#d6cfc2', stroke: '#6b7280', 'stroke-width': 1, 'stroke-dasharray': '4,3'
      }, g);
    }

    // Wall-specific architectural features
    if (w.id === 'bottom') {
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
      svgEl('rect', {
        x: w.x + win.offsetFromTop * S,
        y: w.y + (H - win.sillHeight - win.height) * S,
        width: win.width * S,
        height: win.height * S,
        fill: '#dbeafe', stroke: '#1e3a8a', 'stroke-width': 2
      }, g);
      const wt = svgEl('text', {
        x: w.x + (win.offsetFromTop + win.width / 2) * S,
        y: w.y + (H - win.sillHeight - win.height / 2) * S,
        'text-anchor': 'middle', fill: '#1e3a8a', 'font-size': 11, 'font-weight': '700'
      }, g);
      wt.textContent = `WINDOW (Sill ${win.sillHeight.toFixed(2)}m)`;

      const rad = room.radiator;
      if (rad) {
        if (preset.radiatorRemoved) {
          svgEl('rect', {
            x: w.x + rad.offsetFromTop * S,
            y: w.y + (H - rad.bottomAff - rad.height) * S,
            width: rad.width * S,
            height: rad.height * S,
            fill: 'none', stroke: '#9ca3af', 'stroke-width': 1.2, 'stroke-dasharray': '4,3'
          }, g);
          const rdt = svgEl('text', {
            x: w.x + (rad.offsetFromTop + rad.width / 2) * S,
            y: w.y + (H - rad.bottomAff - rad.height / 2) * S,
            'text-anchor': 'middle', fill: '#6b7280', 'font-size': 9.5, 'font-weight': '600'
          }, g);
          rdt.textContent = 'RADIATOR REMOVED';
        } else {
          svgEl('rect', {
            x: w.x + rad.offsetFromTop * S,
            y: w.y + (H - rad.bottomAff - rad.height) * S,
            width: rad.width * S,
            height: rad.height * S,
            fill: '#f9fafb', stroke: '#4b5563', 'stroke-width': 1.5
          }, g);
        }
      }
    }

    // Partition line on Top & Bottom walls
    const part = preset.partition;
    if ((w.id === 'top' || w.id === 'bottom') && part && part.type !== 'none') {
      const pxPart = w.x + part.x * S;
      svgEl('line', {
        x1: pxPart, y1: w.y, x2: pxPart, y2: w.y + H * S,
        stroke: '#1d4ed8', 'stroke-width': 2, 'stroke-dasharray': '6,3'
      }, g);
    }

    // Floor & ceiling AFF labels
    const fl = svgEl('text', { x: w.x - 6, y: w.y + H * S, 'text-anchor': 'end', 'font-size': 10, fill: '#4b5563' }, g);
    fl.textContent = '0.00';
    const cl = svgEl('text', { x: w.x - 6, y: w.y + 8, 'text-anchor': 'end', 'font-size': 10, fill: '#4b5563' }, g);
    cl.textContent = `${H.toFixed(2)}m`;

    // Plot electrical points on this wall
    const pts = (preset.electrical || []).filter((e) => e.wall === w.id);
    for (const item of pts) {
      const ix = w.x + clamp(item.pos ?? 0.5, 0, w.len) * S;
      const aff = clamp(item.heightAff ?? 0.3, 0, H);
      const iy = w.y + (H - aff) * S;
      const color = item.status === 'existing' ? '#4b5563' : '#c83e2b';

      // Height dimension tick to floor
      svgEl('line', { x1: ix, y1: iy, x2: ix, y2: w.y + H * S, stroke: color, 'stroke-width': 0.8, 'stroke-dasharray': '2,2', opacity: 0.65 }, g);
      svgEl('circle', { cx: ix, cy: iy, r: 5.5, fill: '#fff', stroke: color, 'stroke-width': 2 }, g);

      const lbl = svgEl('text', {
        x: ix, y: iy - 9, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': '700', fill: color
      }, g);
      lbl.textContent = `${item.code} (${Math.round(aff * 100)}cm)`;
    }
  }
}

function renderScheduleTable(tableEl) {
  const preset = getActivePreset();
  const tbody = tableEl.querySelector('tbody');
  tbody.innerHTML = '';

  const rows = [...(preset.electrical || [])].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'new' ? -1 : 1;
    return a.code.localeCompare(b.code);
  });

  for (const item of rows) {
    const tr = document.createElement('tr');
    if (state.selected && state.selected.kind === 'electrical' && state.selected.id === item.id) {
      tr.classList.add('selected');
    }
    const meta = ELEC_CATALOG[item.type] || { label: item.type };
    const posStr =
      item.wall === 'ceiling' || item.wall === 'floor'
        ? `X=${(item.x ?? 0).toFixed(2)}m, Y=${(item.y ?? 0).toFixed(2)}m`
        : `${(item.pos ?? 0).toFixed(2)} m`;
    const affCm = Math.round((item.heightAff ?? 0.3) * 100);
    const affStr = item.wall === 'floor' && affCm === 0 ? '0 cm (Floor)' : `${affCm} cm`;

    tr.innerHTML = `
      <td><strong>${item.code}</strong></td>
      <td>${meta.label}</td>
      <td><span class="badge ${item.status === 'existing' ? 'badge-existing' : 'badge-new'}">${item.status}</span></td>
      <td>${item.wall.toUpperCase()}</td>
      <td>${posStr}</td>
      <td>${affStr}</td>
      <td>${item.circuit || '—'}</td>
      <td>${item.notes || ''}</td>
    `;
    tr.addEventListener('click', () => {
      selectItem('electrical', item.id);
      switchTab('inspector');
    });
    tbody.appendChild(tr);
  }
}

function getFallbackBuyingTip(type) {
  const tips = {
    desk: 'Max 75 cm depth recommended in 3.22 m wide room; include cable grommet.',
    'modular-chair': 'Unified oak-leg upholstered meeting/task chair (54×54 cm, felt glides) — works at desks, welcome area, reception, or 4-person island.',
    'office-chair': 'Ergonomic task chair with soft-floor casters safe for terrazzo/wood.',
    sofa: 'MAX 85 cm depth recommended to keep central circulation comfortable.',
    armchair: '78–82 cm supportive armchair with 43–45 cm seat height.',
    'guest-chair': 'Compact 60–65 cm wide chair in wipeable commercial upholstery.',
    'coffee-table': 'Round table avoids sharp corners and eases flow around seating.',
    bookshelf: 'Shallow 32–36 cm depth; lockable lower section for client files.',
    wardrobe: 'Max 50 cm depth to align neatly inside the 46 cm stepped wall bay.',
    credenza: 'Slim 38–45 cm depth console for tea station or sound-masking unit.',
    plant: 'Medium-light indoor planter (≤42 cm diameter).',
    'floor-lamp': 'Warm 2700K dimmable linen-shade floor lamp.',
    rug: 'Thick low-pile wool/cotton rug + felt pad to dampen room echo.',
    'acoustic-panel': 'Wood slats on 9–12 mm recycled PET acoustic felt backing.'
  };
  return tips[type] || 'Verify clearance against door swing & adjacent walkway.';
}

function renderScopeAndFurniture(scopeContainer, furnitureTable) {
  const { room } = state.config;
  const preset = getActivePreset();
  const sp = preset.soundproofing || { walls: [] };

  if (scopeContainer) {
    const activeWallNames = (sp.walls || []).map((w) => w.toUpperCase()).join(', ') || 'None';
    const radText = preset.radiatorRemoved ? 'Radiator REMOVED & pipes capped' : 'Existing radiator retained';
    const cloudsText = sp.ceilingClouds ? '2× Counseling ceiling acoustic clouds' : 'No ceiling clouds';
    const dwText = sp.doorAcoustic || sp.windowAcoustic ? 'Acoustic door + double-glazed window' : 'Existing door/window';

    let html = `
      <div class="scope-active-banner">
        <strong>Active Layout Settings:</strong>
        ${radText} • Soundproofed walls: <strong>${activeWallNames}</strong> • ${cloudsText} • ${dwText}
      </div>
    `;
    for (const item of room.contractorScope || []) {
      html += `<div class="scope-item"><strong>${item.category}</strong>${item.details}</div>`;
    }
    scopeContainer.innerHTML = html;
  }

  if (furnitureTable) {
    const tbody = furnitureTable.querySelector('tbody');
    tbody.innerHTML = '';
    const part = preset.partition || { type: 'none', x: 5.06 };
    const items = preset.furniture || [];
    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#656b70;">No furniture in this baseline preset.</td></tr>';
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
      const dims = `${Math.round(f.w * 100)} × ${Math.round(f.d * 100)} × ${Math.round(f.h * 100)} cm`;
      tr.innerHTML = `
        <td>${zone}</td>
        <td><strong>${f.label}</strong></td>
        <td>${dims}</td>
        <td>${f.buyingTip || getFallbackBuyingTip(f.type)}</td>
      `;
      tr.addEventListener('click', () => {
        selectItem('furniture', f.id);
        switchTab('inspector');
      });
      tbody.appendChild(tr);
    }
  }
}

function renderSidebarUI() {
  const { room, finishes, presets } = state.config;
  const preset = getActivePreset();

  // Top bar subtitle & folding toggle
  $('room-subtitle').textContent = `${room.length.toFixed(2)} m* × ${room.width.toFixed(2)} m × ${room.height.toFixed(2)} m H`;
  const foldBtn = $('btn-toggle-folding');
  if (preset.partition && preset.partition.type === 'folding') {
    foldBtn.classList.remove('hidden');
    foldBtn.textContent = preset.partition.open ? 'Folding Wall: Open' : 'Folding Wall: Closed';
  } else {
    foldBtn.classList.add('hidden');
  }

  // Preset select
  const sel = $('preset-select');
  sel.innerHTML = '';
  for (const p of presets) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    if (p.id === preset.id) opt.selected = true;
    sel.appendChild(opt);
  }

  $('preset-description').textContent = preset.description || '';

  // Highlight active desk arrangement & living/counseling layout
  document.querySelectorAll('#desk-arrange-palette [data-desk-arrange]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.deskArrange === preset.deskArrangement);
  });
  const partSplit = (preset.partition && preset.partition.type !== 'none') ? preset.partition.x : 5.06;
  const backChairCount = (preset.furniture || []).filter((f) => f.type === 'armchair' && f.x >= partSplit - 0.1).length;
  const activeLiving = preset.counselingSeating || (backChairCount >= 2 ? '2-chairs' : '1-chair');
  document.querySelectorAll('#counseling-seating-palette [data-counseling-seating]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.counselingSeating === activeLiving);
  });

  // Zone stats
  const part = preset.partition || { type: 'none', x: 5.06 };
  const statsEl = $('zone-stats');
  if (part.type !== 'none') {
    const fArea = round2(part.x * room.width - 0.21 * 0.35);
    const bArea = round2((room.length - part.x) * room.width - 0.4 * 0.46);
    statsEl.innerHTML = `
      <div class="zone-stat-card"><span>Front Welcome/Desk</span><strong>${fArea.toFixed(1)} m² (${part.x.toFixed(2)}m)</strong></div>
      <div class="zone-stat-card"><span>Back Counseling</span><strong>${bArea.toFixed(1)} m² (${(room.length - part.x).toFixed(2)}m)</strong></div>
    `;
  } else {
    const tArea = round2(room.length * room.width - 0.21 * 0.35 - 0.4 * 0.46);
    statsEl.innerHTML = `<div class="zone-stat-card" style="grid-column:span 2"><span>Single Open Room</span><strong>${tArea.toFixed(1)} m²</strong></div>`;
  }

  // Partition controls
  $('partition-type').value = part.type || 'none';
  const showPartControls = part.type !== 'none';
  $('partition-controls').classList.toggle('hidden', !showPartControls);
  if (showPartControls) {
    $('partition-x').value = part.x;
    $('partition-x-val').textContent = `${Number(part.x).toFixed(2)} m`;
    $('partition-frosted').checked = part.frosted !== false;
    $('partition-open').checked = Boolean(part.open);
    $('partition-open-wrap').classList.toggle('hidden', part.type !== 'folding');
  }

  // Finishes
  document.querySelectorAll('#wall-swatches .swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color === finishes.wallColor);
  });
  $('floor-type').value = finishes.floorType || 'terrazzo';

  // Scope & Soundproofing checkboxes
  const sp = preset.soundproofing || { walls: [] };
  const spWalls = sp.walls || [];
  $('scope-remove-radiator').checked = Boolean(preset.radiatorRemoved);
  $('scope-sp-top').checked = spWalls.includes('top');
  $('scope-sp-bottom').checked = spWalls.includes('bottom');
  $('scope-sp-left').checked = spWalls.includes('left');
  $('scope-ceiling-clouds').checked = Boolean(sp.ceilingClouds);
  $('scope-door-window').checked = Boolean(sp.doorAcoustic || sp.windowAcoustic);

  // Electrical summary counts
  const elec = preset.electrical || [];
  const newCount = elec.filter((e) => e.status !== 'existing').length;
  const exCount = elec.filter((e) => e.status === 'existing').length;
  $('elec-counts').innerHTML = `
    <div class="elec-count-box"><strong>${newCount}</strong><span>New Points</span></div>
    <div class="elec-count-box"><strong>${exCount}</strong><span>Existing</span></div>
    <div class="elec-count-box"><strong>${elec.length}</strong><span>Total</span></div>
  `;

  // Room dimensions tab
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

function renderInspector() {
  const emptyEl = $('inspector-empty');
  const box = $('inspector-content');
  if (!state.selected) {
    emptyEl.classList.remove('hidden');
    box.classList.add('hidden');
    return;
  }
  const preset = getActivePreset();
  if (state.selected.kind === 'furniture') {
    const item = (preset.furniture || []).find((f) => f.id === state.selected.id);
    if (!item) {
      state.selected = null;
      emptyEl.classList.remove('hidden');
      box.classList.add('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="panel-group">
        <h3>Selected Furniture</h3>
        <label class="field"><span>Label</span><input id="ins-label" type="text" value="${item.label}" /></label>
        <div class="form-grid">
          <label class="field"><span>X (m)</span><input id="ins-x" type="number" step="0.02" value="${item.x}" /></label>
          <label class="field"><span>Y (m)</span><input id="ins-y" type="number" step="0.02" value="${item.y}" /></label>
          <label class="field"><span>Width (m)</span><input id="ins-w" type="number" step="0.02" min="0.1" value="${item.w}" /></label>
          <label class="field"><span>Depth (m)</span><input id="ins-d" type="number" step="0.02" min="0.02" value="${item.d}" /></label>
          <label class="field"><span>Height (m)</span><input id="ins-h" type="number" step="0.02" min="0.01" value="${item.h}" /></label>
          <label class="field"><span>Rotation (°)</span><input id="ins-rot" type="number" step="15" value="${item.rot || 0}" /></label>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <button id="ins-rot-45" class="btn btn-sm" type="button">Rotate +45°</button>
          <button id="ins-rot-90" class="btn btn-sm" type="button">Rotate +90°</button>
          <button id="ins-delete" class="btn btn-sm btn-danger" type="button">Delete</button>
        </div>
      </div>
    `;

    const bindNum = (id, key) => {
      $(id).addEventListener('change', (e) => {
        item[key] = Number(e.target.value) || 0;
        refreshAll();
      });
    };
    $('ins-label').addEventListener('input', (e) => {
      item.label = e.target.value;
      refreshAll(false);
    });
    bindNum('ins-x', 'x');
    bindNum('ins-y', 'y');
    bindNum('ins-w', 'w');
    bindNum('ins-d', 'd');
    bindNum('ins-h', 'h');
    bindNum('ins-rot', 'rot');
    $('ins-rot-45').addEventListener('click', () => {
      item.rot = ((item.rot || 0) + 45) % 360;
      refreshAll();
    });
    $('ins-rot-90').addEventListener('click', () => {
      item.rot = ((item.rot || 0) + 90) % 360;
      refreshAll();
    });
    $('ins-delete').addEventListener('click', () => {
      preset.furniture = preset.furniture.filter((f) => f.id !== item.id);
      state.selected = null;
      refreshAll();
    });
  } else if (state.selected.kind === 'electrical') {
    const item = (preset.electrical || []).find((e) => e.id === state.selected.id);
    if (!item) {
      state.selected = null;
      emptyEl.classList.remove('hidden');
      box.classList.add('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    box.classList.remove('hidden');
    const isFree = item.wall === 'ceiling' || item.wall === 'floor';
    const typeOptions = Object.entries(ELEC_CATALOG)
      .map(([k, v]) => `<option value="${k}" ${k === item.type ? 'selected' : ''}>${v.label}</option>`)
      .join('');
    const wallOptions = ['top', 'bottom', 'left', 'right', 'partition', 'ceiling']
      .map((w) => `<option value="${w}" ${w === item.wall ? 'selected' : ''}>${w.toUpperCase()}</option>`)
      .join('');

    box.innerHTML = `
      <div class="panel-group">
        <h3>Selected Electrical Point</h3>
        <div class="form-grid">
          <label class="field"><span>Code</span><input id="ins-code" type="text" value="${item.code}" /></label>
          <label class="field"><span>Status</span>
            <select id="ins-status">
              <option value="new" ${item.status !== 'existing' ? 'selected' : ''}>New Work</option>
              <option value="existing" ${item.status === 'existing' ? 'selected' : ''}>Existing</option>
            </select>
          </label>
        </div>
        <label class="field"><span>Symbol Type</span><select id="ins-type">${typeOptions}</select></label>
        <div class="form-grid">
          <label class="field"><span>Wall</span><select id="ins-wall">${wallOptions}</select></label>
          <label class="field"><span>Height AFF (cm)</span><input id="ins-aff" type="number" step="5" min="0" max="293" value="${Math.round((item.heightAff ?? 0.3) * 100)}" /></label>
        </div>
        ${isFree ? `
          <div class="form-grid">
            <label class="field"><span>${item.wall === 'floor' ? 'Floor' : 'Ceiling'} X (m)</span><input id="ins-cx" type="number" step="0.05" value="${(item.x ?? 2).toFixed(2)}" /></label>
            <label class="field"><span>${item.wall === 'floor' ? 'Floor' : 'Ceiling'} Y (m)</span><input id="ins-cy" type="number" step="0.05" value="${(item.y ?? 1.6).toFixed(2)}" /></label>
          </div>
        ` : `
          <label class="field"><span>Position Along Wall (m)</span><input id="ins-pos" type="number" step="0.05" value="${(item.pos ?? 1).toFixed(2)}" /></label>
        `}
        <label class="field"><span>Circuit ID</span><input id="ins-circuit" type="text" value="${item.circuit || ''}" /></label>
        <label class="field"><span>Contractor Notes</span><textarea id="ins-notes" rows="2">${item.notes || ''}</textarea></label>
        <button id="ins-delete" class="btn btn-sm btn-danger" type="button" style="width:100%;">Delete Point</button>
      </div>
    `;

    $('ins-code').addEventListener('input', (e) => { item.code = e.target.value; refreshAll(false); });
    $('ins-status').addEventListener('change', (e) => { item.status = e.target.value; refreshAll(); });
    $('ins-type').addEventListener('change', (e) => { item.type = e.target.value; refreshAll(); });
    $('ins-wall').addEventListener('change', (e) => {
      item.wall = e.target.value;
      if (item.wall === 'ceiling' || item.wall === 'floor') {
        item.x = item.x ?? state.config.room.length / 2;
        item.y = item.y ?? state.config.room.width / 2;
        item.heightAff = item.wall === 'floor' ? 0 : state.config.room.height;
      } else {
        item.pos = item.pos ?? 1.5;
      }
      refreshAll();
    });
    $('ins-aff').addEventListener('change', (e) => {
      item.heightAff = clamp((Number(e.target.value) || 0) / 100, 0, state.config.room.height);
      refreshAll();
    });
    if (isFree) {
      $('ins-cx').addEventListener('change', (e) => { item.x = Number(e.target.value) || 0; refreshAll(); });
      $('ins-cy').addEventListener('change', (e) => { item.y = Number(e.target.value) || 0; refreshAll(); });
    } else {
      $('ins-pos').addEventListener('change', (e) => { item.pos = Number(e.target.value) || 0; refreshAll(); });
    }
    $('ins-circuit').addEventListener('input', (e) => { item.circuit = e.target.value; refreshAll(false); });
    $('ins-notes').addEventListener('input', (e) => { item.notes = e.target.value; refreshAll(false); });
    $('ins-delete').addEventListener('click', () => {
      preset.electrical = preset.electrical.filter((e) => e.id !== item.id);
      state.selected = null;
      refreshAll();
    });
  }
}

function refreshAll(rerenderInspector = true, markDirty = true) {
  if (markDirty) setDirty(true);
  renderPlanSVG($('plan-svg'), { interactive: true });
  renderElevationsSVG($('elevations-svg'));
  renderScheduleTable($('schedule-table'));
  renderScopeAndFurniture($('scope-list'), $('furniture-table'));
  if (rerenderInspector) renderSidebarUI();
  if (state.viewer3d) {
    state.viewer3d.sync({
      config: state.config,
      preset: getActivePreset(),
      showElectrical3D: state.layers.electrical3d
    });
  }
}

function selectItem(kind, id) {
  state.selected = { kind, id };
  renderPlanSVG($('plan-svg'), { interactive: true });
  renderScheduleTable($('schedule-table'));
  renderInspector();
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

function snapToNearestWall(mx, my, room, partition) {
  const candidates = [
    { wall: 'top', dist: Math.abs(my - 0), pos: clamp(mx, 0.15, room.length - 0.15) },
    { wall: 'bottom', dist: Math.abs(my - getColumnFaceY(room, mx)), pos: clamp(mx, 0.15, room.length - 0.15) },
    { wall: 'left', dist: Math.abs(mx - 0), pos: clamp(my, 0.15, room.width - 0.15) },
    { wall: 'right', dist: Math.abs(mx - room.length), pos: clamp(my, 0.15, room.width - 0.15) }
  ];
  if (partition && partition.type !== 'none') {
    candidates.push({
      wall: 'partition',
      dist: Math.abs(mx - partition.x),
      pos: clamp(my, 0.15, room.width - 0.15)
    });
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0];
}

function nextElecCode(type) {
  const preset = getActivePreset();
  const prefix = (ELEC_CATALOG[type] || { prefix: 'X' }).prefix;
  const existing = new Set((preset.electrical || []).map((e) => e.code));
  let i = 1;
  while (existing.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

function clientToRoomMeters(evt) {
  const svg = $('plan-svg');
  const world = $('plan-world') || svg;
  const ctm = world.getScreenCTM();
  if (!ctm) return { mx: 0, my: 0 };
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  const sp = pt.matrixTransform(ctm.inverse());
  return {
    mx: (sp.x - ML) / SCALE,
    my: (sp.y - MT) / SCALE
  };
}

function setupPlanInteraction() {
  const svg = $('plan-svg');

  svg.addEventListener('pointerdown', (evt) => {
    if (!state.config) return;
    const preset = getActivePreset();
    const { room } = state.config;

    // Placement mode active?
    if (state.placementType) {
      const { mx, my } = clientToRoomMeters(evt);
      const type = state.placementType;
      const meta = ELEC_CATALOG[type];
      const code = nextElecCode(type);
      const id = `pt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      let newPoint;

      if (type === 'CL' || type === 'FL') {
        newPoint = {
          id, code, type, status: 'new', wall: type === 'FL' ? 'floor' : 'ceiling',
          x: round2(clamp(mx, 0.25, room.length - 0.25)),
          y: round2(clamp(my, 0.25, room.width - 0.25)),
          heightAff: type === 'FL' ? 0 : room.height,
          circuit: meta.defaultCircuit,
          notes: meta.label
        };
      } else {
        const snap = snapToNearestWall(mx, my, room, preset.partition);
        newPoint = {
          id, code, type, status: 'new', wall: snap.wall,
          pos: round2(snap.pos),
          heightAff: meta.defaultAff,
          circuit: meta.defaultCircuit,
          notes: meta.label
        };
      }
      preset.electrical.push(newPoint);
      setPlacementType(null);
      selectItem('electrical', id);
      switchTab('inspector');
      refreshAll();
      return;
    }

    const target = evt.target.closest('[data-kind]');
    if (!target) {
      state.selected = null;
      renderPlanSVG(svg, { interactive: true });
      renderInspector();
      return;
    }

    const kind = target.dataset.kind;
    const id = target.dataset.id;
    selectItem(kind, id);

    const { mx, my } = clientToRoomMeters(evt);
    if (kind === 'furniture') {
      const item = preset.furniture.find((f) => f.id === id);
      if (!item) return;
      state.drag = {
        kind: 'furniture',
        item,
        offsetX: mx - item.x,
        offsetY: my - item.y
      };
    } else if (kind === 'electrical') {
      const item = preset.electrical.find((e) => e.id === id);
      if (!item) return;
      state.drag = { kind: 'electrical', item };
    }
    svg.setPointerCapture(evt.pointerId);
  });

  svg.addEventListener('pointermove', (evt) => {
    if (!state.drag) return;
    const { room } = state.config;
    const preset = getActivePreset();
    const { mx, my } = clientToRoomMeters(evt);

    if (state.drag.kind === 'furniture') {
      const item = state.drag.item;
      const fp = getFurnitureFootprint(item);
      item.x = round2(clamp(mx - state.drag.offsetX, 0, Math.max(0, room.length - fp.bw * 0.5)));
      item.y = round2(clamp(my - state.drag.offsetY, 0, Math.max(0, room.width - fp.bd * 0.5)));
      refreshAll(false);
    } else if (state.drag.kind === 'electrical') {
      const item = state.drag.item;
      if (item.wall === 'ceiling' || item.wall === 'floor') {
        item.x = round2(clamp(mx, 0.2, room.length - 0.2));
        item.y = round2(clamp(my, 0.2, room.width - 0.2));
      } else {
        const snap = snapToNearestWall(mx, my, room, preset.partition);
        item.wall = snap.wall;
        item.pos = round2(snap.pos);
      }
      refreshAll(false);
    }
  });

  svg.addEventListener('pointerup', (evt) => {
    if (!state.drag) return;
    state.drag = null;
    try { svg.releasePointerCapture(evt.pointerId); } catch {}
    refreshAll(true);
  });
}

function setPlacementType(type) {
  state.placementType = type;
  document.querySelectorAll('#elec-palette .elec-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.placeElec === type);
  });
  $('btn-cancel-place').classList.toggle('hidden', !type);
  $('plan-hint').textContent = type
    ? `Click on any wall (or ceiling) in the 2D plan to place ${ELEC_CATALOG[type].label}`
    : 'Drag furniture or electrical points • Click to inspect';
  $('plan-svg').style.cursor = type ? 'crosshair' : 'default';
}

function exportSVG() {
  const clone = $('plan-svg').cloneNode(true);
  renderPlanSVG(clone, { forceDimensions: true, forceElectrical: true, interactive: false });
  clone.setAttribute('width', clone.getAttribute('viewBox').split(' ')[2]);
  clone.setAttribute('height', clone.getAttribute('viewBox').split(' ')[3]);
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = 'text { font-family: "Segoe UI", Arial, sans-serif; }';
  clone.insertBefore(style, clone.firstChild);

  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${getActivePreset().id}-contractor-plan.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

function buildPrintPack() {
  const { room } = state.config;
  const preset = getActivePreset();
  const printPack = $('print-pack');
  const dateStr = new Date().toISOString().slice(0, 10);

  printPack.innerHTML = `
    <div class="print-page">
      <div class="print-titleblock">
        <div>
          <h2>CONTRACTOR FLOOR &amp; ELECTRICAL PLAN — ${room.name}</h2>
          <div><strong>Layout:</strong> ${preset.name} — ${preset.description}</div>
        </div>
        <div class="print-meta">
          <div><strong>Scale:</strong> Dimensioned Plan (meters)</div>
          <div><strong>Ceiling Height:</strong> ${room.height.toFixed(2)} m | <strong>Door:</strong> ${room.door.width.toFixed(2)}×${room.door.height.toFixed(2)} m | <strong>Sill:</strong> ${room.window.sillHeight.toFixed(2)} m</div>
          <div><strong>Date:</strong> ${dateStr}</div>
        </div>
      </div>
      <div class="print-warning"><strong>SITE CHECK:</strong> ${room.notes}</div>
      <div class="print-plan-wrap"><svg id="print-plan-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="print-legend">
        <span><strong>Legend (Red = NEW, Grey = EXISTING):</strong></span>
        <span>● <strong>DP/SP:</strong> Power Outlet (30 cm AFF unless noted)</span>
        <span>▲ <strong>NET:</strong> Dual RJ45 Data</span>
        <span>○— <strong>S1/S2:</strong> Wall Switch / Dimmer (115 cm AFF)</span>
        <span>⊗ <strong>L1/L2:</strong> Ceiling Light (293 cm AFF)</span>
        <span>◐ <strong>WL:</strong> Wall Sconce (185 cm AFF)</span>
        <span>[AC] <strong>AC1:</strong> Dedicated 16A Spur (235 cm AFF)</span>
      </div>
    </div>

    <div class="print-page">
      <div class="print-titleblock">
        <div>
          <h2>WALL ELEVATIONS, ELECTRICAL SCHEDULE &amp; SCOPE — ${preset.name}</h2>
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
          <h2>FURNITURE ORDERING &amp; SIZING GUIDE — ${preset.name}</h2>
          <div>Recommended maximum dimensions &amp; clearances tailored to this 3.22 m wide room.</div>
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

function applyDeskArrangement(mode) {
  const { room } = state.config;
  const preset = getActivePreset();
  preset.furniture = preset.furniture || [];
  const part = preset.partition || { type: 'none', x: 5.06 };
  const frontLen = part.type !== 'none' ? clamp(part.x, 3.0, room.length - 1.5) : 5.06;

  const desks = preset.furniture.filter((f) => f.type === 'desk');
  const chairs = preset.furniture.filter(
    (f) => (f.type === 'modular-chair' || f.type === 'office-chair' || f.type === 'guest-chair') && f.x < frontLen + 0.2
  );
  const defW = frontLen < 4.2 ? 1.18 : 1.4;
  const defD = frontLen < 4.2 ? 0.65 : 0.7;
  const defChairSize = frontLen < 4.2 ? 0.52 : 0.54;

  while (desks.length < 2) {
    const idx = desks.length + 1;
    const dObj = {
      id: `d-${Date.now()}-${idx}`,
      type: 'desk',
      label: `Workspace Desk ${idx}`,
      x: 1.3,
      y: 0.08,
      w: desks[0] ? desks[0].w : defW,
      d: desks[0] ? desks[0].d : defD,
      h: 0.75,
      rot: 0,
      color: '#C49A6C',
      buyingTip: 'Order 2 identical rectangular desks (flat edges) for modular side-by-side, reception, or island layouts.'
    };
    preset.furniture.push(dObj);
    desks.push(dObj);
  }
  const neededChairs = mode === 'island-6' ? 6 : 4;
  while (chairs.length < neededChairs) {
    const idx = chairs.length + 1;
    const cObj = {
      id: `mc-${Date.now()}-${idx}`,
      type: 'modular-chair',
      label: `Modular Chair ${idx}`,
      x: 1.7,
      y: 0.85,
      w: chairs[0] ? chairs[0].w : defChairSize,
      d: chairs[0] ? chairs[0].d : defChairSize,
      h: 0.82,
      rot: 180,
      color: '#6E7F74',
      buyingTip: 'Unified oak-leg upholstered meeting/task chair (felt glides, no bulky casters) — works at desks, welcome area, reception, or island table.'
    };
    preset.furniture.push(cObj);
    chairs.push(cObj);
  }
  if (chairs.length > neededChairs) {
    const extraIds = new Set(chairs.slice(neededChairs).map((c) => c.id));
    preset.furniture = preset.furniture.filter((f) => !extraIds.has(f.id));
    chairs.length = neededChairs;
  }

  const [d1, d2] = desks;
  const [c1, c2, c3, c4, c5, c6] = chairs;
  const w = d1.w;
  const d = d1.d;
  d2.w = w;
  d2.d = d;
  const cw = c1.w;
  const cd = c1.d;
  const frontSideTable = preset.furniture.find((f) => f.type === 'coffee-table' && f.x < frontLen);

  if (mode === 'wall-side-by-side') {
    const x1 = round2(clamp(1.3, 1.12, Math.max(1.12, frontLen - w * 2 - 0.2)));
    const x2 = round2(clamp(x1 + w + 0.08, x1 + w + 0.04, frontLen - w - 0.08));
    const chairY = frontLen < 4.2 ? 0.8 : 0.85;
    d1.x = x1; d1.y = 0.08; d1.rot = 0;
    c1.x = round2(x1 + w / 2 - cw / 2); c1.y = chairY; c1.rot = 180;
    d2.x = x2; d2.y = 0.08; d2.rot = 0;
    c2.x = round2(x2 + w / 2 - cw / 2); c2.y = chairY; c2.rot = 180;

    const gxStart = frontLen < 4.2 ? 2.45 : 2.5;
    const gxStep = frontLen < 4.2 ? 0.61 : 0.75;
    [c3, c4].forEach((g, i) => {
      g.x = round2(clamp(gxStart + i * gxStep, 2.3, frontLen - g.w - 0.1));
      g.y = 2.58; g.rot = 180;
    });
    if (frontSideTable) {
      frontSideTable.x = round2(clamp(4.05, 2.3, frontLen - frontSideTable.w - 0.25));
      frontSideTable.y = 2.68;
    }
  } else if (mode === 'reception-l') {
    const xLeft = round2(clamp(frontLen - w - d - 0.65, 1.35, Math.max(1.35, frontLen - w - d - 0.12)));
    d1.x = round2(xLeft + d / 2 - w / 2);
    d1.y = round2(0.08 + w / 2 - d / 2);
    d1.rot = 270;
    d2.x = round2(xLeft + d);
    d2.y = 0.08;
    d2.rot = 0;

    c1.x = round2(xLeft + d + 0.08);
    c1.y = round2(0.08 + d + 0.08);
    c1.rot = 90;
    c2.x = round2(clamp(xLeft + d + cw + 0.18, c1.x + cw + 0.06, frontLen - cw - 0.08));
    c2.y = round2(0.08 + d + 0.08);
    c2.rot = 180;

    const gxStart = frontLen < 4.2 ? 2.45 : 2.5;
    const gxStep = frontLen < 4.2 ? 0.61 : 0.75;
    [c3, c4].forEach((g, i) => {
      g.x = round2(clamp(gxStart + i * gxStep, 2.3, frontLen - g.w - 0.1));
      g.y = 2.58; g.rot = 180;
    });
    if (frontSideTable) {
      frontSideTable.x = round2(clamp(4.05, 2.3, frontLen - frontSideTable.w - 0.25));
      frontSideTable.y = 2.68;
    }
  } else if (mode === 'island-center') {
    const cx = clamp(frontLen * 0.59, 1.35 + w / 2, Math.max(1.35 + w / 2, frontLen - 0.65 - w / 2));
    const midY = 1.45;
    d1.x = round2(cx - w / 2); d1.y = round2(midY - d); d1.rot = 180;
    c1.x = round2(cx - cw / 2); c1.y = round2(midY - d - cd - 0.08); c1.rot = 0;
    d2.x = round2(cx - w / 2); d2.y = midY; d2.rot = 0;
    c2.x = round2(cx - cw / 2); c2.y = round2(midY + d + 0.08); c2.rot = 180;

    [c3, c4].forEach((g, i) => {
      g.x = round2(frontLen - g.w - 0.16);
      g.y = round2(2.48 - i * 0.7);
      g.rot = 270;
    });
    if (frontSideTable) {
      frontSideTable.x = round2(frontLen - frontSideTable.w - 0.2);
      frontSideTable.y = 1.18;
    }
  } else if (mode === 'island-meeting') {
    const cx = clamp(frontLen * 0.57, 1.3 + w / 2, Math.max(1.3 + w / 2, frontLen - 0.45 - w / 2));
    const midY = 1.45;
    const dx = Math.max(cw * 0.56, w * 0.25);
    d1.x = round2(cx - w / 2); d1.y = round2(midY - d); d1.rot = 180;
    d2.x = round2(cx - w / 2); d2.y = midY; d2.rot = 0;

    c1.x = round2(cx - dx - cw / 2); c1.y = round2(midY - d - cd - 0.06); c1.rot = 0;
    c2.x = round2(cx + dx - cw / 2); c2.y = round2(midY - d - cd - 0.06); c2.rot = 0;
    c3.x = round2(cx - dx - cw / 2); c3.y = round2(midY + d + 0.06); c3.rot = 180;
    c4.x = round2(cx + dx - cw / 2); c4.y = round2(midY + d + 0.06); c4.rot = 180;

    if (frontSideTable) {
      frontSideTable.x = round2(frontLen - frontSideTable.w - 0.16);
      frontSideTable.y = 1.25;
    }
  } else if (mode === 'island-fb') {
    const midY = 1.48;
    const cx = clamp(frontLen * 0.6, 1.08 + cw + 0.06 + d, Math.max(1.08 + cw + 0.06 + d, frontLen - cw - 0.06 - d - 0.04));
    const dy = Math.max(cd * 0.56, w * 0.25);

    d1.x = round2(cx - d / 2 - w / 2); d1.y = round2(midY - d / 2); d1.rot = 90;
    d2.x = round2(cx + d / 2 - w / 2); d2.y = round2(midY - d / 2); d2.rot = 270;

    c1.x = round2(cx - d - cw - 0.06); c1.y = round2(midY - dy - cd / 2); c1.rot = 270;
    c2.x = round2(cx - d - cw - 0.06); c2.y = round2(midY + dy - cd / 2); c2.rot = 270;
    c3.x = round2(cx + d + 0.06); c3.y = round2(midY - dy - cd / 2); c3.rot = 90;
    c4.x = round2(cx + d + 0.06); c4.y = round2(midY + dy - cd / 2); c4.rot = 90;

    if (frontSideTable) {
      frontSideTable.x = round2(clamp(frontLen - frontSideTable.w - 0.25, 2.3, frontLen - 0.55));
      frontSideTable.y = 2.68;
    }
  } else if (mode === 'island-6') {
    const midY = frontLen < 4.2 ? 1.45 : 1.48;
    const cx = clamp(frontLen * 0.59, 1.08 + cw + 0.06 + w / 2, Math.max(1.08 + cw + 0.06 + w / 2, frontLen - cw - 0.06 - w / 2 - 0.04));
    const dx = Math.max(cw * 0.56, w * 0.25);

    d1.x = round2(cx - w / 2); d1.y = round2(midY - d); d1.rot = 180;
    d2.x = round2(cx - w / 2); d2.y = midY; d2.rot = 0;

    c1.x = round2(cx - dx - cw / 2); c1.y = round2(midY - d - cd - 0.06); c1.rot = 0;
    c2.x = round2(cx + dx - cw / 2); c2.y = round2(midY - d - cd - 0.06); c2.rot = 0;
    c3.x = round2(cx - dx - cw / 2); c3.y = round2(midY + d + 0.06); c3.rot = 180;
    c4.x = round2(cx + dx - cw / 2); c4.y = round2(midY + d + 0.06); c4.rot = 180;
    c5.x = round2(cx - w / 2 - cw - 0.06); c5.y = round2(midY - cd / 2); c5.rot = 270;
    c6.x = round2(cx + w / 2 + 0.06); c6.y = round2(midY - cd / 2); c6.rot = 90;

    if (frontSideTable) {
      frontSideTable.x = round2(clamp(frontLen - frontSideTable.w - 0.25, 2.3, frontLen - 0.55));
      frontSideTable.y = 2.68;
    }
  }

  preset.deskArrangement = mode;
  refreshAll();
}

function applyCounselingLayout(mode) {
  const { room } = state.config;
  const preset = getActivePreset();
  preset.furniture = preset.furniture || [];
  const part = preset.partition || { type: 'none', x: 5.06 };
  const splitX = part.type !== 'none' ? part.x : 5.06;

  let sofa = preset.furniture.find((f) => f.type === 'sofa' && f.x >= splitX - 0.1);
  let armchairs = preset.furniture.filter((f) => f.type === 'armchair' && f.x >= splitX - 0.1);
  let table = preset.furniture.find((f) => f.type === 'coffee-table' && f.x >= splitX - 0.1);
  const console = preset.furniture.find((f) => f.type === 'credenza' && f.x >= 5.2);
  const lamp = preset.furniture.find((f) => f.type === 'floor-lamp' && f.x >= splitX - 0.1);
  const plant = preset.furniture.find((f) => f.type === 'plant' && f.x >= splitX - 0.1);

  const ensureSofa = () => {
    if (!sofa) {
      sofa = {
        id: `sofa-${Date.now()}`,
        type: 'sofa',
        label: 'Client Sofa (2-Seat)',
        x: 6.05,
        y: 0.08,
        w: 1.75,
        d: 0.85,
        h: 0.82,
        rot: 0,
        color: '#B8A99A',
        buyingTip: 'MAX 85 cm depth × 175 cm wide; textured bouclé/chenille aids acoustics.'
      };
      preset.furniture.push(sofa);
    }
    sofa.w = Math.min(sofa.w, 1.75);
    sofa.d = 0.85;
    return sofa;
  };

  const ensureArmchairs = (count) => {
    while (armchairs.length < count) {
      const idx = armchairs.length + 1;
      const ac = {
        id: `arm-${Date.now()}-${idx}`,
        type: 'armchair',
        label: idx === 1 ? 'Therapist Armchair' : `Counseling Armchair ${idx}`,
        x: 6.0,
        y: 2.24,
        w: 0.76,
        d: 0.78,
        h: 0.85,
        rot: 180,
        color: '#6E7F74',
        buyingTip: '76 × 78 cm supportive lounge armchair (43–45 cm seat height).'
      };
      preset.furniture.push(ac);
      armchairs.push(ac);
    }
    if (armchairs.length > count) {
      const removeIds = new Set(armchairs.slice(count).map((a) => a.id));
      preset.furniture = preset.furniture.filter((f) => !removeIds.has(f.id));
      armchairs = armchairs.slice(0, count);
    }
  };

  const ensureTable = () => {
    if (!table) {
      table = {
        id: `ct-${Date.now()}`,
        type: 'coffee-table',
        label: 'Session Table',
        x: 6.5,
        y: 1.24,
        w: 0.75,
        d: 0.75,
        h: 0.44,
        rot: 0,
        color: '#B68D65',
        buyingTip: 'Round 70–75 cm coffee table with soft edges.'
      };
      preset.furniture.push(table);
    }
    return table;
  };

  ensureTable();

  if (mode === '1-chair') {
    ensureSofa();
    ensureArmchairs(1);
    sofa.x = splitX <= 4.0 ? 5.65 : 6.05;
    sofa.y = 0.08;
    sofa.rot = 0;
    armchairs[0].x = 6.5; armchairs[0].y = 2.22; armchairs[0].w = 0.8; armchairs[0].d = 0.82; armchairs[0].rot = 180;
    table.x = 6.48; table.y = 1.24; table.w = 0.75; table.d = 0.75;
    if (console) { console.x = 5.38; console.y = 2.79; console.w = 0.9; }
    if (lamp) { lamp.x = 7.95; lamp.y = 0.18; }
    if (plant) { plant.x = 7.95; plant.y = 2.66; }
  } else if (mode === '2-chairs') {
    ensureSofa();
    ensureArmchairs(2);
    sofa.x = splitX <= 4.0 ? 5.65 : 6.05;
    sofa.y = 0.08;
    sofa.rot = 0;
    if (splitX <= 4.0) {
      armchairs[0].x = 5.65; armchairs[0].y = 2.24;
      armchairs[1].x = 6.75; armchairs[1].y = 2.24;
    } else {
      armchairs[0].x = 5.98; armchairs[0].y = 2.24;
      armchairs[1].x = 6.96; armchairs[1].y = 2.24;
    }
    armchairs.forEach((a) => { a.w = 0.76; a.d = 0.78; a.rot = 180; });
    table.x = 6.5; table.y = 1.24; table.w = 0.75; table.d = 0.75;
    if (console) { console.x = 5.3; console.y = 2.79; console.w = 0.56; }
    if (lamp) { lamp.x = 7.95; lamp.y = 0.18; }
    if (plant) { plant.x = 7.95; plant.y = 2.66; }
  } else if (mode === 'facing-window') {
    ensureSofa();
    ensureArmchairs(2);
    sofa.x = 5.0; sofa.y = 1.63; sofa.rot = 270;
    armchairs[0].x = 7.72; armchairs[0].y = 0.96; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 90;
    armchairs[1].x = 7.72; armchairs[1].y = 1.99; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 90;
    table.x = 6.72; table.y = 1.55; table.w = 0.7; table.d = 0.7;
    if (console) { console.x = 6.75; console.y = 0.08; console.w = 0.7; }
    if (lamp) { lamp.x = 8.05; lamp.y = 0.2; }
    if (plant) { plant.x = 6.12; plant.y = 0.14; }
  } else if (mode === 'window-sofa') {
    ensureSofa();
    ensureArmchairs(2);
    sofa.x = 7.23; sofa.y = 1.18; sofa.rot = 90;
    armchairs[0].x = 6.12; armchairs[0].y = 0.14; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 0;
    armchairs[1].x = 5.47; armchairs[1].y = 1.86; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 270;
    table.x = 6.55; table.y = 1.25; table.w = 0.7; table.d = 0.7;
    if (console) { console.x = 5.3; console.y = 2.79; console.w = 0.56; }
    if (lamp) { lamp.x = 7.98; lamp.y = 0.14; }
    if (plant) { plant.x = 7.98; plant.y = 2.66; }
  } else if (mode === 'l-corner') {
    ensureSofa();
    ensureArmchairs(2);
    sofa.x = splitX <= 4.0 ? 5.65 : 6.05;
    sofa.y = 0.08;
    sofa.rot = 0;
    armchairs[0].x = 7.74; armchairs[0].y = 1.46; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 90;
    armchairs[1].x = 6.18; armchairs[1].y = 2.24; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 180;
    table.x = 6.55; table.y = 1.22; table.w = 0.75; table.d = 0.75;
    if (console) { console.x = 5.3; console.y = 2.79; console.w = 0.56; }
    if (lamp) { lamp.x = 7.95; lamp.y = 0.16; }
    if (plant) { plant.x = 7.95; plant.y = 2.66; }
  } else if (mode === 'circle-3-chairs') {
    if (sofa) {
      preset.furniture = preset.furniture.filter((f) => f.id !== sofa.id);
    }
    ensureArmchairs(3);
    armchairs[0].x = 6.6; armchairs[0].y = 0.18; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 0;
    armchairs[1].x = 6.6; armchairs[1].y = 2.24; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 180;
    armchairs[2].x = 7.74; armchairs[2].y = 1.22; armchairs[2].w = 0.76; armchairs[2].d = 0.78; armchairs[2].rot = 90;
    table.x = 6.62; table.y = 1.24; table.w = 0.75; table.d = 0.75;
    if (console) { console.x = 5.32; console.y = 2.79; console.w = 0.9; }
    if (lamp) { lamp.x = 7.95; lamp.y = 0.18; }
    if (plant) { plant.x = 7.95; plant.y = 2.66; }
  } else if (mode === 'alcove-sofa') {
    ensureSofa();
    ensureArmchairs(2);
    sofa.x = 6.0; sofa.y = 2.3; sofa.rot = 180;
    armchairs[0].x = 6.08; armchairs[0].y = 0.16; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 0;
    armchairs[1].x = 7.04; armchairs[1].y = 0.16; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 0;
    table.x = 6.56; table.y = 1.24; table.w = 0.75; table.d = 0.75;
    if (console) { console.x = 5.3; console.y = 2.79; console.w = 0.56; }
    if (lamp) { lamp.x = 7.98; lamp.y = 0.18; }
    if (plant) { plant.x = 7.95; plant.y = 2.66; }
  }

  preset.counselingSeating = mode;
  refreshAll();
}

async function saveConfig() {
  if (location.protocol === 'file:') {
    const jsonStr = JSON.stringify(state.config, null, 2) + '\n';
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'room-config.json';
    a.click();
    URL.revokeObjectURL(url);
    setDirty(false);
    return;
  }
  const btn = $('btn-save');
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.config)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Save failed');
    setDirty(false);
  } catch (err) {
    alert('Failed to save room-config.json: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save';
  }
}

const SNAPSHOT_STORAGE_KEY = 'counseling_room_snapshots_v1';
const SNAPSHOT_AUTHOR_KEY = 'counseling_room_author_v1';

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj));
}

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

async function loadSnapshots() {
  let list = null;
  if (location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/snapshots');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) list = data;
      }
    } catch {
      // Fallback below
    }
    if (!list) {
      try {
        const res = await fetch('./snapshots.json');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) list = data;
        }
      } catch {
        // Fallback below
      }
    }
  }

  if (!list) {
    try {
      const cached = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch {
      // Ignore storage errors
    }
  }

  if (!list && Array.isArray(window.__ROOM_SNAPSHOTS__)) {
    list = cloneData(window.__ROOM_SNAPSHOTS__);
  }

  state.snapshots = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(state.snapshots));
  } catch {
    // Ignore storage quota issues
  }
}

async function persistSnapshots() {
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(state.snapshots));
  } catch {
    // Ignore storage issues
  }
  if (location.protocol === 'file:') return true;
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

async function createSnapshot() {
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
      radiatorRemoved: Boolean(preset.radiatorRemoved),
      soundproofing: cloneData(preset.soundproofing || {}),
      deskArrangement: preset.deskArrangement || 'custom',
      counselingSeating: preset.counselingSeating || 'custom',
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

  renderSnapshotsUI();
  if (location.protocol === 'file:' || !serverOk) {
    alert(`Snapshot "${name}" saved locally in browser storage. Use "Export JSON" to share it or move to snapshots.json.`);
  }
}

function applySnapshot(snapId, asCopy = false) {
  const snap = state.snapshots.find((s) => s.id === snapId);
  if (!snap || !snap.data || !state.config) return;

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
      radiatorRemoved: Boolean(d.radiatorRemoved),
      soundproofing: d.soundproofing || {},
      deskArrangement: d.deskArrangement || 'custom',
      counselingSeating: d.counselingSeating || 'custom'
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
    preset.radiatorRemoved = Boolean(d.radiatorRemoved);
    preset.soundproofing = d.soundproofing || {};
    preset.deskArrangement = d.deskArrangement || 'custom';
    preset.counselingSeating = d.counselingSeating || 'custom';
  }

  if (d.finishes) {
    state.config.finishes = { ...(state.config.finishes || {}), ...d.finishes };
  }

  state.activeSnapshotId = snapId;
  state.selected = null;
  refreshAll(true, true);
  renderSnapshotsUI();
}

async function deleteSnapshot(snapId) {
  const snap = state.snapshots.find((s) => s.id === snapId);
  if (!snap) return;
  if (!confirm(`Delete snapshot "${snap.name}" by ${snap.author}?`)) return;

  state.snapshots = state.snapshots.filter((s) => s.id !== snapId);
  if (state.activeSnapshotId === snapId) state.activeSnapshotId = null;
  await persistSnapshots();
  renderSnapshotsUI();
}

function exportSnapshots() {
  const jsonStr = JSON.stringify(state.snapshots, null, 2) + '\n';
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'counseling-room-snapshots.json';
  a.click();
  URL.revokeObjectURL(url);
}

async function importSnapshots(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const incoming = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' && parsed.data ? [parsed] : null);
    if (!incoming) {
      alert('Invalid snapshot file. Expected an array of snapshot objects.');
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
    renderSnapshotsUI();
    alert(`Imported ${added} new snapshot${added === 1 ? '' : 's'}.`);
  } catch (err) {
    alert('Failed to import snapshots JSON: ' + err.message);
  }
}

function renderSnapshotsUI() {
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
          <button type="button" class="btn btn-sm btn-danger" data-snap-action="delete" data-snap-id="${escapeHtml(snap.id)}">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-snap-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.snapId;
      const action = btn.dataset.snapAction;
      if (action === 'load') applySnapshot(id, false);
      else if (action === 'copy') applySnapshot(id, true);
      else if (action === 'delete') deleteSnapshot(id);
    });
  });
}

function bindUIEvents() {
  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // View mode
  document.querySelectorAll('#view-mode-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.view;
      document.querySelectorAll('#view-mode-group button').forEach((b) => b.classList.toggle('active', b === btn));
      const ws = $('workspace');
      ws.className = `workspace view-${state.viewMode}`;
      if (state.viewer3d) state.viewer3d.resize();
    });
  });

  // Preset switch
  $('preset-select').addEventListener('change', (e) => {
    state.config.activePresetId = e.target.value;
    state.selected = null;
    refreshAll(true, true);
  });

  // Desk arrangement presets (2 desks)
  document.querySelectorAll('#desk-arrange-palette [data-desk-arrange]').forEach((btn) => {
    btn.addEventListener('click', () => applyDeskArrangement(btn.dataset.deskArrange));
  });

  // Living / Counseling area layout presets
  document.querySelectorAll('#counseling-seating-palette [data-counseling-seating]').forEach((btn) => {
    btn.addEventListener('click', () => applyCounselingLayout(btn.dataset.counselingSeating));
  });

  // Collapsible left sidebar
  $('btn-toggle-sidebar').addEventListener('click', () => {
    const shell = document.querySelector('.app-shell');
    const collapsed = shell.classList.toggle('sidebar-collapsed');
    $('btn-toggle-sidebar').textContent = collapsed ? '» Show Panel' : '« Hide Panel';
    if (state.viewer3d) state.viewer3d.resize();
  });

  // Portrait / Landscape 2D plan toggle
  $('btn-toggle-orientation').addEventListener('click', () => {
    state.planPortrait = !state.planPortrait;
    $('btn-toggle-orientation').textContent = state.planPortrait ? 'Orientation: Portrait' : 'Orientation: Landscape';
    renderPlanSVG($('plan-svg'), { interactive: true });
  });

  // Folding wall quick toggle
  $('btn-toggle-folding').addEventListener('click', () => {
    const p = getActivePreset();
    if (p.partition && p.partition.type === 'folding') {
      p.partition.open = !p.partition.open;
      refreshAll();
    }
  });

  // Partition controls
  $('partition-type').addEventListener('change', (e) => {
    const p = getActivePreset();
    p.partition = p.partition || { x: 5.06, open: false, frosted: true, panelCount: 5, doorY: 0.25, doorWidth: 0.85 };
    p.partition.type = e.target.value;
    if (!p.partition.x) p.partition.x = 5.06;
    refreshAll();
  });

  $('partition-x').addEventListener('input', (e) => {
    const p = getActivePreset();
    p.partition.x = Number(e.target.value);
    $('partition-x-val').textContent = `${p.partition.x.toFixed(2)} m`;
    refreshAll(false);
  });

  $('partition-x').addEventListener('change', () => refreshAll(true));

  $('btn-snap-column').addEventListener('click', () => {
    const p = getActivePreset();
    p.partition.x = 5.06;
    refreshAll();
  });

  $('partition-frosted').addEventListener('change', (e) => {
    getActivePreset().partition.frosted = e.target.checked;
    refreshAll();
  });

  $('partition-open').addEventListener('change', (e) => {
    getActivePreset().partition.open = e.target.checked;
    refreshAll();
  });

  // Finishes
  document.querySelectorAll('#wall-swatches .swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.config.finishes.wallColor = btn.dataset.color;
      refreshAll();
    });
  });

  $('floor-type').addEventListener('change', (e) => {
    state.config.finishes.floorType = e.target.value;
    refreshAll();
  });

  // Scope & Soundproofing checkboxes
  const ensureSp = () => {
    const p = getActivePreset();
    p.soundproofing = p.soundproofing || { walls: [], ceilingClouds: false, doorAcoustic: false, windowAcoustic: false };
    p.soundproofing.walls = p.soundproofing.walls || [];
    return p;
  };
  $('scope-remove-radiator').addEventListener('change', (e) => {
    getActivePreset().radiatorRemoved = e.target.checked;
    refreshAll();
  });
  const bindSpWall = (id, wallName) => {
    $(id).addEventListener('change', (e) => {
      const p = ensureSp();
      const set = new Set(p.soundproofing.walls);
      if (e.target.checked) set.add(wallName);
      else set.delete(wallName);
      p.soundproofing.walls = [...set];
      refreshAll();
    });
  };
  bindSpWall('scope-sp-top', 'top');
  bindSpWall('scope-sp-bottom', 'bottom');
  bindSpWall('scope-sp-left', 'left');
  $('scope-ceiling-clouds').addEventListener('change', (e) => {
    ensureSp().soundproofing.ceilingClouds = e.target.checked;
    refreshAll();
  });
  $('scope-door-window').addEventListener('change', (e) => {
    const p = ensureSp();
    p.soundproofing.doorAcoustic = e.target.checked;
    p.soundproofing.windowAcoustic = e.target.checked;
    refreshAll();
  });

  // Add furniture buttons
  document.querySelectorAll('[data-add-furniture]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.addFurniture;
      const def = FURNITURE_DEFAULTS[type];
      const preset = getActivePreset();
      const id = `f-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const item = {
        id,
        type,
        label: def.label,
        x: round2(clamp(state.config.room.length * 0.45 - def.w / 2, 1.15, state.config.room.length - def.w - 0.15)),
        y: round2(clamp(state.config.room.width * 0.5 - def.d / 2, 0.15, state.config.room.width - def.d - 0.15)),
        w: def.w,
        d: def.d,
        h: def.h,
        rot: 0,
        color: def.color
      };
      preset.furniture.push(item);
      selectItem('furniture', id);
      switchTab('inspector');
      refreshAll();
    });
  });

  // Layer toggles
  const bindLayer = (id, key) => {
    $(id).addEventListener('change', (e) => {
      state.layers[key] = e.target.checked;
      refreshAll(false, false);
    });
  };
  bindLayer('layer-electrical', 'electrical');
  bindLayer('layer-dimensions', 'dimensions');
  bindLayer('layer-zones', 'zones');
  bindLayer('layer-furniture', 'furniture');
  bindLayer('layer-3d-electrical', 'electrical3d');

  // Electrical placement buttons
  document.querySelectorAll('[data-place-elec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.placeElec;
      setPlacementType(state.placementType === t ? null : t);
    });
  });
  $('btn-cancel-place').addEventListener('click', () => setPlacementType(null));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.placementType) setPlacementType(null);
  });

  // Room dimensions apply
  $('btn-apply-room').addEventListener('click', () => {
    const r = state.config.room;
    r.length = Number($('room-length').value) || r.length;
    r.straightWallSketched = Number($('room-straight-sketch').value) || r.straightWallSketched;
    r.width = Number($('room-width').value) || r.width;
    r.height = Number($('room-height').value) || r.height;
    r.door.width = Number($('room-door-w').value) || r.door.width;
    r.door.height = Number($('room-door-h').value) || r.door.height;
    r.window.sillHeight = Number($('room-win-sill').value) || r.window.sillHeight;
    r.window.width = Number($('room-win-w').value) || r.window.width;
    refreshAll();
  });

  // Camera presets & lens perspective
  document.querySelectorAll('#cam-presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.viewer3d) state.viewer3d.setCameraPreset(btn.dataset.cam);
    });
  });

  document.querySelectorAll('#lens-presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#lens-presets button').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.viewer3d) state.viewer3d.setLensFov(Number(btn.dataset.fov));
    });
  });

  // Toolbar actions
  $('btn-quick-snapshot').addEventListener('click', () => {
    const shell = document.querySelector('.app-shell');
    if (shell && shell.classList.contains('sidebar-collapsed')) {
      shell.classList.remove('sidebar-collapsed');
      $('btn-toggle-sidebar').textContent = '« Hide Panel';
      if (state.viewer3d) state.viewer3d.resize();
    }
    switchTab('snapshots');
    const authorInput = $('snap-author');
    const nameInput = $('snap-name');
    if (authorInput && !authorInput.value.trim()) authorInput.focus();
    else if (nameInput) nameInput.focus();
  });

  $('btn-save-snapshot').addEventListener('click', createSnapshot);
  $('snap-author-filter').addEventListener('change', (e) => {
    state.snapshotAuthorFilter = e.target.value;
    renderSnapshotsUI();
  });
  $('btn-export-snapshots').addEventListener('click', exportSnapshots);
  $('btn-import-snapshots').addEventListener('click', () => {
    $('snap-import-file').click();
  });
  $('snap-import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) importSnapshots(file);
    e.target.value = '';
  });

  $('btn-save').addEventListener('click', saveConfig);
  $('btn-export-svg').addEventListener('click', exportSVG);
  $('btn-print').addEventListener('click', () => {
    buildPrintPack();
    window.print();
  });

  window.addEventListener('beforeprint', buildPrintPack);
}

function mountViewer3D(THREE, OrbitControls) {
  if (state.viewer3d || !state.config || !window.createViewer3D) return;
  try {
    state.viewer3d = window.createViewer3D(THREE, OrbitControls, $('viewer-3d-container'), {
      onSelect: (kind, id) => {
        selectItem(kind, id);
        switchTab('inspector');
      }
    });
    state.viewer3d.sync({
      config: state.config,
      preset: getActivePreset(),
      showElectrical3D: state.layers.electrical3d
    });
  } catch (err) {
    console.warn('3D viewer failed to initialize:', err);
    $('viewer-3d-fallback').classList.remove('hidden');
  }
}

window.__mountViewer3D = mountViewer3D;

async function init() {
  try {
    if (location.protocol === 'file:') {
      $('file-protocol-banner').classList.remove('hidden');
      if (!window.__ROOM_CONFIG__) {
        throw new Error('room-config-fallback.js not loaded');
      }
      state.config = JSON.parse(JSON.stringify(window.__ROOM_CONFIG__));
    } else {
      try {
        const res = await fetch('/api/config');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        state.config = await res.json();
      } catch {
        try {
          const res = await fetch('./room-config.json');
          if (!res.ok) throw new Error('HTTP ' + res.status);
          state.config = await res.json();
        } catch {
          if (!window.__ROOM_CONFIG__) throw new Error('Could not load room-config.json');
          state.config = JSON.parse(JSON.stringify(window.__ROOM_CONFIG__));
        }
      }
    }

    await loadSnapshots();
    try {
      const savedAuthor = localStorage.getItem(SNAPSHOT_AUTHOR_KEY);
      if (savedAuthor && $('snap-author')) $('snap-author').value = savedAuthor;
    } catch {
      // Ignore storage errors
    }

    bindUIEvents();
    setupPlanInteraction();
    refreshAll(true, false);
    renderSnapshotsUI();

    if (window.__THREE_LIBS__) {
      mountViewer3D(window.__THREE_LIBS__.THREE, window.__THREE_LIBS__.OrbitControls);
    }
  } catch (err) {
    console.error('Studio startup error:', err);
    const banner = $('file-protocol-banner');
    if (banner) {
      banner.textContent = 'Startup error: ' + err.message;
      banner.classList.remove('hidden');
    }
  }
}

init();
