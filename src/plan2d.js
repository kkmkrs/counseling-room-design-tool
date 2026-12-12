import {
  SVG_NS, SCALE, ML, MT, MR, MB,
  SURFACE_LAMP_TYPES, ELEC_CATALOG
} from './constants.js';
import { $, clamp, round2, svgEl, px, wx, wy, downloadTextFile } from './utils.js';
import {
  getColumnFaceY, getBottomWallSpans, getZoneAreas,
  clampFurnitureToRoom, resolveFurnitureCollision, resolveGroupFurnitureMove, getElectricalWorldPos,
  getSurfaceLampOffset, getPendantCenters, getCurtainPanelSpans
} from './geometry.js';
import { state, getActivePreset, getActiveFinishes, captureSnapshotState, pushHistory } from './state.js';
import { clampHumanToRoom, syncHumanTo3D } from './scale-human.js';
import { getContractorStrings } from './i18n.js';

export function drawDimLine(parent, x1, y1, x2, y2, label, offset = 0, vertical = false, warn = false, portrait = false, dark = false) {
  const g = svgEl('g', { class: 'dim-group' }, parent);
  const stroke = warn ? (dark ? '#f59e0b' : '#b45309') : (dark ? '#b4bec8' : '#4b5563');
  if (!vertical) {
    const yy = y1 + offset;
    svgEl('line', { x1, y1, x2: x1, y2: yy + (offset >= 0 ? 5 : -5), stroke, 'stroke-width': 0.8, 'stroke-dasharray': '2,2' }, g);
    svgEl('line', { x1: x2, y1: y2, x2, y2: yy + (offset >= 0 ? 5 : -5), stroke, 'stroke-width': 0.8, 'stroke-dasharray': '2,2' }, g);
    svgEl('line', { x1, y1: yy, x2: x2, y2: yy, stroke, 'stroke-width': 1 }, g);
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
    const rugFill = item.color || '#D6CBB9';
    const rugStroke = selected ? '#1d4ed8' : '#a89f91';
    if (item.variant === 'round') {
      const r = Math.min(pw, pd) / 2;
      svgEl('circle', {
        cx, cy, r,
        fill: rugFill, 'fill-opacity': 0.45,
        stroke: rugStroke, 'stroke-width': sw, 'stroke-dasharray': '5,3'
      }, inner);
    } else if (item.variant === 'oval') {
      svgEl('ellipse', {
        cx, cy, rx: pw / 2, ry: pd / 2,
        fill: rugFill, 'fill-opacity': 0.45,
        stroke: rugStroke, 'stroke-width': sw, 'stroke-dasharray': '5,3'
      }, inner);
    } else {
      svgEl('rect', {
        x: x0, y: y0, width: pw, height: pd, rx: 4,
        fill: rugFill, 'fill-opacity': 0.45,
        stroke: rugStroke, 'stroke-width': sw, 'stroke-dasharray': '5,3'
      }, inner);
    }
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
    const ctFill = item.color || '#B68D65';
    if (item.variant === 'rect') {
      svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 4, fill: ctFill, 'fill-opacity': 0.42, stroke, 'stroke-width': sw }, inner);
    } else if (item.variant === 'oval') {
      svgEl('ellipse', { cx, cy, rx: pw / 2, ry: pd / 2, fill: ctFill, 'fill-opacity': 0.42, stroke, 'stroke-width': sw }, inner);
    } else {
      const r = Math.min(pw, pd) / 2;
      svgEl('circle', { cx, cy, r, fill: ctFill, 'fill-opacity': 0.42, stroke, 'stroke-width': sw }, inner);
    }
  } else if (item.type === 'sofa') {
    const sofaFill = item.color || '#B8A99A';
    if (item.variant === 'rounded') {
      const rOuter = Math.min(pw * 0.24, pd * 0.44, 24);
      svgEl('rect', {
        x: x0, y: y0, width: pw, height: pd, rx: rOuter, ry: rOuter,
        fill: sofaFill, 'fill-opacity': 0.75, stroke, 'stroke-width': sw
      }, inner);
      svgEl('path', {
        d: `M ${x0 + pw * 0.08} ${y0 + pd * 0.62} Q ${x0 + pw * 0.12} ${y0 + pd * 0.18} ${cx} ${y0 + pd * 0.16} Q ${x0 + pw * 0.88} ${y0 + pd * 0.18} ${x0 + pw * 0.92} ${y0 + pd * 0.62}`,
        fill: 'none', stroke: '#7c6f63', 'stroke-width': Math.max(4, pd * 0.14), 'stroke-linecap': 'round', opacity: 0.45
      }, inner);
      const ribs = Math.max(3, Math.min(6, Math.round(pw / 26)));
      for (let i = 1; i < ribs; i++) {
        const sx = x0 + pw * 0.14 + ((pw * 0.72) * i) / ribs;
        svgEl('line', {
          x1: sx, y1: y0 + pd * 0.28, x2: sx, y2: y0 + pd - 3,
          stroke, 'stroke-width': 0.75, opacity: 0.35
        }, inner);
      }
    } else if (item.variant === 'armless') {
      svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 6, fill: sofaFill, 'fill-opacity': 0.65, stroke, 'stroke-width': sw }, inner);
      svgEl('rect', { x: x0, y: y0, width: pw, height: pd * 0.24, rx: 3, fill: '#8e8072', 'fill-opacity': 0.45, stroke, 'stroke-width': 0.9 }, inner);
      if (pw >= 110) {
        svgEl('line', { x1: cx, y1: y0 + pd * 0.26, x2: cx, y2: y0 + pd - 2, stroke, 'stroke-width': 0.85, opacity: 0.45 }, inner);
      }
    } else {
      svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 6, fill: sofaFill, 'fill-opacity': 0.65, stroke, 'stroke-width': sw }, inner);
      svgEl('rect', { x: x0, y: y0, width: pw, height: pd * 0.24, rx: 3, fill: '#8e8072', 'fill-opacity': 0.45, stroke, 'stroke-width': 0.9 }, inner);
      svgEl('rect', { x: x0, y: y0, width: pw * 0.1, height: pd, rx: 3, fill: '#8e8072', 'fill-opacity': 0.35, stroke, 'stroke-width': 0.8 }, inner);
      svgEl('rect', { x: x0 + pw * 0.9, y: y0, width: pw * 0.1, height: pd, rx: 3, fill: '#8e8072', 'fill-opacity': 0.35, stroke, 'stroke-width': 0.8 }, inner);
    }
  } else if (item.type === 'armchair' || item.type === 'guest-chair') {
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 5, fill: item.color || '#6E7F74', 'fill-opacity': 0.6, stroke, 'stroke-width': sw }, inner);
    svgEl('rect', { x: x0 + 2, y: y0 + 2, width: pw - 4, height: pd * 0.24, rx: 2, fill: '#374151', 'fill-opacity': 0.25 }, inner);
  } else if (item.type === 'modular-chair') {
    const fillCol = item.color || '#6E7F74';
    const cStyle = item.variant || 'scandi-oak';
    if (cStyle === 'ergo-mesh') {
      svgEl('circle', { cx, cy, r: Math.min(pw, pd) * 0.43, fill: 'none', stroke: '#4b5563', 'stroke-width': 1.1, 'stroke-dasharray': '3,2' }, inner);
      svgEl('rect', {
        x: x0 + pw * 0.14, y: y0 + pd * 0.2,
        width: pw * 0.72, height: pd * 0.68,
        rx: 5, fill: fillCol, 'fill-opacity': 0.85, stroke, 'stroke-width': sw * 0.9
      }, inner);
      svgEl('rect', { x: x0 + pw * 0.16, y: y0 + pd * 0.1, width: pw * 0.68, height: pd * 0.16, rx: 3, fill: '#272c33' }, inner);
    } else if (cStyle === 'stacking-wood') {
      svgEl('rect', {
        x: x0 + pw * 0.16, y: y0 + pd * 0.18,
        width: pw * 0.68, height: pd * 0.68,
        rx: 5, fill: fillCol, 'fill-opacity': 0.82, stroke, 'stroke-width': sw * 0.85
      }, inner);
      svgEl('path', {
        d: `M ${x0 + pw * 0.14} ${y0 + pd * 0.25} Q ${cx} ${y0 + 2} ${x0 + pw * 0.86} ${y0 + pd * 0.25}`,
        fill: 'none', stroke: '#b5895e', 'stroke-width': Math.max(4, pw * 0.11), 'stroke-linecap': 'round'
      }, inner);
    } else {
      svgEl('rect', {
        x: x0 + pw * 0.13, y: y0 + pd * 0.16,
        width: pw * 0.74, height: pd * 0.74,
        rx: cStyle === 'shell-upholstered' ? 10 : 7, fill: fillCol, 'fill-opacity': 0.84,
        stroke, 'stroke-width': sw * 0.9
      }, inner);
      const wrapD = `M ${x0 + pw * 0.12} ${y0 + pd * 0.74} L ${x0 + pw * 0.09} ${y0 + pd * 0.25} Q ${cx} ${y0 + 1} ${x0 + pw * 0.91} ${y0 + pd * 0.25} L ${x0 + pw * 0.88} ${y0 + pd * 0.74}`;
      svgEl('path', {
        d: wrapD,
        fill: 'none',
        stroke: cStyle === 'shell-upholstered' ? fillCol : '#b5895e',
        'stroke-width': Math.max(4.5, pw * (cStyle === 'shell-upholstered' ? 0.16 : 0.13)),
        'stroke-linecap': 'round'
      }, inner);
      if (cStyle !== 'shell-upholstered') {
        svgEl('path', {
          d: wrapD, fill: 'none', stroke: fillCol,
          'stroke-width': Math.max(2.2, pw * 0.065), 'stroke-linecap': 'round', opacity: 0.92
        }, inner);
        for (const [lx, ly] of [[x0 + pw * 0.17, y0 + pd * 0.88], [x0 + pw * 0.83, y0 + pd * 0.88]]) {
          svgEl('circle', { cx: lx, cy: ly, r: 1.6, fill: '#c2986e' }, inner);
        }
      }
    }
  } else if (item.type === 'office-chair') {
    const r = Math.min(pw, pd) * 0.42;
    svgEl('circle', { cx, cy, r, fill: '#d1d5db', stroke, 'stroke-width': sw }, inner);
    svgEl('rect', { x: x0 + pw * 0.15, y: y0 + pd * 0.12, width: pw * 0.7, height: pd * 0.22, rx: 3, fill: '#4b5563' }, inner);
  } else if (item.type === 'desk') {
    const isPedestal = item.variant === 'rounded-pedestal';
    const rx = isPedestal ? Math.max(4, Math.min(pw * 0.24, pd * 0.36, 20)) : 2;
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx, ry: rx, fill: item.color || '#C49A6C', 'fill-opacity': 0.55, stroke, 'stroke-width': sw }, inner);
    if (isPedestal) {
      const pedR = Math.max(4, Math.min(pw, pd) * 0.21);
      const pedRx = pw > pd * 1.25 ? Math.min(pw * 0.34, pedR * Math.min(1.65, (pw / pd) * 0.78)) : pedR;
      svgEl('ellipse', {
        cx, cy, rx: pedRx, ry: pedR,
        fill: 'none', stroke, 'stroke-width': 0.9, 'stroke-dasharray': '3,2', opacity: 0.55
      }, inner);
    }
    if (item.showLaptop !== false) {
      svgEl('rect', { x: cx - 18, y: y0 + 8, width: 36, height: 10, rx: 1, fill: '#374151', 'fill-opacity': 0.7 }, inner);
    }
  } else if (item.type === 'acoustic-panel') {
    const wallVar = item.variant || 'art';
    const wFill = wallVar === 'whiteboard'
      ? '#f8fafc'
      : wallVar === 'tv'
        ? '#1e293b'
        : wallVar === 'mirror'
          ? '#bae6fd'
          : (item.color || '#D8CFC2');
    const ph = Math.max(pd, 5);
    svgEl('rect', { x: x0 - 4, y: y0 - 8, width: pw + 8, height: ph + 16, fill: 'transparent' }, inner);
    svgEl('rect', { x: x0, y: y0, width: pw, height: ph, fill: wFill, stroke, 'stroke-width': 1 }, inner);
    if (wallVar === 'whiteboard') {
      svgEl('line', { x1: x0 + pw * 0.25, y1: y0 + ph, x2: x0 + pw * 0.75, y2: y0 + ph, stroke: '#64748b', 'stroke-width': 2 }, inner);
    } else if (wallVar === 'tv') {
      svgEl('line', { x1: x0 + 6, y1: y0 + ph * 0.5, x2: x0 + pw - 6, y2: y0 + ph * 0.5, stroke: '#38bdf8', 'stroke-width': 1, opacity: 0.65 }, inner);
    }
  } else if (item.type === 'bookshelf') {
    const isOpen = item.variant === 'open';
    svgEl('rect', {
      x: x0, y: y0, width: pw, height: pd, rx: 2,
      fill: item.color || '#C49A6C', 'fill-opacity': isOpen ? 0.25 : 0.55,
      stroke, 'stroke-width': sw
    }, inner);
    if (isOpen) {
      const post = Math.max(3, Math.min(5, Math.min(pw, pd) * 0.14));
      for (const pxPos of [x0, x0 + pw - post]) {
        for (const pyPos of [y0, y0 + pd - post]) {
          svgEl('rect', { x: pxPos, y: pyPos, width: post, height: post, fill: stroke, opacity: 0.85 }, inner);
        }
      }
      const spineCount = Math.max(3, Math.floor(pw / 12));
      for (let i = 1; i < spineCount; i++) {
        const sx = x0 + 4 + ((pw - 8) * i) / spineCount;
        svgEl('line', { x1: sx, y1: y0 + 3, x2: sx, y2: y0 + pd - 3, stroke, 'stroke-width': 0.7, 'stroke-dasharray': '2,2', opacity: 0.45 }, inner);
      }
    } else {
      svgEl('line', { x1: x0 + 2, y1: y0 + pd - 3, x2: x0 + pw - 2, y2: y0 + pd - 3, stroke, 'stroke-width': 1 }, inner);
      const spineCount = Math.max(4, Math.floor(pw / 8));
      for (let i = 1; i < spineCount; i++) {
        const sx = x0 + 3 + ((pw - 6) * i) / spineCount;
        svgEl('line', { x1: sx, y1: y0 + 2, x2: sx, y2: y0 + pd * 0.52, stroke, 'stroke-width': 0.7, opacity: 0.55 }, inner);
      }
    }
  } else if (item.type === 'curtain') {
    svgEl('rect', { x: x0, y: y0 - 3, width: pw, height: pd + 6, fill: 'transparent' }, inner);
    const rodY = y0 + pd * 0.24;
    const rodCol = selected ? '#1d4ed8' : '#4b5563';
    for (const bx of pw >= 150 ? [x0 + 6, cx, x0 + pw - 6] : [x0 + 6, x0 + pw - 6]) {
      svgEl('line', { x1: bx, y1: y0, x2: bx, y2: rodY, stroke: rodCol, 'stroke-width': 1.4 }, inner);
    }
    svgEl('line', { x1: x0 + 1, y1: rodY, x2: x0 + pw - 1, y2: rodY, stroke: rodCol, 'stroke-width': selected ? 2.4 : 1.8 }, inner);
    svgEl('circle', { cx: x0 + 1, cy: rodY, r: 2.3, fill: rodCol }, inner);
    svgEl('circle', { cx: x0 + pw - 1, cy: rodY, r: 2.3, fill: rodCol }, inner);

    const fabricCol = item.color || '#E8DFD3';
    const fabricOpacity = item.fabric === 'sheer' ? 0.55 : 0.85;
    const waveMidY = y0 + pd * 0.58;
    const waveAmp = Math.max(2.5, pd * 0.30);
    for (const [s0, s1] of getCurtainPanelSpans(item.w, item.variant || 'parted')) {
      const px0 = cx + px(s0);
      const px1 = cx + px(s1);
      const spanPx = px1 - px0;
      if (spanPx < 4) continue;
      const waves = Math.max(3, Math.round(spanPx / 10));
      let dPath = `M ${px0.toFixed(1)} ${waveMidY.toFixed(1)}`;
      for (let i = 0; i < waves; i++) {
        const ax = px0 + (spanPx * (i + 0.5)) / waves;
        const bx = px0 + (spanPx * (i + 1)) / waves;
        const cyWave = waveMidY + (i % 2 === 0 ? waveAmp : -waveAmp);
        dPath += ` Q ${ax.toFixed(1)} ${cyWave.toFixed(1)} ${bx.toFixed(1)} ${waveMidY.toFixed(1)}`;
      }
      svgEl('path', {
        d: dPath,
        fill: 'none',
        stroke: fabricCol,
        'stroke-width': Math.max(3.5, pd * 0.42),
        'stroke-linecap': 'round',
        'stroke-opacity': fabricOpacity
      }, inner);
      svgEl('path', {
        d: dPath,
        fill: 'none',
        stroke,
        'stroke-width': selected ? 1.5 : 0.9,
        'stroke-opacity': 0.75
      }, inner);
    }
  } else {
    svgEl('rect', { x: x0, y: y0, width: pw, height: pd, rx: 2, fill: item.color || '#B68D65', 'fill-opacity': 0.5, stroke, 'stroke-width': sw }, inner);
    if (item.type === 'wardrobe') {
      svgEl('line', { x1: x0 + 4, y1: y0 + pd / 2, x2: x0 + pw - 4, y2: y0 + pd / 2, stroke, 'stroke-width': 0.7, 'stroke-dasharray': '3,2' }, inner);
    }
  }

  if (SURFACE_LAMP_TYPES.includes(item.type) && Array.isArray(item.tableLamps) && item.tableLamps.length > 0) {
    for (const slot of item.tableLamps) {
      const { lx, ly } = getSurfaceLampOffset(item, slot);
      const sx = cx + px(lx);
      const sy = cy + px(ly);
      svgEl('circle', { cx: sx, cy: sy, r: 6.5, fill: '#fef3c7', stroke: '#d97706', 'stroke-width': 1.3 }, inner);
      svgEl('circle', { cx: sx, cy: sy, r: 2.5, fill: '#b45309' }, inner);
    }
  }

  if (item.type !== 'rug' && item.type !== 'acoustic-panel' && item.type !== 'curtain') {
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
    if (item.type === 'rug' && item.variant === 'round') {
      svgEl('circle', {
        cx, cy, r: Math.min(pw, pd) / 2 + 3,
        fill: 'none', stroke: '#1d4ed8', 'stroke-width': 1.4, 'stroke-dasharray': '4,2',
        'pointer-events': 'none'
      }, g);
    } else {
      svgEl('rect', {
        x: x0 - 3, y: y0 - 3, width: pw + 6, height: pd + 6,
        fill: 'none', stroke: '#1d4ed8', 'stroke-width': 1.4, 'stroke-dasharray': '4,2',
        transform: item.rot ? `rotate(${item.rot} ${cx} ${cy})` : undefined,
        'pointer-events': 'none'
      }, g);
    }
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

  svgEl('circle', { cx, cy, r: 20, fill: 'transparent' }, g);

  if (selected) {
    svgEl('circle', { cx, cy, r: 14, fill: 'rgba(29,78,216,0.12)', stroke: '#1d4ed8', 'stroke-width': 1.8 }, g);
  }
  if (item.wall === 'partition' && (!partition || partition.type === 'none')) {
    svgEl('circle', { cx, cy, r: 13, fill: 'rgba(245,158,11,0.14)', stroke: '#f59e0b', 'stroke-width': 1.4, 'stroke-dasharray': '3,2' }, g);
  }

  const isFree = item.wall === 'ceiling';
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
  } else if (item.type === 'TV') {
    svgEl('rect', { x: sx - 9, y: sy - 5.5, width: 18, height: 11, rx: 2, fill: '#f1f5f9', stroke: color, 'stroke-width': 1.7 }, g);
    const t = svgEl('text', {
      x: sx, y: sy + 0.5, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-size': 7, 'font-weight': '700', fill: color,
      transform: portrait ? `rotate(90 ${sx} ${sy})` : undefined
    }, g);
    t.textContent = 'TV';
  } else if (item.type === 'LED') {
    svgEl('rect', { x: sx - 11, y: sy - 3, width: 22, height: 6, rx: 2, fill: '#fef3c7', stroke: '#d97706', 'stroke-width': 1.6 }, g);
    svgEl('line', { x1: sx - 8, y1: sy, x2: sx + 8, y2: sy, stroke: '#f59e0b', 'stroke-width': 1.8 }, g);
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
  } else if (item.type === 'INT') {
    svgEl('rect', { x: sx - 7, y: sy - 7, width: 14, height: 14, rx: 2, fill: '#f0fdf4', stroke: color, 'stroke-width': 1.7 }, g);
    svgEl('circle', { cx: sx, cy: sy, r: 2.6, fill: color }, g);
  } else {
    svgEl('rect', { x: sx - 6, y: sy - 6, width: 12, height: 12, fill: '#fff', stroke: color, 'stroke-width': 1.7 }, g);
  }

  const bx = isFree ? sx : sx + pos.nx * 16;
  const by = isFree ? sy - 16 : sy + pos.ny * 15;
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
        const pyPos = wy(i * seg);
        const pxPos = i === n ? wx(x) : wx(x) + zig;
        d += ` L ${pxPos} ${pyPos}`;
      }
      svgEl('path', { d, fill: 'none', stroke: '#1e40af', 'stroke-width': 3.5 }, g);
      svgEl('path', { d, fill: 'none', stroke: '#bfdbfe', 'stroke-width': 1.5 }, g);
    }
  } else if (partition.type === 'fixed-glass' || partition.type === 'glass-brick') {
    const isBricks = partition.type === 'glass-brick';
    const doorY = clamp(partition.doorY ?? 0.25, 0.1, bottomY - 1.0);
    const doorW = partition.doorWidth ?? 0.85;
    const thickPx = isBricks ? 10 : 8;
    svgEl('rect', { x: wx(x) - thickPx / 2, y: wy(0), width: thickPx, height: px(doorY), fill: '#334155' }, g);
    const spanY = doorY + doorW;
    const spanLen = bottomY - spanY;
    svgEl('rect', {
      x: wx(x) - thickPx / 2,
      y: wy(spanY),
      width: thickPx,
      height: px(spanLen),
      fill: isBricks ? '#dbeafe' : '#cbd5e1',
      stroke: '#475569',
      'stroke-width': 1.2
    }, g);
    if (isBricks && spanLen > 0.2) {
      const steps = Math.max(2, Math.round(spanLen / 0.195));
      for (let i = 1; i < steps; i++) {
        const my = wy(spanY + (i / steps) * spanLen);
        svgEl('line', {
          x1: wx(x) - thickPx / 2, y1: my,
          x2: wx(x) + thickPx / 2, y2: my,
          stroke: '#475569', 'stroke-width': 1
        }, g);
      }
    }
    if (partition.doorFrosted) {
      svgEl('line', { x1: wx(x), y1: wy(doorY), x2: wx(x + doorW), y2: wy(doorY), stroke: '#475569', 'stroke-width': 4.5 }, g);
      svgEl('line', { x1: wx(x), y1: wy(doorY), x2: wx(x + doorW), y2: wy(doorY), stroke: '#38bdf8', 'stroke-width': 2.2 }, g);
    } else {
      svgEl('line', { x1: wx(x), y1: wy(doorY), x2: wx(x + doorW), y2: wy(doorY), stroke: '#78350f', 'stroke-width': 3.5 }, g);
    }
    svgEl('path', {
      d: `M ${wx(x + doorW)} ${wy(doorY)} A ${px(doorW)} ${px(doorW)} 0 0 1 ${wx(x)} ${wy(doorY + doorW)}`,
      fill: 'none', stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '4,3'
    }, g);
  }
}

// Top-down 1.70 m person (shoulders 46 cm, facing -x toward the entry wall). Draggable.
function drawScaleHuman2D(parent, pos, portrait, dark) {
  const ink = dark ? '#c9d6dc' : '#3f5560';
  const fill = dark ? '#53656e' : '#8b9ba6';
  const g = svgEl('g', {
    id: 'scale-human-2d',
    'data-kind': 'human',
    'data-id': 'scale-human',
    transform: `translate(${wx(pos.x)} ${wy(pos.y)})`,
    style: 'cursor: grab'
  }, parent);
  const title = svgEl('title', {}, g);
  title.textContent = '1.70 m person for scale — drag to move';
  svgEl('circle', { cx: 0, cy: 0, r: px(0.3), fill: ink, 'fill-opacity': 0.08, stroke: ink, 'stroke-opacity': 0.45, 'stroke-width': 0.8, 'stroke-dasharray': '3,2' }, g);
  svgEl('ellipse', { cx: px(0.02), cy: 0, rx: px(0.12), ry: px(0.23), fill, stroke: ink, 'stroke-width': 1 }, g);
  svgEl('circle', { cx: 0, cy: 0, r: px(0.095), fill, stroke: ink, 'stroke-width': 1 }, g);
  svgEl('path', { d: `M ${-px(0.095)} ${-px(0.03)} L ${-px(0.135)} 0 L ${-px(0.095)} ${px(0.03)} Z`, fill: ink }, g);
  const ly = px(0.3) + 9;
  const t = svgEl('text', {
    x: 0, y: ly, 'text-anchor': 'middle',
    'font-size': 8.5, 'font-weight': 600, fill: ink, 'pointer-events': 'none',
    transform: portrait ? 'rotate(90)' : undefined
  }, g);
  t.textContent = '1.70 m';
}

export function renderPlanSVG(svgTarget, options = {}) {
  const {
    forceDimensions = false,
    forceElectrical = false,
    interactive = true,
    portrait = state.planPortrait,
    contractorLang = (forceElectrical || state.stage === 'engineer') ? state.contractorLang : 'en'
  } = options;
  const str = getContractorStrings(contractorLang);
  if (!svgTarget || !state.config) return;
  const { room } = state.config;
  const preset = getActivePreset();
  const finishes = getActiveFinishes(preset);
  const L = room.length;
  const W = room.width;
  const showDimensions = Boolean(forceDimensions || (state.stage === 'engineer' && state.layers.dimensions));
  const landW = ML + px(L) + MR;
  const landH = MT + px(W) + MB;
  const viewW = portrait ? landH : landW;
  const viewH = portrait ? landW : landH;
  const pad = 36;
  const vbX = showDimensions ? 0 : (portrait ? MT - pad : ML - pad);
  const vbY = showDimensions ? 0 : (portrait ? MR - pad : MT - pad);
  const vbW = showDimensions ? viewW : ((portrait ? px(W) : px(L)) + pad * 2);
  const vbH = showDimensions ? viewH : ((portrait ? px(L) : px(W)) + pad * 2);

  svgTarget.innerHTML = '';
  svgTarget.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);

  const defs = svgEl('defs', {}, svgTarget);
  const hatch = svgEl('pattern', {
    id: 'col-hatch-' + (interactive ? 'main' : 'print'),
    width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'
  }, defs);
  svgEl('rect', { width: 8, height: 8, fill: '#4b5563' }, hatch);
  svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: '#9ca3af', 'stroke-width': 2 }, hatch);

  const dark = interactive && state.theme === 'dark';

  svgEl('rect', { x: vbX, y: vbY, width: vbW, height: vbH, fill: dark ? '#0b1818' : '#fafdfc' }, svgTarget);

  const world = svgEl('g', {
    id: interactive ? 'plan-world' : 'print-plan-world',
    transform: portrait ? `translate(0, ${landW}) rotate(-90)` : undefined
  }, svgTarget);

  const floorFill =
    finishes.floorType === 'oak' ? '#efe4d2' :
    finishes.floorType === 'birch' ? '#f5efe4' : '#efede8';
  svgEl('rect', {
    x: wx(0), y: wy(0), width: px(L), height: px(W),
    fill: floorFill
  }, world);

  const gridG = svgEl('g', { opacity: 0.25 }, world);
  for (let gx = 1; gx < L; gx += 1) {
    svgEl('line', { x1: wx(gx), y1: wy(0), x2: wx(gx), y2: wy(W), stroke: '#9ca3af', 'stroke-width': 0.7 }, gridG);
  }
  for (let gy = 1; gy < W; gy += 1) {
    svgEl('line', { x1: wx(0), y1: wy(gy), x2: wx(L), y2: wy(gy), stroke: '#9ca3af', 'stroke-width': 0.7 }, gridG);
  }

  const part = preset.partition;
  if (state.layers.zones) {
    const zg = svgEl('g', { 'pointer-events': 'none' }, world);
    const areas = getZoneAreas(room, part);
    if (part && part.type !== 'none' && areas.splitX !== null) {
      const pxSplit = areas.splitX;
      svgEl('rect', { x: wx(0), y: wy(0), width: px(pxSplit), height: px(W), fill: '#dbeafe', 'fill-opacity': 0.18 }, zg);
      svgEl('rect', { x: wx(pxSplit), y: wy(0), width: px(L - pxSplit), height: px(W), fill: '#dcfce7', 'fill-opacity': 0.2 }, zg);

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
        s1b.textContent = `(~${areas.frontArea} m²)`;
      } else {
        t1.textContent = `FRONT: WELCOME & WORKSPACE (~${areas.frontArea} m²)`;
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
        s2b.textContent = `(~${areas.backArea} m²)`;
      } else {
        t2.textContent = `BACK: COUNSELING (~${areas.backArea} m²)`;
      }
    } else {
      const tx1 = wx(L / 2), ty1 = wy(W / 2);
      const t1 = svgEl('text', {
        x: tx1, y: ty1, 'text-anchor': 'middle', fill: '#4b5563', 'fill-opacity': 0.4,
        'font-size': 12, 'font-weight': '700',
        transform: portrait ? `rotate(90 ${tx1} ${ty1})` : undefined
      }, zg);
      t1.textContent = `OPEN ROOM (~${areas.totalArea} m²)`;
    }
  }

  const beamG = svgEl('g', { 'pointer-events': 'none' }, world);
  for (const b of room.beams || []) {
    svgEl('rect', {
      x: wx(b.x), y: wy(b.y), width: px(b.w), height: px(b.d),
      fill: 'none', stroke: '#9ca3af', 'stroke-width': 0.9, 'stroke-dasharray': '6,4'
    }, beamG);
  }

  if (state.layers.furniture) {
    const fg = svgEl('g', { id: 'furniture-layer' }, world);
    const ordered = [...(preset.furniture || [])].sort((a, b) => {
      const rank = (t) => (t === 'rug' ? 0 : t === 'acoustic-panel' ? 1 : t === 'curtain' ? 3 : 2);
      return rank(a.type) - rank(b.type);
    });
    const multiSet = interactive && Array.isArray(state.selectedIds) && state.selectedIds.length
      ? new Set(state.selectedIds)
      : null;
    for (const item of ordered) {
      const isSel = interactive && (
        (state.selected && state.selected.kind === 'furniture' && state.selected.id === item.id) ||
        Boolean(multiSet && multiSet.has(item.id))
      );
      drawFurniture2D(fg, item, isSel, portrait);
    }
  }

  if (interactive && state.scaleHuman && state.scaleHuman.on && state.scaleHuman.x != null) {
    drawScaleHuman2D(world, state.scaleHuman, portrait, dark);
  }

  if (preset.showPendants !== false) {
    const centers = getPendantCenters(room, part);
    const hangH = clamp(Number(preset.pendantHeight ?? 2.10), 1.70, 2.55);
    const pStyle = preset.pendantStyle || 'linen-dome';
    const pRad = pStyle === 'paper-lantern' ? 0.25 : pStyle === 'opal-globe' ? 0.17 : pStyle === 'flush-drum' ? 0.22 : 0.24;
    const pg = svgEl('g', { id: 'pendant-layer', 'pointer-events': 'none' }, world);
    for (const cxPos of centers) {
      const pxC = wx(cxPos);
      const pyC = wy(W / 2);
      if (pStyle === 'linear-bar') {
        const bw = px(1.15);
        const bh = px(0.14);
        svgEl('rect', {
          x: pxC - bw / 2, y: pyC - bh / 2, width: bw, height: bh, rx: 4,
          fill: '#fef3c7', 'fill-opacity': 0.24,
          stroke: '#d97706', 'stroke-width': 1.4, 'stroke-dasharray': '5,3'
        }, pg);
      } else {
        svgEl('circle', {
          cx: pxC, cy: pyC, r: px(pRad),
          fill: '#fef3c7', 'fill-opacity': 0.22,
          stroke: '#d97706', 'stroke-width': 1.4, 'stroke-dasharray': '5,3'
        }, pg);
      }
      svgEl('circle', { cx: pxC, cy: pyC, r: 3, fill: '#b45309' }, pg);
      const txt = svgEl('text', {
        x: pxC, y: pyC + 14,
        'text-anchor': 'middle', fill: '#b45309',
        'font-size': 9.5, 'font-weight': '700',
        transform: portrait ? `rotate(90 ${pxC} ${pyC})` : undefined
      }, pg);
      txt.textContent = pStyle === 'flush-drum' ? 'Flush' : `${hangH.toFixed(2)}m`;
    }
  }

  const ledCoveOn = preset.showLedCove !== undefined
    ? Boolean(preset.showLedCove)
    : (preset.electrical || []).some((e) => e.type === 'LED');
  if (ledCoveOn) {
    const bottomBeam = (room.beams || []).find((b) => b.id === 'beam-bottom');
    const beamY = bottomBeam ? (bottomBeam.y ?? W - 0.16) : (W - 0.16);
    const x1 = part && part.type !== 'none'
      ? clamp(Math.max(part.x + 0.24, 5.30), 0.3, L - 0.8)
      : clamp(L * 0.59, 0.3, L - 0.8);
    const x2 = L - 0.12;
    if (x2 - x1 > 0.4) {
      const lg = svgEl('g', { id: 'led-cove-layer', 'pointer-events': 'none' }, world);
      const ly = wy(beamY - 0.03);
      svgEl('line', {
        x1: wx(x1), y1: ly, x2: wx(x2), y2: ly,
        stroke: '#f59e0b', 'stroke-width': 4, 'stroke-opacity': 0.28, 'stroke-linecap': 'round'
      }, lg);
      svgEl('line', {
        x1: wx(x1), y1: ly, x2: wx(x2), y2: ly,
        stroke: '#d97706', 'stroke-width': 1.8, 'stroke-dasharray': '6,3'
      }, lg);
    }
  }

  const WT = 12;
  const wallFill = dark ? '#495461' : '#1f2937';
  const wallG = svgEl('g', { 'pointer-events': 'none' }, world);
  svgEl('rect', { x: wx(0) - WT, y: wy(0) - WT, width: px(L) + WT * 2, height: WT, fill: wallFill }, wallG);
  svgEl('rect', { x: wx(0) - WT, y: wy(W), width: px(L) + WT * 2, height: WT, fill: wallFill }, wallG);

  const door = room.door;
  svgEl('rect', { x: wx(0) - WT, y: wy(0), width: WT, height: px(door.offsetFromTop), fill: wallFill }, wallG);
  svgEl('rect', {
    x: wx(0) - WT,
    y: wy(door.offsetFromTop + door.width),
    width: WT,
    height: px(Math.max(0, W - (door.offsetFromTop + door.width))),
    fill: wallFill
  }, wallG);

  svgEl('line', {
    x1: wx(0), y1: wy(door.offsetFromTop),
    x2: wx(door.width), y2: wy(door.offsetFromTop),
    stroke: '#78350f', 'stroke-width': 4
  }, wallG);
  svgEl('path', {
    d: `M ${wx(door.width)} ${wy(door.offsetFromTop)} A ${px(door.width)} ${px(door.width)} 0 0 1 ${wx(0)} ${wy(door.offsetFromTop + door.width)}`,
    fill: '#fef3c7', 'fill-opacity': 0.25, stroke: '#78350f', 'stroke-width': 1.1, 'stroke-dasharray': '4,3'
  }, wallG);

  const win = room.window;
  if (win.offsetFromTop > 0.005) {
    svgEl('rect', { x: wx(L), y: wy(0), width: WT, height: px(win.offsetFromTop), fill: wallFill }, wallG);
  }
  if (W - (win.offsetFromTop + win.width) > 0.005) {
    svgEl('rect', {
      x: wx(L), y: wy(win.offsetFromTop + win.width),
      width: WT, height: px(Math.max(0, W - (win.offsetFromTop + win.width))), fill: wallFill
    }, wallG);
  }
  svgEl('rect', { x: wx(L), y: wy(win.offsetFromTop), width: WT, height: px(win.width), fill: '#bae6fd', stroke: '#0369a1', 'stroke-width': 1.2 }, wallG);
  svgEl('line', { x1: wx(L) + WT / 2, y1: wy(win.offsetFromTop), x2: wx(L) + WT / 2, y2: wy(win.offsetFromTop + win.width), stroke: '#0369a1', 'stroke-width': 1.5 }, wallG);

  const showTechnical = Boolean(forceElectrical || state.stage === 'engineer');
  if (showTechnical) {
    const sp = preset.soundproofing || {};
    const spWalls = sp.walls || [];
    const spThick = px(0.075);
    const spG = svgEl('g', { 'pointer-events': 'none' }, world);
    if (spWalls.includes('top')) {
      svgEl('rect', { x: wx(0), y: wy(0), width: px(L), height: spThick, fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '4,2' }, spG);
      const t = svgEl('text', { x: wx(L * 0.52), y: wy(0) + spThick + 9, 'font-size': 8, 'font-weight': '700', fill: '#0f766e', 'text-anchor': 'middle' }, spG);
      t.textContent = str.planLabels.soundproofLining;
    }
    if (spWalls.includes('bottom')) {
      for (const [sx1, sx2] of getBottomWallSpans(room)) {
        svgEl('rect', { x: wx(sx1), y: wy(W) - spThick, width: px(sx2 - sx1), height: spThick, fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '4,2' }, spG);
      }
    }
    if (spWalls.includes('left')) {
      if (door.offsetFromTop > 0.02) {
        svgEl('rect', { x: wx(0), y: wy(0), width: spThick, height: px(door.offsetFromTop), fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1 }, spG);
      }
      const remLeft = W - (door.offsetFromTop + door.width);
      if (remLeft > 0.02) {
        svgEl('rect', { x: wx(0), y: wy(door.offsetFromTop + door.width), width: spThick, height: px(remLeft), fill: '#0f766e', 'fill-opacity': 0.18, stroke: '#0f766e', 'stroke-width': 1 }, spG);
      }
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
        ct1.textContent = str.planLabels.acousticCloud;
      }
      if (cloudX + 2.75 < L - 0.15) {
        svgEl('rect', { x: wx(cloudX + 1.45), y: wy(0.95), width: px(1.25), height: px(0.85), rx: 6, fill: '#0f766e', 'fill-opacity': 0.08, stroke: '#0f766e', 'stroke-width': 1, 'stroke-dasharray': '5,3' }, spG);
        const cx2 = wx(cloudX + 2.075), cy2 = wy(1.375);
        const ct2 = svgEl('text', {
          x: cx2, y: cy2, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': '700', fill: '#0f766e',
          transform: portrait ? `rotate(90 ${cx2} ${cy2})` : undefined
        }, spG);
        ct2.textContent = str.planLabels.acousticCloud;
      }
    }
    if (sp.doorAcoustic) {
      const dx = portrait ? wx(0.45) : wx(0.08);
      const dy = portrait ? wy(door.offsetFromTop + door.width + 0.16) : wy(door.offsetFromTop + door.width + 0.18);
      const dt = svgEl('text', {
        x: dx, y: dy, 'font-size': 7.5, 'font-weight': '700', fill: '#0f766e',
        'text-anchor': portrait ? 'middle' : undefined,
        transform: portrait ? `rotate(90 ${dx} ${dy})` : undefined
      }, spG);
      dt.textContent = str.planLabels.acousticDoor;
    }
    if (sp.windowAcoustic) {
      const wt = svgEl('text', {
        x: wx(L) + 20, y: wy(win.offsetFromTop + win.width / 2),
        'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': '700', fill: dark ? '#60a5fa' : '#0369a1',
        transform: `rotate(${portrait ? 90 : -90} ${wx(L) + 20} ${wy(win.offsetFromTop + win.width / 2)})`
      }, spG);
      wt.textContent = str.planLabels.acousticWindow;
    }
  }

  for (const col of room.columns || []) {
    svgEl('rect', {
      x: wx(col.x), y: wy(col.y), width: px(col.w), height: px(col.d),
      fill: `url(#col-hatch-${interactive ? 'main' : 'print'})`,
      stroke: '#111827', 'stroke-width': 1.5
    }, wallG);
  }

  drawPartition2D(world, room, part);

  if (forceElectrical || (state.stage === 'engineer' && state.layers.electrical)) {
    const eg = svgEl('g', { id: 'electrical-layer' }, world);
    const elecItems = preset.electrical || [];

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

  if (showDimensions) {
    const dg = svgEl('g', { 'pointer-events': 'none' }, world);
    const hasDiscrepancy = Math.abs(L - room.straightWallSketched) > 0.02;
    drawDimLine(
      dg, wx(0), wy(0) - WT, wx(L), wy(0) - WT,
      hasDiscrepancy ? `${L.toFixed(2)} m (Sketch: ${room.straightWallSketched.toFixed(2)} m — VERIFY)` : `${L.toFixed(2)} m`,
      -28, false, hasDiscrepancy, portrait, dark
    );
    if (part && part.type !== 'none') {
      drawDimLine(dg, wx(0), wy(0) - WT, wx(part.x), wy(0) - WT, `${part.x.toFixed(2)} m`, -12, false, false, portrait, dark);
      drawDimLine(dg, wx(part.x), wy(0) - WT, wx(L), wy(0) - WT, `${(L - part.x).toFixed(2)} m`, -12, false, false, portrait, dark);
    }

    // Dynamic bottom stepped wall segments (columns + open spans)
    const bottomPts = [0];
    for (const col of [...(room.columns || [])].sort((a, b) => a.x - b.x)) {
      if (col.x >= 0 && col.x <= L) bottomPts.push(col.x);
      if (col.x + col.w > 0 && col.x + col.w <= L) bottomPts.push(col.x + col.w);
    }
    bottomPts.push(L);
    const uniqueBottom = [...new Set(bottomPts.map(round2))].sort((a, b) => a - b);
    for (let i = 0; i < uniqueBottom.length - 1; i++) {
      const a = uniqueBottom[i];
      const b = uniqueBottom[i + 1];
      const seg = b - a;
      if (seg > 0.02) {
        drawDimLine(
          dg, wx(a), wy(W) + WT, wx(b), wy(W) + WT,
          seg >= 0.8 ? `${seg.toFixed(2)} m` : seg.toFixed(2),
          24, false, false, portrait, dark
        );
      }
    }
    drawDimLine(dg, wx(0), wy(W) + WT, wx(L), wy(W) + WT, `Total: ${L.toFixed(2)} m`, 52, false, false, portrait, dark);

    // Dynamic left door wall segments
    const leftPts = [0, door.offsetFromTop, door.offsetFromTop + door.width];
    const cornerCol = (room.columns || []).find((c) => c.x <= 0.05 && c.y > door.offsetFromTop + door.width);
    if (cornerCol) leftPts.push(cornerCol.y);
    leftPts.push(W);
    const uniqueLeft = [...new Set(leftPts.map((v) => round2(clamp(v, 0, W))))].sort((a, b) => a - b);
    for (let i = 0; i < uniqueLeft.length - 1; i++) {
      const a = uniqueLeft[i];
      const b = uniqueLeft[i + 1];
      const seg = b - a;
      if (seg > 0.02) {
        const isDoorSeg = Math.abs(a - door.offsetFromTop) < 0.02 && Math.abs(seg - door.width) < 0.02;
        const lbl = isDoorSeg ? `${seg.toFixed(2)} Door` : (seg >= 0.8 ? `${seg.toFixed(2)} m` : seg.toFixed(2));
        drawDimLine(dg, wx(0) - WT, wy(a), wx(0) - WT, wy(b), lbl, -24, true, false, portrait, dark);
      }
    }
    drawDimLine(dg, wx(0) - WT, wy(0), wx(0) - WT, wy(W), `${W.toFixed(2)} m`, -54, true, false, portrait, dark);

    drawDimLine(dg, wx(L) + WT, wy(0), wx(L) + WT, wy(W), `${W.toFixed(2)} m (Sketch: ${room.windowWallSketched.toFixed(2)} m)`, 32, true, false, portrait, dark);
  }
}

export function snapToNearestWall(mx, my, room, partition) {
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

export function nextElecCode(type) {
  const preset = getActivePreset();
  const prefix = (ELEC_CATALOG[type] || { prefix: 'X' }).prefix;
  const existing = new Set((preset.electrical || []).map((e) => e.code));
  let i = 1;
  while (existing.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

export function clientToRoomMeters(evt) {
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

export function setupPlanInteraction({ onRefresh, onSelectItem, onSwitchTab, onCancelPlacement }) {
  const svg = $('plan-svg');
  if (!svg) return;
  let lastTap = null;

  svg.addEventListener('pointerdown', (evt) => {
    if (!state.config) return;
    const preset = getActivePreset();
    const { room } = state.config;

    if (state.placementType) {
      pushHistory();
      const { mx, my } = clientToRoomMeters(evt);
      const type = state.placementType;
      const meta = ELEC_CATALOG[type];
      const code = nextElecCode(type);
      const id = `pt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      let newPoint;

      if (type === 'CL') {
        newPoint = {
          id, code, type, status: 'new', wall: 'ceiling',
          x: round2(clamp(mx, 0.25, room.length - 0.25)),
          y: round2(clamp(my, 0.25, room.width - 0.25)),
          heightAff: room.height,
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
      onCancelPlacement();
      onSelectItem('electrical', id);
      onSwitchTab('inspector');
      onRefresh({ inspector: true, dirty: true, groups: { electrical: true } });
      return;
    }

    const target = evt.target.closest('[data-kind]');
    if (!target) {
      lastTap = null;
      state.selected = null;
      state.selectedIds = [];
      renderPlanSVG(svg, { interactive: true });
      onSelectItem(null, null);
      return;
    }

    const kind = target.dataset.kind;
    const id = target.dataset.id;

    if (kind === 'human') {
      const { mx, my } = clientToRoomMeters(evt);
      state.drag = {
        kind: 'human',
        pointerId: evt.pointerId,
        startClientX: evt.clientX,
        startClientY: evt.clientY,
        active: false,
        offsetX: mx - state.scaleHuman.x,
        offsetY: my - state.scaleHuman.y,
        startX: state.scaleHuman.x,
        startY: state.scaleHuman.y,
        moved: false
      };
      target.style.cursor = 'grabbing';
      svg.setPointerCapture(evt.pointerId);
      return;
    }

    if (kind === 'furniture' && evt.shiftKey) {
      lastTap = null;
      const cur = Array.isArray(state.selectedIds) && state.selectedIds.length
        ? [...state.selectedIds]
        : (state.selected && state.selected.kind === 'furniture' ? [state.selected.id] : []);
      const idx = cur.indexOf(id);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(id);
      state.selectedIds = cur;
      const primaryId = cur.length ? cur[cur.length - 1] : null;
      onSelectItem(primaryId ? 'furniture' : null, primaryId, { keepMulti: true });
      return;
    }

    const now = performance.now();
    const isDoubleClick = Boolean(
      lastTap &&
      lastTap.kind === kind &&
      lastTap.id === id &&
      (now - lastTap.time) < 420 &&
      Math.hypot(evt.clientX - lastTap.x, evt.clientY - lastTap.y) < 12
    );
    const inMultiGroup = kind === 'furniture' &&
      Array.isArray(state.selectedIds) &&
      state.selectedIds.length > 1 &&
      state.selectedIds.includes(id);

    if (!inMultiGroup || isDoubleClick) {
      onSelectItem(kind, id);
    }

    if (isDoubleClick) {
      lastTap = null;
      if (onSwitchTab) onSwitchTab('inspector');
      return;
    }
    lastTap = { kind, id, time: now, x: evt.clientX, y: evt.clientY };

    const { mx, my } = clientToRoomMeters(evt);
    if (kind === 'furniture') {
      const item = preset.furniture.find((f) => f.id === id);
      if (!item) return;
      const dragItems = inMultiGroup
        ? preset.furniture.filter((f) => state.selectedIds.includes(f.id))
        : [item];
      state.drag = {
        kind: 'furniture',
        item,
        items: dragItems.map((it) => ({ item: it, startX: it.x, startY: it.y })),
        collapseOnClick: inMultiGroup ? id : null,
        pointerId: evt.pointerId,
        startClientX: evt.clientX,
        startClientY: evt.clientY,
        active: false,
        offsetX: mx - item.x,
        offsetY: my - item.y,
        startX: item.x,
        startY: item.y,
        beforeSnap: captureSnapshotState(),
        moved: false
      };
    } else if (kind === 'electrical') {
      const item = preset.electrical.find((e) => e.id === id);
      if (!item) return;
      state.drag = {
        kind: 'electrical',
        item,
        pointerId: evt.pointerId,
        startClientX: evt.clientX,
        startClientY: evt.clientY,
        active: false,
        startWall: item.wall,
        startPos: item.pos,
        startX: item.x,
        startY: item.y,
        beforeSnap: captureSnapshotState(),
        moved: false
      };
    }
    svg.setPointerCapture(evt.pointerId);
  });

  svg.addEventListener('pointermove', (evt) => {
    if (!state.drag || evt.pointerId !== state.drag.pointerId) return;
    if (!state.drag.active) {
      if (Math.hypot(evt.clientX - state.drag.startClientX, evt.clientY - state.drag.startClientY) < 5) {
        return;
      }
      state.drag.active = true;
    }
    const { room } = state.config;
    const preset = getActivePreset();
    const { mx, my } = clientToRoomMeters(evt);

    if (state.drag.kind === 'human') {
      const h = state.scaleHuman;
      const next = clampHumanToRoom({ x: mx - state.drag.offsetX, y: my - state.drag.offsetY }, room);
      h.x = round2(next.x);
      h.y = round2(next.y);
      state.drag.moved = true;
      const node = document.getElementById('scale-human-2d');
      if (node) node.setAttribute('transform', `translate(${wx(h.x)} ${wy(h.y)})`);
      syncHumanTo3D();
      return;
    }

    if (state.drag.kind === 'furniture') {
      if (state.drag.items && state.drag.items.length > 1) {
        const targetDx = (mx - state.drag.offsetX) - state.drag.startX;
        const targetDy = (my - state.drag.offsetY) - state.drag.startY;
        resolveGroupFurnitureMove(state.drag.items, targetDx, targetDy, room, preset);
        if (state.drag.items.some((e) => e.item.x !== e.startX || e.item.y !== e.startY)) {
          state.drag.moved = true;
        }
        onRefresh({
          inspector: false,
          dirty: true,
          furnitureTransformOnly: state.drag.items.map((e) => e.item)
        });
      } else {
        const item = state.drag.item;
        const prevX = item.x;
        const prevY = item.y;
        item.x = mx - state.drag.offsetX;
        item.y = my - state.drag.offsetY;
        resolveFurnitureCollision(item, prevX, prevY, room, preset);
        if (item.type === 'curtain' && (item.mount === 'partition' || item.mount === 'window')) {
          const cxItem = item.x + item.w / 2;
          const expectedCx = item.mount === 'window'
            ? room.length - item.d / 2
            : (preset.partition ? preset.partition.x + 0.06 + item.d / 2 : cxItem);
          if (Math.abs(cxItem - expectedCx) > 0.25) item.mount = 'free';
        }
        if (item.x !== state.drag.startX || item.y !== state.drag.startY) {
          state.drag.moved = true;
        }
        onRefresh({ inspector: false, dirty: true, furnitureTransformOnly: item });
      }
    } else if (state.drag.kind === 'electrical') {
      const item = state.drag.item;
      if (item.wall === 'ceiling') {
        item.x = round2(clamp(mx, 0.2, room.length - 0.2));
        item.y = round2(clamp(my, 0.2, room.width - 0.2));
        if (item.x !== state.drag.startX || item.y !== state.drag.startY) state.drag.moved = true;
      } else {
        const snap = snapToNearestWall(mx, my, room, preset.partition);
        item.wall = snap.wall;
        item.pos = round2(snap.pos);
        if (item.wall !== state.drag.startWall || item.pos !== state.drag.startPos) state.drag.moved = true;
      }
      onRefresh({ inspector: false, dirty: true, groups: { electrical: true } });
    }
  });

  const finishDrag = (evt, { cancel = false } = {}) => {
    if (!state.drag || evt.pointerId !== state.drag.pointerId) return;
    const dragInfo = state.drag;
    state.drag = null;
    try { svg.releasePointerCapture(evt.pointerId); } catch {}
    if (dragInfo.moved || cancel) {
      lastTap = null;
    }
    if (dragInfo.kind === 'human') {
      const node = document.getElementById('scale-human-2d');
      if (node) node.style.cursor = 'grab';
      if (cancel) {
        state.scaleHuman.x = dragInfo.startX;
        state.scaleHuman.y = dragInfo.startY;
        if (node) node.setAttribute('transform', `translate(${wx(dragInfo.startX)} ${wy(dragInfo.startY)})`);
        syncHumanTo3D();
      }
      return;
    }
    const furnTransformArg = dragInfo.kind === 'furniture'
      ? (dragInfo.items && dragInfo.items.length > 1 ? dragInfo.items.map((e) => e.item) : dragInfo.item)
      : null;
    if (cancel) {
      if (dragInfo.moved) {
        if (dragInfo.kind === 'furniture') {
          if (dragInfo.items) {
            for (const e of dragInfo.items) {
              e.item.x = e.startX;
              e.item.y = e.startY;
            }
          } else {
            dragInfo.item.x = dragInfo.startX;
            dragInfo.item.y = dragInfo.startY;
          }
        } else if (dragInfo.kind === 'electrical') {
          dragInfo.item.wall = dragInfo.startWall;
          dragInfo.item.pos = dragInfo.startPos;
          dragInfo.item.x = dragInfo.startX;
          dragInfo.item.y = dragInfo.startY;
        }
        onRefresh({
          inspector: true,
          dirty: false,
          furnitureTransformOnly: furnTransformArg,
          groups: dragInfo.kind === 'electrical' ? { electrical: true } : undefined
        });
      }
      return;
    }
    if (!dragInfo.moved && dragInfo.collapseOnClick) {
      onSelectItem('furniture', dragInfo.collapseOnClick);
      return;
    }
    if (dragInfo.moved) {
      if (dragInfo.beforeSnap) pushHistory(dragInfo.beforeSnap);
      onRefresh({
        inspector: true,
        dirty: true,
        furnitureTransformOnly: furnTransformArg,
        groups: dragInfo.kind === 'electrical' ? { electrical: true } : undefined
      });
    }
  };

  svg.addEventListener('pointerup', (evt) => finishDrag(evt));
  svg.addEventListener('pointercancel', (evt) => finishDrag(evt, { cancel: true }));
}

export function exportSVG() {
  const planSvg = $('plan-svg');
  if (!planSvg) return;
  const clone = planSvg.cloneNode(true);
  renderPlanSVG(clone, { forceDimensions: true, forceElectrical: true, interactive: false });
  const parts = (clone.getAttribute('viewBox') || '0 0 800 600').split(' ');
  clone.setAttribute('width', parts[2]);
  clone.setAttribute('height', parts[3]);
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = 'text { font-family: "Inter", system-ui, sans-serif; }';
  clone.insertBefore(style, clone.firstChild);

  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  downloadTextFile(`${getActivePreset().id}-contractor-plan.svg`, xml, 'image/svg+xml;charset=utf-8');
}
