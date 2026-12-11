import { state, getActivePreset, getModularChairDefaults } from './state.js';
import { clamp, round2 } from './utils.js';
import { clampFurnitureToRoom, getBottomWallSpans } from './geometry.js';

export function applyDeskArrangement(mode) {
  const { room } = state.config;
  const preset = getActivePreset();
  if (!preset) return;
  preset.furniture = preset.furniture || [];
  const part = preset.partition || { type: 'none', x: 5.06 };
  const frontLen = part.type !== 'none' ? clamp(part.x, 3.0, room.length - 1.5) : 5.06;
  const compact = frontLen < 4.2;

  const desks = preset.furniture.filter((f) => f.type === 'desk');
  let chairs = preset.furniture.filter((f) => f.type === 'modular-chair' && f.x < frontLen + 0.2);
  if (!chairs.length) {
    chairs = preset.furniture.filter((f) => f.type === 'office-chair' && f.x < frontLen + 0.2);
  }
  const w = compact ? 1.18 : 1.4;
  const d = compact ? 0.65 : 0.7;
  const cw = compact ? 0.52 : 0.54;
  const cd = cw;

  while (desks.length < 2) {
    const idx = desks.length + 1;
    const dObj = {
      id: `d-${Date.now()}-${idx}`,
      type: 'desk',
      label: `Workspace Desk ${idx}`,
      x: 1.3,
      y: 0.08,
      w,
      d,
      h: 0.75,
      rot: 0,
      color: '#C49A6C',
      buyingTip: 'Order 2 identical rectangular desks (flat edges, 140 × 70 cm) for modular coaching, L-reception, art studio, or 6-person workshop layouts.'
    };
    preset.furniture.push(dObj);
    desks.push(dObj);
  }

  const neededChairs = mode === 'workshop-6' ? 6 : 4;
  const chairDefs = getModularChairDefaults(preset);
  while (chairs.length < neededChairs) {
    const idx = chairs.length + 1;
    const cObj = {
      id: `mc-${Date.now()}-${idx}`,
      type: 'modular-chair',
      label: `Modular Chair ${idx}`,
      x: 1.7,
      y: 0.85,
      w: cw,
      d: cd,
      h: 0.82,
      rot: 180,
      variant: chairDefs.variant,
      color: chairDefs.color,
      buyingTip: 'Scandinavian sculpted bent-oak & upholstered wrap-back chair (~54×54 cm, low 65 cm arms to tuck under 75 cm desks, felt glides).'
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
  const showLaptop = ['coaching-wall', 'welcome-reception'].includes(mode);
  d1.w = w; d1.d = d; d1.showLaptop = showLaptop;
  d2.w = w; d2.d = d; d2.showLaptop = showLaptop;
  chairs.forEach((c) => { c.w = cw; c.d = cd; });
  const [c1, c2, c3, c4, c5, c6] = chairs;
  const frontSideTable = preset.furniture.find((f) => f.type === 'coffee-table' && f.x < frontLen);
  const frontCredenza = preset.furniture.find((f) => f.type === 'credenza' && f.x < frontLen);
  const frontLamp = preset.furniture.find((f) => f.type === 'floor-lamp' && f.x < frontLen);
  const entryPlant = preset.furniture.find((f) => f.type === 'plant' && f.x < frontLen);
  const midBookcase = preset.furniture.find((f) => f.type === 'bookshelf' && f.x >= 3.0 && f.x < frontLen);
  const doorBookcase = preset.furniture.find((f) => f.type === 'bookshelf' && f.x < 1.0);
  const frontRug = preset.furniture.find((f) => f.type === 'rug' && f.x < frontLen);

  const placePerimeterStandard = (opts) => {
    if (compact) return;
    if (frontCredenza && opts.credenza) {
      frontCredenza.x = opts.credenza.x;
      frontCredenza.y = opts.credenza.y;
      frontCredenza.rot = opts.credenza.rot;
    }
    if (frontLamp && opts.lamp) {
      frontLamp.x = opts.lamp.x;
      frontLamp.y = opts.lamp.y;
    }
    if (entryPlant && opts.plant) {
      entryPlant.x = opts.plant.x;
      entryPlant.y = opts.plant.y;
    }
    if (midBookcase && opts.bookcase) {
      midBookcase.x = opts.bookcase.x;
      midBookcase.y = round2(room.width - 0.38);
      midBookcase.w = opts.bookcase.w;
      midBookcase.d = 0.36;
      midBookcase.rot = 180;
    }
    if (frontRug && opts.rug) {
      frontRug.x = opts.rug.x;
      frontRug.y = opts.rug.y;
      frontRug.w = opts.rug.w;
      frontRug.d = opts.rug.d;
    }
  };

  if (mode === 'coaching-wall') {
    if (compact) {
      const x1 = 1.18;
      const x2 = round2(x1 + w + 0.06);
      const chairY = round2(0.08 + d + 0.08);
      d1.x = x1; d1.y = 0.08; d1.rot = 0;
      c1.x = round2(x1 + w / 2 - cw / 2); c1.y = chairY; c1.rot = 180;
      d2.x = x2; d2.y = 0.08; d2.rot = 0;
      c2.x = round2(x2 + w / 2 - cw / 2); c2.y = chairY; c2.rot = 180;
      c3.x = 2.36; c3.y = round2(room.width - 0.68); c3.rot = 168;
      c4.x = 3.06; c4.y = round2(room.width - 0.68); c4.rot = 192;
      if (frontSideTable) {
        frontSideTable.x = round2(clamp(4.10, 2.3, frontLen - frontSideTable.w - 0.25));
        frontSideTable.y = round2(room.width - 0.54);
      }
    } else {
      d1.x = 1.42; d1.y = 0.04; d1.rot = 0;
      d2.x = 2.84; d2.y = 0.04; d2.rot = 0;
      c1.x = 1.85; c1.y = 0.78; c1.rot = 180;
      c2.x = 3.27; c2.y = 0.78; c2.rot = 180;
      placePerimeterStandard({
        credenza: { x: 0.28, y: round2(room.width - 0.46), rot: 0 },
        lamp: { x: 1.00, y: 0.01 },
        plant: { x: 3.46, y: round2(room.width - 0.40) },
        bookcase: { x: 3.92, w: 0.90 },
        rug: { x: 1.26, y: 0.18, w: 3.04, d: 1.84 }
      });
      if (!doorBookcase) {
        if (frontSideTable) {
          frontSideTable.x = 0.08;
          frontSideTable.y = 1.48;
          frontSideTable.w = 0.45;
          frontSideTable.d = 0.45;
        }
        c3.x = 0.14; c3.y = 2.02; c3.rot = 258;
        c4.x = 1.56; c4.y = round2(room.width - 0.74); c4.rot = 147;
      } else {
        c3.x = 1.52; c3.y = round2(room.width - 0.72); c3.rot = 165;
        c4.x = 2.34; c4.y = round2(room.width - 0.72); c4.rot = 195;
        if (frontSideTable) {
          frontSideTable.x = 2.98;
          frontSideTable.y = round2(room.width - 0.54);
          frontSideTable.w = 0.45;
          frontSideTable.d = 0.45;
        }
      }
    }
  } else if (mode === 'welcome-reception') {
    d1.showLaptop = false;
    d2.showLaptop = true;
    if (compact) {
      d2.x = 1.99; d2.y = 2.23; d2.rot = 270;
      d1.x = 1.95; d1.y = 1.28; d1.rot = 0;
      c1.x = 2.98; c1.y = 2.28; c1.rot = 90;
      c2.x = 1.22; c2.y = 1.98; c2.rot = 205;
      c3.x = 1.18; c3.y = 0.14; c3.rot = 345;
      c4.x = 2.04; c4.y = 0.14; c4.rot = 15;
      if (frontSideTable) {
        frontSideTable.x = 1.22;
        frontSideTable.y = 1.36;
        frontSideTable.w = 0.45;
        frontSideTable.d = 0.45;
      }
    } else {
      d2.x = 2.60; d2.y = 2.13; d2.rot = 270;
      d1.x = 2.95; d1.y = 1.06; d1.rot = 0;
      c1.x = 3.70; c1.y = 2.18; c1.rot = 90;
      c2.x = 1.06; c2.y = 2.48; c2.rot = 205;
      c3.x = 1.84; c3.y = 2.46; c3.rot = 155;
      c4.x = 1.18; c4.y = 0.22; c4.rot = 330;
      if (frontSideTable) {
        frontSideTable.x = 1.24;
        frontSideTable.y = 1.56;
        frontSideTable.w = 0.65;
        frontSideTable.d = 0.65;
      }
      placePerimeterStandard({
        credenza: { x: 1.92, y: 0.03, rot: 0 },
        lamp: { x: 0.28, y: 2.74 },
        plant: { x: 2.52, y: 2.80 },
        bookcase: { x: 4.28, w: 0.56 },
        rug: { x: 0.96, y: 0.90, w: 3.04, d: 2.06 }
      });
    }
  } else if (mode === 'art-craft-island') {
    if (compact) {
      const midY = 1.44;
      const cx = 2.40;
      const dy = 0.34;
      d1.x = round2(cx - w / 2); d1.y = round2(midY - d); d1.rot = 180;
      d2.x = round2(cx - w / 2); d2.y = midY; d2.rot = 0;
      c1.x = round2(cx - w / 2 - 0.06 - cw); c1.y = round2(midY - dy - cd / 2); c1.rot = 270;
      c2.x = round2(cx - w / 2 - 0.06 - cw); c2.y = round2(midY + dy - cd / 2); c2.rot = 270;
      c3.x = round2(cx + w / 2 + 0.06); c3.y = round2(midY - dy - cd / 2); c3.rot = 90;
      c4.x = round2(cx + w / 2 + 0.06); c4.y = round2(midY + dy - cd / 2); c4.rot = 90;
      if (frontSideTable) {
        frontSideTable.w = 0.45;
        frontSideTable.d = 0.45;
        frontSideTable.x = round2(clamp(4.22, 2.35, frontLen - frontSideTable.w - 0.25));
        frontSideTable.y = 2.66;
      }
    } else {
      d1.x = 2.34; d1.y = 0.74; d1.rot = 180;
      d2.x = 2.34; d2.y = 1.44; d2.rot = 0;
      c1.x = 1.74; c1.y = 0.81; c1.rot = 270;
      c2.x = 1.74; c2.y = 1.51; c2.rot = 270;
      c3.x = 3.80; c3.y = 0.81; c3.rot = 90;
      c4.x = 3.80; c4.y = 1.51; c4.rot = 90;
      if (frontSideTable) {
        frontSideTable.w = 0.45;
        frontSideTable.d = 0.45;
        frontSideTable.x = 3.74;
        frontSideTable.y = 2.72;
      }
      placePerimeterStandard({
        credenza: { x: 0.26, y: 2.78, rot: 180 },
        lamp: { x: 1.00, y: 0.01 },
        plant: { x: 1.44, y: 2.80 },
        bookcase: { x: 4.28, w: 0.56 },
        rug: { x: 1.51, y: 0.43, w: 3.04, d: 2.06 }
      });
    }
  } else if (mode === 'workshop-6') {
    const midY = 1.48;
    const xStart = round2(compact ? 1.24 : clamp((frontLen - w * 2) * 0.56, 1.35, frontLen - w * 2 - 0.16));
    d1.x = xStart; d1.y = round2(midY - d / 2); d1.rot = 0;
    d2.x = round2(xStart + w); d2.y = round2(midY - d / 2); d2.rot = 0;

    const topY = round2(midY - d / 2 - 0.06 - cd);
    const botY = round2(midY + d / 2 + 0.06);
    const totalW = w * 2;
    const step = (totalW - cw * 3) / 4;
    const xs = [0, 1, 2].map((i) => round2(xStart + step * (i + 1) + cw * i));

    c1.x = xs[0]; c1.y = topY; c1.rot = 0;
    c2.x = xs[1]; c2.y = topY; c2.rot = 0;
    c3.x = xs[2]; c3.y = topY; c3.rot = 0;
    c4.x = xs[0]; c4.y = botY; c4.rot = 180;
    c5.x = xs[1]; c5.y = botY; c5.rot = 180;
    c6.x = xs[2]; c6.y = botY; c6.rot = 180;

    placePerimeterStandard({
      credenza: { x: 0.28, y: 2.76, rot: 0 },
      lamp: { x: 1.00, y: 0.01 },
      plant: { x: 1.44, y: 2.80 },
      bookcase: { x: 4.28, w: 0.56 }
    });
    if (frontSideTable) {
      frontSideTable.w = 0.45;
      frontSideTable.d = 0.45;
      frontSideTable.x = 2.32;
      frontSideTable.y = compact ? 2.68 : 2.72;
    }
  }

  for (const item of preset.furniture) {
    if (item.x < frontLen + 0.3) clampFurnitureToRoom(item, room);
  }
  preset.deskArrangement = mode;
}

function removeFurnitureWhere(preset, predicate) {
  const list = preset.furniture || [];
  const next = [];
  const removedIds = new Set();
  for (const f of list) {
    if (predicate(f)) removedIds.add(f.id);
    else next.push(f);
  }
  preset.furniture = next;
  if (state.selected && state.selected.kind === 'furniture' && removedIds.has(state.selected.id)) {
    state.selected = null;
  }
  return removedIds.size;
}

/**
 * Remove Tier 1 core workspace furniture (desks and front chairs) while keeping perimeter dressing intact.
 */
export function clearDeskArrangement() {
  const preset = getActivePreset();
  const room = state.config && state.config.room;
  if (!preset || !room) return 0;
  const part = preset.partition || { type: 'none', x: 5.06 };
  const frontLen = part.type !== 'none' ? clamp(part.x, 3.0, room.length - 1.5) : 5.06;
  const removed = removeFurnitureWhere(
    preset,
    (f) => f.type === 'desk' || ((f.type === 'modular-chair' || f.type === 'office-chair') && f.x < frontLen + 0.2)
  );
  preset.deskArrangement = null;
  return removed;
}

export function applyCounselingLayout(mode) {
  const { room } = state.config;
  const preset = getActivePreset();
  if (!preset) return;
  preset.furniture = preset.furniture || [];
  const L = room.length;
  const W = room.width;
  const part = preset.partition || { type: 'none', x: 5.06 };
  const splitX = part.type !== 'none' ? clamp(part.x, 1.5, L - 1.5) : round2(L * 0.59);

  // Remove any lateral group modular chairs when switching modes unless group-circle-5 needs them
  if (mode !== 'group-circle-5') {
    preset.furniture = preset.furniture.filter((f) => !(f.type === 'modular-chair' && f.x >= splitX - 0.1));
  }

  const isEndTable = (f) =>
    f.type === 'coffee-table' && (f.id === 'counsel-endtable' || f.id.endsWith('-endtable') || f.label === 'Sofa Side Table');

  let sofa = preset.furniture.find((f) => f.type === 'sofa' && f.x >= splitX - 0.1);
  let armchairs = preset.furniture.filter((f) => f.type === 'armchair' && f.x >= splitX - 0.1);
  let table = preset.furniture.find((f) => f.type === 'coffee-table' && f.x >= splitX - 0.1 && !isEndTable(f));
  let endTable = preset.furniture.find((f) => isEndTable(f) && f.x >= splitX - 0.1);
  if (mode !== 'one-to-one-angled' && mode !== 'window-lounge' && endTable) {
    preset.furniture = preset.furniture.filter((f) => f.id !== endTable.id);
    endTable = null;
  }
  let backModularChairs = preset.furniture.filter((f) => f.type === 'modular-chair' && f.x >= splitX - 0.1);

  // Find storage past the partition (avoid mid-column)
  const spans = getBottomWallSpans(room);
  const backSpan = spans.find((sp) => sp[1] > splitX + 0.6) || [splitX + 0.24, L];
  const backStorageStart = round2(Math.max(splitX + 0.24, backSpan[0] + 0.04));

  const storage = preset.furniture.find((f) => (f.type === 'bookshelf' || f.type === 'credenza') && f.x >= splitX - 0.1);
  const lamp = preset.furniture.find((f) => f.type === 'floor-lamp' && f.x >= splitX - 0.1);
  const plant = preset.furniture.find((f) => f.type === 'plant' && f.x >= splitX - 0.1);

  const placeStorage = (sx, sw) => {
    if (!storage) return;
    storage.x = round2(sx);
    storage.w = round2(Math.min(sw, Math.max(0.45, backSpan[1] - sx - 0.06)));
    storage.d = 0.36;
    storage.y = round2(W - 0.40);
    if (storage.type === 'bookshelf') storage.rot = 180;
  };

  const ensureSofa = (width = 1.75) => {
    if (!sofa) {
      sofa = {
        id: `sofa-${Date.now()}`,
        type: 'sofa',
        label: 'Client Sofa (2-Seat)',
        x: round2(splitX + 0.9),
        y: 0.08,
        w: width,
        d: 0.85,
        h: 0.82,
        rot: 0,
        color: '#B8A99A',
        buyingTip: 'MAX 85 cm depth × 150–175 cm wide; textured bouclé/chenille aids acoustics.'
      };
      preset.furniture.push(sofa);
    }
    sofa.w = width;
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
        x: round2(L - 1.5),
        y: round2(W - 0.98),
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

  const ensureBackModular = (count) => {
    const chairDefs = getModularChairDefaults(preset);
    while (backModularChairs.length < count) {
      const idx = backModularChairs.length + 1;
      const mc = {
        id: `mc-grp-${Date.now()}-${idx}`,
        type: 'modular-chair',
        label: `Group Circle Chair ${idx}`,
        x: round2(splitX + 0.26),
        y: round2(W * 0.41),
        w: 0.54,
        d: 0.54,
        h: 0.82,
        rot: 270,
        variant: chairDefs.variant,
        color: chairDefs.color,
        buyingTip: 'Scandinavian sculpted bent-oak & upholstered wrap-back chair (~54×54 cm, low 65 cm arms) pulled into a 6-person support circle.'
      };
      preset.furniture.push(mc);
      backModularChairs.push(mc);
    }
    if (backModularChairs.length > count) {
      const removeIds = new Set(backModularChairs.slice(count).map((c) => c.id));
      preset.furniture = preset.furniture.filter((f) => !removeIds.has(f.id));
      backModularChairs = backModularChairs.slice(0, count);
    }
  };

  const ensureTable = () => {
    if (!table) {
      table = {
        id: `ct-${Date.now()}`,
        type: 'coffee-table',
        label: 'Session Table',
        x: round2(L - 2.09),
        y: round2(W * 0.38),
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

  const backCenter = round2(Math.max(splitX + 1.55, L - 1.78));
  const midY = round2(W * 0.5);

  if (mode === 'one-to-one-angled') {
    ensureSofa(1.75);
    ensureArmchairs(1);
    sofa.x = round2(backCenter - 0.66); sofa.y = 0.07; sofa.rot = 0;
    armchairs[0].x = round2(L - 1.45); armchairs[0].y = round2(W - 1.06); armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 162;
    table.x = round2(L - 1.05); table.y = round2(midY - 0.55); table.w = 0.75; table.d = 0.75;
    if (!endTable) {
      endTable = {
        id: 'counsel-endtable',
        type: 'coffee-table',
        label: 'Sofa Side Table',
        x: round2(sofa.x - 0.60),
        y: 0.14,
        w: 0.50,
        d: 0.50,
        h: 0.48,
        rot: 0,
        color: '#B68D65',
        buyingTip: 'Compact 50 cm bedside end table beside client sofa.'
      };
      preset.furniture.push(endTable);
    } else {
      endTable.x = round2(sofa.x - 0.60); endTable.y = 0.14; endTable.w = 0.50; endTable.d = 0.50; endTable.rot = 0;
    }
    placeStorage(backStorageStart, 1.20);
    if (lamp) { lamp.x = round2(L - 0.51); lamp.y = 0.11; }
    if (plant) { plant.x = round2(L - 0.49); plant.y = round2(W - 0.56); }
  } else if (mode === 'window-lounge') {
    ensureSofa(1.50);
    ensureArmchairs(2);
    sofa.x = round2(splitX - 0.08); sofa.y = round2(midY - 0.17); sofa.rot = 263;
    armchairs[0].x = round2(L - 1.11); armchairs[0].y = round2(W - 1.20); armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 155;
    armchairs[1].x = round2(L - 1.16); armchairs[1].y = 0.32; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 25;
    table.x = round2(clamp((splitX + L) / 2 - 0.28, splitX + 0.90, L - 2.05)); table.y = round2(midY - 0.33); table.w = 0.75; table.d = 0.75;
    if (!endTable) {
      endTable = {
        id: 'counsel-endtable',
        type: 'coffee-table',
        label: 'Coffee / Side Table',
        x: round2(L - 1.91),
        y: 0.16,
        w: 0.50,
        d: 0.50,
        h: 0.48,
        rot: 0,
        color: '#B68D65',
        tableLamps: ['center'],
        buyingTip: 'Compact 50 cm accent side table beside window armchair.'
      };
      preset.furniture.push(endTable);
    } else {
      endTable.x = round2(L - 1.91); endTable.y = 0.16; endTable.w = 0.50; endTable.d = 0.50; endTable.rot = 0;
      if (!Array.isArray(endTable.tableLamps) || !endTable.tableLamps.length) {
        endTable.tableLamps = ['center'];
      }
    }
    placeStorage(backStorageStart, 1.32);
    if (lamp) { lamp.x = round2(L - 1.67); lamp.y = round2(W - 0.48); }
    if (plant) { plant.x = round2(L - 0.47); plant.y = round2(midY - 0.31); }
  } else if (mode === 'couples-family') {
    ensureSofa(1.75);
    ensureArmchairs(2);
    sofa.x = round2(backCenter - 0.81); sofa.y = 0.08; sofa.rot = 0;
    armchairs[0].x = round2(backCenter - 0.81); armchairs[0].y = round2(W - 1.00); armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 200;
    armchairs[1].x = round2(backCenter + 0.21); armchairs[1].y = round2(W - 1.00); armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 160;
    table.x = round2(backCenter - 0.33); table.y = round2(midY - 0.37); table.w = 0.75; table.d = 0.75;
    placeStorage(backStorageStart, 0.54);
    if (lamp) { lamp.x = round2(L - 0.63); lamp.y = 0.16; }
    if (plant) { plant.x = round2(L - 0.65); plant.y = round2(W - 0.56); }
  } else if (mode === 'equal-triad') {
    if (sofa) {
      preset.furniture = preset.furniture.filter((f) => f.id !== sofa.id);
    }
    ensureArmchairs(3);
    armchairs[0].x = round2(backCenter - 0.97); armchairs[0].y = 0.16; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 335;
    armchairs[1].x = round2(backCenter + 0.23); armchairs[1].y = 0.16; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 25;
    armchairs[2].x = round2(backCenter - 0.37); armchairs[2].y = round2(W - 0.98); armchairs[2].w = 0.76; armchairs[2].d = 0.78; armchairs[2].rot = 180;
    table.x = round2(backCenter - 0.37); table.y = round2(midY - 0.37); table.w = 0.75; table.d = 0.75;
    placeStorage(backStorageStart, 0.90);
    if (lamp) { lamp.x = round2(L - 0.63); lamp.y = 0.16; }
    if (plant) { plant.x = round2(L - 0.65); plant.y = round2(W - 0.56); }
  } else if (mode === 'group-circle-5') {
    ensureSofa(1.75);
    ensureArmchairs(2);
    ensureBackModular(2);
    sofa.x = round2(backCenter - 0.78); sofa.y = 0.08; sofa.rot = 0;
    armchairs[0].x = round2(backCenter - 0.81); armchairs[0].y = round2(W - 1.00); armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 202;
    armchairs[1].x = round2(backCenter + 0.23); armchairs[1].y = round2(W - 1.00); armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 158;
    backModularChairs[0].x = round2(Math.max(splitX + 0.26, backCenter - 1.51)); backModularChairs[0].y = round2(midY - 0.29); backModularChairs[0].w = 0.54; backModularChairs[0].d = 0.54; backModularChairs[0].rot = 270;
    backModularChairs[1].x = round2(L - 0.73); backModularChairs[1].y = round2(midY - 0.29); backModularChairs[1].w = 0.54; backModularChairs[1].d = 0.54; backModularChairs[1].rot = 90;
    table.x = round2(backCenter - 0.27); table.y = round2(midY - 0.35); table.w = 0.70; table.d = 0.70;
    placeStorage(backStorageStart, 0.54);
    if (lamp) { lamp.x = round2(L - 0.63); lamp.y = 0.16; }
    if (plant) { plant.x = round2(L - 0.63); plant.y = round2(W - 0.56); }
  } else if (mode === 'alcove-refuge') {
    ensureSofa(1.75);
    ensureArmchairs(2);
    sofa.x = round2(backCenter - 0.81); sofa.y = round2(W - 0.94); sofa.rot = 180;
    armchairs[0].x = round2(backCenter - 0.88); armchairs[0].y = 0.16; armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 335;
    armchairs[1].x = round2(backCenter + 0.21); armchairs[1].y = 0.16; armchairs[1].w = 0.76; armchairs[1].d = 0.78; armchairs[1].rot = 25;
    table.x = round2(backCenter - 0.33); table.y = round2(midY - 0.37); table.w = 0.75; table.d = 0.75;
    placeStorage(backStorageStart, 0.54);
    if (lamp) { lamp.x = round2(L - 0.63); lamp.y = 0.16; }
    if (plant) { plant.x = round2(L - 0.65); plant.y = round2(W - 0.56); }
  } else if (mode === 'creative-play-lounge') {
    ensureSofa(1.75);
    ensureArmchairs(1);
    sofa.x = round2(backCenter - 0.78); sofa.y = 0.08; sofa.rot = 0;
    armchairs[0].x = round2(backCenter + 0.13); armchairs[0].y = round2(W - 1.00); armchairs[0].w = 0.76; armchairs[0].d = 0.78; armchairs[0].rot = 145;
    table.x = round2(splitX + 0.28); table.y = round2(midY - 0.31); table.w = 0.70; table.d = 0.70;
    placeStorage(backStorageStart, 0.90);
    if (lamp) { lamp.x = round2(L - 0.63); lamp.y = 0.16; }
    if (plant) { plant.x = round2(L - 0.65); plant.y = round2(W - 0.56); }
  }

  for (const item of preset.furniture) {
    if (item.x >= splitX - 0.2) clampFurnitureToRoom(item, room);
  }
  preset.counselingSeating = mode;
}

const COUNSELING_CORE_TYPES = new Set(['sofa', 'armchair', 'coffee-table', 'modular-chair']);

/**
 * Remove Tier 1 core counseling furniture (sofa, armchairs, coffee/end tables, back group chairs).
 */
export function clearCounselingLayout() {
  const preset = getActivePreset();
  const room = state.config && state.config.room;
  if (!preset || !room) return 0;
  const L = room.length;
  const part = preset.partition || { type: 'none', x: 5.06 };
  const splitX = part.type !== 'none' ? clamp(part.x, 1.5, L - 1.5) : round2(L * 0.59);
  const removed = removeFurnitureWhere(
    preset,
    (f) => f.x >= splitX - 0.1 && COUNSELING_CORE_TYPES.has(f.type)
  );
  preset.counselingSeating = null;
  return removed;
}
