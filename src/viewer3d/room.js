import { clamp } from '../utils.js';
import { LOW_POWER } from './perf.js';
import {
  getColumnFaceY,
  getBottomWallSpans,
  getElectricalWorldPos,
  getPendantCenters
} from '../geometry.js';
import { buildBox, makeLabelSprite, disposeGroup, createWindowBackdropMaterial } from './textures.js';

export function rebuildRoom(THREE, ctx) {
  const { roomGroup, config, preset, textures, sharedMats, currentTheme, windowViewReady, windowBounce } = ctx;
  disposeGroup(roomGroup);

  const { room } = config;
  const finishes = (preset && preset.finishes) || config.finishes || {};
  const L = room.length;
  const W = room.width;
  const H = room.height;
  const WT = 0.14;
  const sp = (preset && preset.soundproofing) || {};
  const spWalls = sp.walls || [];

  let floorMat;
  if (finishes.floorType === 'oak') {
    floorMat = new THREE.MeshStandardMaterial({ map: textures.oakTex, roughness: 0.58 });
  } else if (finishes.floorType === 'birch') {
    floorMat = new THREE.MeshStandardMaterial({ map: textures.birchTex, roughness: 0.6 });
  } else {
    floorMat = new THREE.MeshStandardMaterial({ map: textures.terrazzoTex, roughness: 0.42, metalness: 0.05 });
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, W), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(L / 2, 0, W / 2);
  floor.receiveShadow = true;
  roomGroup.add(floor);

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: finishes.wallColor || '#E8E2D5',
    roughness: 0.92,
    side: THREE.FrontSide,
    shadowSide: THREE.DoubleSide
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(L + WT * 2, W + WT * 2), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(L / 2, H, W / 2);
  ceiling.castShadow = true;
  ceiling.receiveShadow = true;
  roomGroup.add(ceiling);

  const wallMat = new THREE.MeshStandardMaterial({ color: finishes.wallColor || '#E8E2D5', roughness: 0.88 });
  const { trimMat } = sharedMats;

  roomGroup.add(buildBox(THREE, L + WT * 2, H, WT, wallMat, L / 2, H / 2, -WT / 2));
  roomGroup.add(buildBox(THREE, L + WT * 2, H, WT, wallMat, L / 2, H / 2, W + WT / 2));

  roomGroup.add(buildBox(THREE, L, 0.08, 0.018, trimMat, L / 2, 0.04, 0.009));
  roomGroup.add(buildBox(THREE, L, 0.08, 0.018, trimMat, L / 2, 0.04, W - 0.009));

  const d = room.door;
  if (d.offsetFromTop > 0) {
    roomGroup.add(buildBox(THREE, WT, H, d.offsetFromTop, wallMat, -WT / 2, H / 2, d.offsetFromTop / 2));
  }
  const remDoor = W - (d.offsetFromTop + d.width);
  if (remDoor > 0) {
    roomGroup.add(buildBox(THREE, WT, H, remDoor, wallMat, -WT / 2, H / 2, d.offsetFromTop + d.width + remDoor / 2));
  }
  const lintelH = H - d.height;
  if (lintelH > 0) {
    roomGroup.add(buildBox(THREE, WT, lintelH, d.width, wallMat, -WT / 2, d.height + lintelH / 2, d.offsetFromTop + d.width / 2));
  }

  const doorWood = new THREE.MeshStandardMaterial({ color: sp.doorAcoustic ? '#a5764a' : '#8f6239', roughness: sp.doorAcoustic ? 0.45 : 0.6 });
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.01, 0, d.offsetFromTop);
  const doorLeaf = buildBox(THREE, 0.05, d.height - 0.02, d.width - 0.02, doorWood, 0.02, (d.height - 0.02) / 2, (d.width - 0.02) / 2);
  doorPivot.add(doorLeaf);
  if (sp.doorAcoustic) {
    const darkSealMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4, metalness: 0.5 });
    doorPivot.add(buildBox(THREE, 0.054, 0.035, d.width - 0.02, darkSealMat, 0.02, 0.018, (d.width - 0.02) / 2));
    doorPivot.add(buildBox(THREE, 0.09, 0.025, 0.13, darkSealMat, 0.025, 1.02, d.width - 0.12));
  }
  doorPivot.rotation.y = Math.PI * 0.36;
  roomGroup.add(doorPivot);

  const win = room.window;
  if (win.offsetFromTop > 0.005) {
    roomGroup.add(buildBox(THREE, WT, H, win.offsetFromTop, wallMat, L + WT / 2, H / 2, win.offsetFromTop / 2));
  }
  const remWin = W - (win.offsetFromTop + win.width);
  if (remWin > 0.005) {
    roomGroup.add(buildBox(THREE, WT, H, remWin, wallMat, L + WT / 2, H / 2, win.offsetFromTop + win.width + remWin / 2));
  }
  roomGroup.add(buildBox(THREE, WT, win.sillHeight, win.width, wallMat, L + WT / 2, win.sillHeight / 2, win.offsetFromTop + win.width / 2));
  const winHeaderH = H - (win.sillHeight + win.height);
  if (winHeaderH > 0.005) {
    roomGroup.add(buildBox(THREE, WT, winHeaderH, win.width, wallMat, L + WT / 2, win.sillHeight + win.height + winHeaderH / 2, win.offsetFromTop + win.width / 2));
  }

  const sillMat = new THREE.MeshStandardMaterial({ color: '#d9d7d2', roughness: 0.35 });
  roomGroup.add(buildBox(THREE, WT + 0.06, 0.03, win.width, sillMat, L + WT / 2 - 0.02, win.sillHeight, win.offsetFromTop + win.width / 2));

  const winFrameMat = new THREE.MeshStandardMaterial({
    color: sp.windowAcoustic ? '#3b3f45' : '#ece9e2',
    roughness: 0.45,
    metalness: sp.windowAcoustic ? 0.35 : 0.05
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: currentTheme === 'dark' ? '#1a2436' : '#dff2ff',
    transparent: true,
    opacity: currentTheme === 'dark' ? 0.24 : 0.22,
    roughness: 0.1
  });
  const glass = buildBox(THREE, 0.02, win.height, win.width, glassMat, L + 0.02, win.sillHeight + win.height / 2, win.offsetFromTop + win.width / 2);
  glass.castShadow = false;
  glass.renderOrder = 1;
  roomGroup.add(glass);

  const virtualDepth = 10.0;
  const refDx = 3.60;
  const refEyeY = 1.60;
  const winCenterZ = win.offsetFromTop + win.width / 2;
  const winCenterY = win.sillHeight + win.height / 2;
  const refT = virtualDepth / refDx;
  const backdropSpan = Math.max((win.width * (1 + refT)) / 0.252, 48.0);
  const refHitY = winCenterY + (winCenterY - refEyeY) * refT;

  const windowBackdropMat = createWindowBackdropMaterial(THREE, {
    dayTex: textures.windowViewDayTex,
    nightTex: textures.windowViewNightTex,
    winCenterZY: new THREE.Vector2(winCenterZ, refHitY),
    refUV: new THREE.Vector2(0.468, 0.522),
    backdropSize: new THREE.Vector2(backdropSpan, backdropSpan),
    virtualDepth,
    isNight: currentTheme === 'dark',
    dayReady: Boolean(windowViewReady && windowViewReady.day),
    nightReady: Boolean(windowViewReady && windowViewReady.night)
  });
  const windowBackdropMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.1, win.width - 0.04), Math.max(0.1, win.height - 0.04)),
    windowBackdropMat
  );
  windowBackdropMesh.position.set(L + 0.036, win.sillHeight + win.height / 2, win.offsetFromTop + win.width / 2);
  windowBackdropMesh.rotation.y = -Math.PI / 2;
  windowBackdropMesh.castShadow = false;
  windowBackdropMesh.receiveShadow = false;
  windowBackdropMesh.renderOrder = 0;
  roomGroup.add(windowBackdropMesh);

  windowBounce.position.set(L - 0.4, win.sillHeight + win.height / 2, win.offsetFromTop + win.width / 2);
  for (const r of [0, 0.19, 0.50, 0.81, 1.0]) {
    const mz = clamp(win.offsetFromTop + r * win.width, win.offsetFromTop + 0.02, win.offsetFromTop + win.width - 0.02);
    roomGroup.add(buildBox(THREE, 0.05, win.height, 0.04, winFrameMat, L + 0.02, win.sillHeight + win.height / 2, mz));
  }
  for (const dy of [0.02, win.height * 0.72, win.height - 0.02]) {
    const my = win.sillHeight + dy;
    roomGroup.add(buildBox(THREE, 0.05, 0.04, win.width, winFrameMat, L + 0.02, my, win.offsetFromTop + win.width / 2));
  }

  const liningMat = new THREE.MeshStandardMaterial({ color: finishes.wallColor || '#E8E2D5', roughness: 0.92 });
  const liningTrimMat = new THREE.MeshStandardMaterial({ color: '#3b6e64', roughness: 0.6 });
  const liningT = 0.075;
  const liningOff = liningT / 2;
  if (spWalls.includes('top')) {
    roomGroup.add(buildBox(THREE, L - 0.04, H - 0.02, liningT, liningMat, L / 2, H / 2, liningOff));
    roomGroup.add(buildBox(THREE, L - 0.04, 0.02, liningT + 0.005, liningTrimMat, L / 2, H - 0.02, liningOff + 0.002));
  }
  if (spWalls.includes('bottom')) {
    const bottomBeam = (room.beams || []).find((b) => b.id === 'beam-bottom');
    const drop = bottomBeam ? bottomBeam.drop : 0.26;
    for (const [sx1, sx2] of getBottomWallSpans(room)) {
      const spanLen = sx2 - sx1 - 0.02;
      if (spanLen > 0.1) {
        roomGroup.add(buildBox(THREE, spanLen, H - drop, liningT, liningMat, sx1 + (sx2 - sx1) / 2, (H - drop) / 2, W - liningOff));
      }
    }
  }
  if (spWalls.includes('left')) {
    if (d.offsetFromTop > 0.05) {
      roomGroup.add(buildBox(THREE, liningT, H - 0.02, d.offsetFromTop - 0.02, liningMat, liningOff, H / 2, d.offsetFromTop / 2));
    }
    if (remDoor > 0.05) {
      roomGroup.add(buildBox(THREE, liningT, H - 0.02, remDoor - 0.02, liningMat, liningOff, H / 2, d.offsetFromTop + d.width + remDoor / 2));
    }
    const overDoorH = H - d.height;
    if (overDoorH > 0.05) {
      roomGroup.add(buildBox(THREE, liningT, overDoorH - 0.01, d.width, liningMat, liningOff, d.height + overDoorH / 2, d.offsetFromTop + d.width / 2));
    }
  }

  if (sp.ceilingClouds) {
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#dcd5c7', roughness: 0.95 });
    const cloudFrameMat = new THREE.MeshStandardMaterial({ color: '#a3784e', roughness: 0.65 });
    const part = preset && preset.partition;
    const startX = part && part.type !== 'none' ? Math.max(part.x + 0.45, 5.45) : 5.45;
    const wireMat = new THREE.MeshStandardMaterial({ color: '#52525b', roughness: 0.4 });
    for (const offsetX of [0.625, 2.075]) {
      const cx = startX + offsetX;
      if (cx + 0.65 < L - 0.15) {
        roomGroup.add(buildBox(THREE, 1.25, 0.045, 0.85, cloudMat, cx, 2.74, 1.38));
        roomGroup.add(buildBox(THREE, 1.27, 0.05, 0.02, cloudFrameMat, cx, 2.74, 0.95));
        roomGroup.add(buildBox(THREE, 1.27, 0.05, 0.02, cloudFrameMat, cx, 2.74, 1.81));
        for (const wxPos of [cx - 0.5, cx + 0.5]) {
          for (const wzPos of [1.05, 1.7]) {
            roomGroup.add(buildBox(THREE, 0.008, H - 2.74, 0.008, wireMat, wxPos, 2.74 + (H - 2.74) / 2, wzPos));
          }
        }
      }
    }
  }

  for (const col of room.columns || []) {
    roomGroup.add(buildBox(THREE, col.w, H, col.d, wallMat, col.x + col.w / 2, H / 2, col.y + col.d / 2));
    roomGroup.add(buildBox(THREE, col.w + 0.015, 0.08, col.d + 0.015, trimMat, col.x + col.w / 2, 0.04, col.y + col.d / 2));
  }

  for (const b of room.beams || []) {
    roomGroup.add(buildBox(THREE, b.w, b.drop, b.d, wallMat, b.x + b.w / 2, H - b.drop / 2, b.y + b.d / 2));
  }

  return {
    windowGlassMatRef: glassMat,
    windowBackdropMatRef: windowBackdropMat,
    wallMatRef: wallMat,
    liningMatRef: liningMat,
    ceilingMatRef: ceilingMat,
    entryDoorPivot: doorPivot
  };
}

export function rebuildPartition(THREE, ctx) {
  const { partGroup, config, preset, textures } = ctx;
  disposeGroup(partGroup);
  const foldingPanels = [];
  const part = preset.partition;
  if (!part || part.type === 'none') {
    return { foldingPanels, foldTarget: 0, partWallMatRef: null, partitionDoorPivot: null };
  }

  const { room } = config;
  const finishes = (preset && preset.finishes) || config.finishes || {};
  const x = clamp(part.x, 1.5, room.length - 1.5);
  const bottomZ = getColumnFaceY(room, x);
  const topTrackH = 0.05;
  const maxGlassH = Math.min(2.50, room.height - 0.08);
  const bulkheadH = Math.max(0, room.height - maxGlassH);
  const railMat = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.4, metalness: 0.45 });
  const woodFrameMat = new THREE.MeshStandardMaterial({ color: '#a57c52', roughness: 0.65 });
  const wallMat = new THREE.MeshStandardMaterial({ color: finishes.wallColor || '#E8E2D5', roughness: 0.85 });
  const glassMat = part.frosted !== false
    ? new THREE.MeshPhysicalMaterial({
      color: '#edf2f1',
      transmission: LOW_POWER ? 0 : 0.86,
      opacity: LOW_POWER ? 0.82 : 1,
      transparent: LOW_POWER,
      roughness: 0.88,
      ior: 1.5,
      thickness: 0.4,
      attenuationColor: new THREE.Color('#dde6e4'),
      attenuationDistance: 1.1,
      reflectivity: 0.3,
      roughnessMap: textures.frostedTex,
      bumpMap: textures.frostedTex,
      bumpScale: 0.002
    })
    : new THREE.MeshPhysicalMaterial({
      color: '#d5ecfa',
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.05
    });

  const frostedDoorGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#edf2f1',
    transmission: LOW_POWER ? 0 : 0.86,
    opacity: LOW_POWER ? 0.82 : 1,
    transparent: LOW_POWER,
    roughness: 0.88,
    ior: 1.5,
    thickness: 0.4,
    attenuationColor: new THREE.Color('#dde6e4'),
    attenuationDistance: 1.1,
    reflectivity: 0.3,
    roughnessMap: textures.frostedTex,
    bumpMap: textures.frostedTex,
    bumpScale: 0.002
  });

  const buildPartitionDoorLeaf = (doorZPos, doorW, doorH, thickness, isFrosted) => {
    const leafW = doorW - 0.02;
    const leafPivot = new THREE.Group();
    leafPivot.position.set(x, 0, doorZPos);
    if (isFrosted) {
      const stileW = 0.055;
      const topRailH = 0.06;
      const botRailH = 0.10;
      const frameX = thickness / 2;
      leafPivot.add(buildBox(THREE, thickness, doorH, stileW, railMat, frameX, doorH / 2, stileW / 2));
      leafPivot.add(buildBox(THREE, thickness, doorH, stileW, railMat, frameX, doorH / 2, leafW - stileW / 2));
      leafPivot.add(buildBox(THREE, thickness, topRailH, leafW - stileW * 2, railMat, frameX, doorH - topRailH / 2, leafW / 2));
      leafPivot.add(buildBox(THREE, thickness, botRailH, leafW - stileW * 2, railMat, frameX, botRailH / 2, leafW / 2));
      const glassH = doorH - topRailH - botRailH;
      const glassW = leafW - stileW * 2;
      const doorPane = buildBox(THREE, 0.016, glassH, glassW, frostedDoorGlassMat, frameX, botRailH + glassH / 2, leafW / 2);
      doorPane.castShadow = false;
      leafPivot.add(doorPane);
      leafPivot.add(buildBox(THREE, thickness + 0.04, 0.24, 0.018, railMat, frameX, 1.05, leafW - stileW / 2));
    } else {
      leafPivot.add(buildBox(THREE, thickness, doorH, leafW, woodFrameMat, thickness / 2, doorH / 2, leafW / 2));
    }
    leafPivot.rotation.y = 0.28;
    return leafPivot;
  };

  let foldTarget = 0;
  let partitionDoorPivot = null;

  if (part.type === 'folding') {
    if (bulkheadH > 0.01) {
      partGroup.add(buildBox(THREE, 0.10, bulkheadH, bottomZ, wallMat, x, maxGlassH + bulkheadH / 2, bottomZ / 2));
    }
    partGroup.add(buildBox(THREE, 0.06, topTrackH, bottomZ, railMat, x, maxGlassH - topTrackH / 2, bottomZ / 2));

    const n = part.panelCount || 5;
    const panelW = bottomZ / n;
    const panelH = maxGlassH - topTrackH - 0.015;
    foldTarget = part.open ? 1 : 0;

    for (let i = 0; i < n; i++) {
      const panel = new THREE.Group();
      const frameThick = 0.045;
      panel.add(buildBox(THREE, 0.03, panelH, frameThick, woodFrameMat, 0, panelH / 2, -panelW / 2 + frameThick / 2));
      panel.add(buildBox(THREE, 0.03, panelH, frameThick, woodFrameMat, 0, panelH / 2, panelW / 2 - frameThick / 2));
      panel.add(buildBox(THREE, 0.03, 0.08, panelW, woodFrameMat, 0, 0.04, 0));
      panel.add(buildBox(THREE, 0.03, 0.08, panelW, woodFrameMat, 0, panelH - 0.04, 0));
      const pane = buildBox(THREE, 0.012, panelH - 0.16, panelW - frameThick * 2, glassMat, 0, panelH / 2, 0);
      pane.castShadow = false;
      panel.add(pane);

      panel.userData = { index: i, count: n, panelW, baseX: x, bottomZ };
      partGroup.add(panel);
      foldingPanels.push(panel);
    }
  } else if (part.type === 'fixed-glass') {
    const doorZ = clamp(part.doorY ?? 0.25, 0.1, bottomZ - 1.0);
    const doorW = part.doorWidth ?? 0.85;
    const bottomTrackH = 0.04;
    const doorH = 2.21;

    if (doorZ > 0.05) {
      partGroup.add(buildBox(THREE, 0.08, room.height, doorZ, wallMat, x, room.height / 2, doorZ / 2));
    }
    if (room.height - doorH > 0.01) {
      partGroup.add(buildBox(THREE, 0.08, room.height - doorH, doorW, wallMat, x, doorH + (room.height - doorH) / 2, doorZ + doorW / 2));
    }
    partitionDoorPivot = buildPartitionDoorLeaf(doorZ, doorW, doorH, 0.04, Boolean(part.doorFrosted));
    partGroup.add(partitionDoorPivot);

    const span2 = bottomZ - (doorZ + doorW);
    const zCenter2 = doorZ + doorW + span2 / 2;
    partGroup.add(buildBox(THREE, 0.06, bottomTrackH, span2, railMat, x, bottomTrackH / 2, zCenter2));
    partGroup.add(buildBox(THREE, 0.06, topTrackH, span2, railMat, x, room.height - topTrackH / 2, zCenter2));
    const gH = Math.max(0.2, room.height - bottomTrackH - topTrackH);
    const gCenterY = bottomTrackH + gH / 2;
    const gPane = buildBox(THREE, 0.018, gH, span2, glassMat, x, gCenterY, zCenter2);
    gPane.castShadow = false;
    partGroup.add(gPane);
    partGroup.add(buildBox(THREE, 0.04, gH, 0.04, railMat, x, gCenterY, doorZ + doorW + 0.02));
    partGroup.add(buildBox(THREE, 0.04, gH, 0.04, railMat, x, gCenterY, zCenter2));
  } else if (part.type === 'glass-brick') {
    const doorZ = clamp(part.doorY ?? 0.25, 0.1, bottomZ - 1.0);
    const doorW = part.doorWidth ?? 0.85;
    const doorH = 2.21;

    if (doorZ > 0.05) {
      partGroup.add(buildBox(THREE, 0.10, room.height, doorZ, wallMat, x, room.height / 2, doorZ / 2));
    }
    if (room.height - doorH > 0.01) {
      partGroup.add(buildBox(THREE, 0.10, room.height - doorH, doorW, wallMat, x, doorH + (room.height - doorH) / 2, doorZ + doorW / 2));
    }
    partitionDoorPivot = buildPartitionDoorLeaf(doorZ, doorW, doorH, 0.045, Boolean(part.doorFrosted));
    partGroup.add(partitionDoorPivot);
    partGroup.add(buildBox(THREE, 0.10, room.height, 0.05, wallMat, x, room.height / 2, doorZ + doorW + 0.025));

    const gridStart = doorZ + doorW + 0.05;
    const gridW = bottomZ - gridStart;
    if (gridW > 0.12) {
      const gridCenterZ = gridStart + gridW / 2;
      const cols = Math.max(2, Math.round(gridW / 0.195));
      const rows = Math.max(6, Math.round(room.height / 0.195));
      const tex = textures.brickTex.clone();
      tex.userData = { shared: false };
      tex.needsUpdate = true;
      tex.repeat.set(cols, rows);

      const isBrickFrosted = part.frosted === true;
      const brickMat = new THREE.MeshPhysicalMaterial({
        color: isBrickFrosted ? '#ebf1ef' : '#dff0f2',
        transmission: LOW_POWER ? 0 : 0.88,
        opacity: LOW_POWER ? 0.82 : 1,
        transparent: LOW_POWER,
        roughness: isBrickFrosted ? 0.78 : 0.22,
        ior: 1.52,
        thickness: 0.55,
        attenuationColor: new THREE.Color('#d7e5e2'),
        attenuationDistance: 1.0,
        bumpMap: tex,
        bumpScale: 0.014
      });
      const core = buildBox(THREE, 0.08, room.height, gridW, brickMat, x, room.height / 2, gridCenterZ);
      core.castShadow = false;
      partGroup.add(core);

      const groutMat = new THREE.MeshStandardMaterial({ color: '#e6e2da', roughness: 0.88 });
      const jointT = 0.008;
      for (let c = 0; c <= cols; c++) {
        const zPos = gridStart + (c / cols) * gridW;
        partGroup.add(buildBox(THREE, 0.086, room.height, jointT, groutMat, x, room.height / 2, zPos));
      }
      for (let r = 0; r <= rows; r++) {
        const yPos = clamp((r / rows) * room.height, jointT / 2, room.height - jointT / 2);
        partGroup.add(buildBox(THREE, 0.086, jointT, gridW, groutMat, x, yPos, gridCenterZ));
      }
    }
  }

  return { foldingPanels, foldTarget, partWallMatRef: wallMat, partitionDoorPivot };
}

function isLedCoveOn(preset) {
  if (!preset) return false;
  if (preset.showLedCove !== undefined) return Boolean(preset.showLedCove);
  return (preset.electrical || []).some((e) => e.type === 'LED');
}

export function rebuildPendants(THREE, ctx) {
  const { pendantGroup, config, preset } = ctx;
  disposeGroup(pendantGroup);

  const { room } = config;
  const L = room.length;
  const W = room.width;
  const H = room.height;
  const xs = getPendantCenters(room, preset.partition);
  const pendantActive = preset.showPendants !== false;
  const ledCoveActive = isLedCoveOn(preset);

  const bottomY = clamp(Number(preset.pendantHeight ?? 2.10), 1.70, Math.min(2.55, H - 0.35));
  const pStyle = preset.pendantStyle || 'linen-dome';

  if (pendantActive) {
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.45, metalness: 0.35 });
    const cordMat = new THREE.MeshStandardMaterial({ color: '#22262a', roughness: 0.75 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.42, metalness: 0.35 });
    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#efe8dc',
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff6df',
      emissive: '#ffd285',
      emissiveIntensity: 1.0,
      roughness: 0.3
    });

    for (const pxPos of xs) {
      const fixture = new THREE.Group();
      fixture.position.set(pxPos, 0, W / 2);

      if (pStyle === 'paper-lantern') {
      const paperMat = new THREE.MeshStandardMaterial({
        color: '#fff7e6',
        emissive: '#ffd084',
        emissiveIntensity: 0.9,
        roughness: 0.85
      });
      const ribMat = new THREE.MeshStandardMaterial({ color: '#d4b894', roughness: 0.7 });
      const ry = 0.25 * 0.88;
      const centerY = bottomY + ry;
      const topY = centerY + ry;

      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 18), canopyMat);
      canopy.position.y = H - 0.015;
      fixture.add(canopy);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.03, 16), collarMat);
      cap.position.y = topY + 0.01;
      fixture.add(cap);

      const cordLen = Math.max(0.02, H - 0.03 - (topY + 0.025));
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, cordLen, 8), cordMat);
      cord.position.y = topY + 0.025 + cordLen / 2;
      fixture.add(cord);

      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 18), paperMat);
      lantern.scale.y = 0.88;
      lantern.position.y = centerY;
      lantern.castShadow = false;
      fixture.add(lantern);

      for (const frac of [-0.65, -0.32, 0, 0.32, 0.65]) {
        const rAtY = 0.252 * Math.sqrt(Math.max(0.1, 1 - frac * frac));
        const rib = new THREE.Mesh(new THREE.TorusGeometry(rAtY, 0.003, 6, 28), ribMat);
        rib.rotation.x = Math.PI / 2;
        rib.position.y = centerY + frac * ry;
        fixture.add(rib);
      }
    } else if (pStyle === 'opal-globe') {
      const opalMat = new THREE.MeshStandardMaterial({
        color: '#fffaf0',
        emissive: '#ffd996',
        emissiveIntensity: 0.95,
        roughness: 0.28
      });
      const r = 0.16;
      const centerY = bottomY + r;
      const socketY = bottomY + r * 2 + 0.025;

      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.028, 18), collarMat);
      canopy.position.y = H - 0.014;
      fixture.add(canopy);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.05, 16), collarMat);
      collar.position.y = socketY;
      fixture.add(collar);

      const stemLen = Math.max(0.02, H - 0.028 - (socketY + 0.025));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, stemLen, 10), collarMat);
      stem.position.y = socketY + 0.025 + stemLen / 2;
      fixture.add(stem);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), opalMat);
      globe.position.y = centerY;
      globe.castShadow = false;
      fixture.add(globe);
    } else if (pStyle === 'linear-bar') {
      const barH = 0.055;
      const barMat = new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.48 });
      const diffuserMat = new THREE.MeshStandardMaterial({
        color: '#fff5de',
        emissive: '#ffd791',
        emissiveIntensity: 1.0,
        roughness: 0.3
      });

      const barTopY = bottomY + barH;
      const cableLen = Math.max(0.02, H - 0.025 - barTopY);
      for (const sx of [-0.42, 0.42]) {
        const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 14), canopyMat);
        mount.position.set(sx, H - 0.0125, 0);
        fixture.add(mount);

        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, cableLen, 8), cordMat);
        cable.position.set(sx, barTopY + cableLen / 2, 0);
        fixture.add(cable);
      }

      const housing = buildBox(THREE, 1.15, barH, 0.065, barMat, 0, bottomY + barH / 2, 0);
      housing.castShadow = false;
      fixture.add(housing);

      const lens = buildBox(THREE, 1.10, 0.012, 0.045, diffuserMat, 0, bottomY + 0.004, 0);
      lens.castShadow = false;
      fixture.add(lens);
    } else if (pStyle === 'flush-drum') {
      const drumMat = new THREE.MeshStandardMaterial({
        color: '#fff7e0',
        emissive: '#ffd58a',
        emissiveIntensity: 0.9,
        roughness: 0.45
      });

      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.024, 18), canopyMat);
      canopy.position.y = H - 0.012;
      fixture.add(canopy);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 10), canopyMat);
      stem.position.y = H - 0.04;
      fixture.add(stem);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.12, 24), drumMat);
      drum.position.y = H - 0.08;
      drum.castShadow = false;
      fixture.add(drum);
    } else {
      const domeRimOffset = 0.013;
      const domeTopY = bottomY + domeRimOffset + 0.24 * 0.85;
      const collarTopY = domeTopY + 0.055;
      const ceilingCanopyBot = H - 0.032;
      const cordLen = Math.max(0.02, ceilingCanopyBot - collarTopY);

      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.032, 20), canopyMat);
      canopy.position.y = H - 0.016;
      fixture.add(canopy);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, cordLen, 10), cordMat);
      cord.position.y = collarTopY + cordLen / 2;
      fixture.add(cord);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, 0.065, 20), collarMat);
      collar.position.y = domeTopY + 0.025;
      fixture.add(collar);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        shadeMat
      );
      dome.scale.y = 0.85;
      dome.position.y = bottomY + domeRimOffset;
      dome.castShadow = false;
      fixture.add(dome);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 16), bulbMat);
      bulb.position.y = bottomY + 0.055;
      bulb.castShadow = false;
      fixture.add(bulb);
    }

    pendantGroup.add(fixture);
    }
  }

  const bottomBeam = (room.beams || []).find((b) => b.id === 'beam-bottom');
  const beamDrop = bottomBeam ? (bottomBeam.drop ?? 0.26) : 0.26;
  const beamY = bottomBeam ? (bottomBeam.y ?? W - 0.16) : (W - 0.16);
  const part = preset.partition;
  const x1 = part && part.type !== 'none'
    ? clamp(Math.max(part.x + 0.24, 5.30), 0.3, L - 0.8)
    : clamp(L * 0.59, 0.3, L - 0.8);
  const x2 = L - 0.12;
  const ledLen = Math.max(0.8, x2 - x1);
  const ledCx = (x1 + x2) / 2;

  if (ledCoveActive) {
    const alumMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.35 });
    const ledDiffuserMat = new THREE.MeshStandardMaterial({
      color: '#fff2d6',
      emissive: '#ffc46b',
      emissiveIntensity: 1.4,
      roughness: 0.2
    });
    const washMat = new THREE.MeshBasicMaterial({
      color: '#ffd28a',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const channel = buildBox(THREE, ledLen, 0.032, 0.038, alumMat, ledCx, H - beamDrop + 0.018, beamY - 0.019);
    channel.castShadow = false;
    pendantGroup.add(channel);

    const diffuser = buildBox(THREE, Math.max(0.4, ledLen - 0.04), 0.016, 0.016, ledDiffuserMat, ledCx, H - beamDrop + 0.036, beamY - 0.026);
    diffuser.castShadow = false;
    pendantGroup.add(diffuser);

    const washPlane = new THREE.Mesh(new THREE.PlaneGeometry(ledLen, 0.34), washMat);
    washPlane.position.set(ledCx, H - beamDrop + 0.15, beamY - 0.03);
    washPlane.castShadow = false;
    pendantGroup.add(washPlane);
  }

  return {
    pendantActive,
    pendantCoords: {
      frontX: xs[0],
      backX: xs[1],
      y: pendantActive ? (pStyle === 'flush-drum' ? H - 0.22 : bottomY + 0.02) : 2.45,
      z: W / 2
    },
    ledCoveActive,
    ledCoveSpan: { x1, x2, y: H - beamDrop + 0.08, z: beamY - 0.22 }
  };
}

export function rebuildElectrical(THREE, ctx) {
  const { elecGroup, config, preset, showElectrical3D } = ctx;
  disposeGroup(elecGroup);
  if (!showElectrical3D) return;

  const { room } = config;
  const part = preset.partition;

  for (const item of preset.electrical || []) {
    const wp = getElectricalWorldPos(item, room, part);
    const px = wp.x;
    const pz = wp.y;
    const nx = wp.nx;
    const nz = wp.ny;
    const isNew = item.status !== 'existing';
    const color = isNew ? '#c83e2b' : '#4b5563';
    const plateMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
    const accentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });

    const g = new THREE.Group();
    g.userData = { kind: 'electrical', id: item.id };

    if (item.wall === 'ceiling') {
      const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 16), plateMat);
      rosette.position.set(px, room.height - 0.008, pz);
      g.add(rosette);
      const centerDot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 12), accentMat);
      centerDot.position.set(px, room.height - 0.008, pz);
      g.add(centerDot);

      const sprite = makeLabelSprite(THREE, item.code, color);
      sprite.position.set(px, room.height - 0.14, pz);
      g.add(sprite);
    } else {
      const y = clamp(item.heightAff ?? 0.3, 0.05, room.height - 0.05);
      const plate = new THREE.Group();
      plate.position.set(px + nx * 0.015, y, pz + nz * 0.015);
      plate.rotation.y = wp.rotY;

      if (item.type === 'AC') {
        plate.add(buildBox(THREE, 0.85, 0.28, 0.22, plateMat, 0, 0, 0.11));
        plate.add(buildBox(THREE, 0.85, 0.03, 0.03, accentMat, 0, -0.1, 0.21));
      } else if (item.type === 'TV') {
        plate.add(buildBox(THREE, 0.22, 0.11, 0.016, plateMat, 0, 0, 0));
        plate.add(buildBox(THREE, 0.16, 0.07, 0.01, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 }), 0, 0, 0.01));
      } else if (item.type === 'LED') {
        const amberMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.35 });
        plate.add(buildBox(THREE, 0.11, 0.06, 0.015, plateMat, 0, 0, 0));
        plate.add(buildBox(THREE, 0.08, 0.02, 0.008, amberMat, 0, 0, 0.009));
      } else if (item.type === 'WL') {
        const sconce = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.09, 0.18, 16),
          new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffcf80', emissiveIntensity: 0.55 })
        );
        sconce.position.set(0, 0, 0.08);
        plate.add(sconce);
      } else if (item.type === 'INT') {
        plate.add(buildBox(THREE, 0.13, 0.18, 0.02, plateMat, 0, 0, 0));
        plate.add(buildBox(THREE, 0.09, 0.09, 0.01, accentMat, 0, 0.02, 0.01));
      } else {
        plate.add(buildBox(THREE, 0.11, 0.085, 0.015, plateMat, 0, 0, 0));
        plate.add(buildBox(THREE, 0.08, 0.055, 0.008, accentMat, 0, 0, 0.008));
      }
      g.add(plate);

      const sprite = makeLabelSprite(THREE, item.code, color);
      sprite.position.set(px + nx * 0.12, y + 0.14, pz + nz * 0.12);
      g.add(sprite);
    }

    g.traverse((obj) => {
      if (obj.isMesh) obj.userData = { kind: 'electrical', id: item.id };
    });
    elecGroup.add(g);
  }
}
