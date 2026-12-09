window.createViewer3D = function createViewer3D(THREE, OrbitControls, container, { onSelect } = {}) {
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getColumnFaceZ(room, x) {
  let z = room.width;
  for (const col of room.columns || []) {
    if (x >= col.x && x <= col.x + col.w) {
      z = Math.min(z, col.y);
    }
  }
  return z;
}

function resolveElecPos(item, room, partition) {
  const L = room.length;
  const W = room.width;
  if (item.wall === 'top') return { x: clamp(item.pos ?? 1, 0.05, L - 0.05), z: 0, nx: 0, nz: 1, rotY: 0 };
  if (item.wall === 'bottom') {
    const x = clamp(item.pos ?? 1, 0.05, L - 0.05);
    return { x, z: getColumnFaceZ(room, x), nx: 0, nz: -1, rotY: Math.PI };
  }
  if (item.wall === 'left') return { x: 0, z: clamp(item.pos ?? 0.2, 0.05, W - 0.05), nx: 1, nz: 0, rotY: Math.PI / 2 };
  if (item.wall === 'right') return { x: L, z: clamp(item.pos ?? 0.2, 0.05, W - 0.05), nx: -1, nz: 0, rotY: -Math.PI / 2 };
  if (item.wall === 'partition') {
    const px = partition && partition.type !== 'none' ? partition.x : L * 0.5;
    return { x: px, z: clamp(item.pos ?? 1.2, 0.05, W - 0.05), nx: 1, nz: 0, rotY: Math.PI / 2 };
  }
  return {
    x: clamp(item.x ?? L * 0.5, 0.15, L - 0.15),
    z: clamp(item.y ?? W * 0.5, 0.15, W - 0.15),
    nx: 0, nz: 0, rotY: 0
  };
}

function createTerrazzoTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9d3c9';
  ctx.fillRect(0, 0, 512, 512);

  const chipColors = ['#3d4044', '#7c766d', '#b89f82', '#ebe7df', '#a65d47', '#5a5e63'];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 1900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.2 + rand() * 5.2;
    ctx.fillStyle = chipColors[Math.floor(rand() * chipColors.length)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    const sides = 4 + Math.floor(rand() * 3);
    for (let s = 1; s <= sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const rad = r * (0.65 + rand() * 0.6);
      ctx.lineTo(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodTexture(baseHex, plankHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    ctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 512, plankH);
    ctx.strokeStyle = plankHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    const jointX = ((row * 173) % 420) + 40;
    ctx.beginPath();
    ctx.moveTo(jointX, y);
    ctx.lineTo(jointX, y + plankH);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 1;
    for (let g = 8; g < plankH; g += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y + g);
      ctx.lineTo(512, y + g + (row % 2 === 0 ? 2 : -2));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLabelSprite(text, bgHex) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = bgHex;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(6, 6, 148, 52, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bgHex;
  ctx.font = 'bold 30px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 80, 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.32, 0.13, 1);
  return sprite;
}

function buildBox(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildFurnitureMesh(item) {
  const group = new THREE.Group();
  group.userData = { kind: 'furniture', id: item.id };
  const { w, d, h } = item;

  const mainMat = new THREE.MeshStandardMaterial({
    color: item.color || '#B68D65',
    roughness: 0.72,
    metalness: 0.04
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#2f343a', roughness: 0.45, metalness: 0.4 });
  const fabricDark = new THREE.MeshStandardMaterial({ color: '#50575e', roughness: 0.85 });

  if (item.type === 'rug') {
    const rug = buildBox(w, h, d, new THREE.MeshStandardMaterial({ color: item.color || '#D6CBB9', roughness: 0.95 }), 0, h / 2, 0);
    rug.castShadow = false;
    group.add(rug);
  } else if (item.type === 'desk') {
    group.add(buildBox(w, 0.04, d, mainMat, 0, h - 0.02, 0));
    const legH = h - 0.04;
    for (const sx of [-w / 2 + 0.05, w / 2 - 0.05]) {
      for (const sz of [-d / 2 + 0.05, d / 2 - 0.05]) {
        group.add(buildBox(0.04, legH, 0.04, darkMetal, sx, legH / 2, sz));
      }
    }
    // Laptop silhouette
    group.add(buildBox(0.36, 0.015, 0.24, darkMetal, 0, h + 0.008, -0.05));
    const screen = buildBox(0.36, 0.23, 0.012, darkMetal, 0, h + 0.12, -0.17);
    screen.rotation.x = -0.15;
    group.add(screen);
  } else if (item.type === 'sofa') {
    group.add(buildBox(w, 0.16, d, mainMat, 0, 0.14, 0));
    group.add(buildBox(w - 0.16, 0.14, d - 0.16, mainMat, 0, 0.28, 0.06));
    group.add(buildBox(w, h - 0.18, 0.16, mainMat, 0, 0.18 + (h - 0.18) / 2, -d / 2 + 0.08));
    group.add(buildBox(0.14, 0.45, d, mainMat, -w / 2 + 0.07, 0.34, 0));
    group.add(buildBox(0.14, 0.45, d, mainMat, w / 2 - 0.07, 0.34, 0));
  } else if (item.type === 'armchair' || item.type === 'guest-chair') {
    group.add(buildBox(w - 0.08, 0.18, d - 0.06, mainMat, 0, 0.32, 0.02));
    group.add(buildBox(w - 0.08, h - 0.3, 0.13, mainMat, 0, 0.3 + (h - 0.3) / 2, -d / 2 + 0.07));
    group.add(buildBox(0.1, 0.36, d - 0.04, mainMat, -w / 2 + 0.05, 0.4, 0));
    group.add(buildBox(0.1, 0.36, d - 0.04, mainMat, w / 2 - 0.05, 0.4, 0));
    for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) {
      for (const sz of [-d / 2 + 0.08, d / 2 - 0.08]) {
        group.add(buildBox(0.04, 0.24, 0.04, darkMetal, sx, 0.12, sz));
      }
    }
  } else if (item.type === 'modular-chair') {
    const oakMat = new THREE.MeshStandardMaterial({ color: '#b68d65', roughness: 0.6 });
    const legH = 0.43;
    for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
      for (const sz of [-d / 2 + 0.06, d / 2 - 0.06]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, legH, 10), oakMat);
        leg.position.set(sx, legH / 2, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }
    group.add(buildBox(w - 0.06, 0.06, d - 0.06, mainMat, 0, 0.45, 0.02));
    group.add(buildBox(w - 0.06, h - 0.48, 0.07, mainMat, 0, 0.48 + (h - 0.48) / 2, -d / 2 + 0.06));
  } else if (item.type === 'office-chair') {
    group.add(buildBox(0.46, 0.08, 0.46, fabricDark, 0, 0.46, 0));
    group.add(buildBox(0.44, 0.44, 0.06, fabricDark, 0, 0.72, -0.2));
    group.add(buildBox(0.06, 0.42, 0.06, darkMetal, 0, 0.22, 0));
    group.add(buildBox(0.48, 0.04, 0.05, darkMetal, 0, 0.04, 0));
    group.add(buildBox(0.05, 0.04, 0.48, darkMetal, 0, 0.04, 0));
  } else if (item.type === 'coffee-table') {
    const r = Math.min(w, d) / 2;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.035, 28), mainMat);
    top.position.set(0, h - 0.02, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, h - 0.035, 16), darkMetal);
    stem.position.set(0, (h - 0.035) / 2, 0);
    group.add(stem);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.025, 24), darkMetal);
    base.position.set(0, 0.012, 0);
    group.add(base);
  } else if (item.type === 'bookshelf') {
    group.add(buildBox(0.03, h, d, mainMat, -w / 2 + 0.015, h / 2, 0));
    group.add(buildBox(0.03, h, d, mainMat, w / 2 - 0.015, h / 2, 0));
    group.add(buildBox(w, h, 0.02, mainMat, 0, h / 2, -d / 2 + 0.01));
    const shelves = 4;
    for (let i = 0; i <= shelves; i++) {
      const sy = 0.04 + (i / shelves) * (h - 0.08);
      group.add(buildBox(w - 0.04, 0.025, d - 0.02, mainMat, 0, sy, 0));
    }
  } else if (item.type === 'plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.12, 0.36, 18),
      new THREE.MeshStandardMaterial({ color: '#c26d52', roughness: 0.78 })
    );
    pot.position.set(0, 0.18, 0);
    pot.castShadow = true;
    group.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: item.color || '#4F7754', roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), leafMat);
      leaf.scale.set(0.7, 1.5, 0.7);
      leaf.position.set(Math.cos(ang) * 0.1, 0.52 + (i % 2) * 0.25, Math.sin(ang) * 0.1);
      leaf.castShadow = true;
      group.add(leaf);
    }
    const topLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), leafMat);
    topLeaf.scale.set(0.8, 1.6, 0.8);
    topLeaf.position.set(0, h * 0.68, 0);
    group.add(topLeaf);
  } else if (item.type === 'floor-lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.03, 20), darkMetal);
    base.position.set(0, 0.015, 0);
    group.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h - 0.28, 12), darkMetal);
    pole.position.set(0, (h - 0.28) / 2, 0);
    group.add(pole);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#f8e6c2',
      emissive: '#ffcf87',
      emissiveIntensity: 0.55,
      roughness: 0.5
    });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.28, 22, 1, true), shadeMat);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(0, h - 0.16, 0);
    group.add(shade);
  } else if (item.type === 'acoustic-panel') {
    const backing = buildBox(w, h, 0.015, new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.9 }), 0, h / 2, -0.01);
    group.add(backing);
    const count = Math.max(8, Math.floor(w / 0.07));
    const step = w / count;
    for (let i = 0; i < count; i++) {
      const sx = -w / 2 + step * (i + 0.5);
      group.add(buildBox(step * 0.52, h, 0.025, mainMat, sx, h / 2, 0.008));
    }
  } else {
    // wardrobe, credenza
    group.add(buildBox(w, h - 0.06, d, mainMat, 0, (h - 0.06) / 2 + 0.06, 0));
    for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
      for (const sz of [-d / 2 + 0.06, d / 2 - 0.06]) {
        group.add(buildBox(0.04, 0.06, 0.04, darkMetal, sx, 0.03, sz));
      }
    }
  }

  // Position group at furniture center
  group.position.set(item.x + w / 2, 0, item.y + d / 2);
  group.rotation.y = -((item.rot || 0) * Math.PI) / 180;
  group.traverse((obj) => {
    if (obj.isMesh) obj.userData = { kind: 'furniture', id: item.id };
  });
  return group;
}

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eae5dc');

  const width = container.clientWidth || 600;
  const height = container.clientHeight || 480;
  const camera = new THREE.PerspectiveCamera(48, width / height, 0.05, 60);
  camera.position.set(-2.2, 4.4, 6.2);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.target.set(4.3, 1.0, 1.6);
  controls.maxPolarAngle = Math.PI * 0.62;

  // Lighting — natural light enters strictly through the window (ceiling blocks overhead light)
  const hemi = new THREE.HemisphereLight('#f5efe6', '#a89f92', 0.28);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff5e4', 2.4);
  sun.position.set(13.2, 3.3, 1.4);
  sun.target.position.set(5.5, 0.4, 1.8);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 16;
  sun.shadow.camera.left = -5;
  sun.shadow.camera.right = 5;
  sun.shadow.camera.top = 4;
  sun.shadow.camera.bottom = -4;
  scene.add(sun);

  const windowBounce = new THREE.PointLight('#edf5ff', 1.8, 7.5, 1.6);
  windowBounce.position.set(8.2, 1.8, 1.6);
  scene.add(windowBounce);

  const frontLamp = new THREE.PointLight('#fff3df', 2.2, 8.5, 1.6);
  frontLamp.position.set(2.5, 2.55, 1.61);
  scene.add(frontLamp);

  const backLamp = new THREE.PointLight('#ffdfb8', 1.6, 7.5, 1.6);
  backLamp.position.set(6.7, 2.35, 1.61);
  scene.add(backLamp);

  const roomGroup = new THREE.Group();
  const furnGroup = new THREE.Group();
  const elecGroup = new THREE.Group();
  const partGroup = new THREE.Group();
  scene.add(roomGroup, furnGroup, elecGroup, partGroup);

  const terrazzoTex = createTerrazzoTexture();
  const oakTex = createWoodTexture('#bd9062', '#8f653c');
  const birchTex = createWoodTexture('#dfd0b7', '#bda888');

  let foldingPanels = [];
  let foldTarget = 0;
  let foldCurrent = 0;
  let camAnim = null;
  let fovTarget = 50;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos || !onSelect) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([furnGroup, elecGroup], true);
    for (const h of hits) {
      if (h.object.userData && h.object.userData.id) {
        onSelect(h.object.userData.kind, h.object.userData.id);
        break;
      }
    }
  });

  function rebuildRoom(config, preset) {
    roomGroup.clear();
    const { room, finishes } = config;
    const L = room.length;
    const W = room.width;
    const H = room.height;
    const WT = 0.14;
    const sp = (preset && preset.soundproofing) || {};
    const spWalls = sp.walls || [];

    // Floor
    let floorMat;
    if (finishes.floorType === 'oak') {
      floorMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.58 });
    } else if (finishes.floorType === 'birch') {
      floorMat = new THREE.MeshStandardMaterial({ map: birchTex, roughness: 0.6 });
    } else {
      floorMat = new THREE.MeshStandardMaterial({ map: terrazzoTex, roughness: 0.42, metalness: 0.05 });
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, W), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(L / 2, 0, W / 2);
    floor.receiveShadow = true;
    roomGroup.add(floor);

    // Solid ceiling facing down into room (back-face culled from overhead Overview/Top views, blocks all overhead sunlight)
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#f4f1ea',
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
    const trimMat = new THREE.MeshStandardMaterial({ color: '#4c3a2b', roughness: 0.6 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#f3efe8', roughness: 0.8 });

    // Top wall (Z = 0)
    roomGroup.add(buildBox(L + WT * 2, H, WT, wallMat, L / 2, H / 2, -WT / 2));
    // Bottom wall (Z = W)
    roomGroup.add(buildBox(L + WT * 2, H, WT, wallMat, L / 2, H / 2, W + WT / 2));

    // Baseboards
    roomGroup.add(buildBox(L, 0.08, 0.018, trimMat, L / 2, 0.04, 0.009));
    roomGroup.add(buildBox(L, 0.08, 0.018, trimMat, L / 2, 0.04, W - 0.009));

    // Left wall (X = 0) with Door opening
    const d = room.door;
    if (d.offsetFromTop > 0) {
      roomGroup.add(buildBox(WT, H, d.offsetFromTop, wallMat, -WT / 2, H / 2, d.offsetFromTop / 2));
    }
    const remDoor = W - (d.offsetFromTop + d.width);
    if (remDoor > 0) {
      roomGroup.add(buildBox(WT, H, remDoor, wallMat, -WT / 2, H / 2, d.offsetFromTop + d.width + remDoor / 2));
    }
    const lintelH = H - d.height;
    if (lintelH > 0) {
      roomGroup.add(buildBox(WT, lintelH, d.width, wallMat, -WT / 2, d.height + lintelH / 2, d.offsetFromTop + d.width / 2));
    }
    // Door frame + ajar door leaf
    const doorWood = new THREE.MeshStandardMaterial({ color: sp.doorAcoustic ? '#a5764a' : '#8f6239', roughness: sp.doorAcoustic ? 0.45 : 0.6 });
    const doorPivot = new THREE.Group();
    doorPivot.position.set(0.01, 0, d.offsetFromTop);
    const doorLeaf = buildBox(0.05, d.height - 0.02, d.width - 0.02, doorWood, 0.02, (d.height - 0.02) / 2, (d.width - 0.02) / 2);
    doorPivot.add(doorLeaf);
    if (sp.doorAcoustic) {
      const darkSealMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4, metalness: 0.5 });
      // Acoustic drop-down bottom seal + black lever handle
      doorPivot.add(buildBox(0.054, 0.035, d.width - 0.02, darkSealMat, 0.02, 0.018, (d.width - 0.02) / 2));
      doorPivot.add(buildBox(0.09, 0.025, 0.13, darkSealMat, 0.025, 1.02, d.width - 0.12));
    }
    doorPivot.rotation.y = Math.PI * 0.36; // ajar inward toward top wall
    roomGroup.add(doorPivot);

    // Right wall (X = L) with Window opening
    const win = room.window;
    if (win.offsetFromTop > 0) {
      roomGroup.add(buildBox(WT, H, win.offsetFromTop, wallMat, L + WT / 2, H / 2, win.offsetFromTop / 2));
    }
    const remWin = W - (win.offsetFromTop + win.width);
    if (remWin > 0) {
      roomGroup.add(buildBox(WT, H, remWin, wallMat, L + WT / 2, H / 2, win.offsetFromTop + win.width + remWin / 2));
    }
    roomGroup.add(buildBox(WT, win.sillHeight, win.width, wallMat, L + WT / 2, win.sillHeight / 2, win.offsetFromTop + win.width / 2));
    const winHeaderH = H - (win.sillHeight + win.height);
    if (winHeaderH > 0) {
      roomGroup.add(buildBox(WT, winHeaderH, win.width, wallMat, L + WT / 2, win.sillHeight + win.height + winHeaderH / 2, win.offsetFromTop + win.width / 2));
    }

    // Window frame & panes
    const winFrameMat = new THREE.MeshStandardMaterial({
      color: sp.windowAcoustic ? '#3b3f45' : '#ece9e2',
      roughness: 0.45,
      metalness: sp.windowAcoustic ? 0.35 : 0.05
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#dff2ff',
      transparent: true,
      opacity: 0.32,
      roughness: 0.1
    });
    const glass = buildBox(0.02, win.height, win.width, glassMat, L + 0.02, win.sillHeight + win.height / 2, win.offsetFromTop + win.width / 2);
    glass.castShadow = false;
    roomGroup.add(glass);
    windowBounce.position.set(L - 0.4, win.sillHeight + win.height / 2, win.offsetFromTop + win.width / 2);
    // Mullions (3 cols x 2 rows)
    for (let i = 0; i <= 3; i++) {
      const mz = win.offsetFromTop + (i / 3) * win.width;
      roomGroup.add(buildBox(0.05, win.height, 0.04, winFrameMat, L + 0.02, win.sillHeight + win.height / 2, mz));
    }
    for (let j = 0; j <= 2; j++) {
      const my = win.sillHeight + (j / 2) * win.height;
      roomGroup.add(buildBox(0.05, 0.04, win.width, winFrameMat, L + 0.02, my, win.offsetFromTop + win.width / 2));
    }

    // Radiator under window (hidden when removed)
    const rad = room.radiator;
    if (rad && !(preset && preset.radiatorRemoved)) {
      const radMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.4 });
      roomGroup.add(buildBox(rad.depth, rad.height, rad.width, radMat, L - rad.depth / 2 - 0.02, rad.bottomAff + rad.height / 2, rad.offsetFromTop + rad.width / 2));
    }

    // Soundproofing wall lining (~7.5 cm build-out)
    const liningMat = new THREE.MeshStandardMaterial({ color: finishes.wallColor || '#E8E2D5', roughness: 0.92 });
    const liningTrimMat = new THREE.MeshStandardMaterial({ color: '#3b6e64', roughness: 0.6 });
    if (spWalls.includes('top')) {
      roomGroup.add(buildBox(L - 0.04, H - 0.02, 0.055, liningMat, L / 2, H / 2, 0.028));
      roomGroup.add(buildBox(L - 0.04, 0.02, 0.06, liningTrimMat, L / 2, H - 0.02, 0.03));
    }
    if (spWalls.includes('bottom')) {
      roomGroup.add(buildBox(4.62, H - 0.36, 0.055, liningMat, 0.21 + 2.31, (H - 0.36) / 2, W - 0.028));
      roomGroup.add(buildBox(L - 5.28, H - 0.36, 0.055, liningMat, 5.26 + (L - 5.26) / 2, (H - 0.36) / 2, W - 0.028));
    }
    if (spWalls.includes('left')) {
      if (d.offsetFromTop > 0.05) {
        roomGroup.add(buildBox(0.055, H - 0.36, d.offsetFromTop - 0.02, liningMat, 0.028, (H - 0.36) / 2, d.offsetFromTop / 2));
      }
      if (remDoor > 0.05) {
        roomGroup.add(buildBox(0.055, H - 0.36, remDoor - 0.02, liningMat, 0.028, (H - 0.36) / 2, d.offsetFromTop + d.width + remDoor / 2));
      }
    }

    // Counseling ceiling acoustic clouds
    if (sp.ceilingClouds) {
      const cloudMat = new THREE.MeshStandardMaterial({ color: '#dcd5c7', roughness: 0.95 });
      const cloudFrameMat = new THREE.MeshStandardMaterial({ color: '#a3784e', roughness: 0.65 });
      const part = preset && preset.partition;
      const startX = part && part.type !== 'none' ? Math.max(part.x + 0.45, 5.45) : 5.45;
      const wireMat = new THREE.MeshStandardMaterial({ color: '#52525b', roughness: 0.4 });
      for (const offsetX of [0.625, 2.075]) {
        const cx = startX + offsetX;
        if (cx + 0.65 < L - 0.15) {
          roomGroup.add(buildBox(1.25, 0.045, 0.85, cloudMat, cx, 2.74, 1.38));
          roomGroup.add(buildBox(1.27, 0.05, 0.02, cloudFrameMat, cx, 2.74, 0.95));
          roomGroup.add(buildBox(1.27, 0.05, 0.02, cloudFrameMat, cx, 2.74, 1.81));
          for (const wx of [cx - 0.5, cx + 0.5]) {
            for (const wz of [1.05, 1.7]) {
              roomGroup.add(buildBox(0.008, H - 2.74, 0.008, wireMat, wx, 2.74 + (H - 2.74) / 2, wz));
            }
          }
        }
      }
    }

    // Structural Columns
    for (const col of room.columns || []) {
      roomGroup.add(buildBox(col.w, H, col.d, wallMat, col.x + col.w / 2, H / 2, col.y + col.d / 2));
      roomGroup.add(buildBox(col.w + 0.015, 0.08, col.d + 0.015, trimMat, col.x + col.w / 2, 0.04, col.y + col.d / 2));
    }

    // Ceiling Beams
    for (const b of room.beams || []) {
      roomGroup.add(buildBox(b.w, b.drop, b.d, crownMat, b.x + b.w / 2, H - b.drop / 2, b.y + b.d / 2));
    }
  }

  function rebuildPartition(config, preset) {
    partGroup.clear();
    foldingPanels = [];
    const part = preset.partition;
    if (!part || part.type === 'none') return;

    const { room } = config;
    const x = clamp(part.x, 1.5, room.length - 1.5);
    const bottomZ = getColumnFaceZ(room, x);
    const H = room.height - (bottomZ < room.width ? 0.35 : 0); // fit under beam if aligned, or full height
    const topTrackH = 0.05;
    const railMat = new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.4, metalness: 0.45 });
    const woodFrameMat = new THREE.MeshStandardMaterial({ color: '#a57c52', roughness: 0.65 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: part.frosted !== false ? '#e8f1f5' : '#d5ecfa',
      transparent: true,
      opacity: part.frosted !== false ? 0.68 : 0.35,
      roughness: part.frosted !== false ? 0.55 : 0.1
    });

    // Overhead track / header beam across span
    partGroup.add(buildBox(0.06, topTrackH, bottomZ, railMat, x, room.height - topTrackH / 2, bottomZ / 2));

    if (part.type === 'folding') {
      const n = part.panelCount || 5;
      const panelW = bottomZ / n;
      const panelH = room.height - topTrackH - 0.02;
      foldTarget = part.open ? 1 : 0;

      for (let i = 0; i < n; i++) {
        const panel = new THREE.Group();
        const frameThick = 0.045;
        panel.add(buildBox(0.03, panelH, frameThick, woodFrameMat, 0, panelH / 2, -panelW / 2 + frameThick / 2));
        panel.add(buildBox(0.03, panelH, frameThick, woodFrameMat, 0, panelH / 2, panelW / 2 - frameThick / 2));
        panel.add(buildBox(0.03, 0.08, panelW, woodFrameMat, 0, 0.04, 0));
        panel.add(buildBox(0.03, 0.08, panelW, woodFrameMat, 0, panelH - 0.04, 0));
        const pane = buildBox(0.012, panelH - 0.16, panelW - frameThick * 2, glassMat, 0, panelH / 2, 0);
        pane.castShadow = false;
        panel.add(pane);

        panel.userData = {
          index: i,
          count: n,
          panelW,
          baseX: x,
          bottomZ
        };
        partGroup.add(panel);
        foldingPanels.push(panel);
      }
      applyFoldingState(foldCurrent);
    } else if (part.type === 'fixed-glass') {
      const doorZ = clamp(part.doorY ?? 0.25, 0.1, bottomZ - 1.0);
      const doorW = part.doorWidth ?? 0.85;
      const solidH = 0.92;
      const wallMat = new THREE.MeshStandardMaterial({ color: config.finishes.wallColor || '#E8E2D5', roughness: 0.85 });

      // Solid + glass before door
      if (doorZ > 0.05) {
        partGroup.add(buildBox(0.08, room.height, doorZ, wallMat, x, room.height / 2, doorZ / 2));
      }
      // Door leaf + frame
      const doorH = 2.21;
      partGroup.add(buildBox(0.08, room.height - doorH, doorW, wallMat, x, doorH + (room.height - doorH) / 2, doorZ + doorW / 2));
      const leafPivot = new THREE.Group();
      leafPivot.position.set(x, 0, doorZ);
      leafPivot.add(buildBox(0.04, doorH, doorW - 0.02, woodFrameMat, 0.02, doorH / 2, (doorW - 0.02) / 2));
      leafPivot.rotation.y = 0.28;
      partGroup.add(leafPivot);

      // Lower solid wall & upper frosted glass past door
      const span2 = bottomZ - (doorZ + doorW);
      const zCenter2 = doorZ + doorW + span2 / 2;
      partGroup.add(buildBox(0.08, solidH, span2, wallMat, x, solidH / 2, zCenter2));
      const gH = room.height - solidH - topTrackH;
      const gPane = buildBox(0.018, gH, span2, glassMat, x, solidH + gH / 2, zCenter2);
      gPane.castShadow = false;
      partGroup.add(gPane);
      partGroup.add(buildBox(0.04, gH, 0.04, railMat, x, solidH + gH / 2, doorZ + doorW + 0.02));
      partGroup.add(buildBox(0.04, gH, 0.04, railMat, x, solidH + gH / 2, zCenter2));
    }
  }

  function applyFoldingState(t) {
    for (const panel of foldingPanels) {
      const { index, count, panelW, baseX, bottomZ } = panel.userData;
      const closedZ = (index + 0.5) * panelW;
      const openZ = bottomZ - 0.18 - (count - 1 - index) * 0.01;
      const openX = baseX + (index % 2 === 0 ? -0.14 : 0.14);
      const targetAngle = (index % 2 === 0 ? 1 : -1) * (Math.PI * 0.44) * t;
      panel.position.set(
        THREE.MathUtils.lerp(baseX, openX, t),
        0,
        THREE.MathUtils.lerp(closedZ, openZ, t)
      );
      panel.rotation.y = targetAngle;
    }
  }

  function rebuildFurniture(preset) {
    furnGroup.clear();
    for (const item of preset.furniture || []) {
      furnGroup.add(buildFurnitureMesh(item));
    }
  }

  function rebuildElectrical(config, preset, showElectrical3D) {
    elecGroup.clear();
    if (!showElectrical3D) return;
    const { room } = config;
    const part = preset.partition;

    for (const item of preset.electrical || []) {
      const p = resolveElecPos(item, room, part);
      const isNew = item.status !== 'existing';
      const color = isNew ? '#c83e2b' : '#4b5563';
      const plateMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
      const accentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });

      const g = new THREE.Group();
      g.userData = { kind: 'electrical', id: item.id };

      if (item.wall === 'ceiling') {
        const drop = item.code === 'L2' ? 0.38 : 0.08;
        const fixtureMat = new THREE.MeshStandardMaterial({
          color: '#fff7e0',
          emissive: '#ffd58a',
          emissiveIntensity: 0.6
        });
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.12, 20), fixtureMat);
        cyl.position.set(p.x, room.height - drop, p.z);
        g.add(cyl);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, drop, 8), accentMat);
        cord.position.set(p.x, room.height - drop / 2, p.z);
        g.add(cord);

        const sprite = makeLabelSprite(item.code, color);
        sprite.position.set(p.x, room.height - drop - 0.18, p.z);
        g.add(sprite);
      } else if (item.wall === 'floor') {
        const metalMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.35, metalness: 0.6 });
        g.add(buildBox(0.18, 0.014, 0.18, metalMat, p.x, 0.008, p.z));
        g.add(buildBox(0.1, 0.018, 0.1, accentMat, p.x, 0.01, p.z));
        const sprite = makeLabelSprite(item.code, color);
        sprite.position.set(p.x, 0.22, p.z);
        g.add(sprite);
      } else {
        const y = clamp(item.heightAff ?? 0.3, 0.05, room.height - 0.05);
        const plate = new THREE.Group();
        plate.position.set(p.x + p.nx * 0.015, y, p.z + p.nz * 0.015);
        plate.rotation.y = p.rotY;

        if (item.type === 'AC') {
          plate.add(buildBox(0.85, 0.28, 0.22, plateMat, 0, 0, 0.11));
          plate.add(buildBox(0.85, 0.03, 0.03, accentMat, 0, -0.1, 0.21));
        } else if (item.type === 'WL') {
          const sconce = new THREE.Mesh(
            new THREE.CylinderGeometry(0.07, 0.09, 0.18, 16),
            new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffcf80', emissiveIntensity: 0.55 })
          );
          sconce.position.set(0, 0, 0.08);
          plate.add(sconce);
        } else {
          plate.add(buildBox(0.11, 0.085, 0.015, plateMat, 0, 0, 0));
          plate.add(buildBox(0.08, 0.055, 0.008, accentMat, 0, 0, 0.008));
        }
        g.add(plate);

        const sprite = makeLabelSprite(item.code, color);
        sprite.position.set(p.x + p.nx * 0.12, y + 0.14, p.z + p.nz * 0.12);
        g.add(sprite);
      }

      g.traverse((obj) => {
        if (obj.isMesh) obj.userData = { kind: 'electrical', id: item.id };
      });
      elecGroup.add(g);
    }
  }

  function setCameraPreset(name) {
    const presets = {
      overview: { pos: [-2.4, 4.5, 6.2], target: [4.3, 1.0, 1.6] },
      door: { pos: [0.45, 1.65, 0.9], target: [6.4, 1.1, 1.6] },
      counseling: { pos: [5.35, 1.6, 2.75], target: [7.1, 0.9, 1.2] },
      workspace: { pos: [3.8, 1.7, 2.65], target: [1.8, 0.8, 0.9] },
      top: { pos: [4.3, 8.8, 1.65], target: [4.3, 0.0, 1.61] }
    };
    const p = presets[name];
    if (!p) return;
    camAnim = {
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...p.pos),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...p.target),
      t: 0
    };
  }

  function setLensFov(fov) {
    fovTarget = clamp(Number(fov) || 50, 28, 85);
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);

  function animate() {
    requestAnimationFrame(animate);
    if (Math.abs(foldCurrent - foldTarget) > 0.002) {
      foldCurrent += (foldTarget - foldCurrent) * 0.12;
      applyFoldingState(foldCurrent);
    }
    if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + 0.06);
      const k = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, k);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, k);
      if (camAnim.t >= 1) camAnim = null;
    }
    if (Math.abs(camera.fov - fovTarget) > 0.05) {
      camera.fov += (fovTarget - camera.fov) * 0.14;
      camera.updateProjectionMatrix();
    }
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  return {
    sync({ config, preset, showElectrical3D }) {
      rebuildRoom(config, preset);
      rebuildPartition(config, preset);
      rebuildFurniture(preset);
      rebuildElectrical(config, preset, showElectrical3D);
    },
    setCameraPreset,
    setLensFov,
    resize
  };
};
