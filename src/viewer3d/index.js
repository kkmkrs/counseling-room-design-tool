import { clamp } from '../utils.js';
import {
  createTerrazzoTexture,
  createWoodTexture,
  createFrostedGlassTexture,
  createGlassBrickTexture,
  createWindowViewTexture,
  createSharedMaterials,
  disposeGroup
} from './textures.js';
import { buildFurnitureMesh } from './furniture.js';
import { LOW_POWER } from './perf.js';
import { buildHumanFigure } from './human.js';
import { rebuildRoom, rebuildPartition, rebuildPendants, rebuildElectrical } from './room.js';

export function createViewer3D(THREE, OrbitControls, container, { onSelect, onCameraInteract, onWalkthroughChange, Reflector } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(document.body.dataset.theme === 'dark' ? '#081313' : '#e6efec');

  const width = container.clientWidth || 600;
  const height = container.clientHeight || 480;
  const camera = new THREE.PerspectiveCamera(74, width / height, 0.05, 60);
  camera.position.set(0.15, 8.1, -0.25);

  const renderer = new THREE.WebGLRenderer({ antialias: !LOW_POWER, powerPreference: LOW_POWER ? 'low-power' : 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, LOW_POWER ? 1.25 : 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = LOW_POWER ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const WHEEL_ZOOM_SPEED = 0.9;
  const MIDDLE_ZOOM_SPEED = 4.2;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;
  controls.minDistance = 0.45;
  controls.maxDistance = 18;
  controls.zoomSpeed = WHEEL_ZOOM_SPEED;
  controls.panSpeed = 0.85;
  controls.rotateSpeed = 0.72;
  controls.target.set(4.1, 0.5, 2.0);
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.addEventListener('change', () => wake(250));
  controls.addEventListener('start', () => {
    camAnim = null;
    stopWalkthrough();
    if (onCameraInteract) onCameraInteract();
  });

  const hemi = new THREE.HemisphereLight('#f5efe6', '#a89f92', 0.28);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff5e4', 2.4);
  sun.position.set(13.2, 3.3, 1.4);
  sun.target.position.set(5.5, 0.4, 1.8);
  scene.add(sun.target);
  sun.castShadow = true;
  const shadowRes = LOW_POWER ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 22;
  sun.shadow.camera.left = -6;
  sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 6;
  sun.shadow.camera.bottom = -6;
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

  const ledCoveLight1 = new THREE.PointLight('#ffd296', 0, 5.0, 1.5);
  ledCoveLight1.visible = false;
  scene.add(ledCoveLight1);

  const ledCoveLight2 = new THREE.PointLight('#ffd296', 0, 5.0, 1.5);
  ledCoveLight2.visible = false;
  scene.add(ledCoveLight2);

  const roomGroup = new THREE.Group();
  const furnGroup = new THREE.Group();
  const elecGroup = new THREE.Group();
  const partGroup = new THREE.Group();
  const pendantGroup = new THREE.Group();
  scene.add(roomGroup, furnGroup, elecGroup, partGroup, pendantGroup);

  // 1.70 m scale figure; position is driven by the 2D plan / shared state
  let humanFig = null;
  let humanOn = false;
  function setHuman(pos) {
    humanOn = Boolean(pos);
    if (humanOn && !humanFig) {
      humanFig = buildHumanFigure(THREE);
      scene.add(humanFig);
    }
    if (!humanFig) return;
    if (humanOn) humanFig.position.set(pos.x, 0, pos.y);
    humanFig.visible = humanOn && !walkState;
  }

  const windowViewReady = { day: false, night: false };
  let windowBackdropMatRef = null;

  const textures = {
    terrazzoTex: createTerrazzoTexture(THREE),
    oakTex: createWoodTexture(THREE, '#bd9062', '#8f653c'),
    birchTex: createWoodTexture(THREE, '#dfd0b7', '#bda888'),
    frostedTex: createFrostedGlassTexture(THREE),
    brickTex: createGlassBrickTexture(THREE),
    windowViewDayTex: createWindowViewTexture(THREE, './src/window-view.jpg', () => {
      windowViewReady.day = true;
      if (windowBackdropMatRef) {
        windowBackdropMatRef.uniforms.uDayReady.value = 1.0;
      }
    }),
    windowViewNightTex: createWindowViewTexture(THREE, './src/window-view-night.jpg', () => {
      windowViewReady.night = true;
      if (windowBackdropMatRef) {
        windowBackdropMatRef.uniforms.uNightReady.value = 1.0;
      }
    })
  };
  const sharedMats = createSharedMaterials(THREE);

  let currentTheme = document.body.dataset.theme === 'dark' ? 'dark' : 'light';
  let pendantActive = false;
  let pendantCoords = { frontX: 2.5, backX: 6.7, y: 2.12, z: 1.61 };
  let ledCoveActive = false;
  let ledCoveSpan = null;
  let windowGlassMatRef = null;
  let wallMatRef = null;
  let liningMatRef = null;
  let ceilingMatRef = null;
  let partWallMatRef = null;
  let floorLampItems = [];
  let mirrorBounceItems = [];
  let activeMirrors = [];

  const PARTITION_DOOR_REST = 0.28;
  const ENTRY_DOOR_REST = Math.PI * 0.36;
  let lastConfig = null;
  let lastPreset = null;
  let foldingPanels = [];
  let foldTarget = 0;
  let foldCurrent = 0;
  let partitionDoorPivot = null;
  let partitionDoorAngle = PARTITION_DOOR_REST;
  let partitionDoorTarget = PARTITION_DOOR_REST;
  let entryDoorPivot = null;
  let entryDoorAngle = ENTRY_DOOR_REST;
  let entryDoorTarget = ENTRY_DOOR_REST;
  let walkState = null;
  let lastPresetId = null;
  let camAnim = null;
  let fovTarget = 74;

  function updateMirrorBounceLighting() {
    if (!mirrorBounceItems.length) return;
    const isNight = currentTheme === 'dark';
    const { length: L } = getRoomDims();
    const part = (lastPreset && lastPreset.partition) || { type: 'none', x: 5.06 };
    const hasClosedPart = Boolean(part.type && part.type !== 'none' && !(part.type === 'folding' && part.open));

    for (const ref of mirrorBounceItems) {
      const areaFactor = clamp(ref.area / 1.2, 0.35, 1.65);
      if (isNight) {
        ref.light.color.set('#ffdfb5');
        ref.light.intensity = clamp((pendantActive ? 0.55 : 0.32) * areaFactor, 0.12, 0.95);
        ref.light.distance = clamp(3.2 + areaFactor * 1.1, 3.2, 5.0);
      } else {
        const winProx = clamp(ref.mesh.position.x / L, 0.15, 1.0);
        _dir.set(0, 0, 1).applyAxisAngle(_upVec, ref.mesh.rotation.y);
        const facingFactor = _dir.x >= 0 ? 1 + 0.35 * _dir.x : 1 + 0.25 * _dir.x;
        const partFactor = (hasClosedPart && ref.mesh.position.x < part.x) ? 0.55 : 1.0;
        ref.light.color.set('#eef5ff');
        ref.light.intensity = clamp(0.95 * areaFactor * (0.35 + 0.65 * winProx) * facingFactor * partFactor, 0.18, 1.85);
        ref.light.distance = clamp(3.8 + areaFactor * 1.4, 3.8, 6.2);
      }
    }
  }

  function applyLighting() {
    const isNight = currentTheme === 'dark';
    scene.background = new THREE.Color(isNight ? '#081313' : '#e6efec');

    if (isNight) {
      hemi.color.set('#1c263b');
      hemi.groundColor.set('#151210');
      hemi.intensity = 0.14;

      sun.intensity = 0;
      sun.castShadow = false;

      windowBounce.color.set('#58698a');
      windowBounce.intensity = 0.32;
      windowBounce.distance = 5.5;
      windowBounce.decay = 1.8;

      if (windowGlassMatRef) {
        windowGlassMatRef.color.set('#1a2436');
        windowGlassMatRef.opacity = 0.24;
      }
      if (windowBackdropMatRef) {
        windowBackdropMatRef.uniforms.uNightMix.value = 1.0;
      }

      if (pendantActive) {
        frontLamp.position.set(pendantCoords.frontX, pendantCoords.y, pendantCoords.z);
        frontLamp.intensity = 3.2;
        frontLamp.color.set('#ffdca8');
        backLamp.position.set(pendantCoords.backX, pendantCoords.y, pendantCoords.z);
        backLamp.intensity = 2.6;
        backLamp.color.set('#ffd093');
      } else {
        frontLamp.position.set(2.5, 2.55, 1.61);
        frontLamp.intensity = 0.45;
        frontLamp.color.set('#ffd8a6');
        backLamp.position.set(6.7, 2.35, 1.61);
        backLamp.intensity = 0.35;
        backLamp.color.set('#ffd099');
      }

      for (const ref of floorLampItems) {
        if (ref.isSmall) {
          ref.shadeMat.emissiveIntensity = pendantActive ? 1.1 : 1.35;
          if (ref.pointLight) ref.pointLight.intensity = pendantActive ? 0.55 : 0.85;
        } else {
          ref.shadeMat.emissiveIntensity = pendantActive ? 1.05 : 1.25;
          if (ref.pointLight) ref.pointLight.intensity = pendantActive ? 0.95 : 1.45;
        }
      }
    } else {
      hemi.color.set('#f5efe6');
      hemi.groundColor.set('#a89f92');
      hemi.intensity = 0.28;

      sun.intensity = 2.4;
      sun.castShadow = true;

      windowBounce.color.set('#edf5ff');
      windowBounce.intensity = 1.8;
      windowBounce.distance = 7.5;
      windowBounce.decay = 1.6;

      if (windowGlassMatRef) {
        windowGlassMatRef.color.set('#dff2ff');
        windowGlassMatRef.opacity = 0.22;
      }
      if (windowBackdropMatRef) {
        windowBackdropMatRef.uniforms.uNightMix.value = 0.0;
      }

      if (pendantActive) {
        frontLamp.position.set(pendantCoords.frontX, pendantCoords.y, pendantCoords.z);
        frontLamp.intensity = 2.7;
        frontLamp.color.set('#ffe8c4');
        backLamp.position.set(pendantCoords.backX, pendantCoords.y, pendantCoords.z);
        backLamp.intensity = 2.2;
        backLamp.color.set('#ffddb0');
      } else {
        frontLamp.position.set(2.5, 2.55, 1.61);
        frontLamp.intensity = 2.2;
        frontLamp.color.set('#fff3df');
        backLamp.position.set(6.7, 2.35, 1.61);
        backLamp.intensity = 1.6;
        backLamp.color.set('#ffdfb8');
      }

      for (const ref of floorLampItems) {
        ref.shadeMat.emissiveIntensity = 0.45;
        if (ref.pointLight) ref.pointLight.intensity = 0;
      }
    }
    if (ledCoveActive && ledCoveSpan) {
      const spanLen = Math.max(0.6, ledCoveSpan.x2 - ledCoveSpan.x1);
      ledCoveLight1.position.set(ledCoveSpan.x1 + spanLen * 0.28, ledCoveSpan.y, ledCoveSpan.z);
      ledCoveLight2.position.set(ledCoveSpan.x1 + spanLen * 0.72, ledCoveSpan.y, ledCoveSpan.z);
      const coveColor = isNight ? '#ffc87a' : '#ffd296';
      const coveIntensity = isNight ? 1.9 : 1.2;
      const coveDistance = isNight ? 5.4 : 4.6;
      for (const l of [ledCoveLight1, ledCoveLight2]) {
        l.color.set(coveColor);
        l.intensity = coveIntensity;
        l.distance = coveDistance;
        l.decay = 1.5;
        l.visible = true;
      }
    } else {
      ledCoveLight1.intensity = 0;
      ledCoveLight1.visible = false;
      ledCoveLight2.intensity = 0;
      ledCoveLight2.visible = false;
    }
    updateMirrorBounceLighting();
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
    for (const m of activeMirrors) {
      if (m && typeof m.dispose === 'function') m.dispose();
    }
    activeMirrors = [];
    disposeGroup(furnGroup);
    floorLampItems = [];
    mirrorBounceItems = [];
    let smallLightCount = 0;
    let mirrorLightCount = 0;
    for (const item of preset.furniture || []) {
      const mesh = buildFurnitureMesh(THREE, item, sharedMats, Reflector);
      if (mesh.userData && Array.isArray(mesh.userData.mirrors)) {
        activeMirrors.push(...mesh.userData.mirrors);
      }
      if (mesh.userData && mesh.userData.mirrorBounce) {
        const mb = mesh.userData.mirrorBounce;
        if (mirrorLightCount < 3) {
          mirrorLightCount++;
          mirrorBounceItems.push(mb);
        } else if (mb.light && mb.light.parent) {
          mb.light.parent.remove(mb.light);
        }
      }
      if (mesh.userData && Array.isArray(mesh.userData.lampRefsList)) {
        for (const ref of mesh.userData.lampRefsList) {
          if (ref.isSmall) {
            if (smallLightCount < 6) {
              smallLightCount++;
            } else if (ref.pointLight) {
              if (ref.pointLight.parent) ref.pointLight.parent.remove(ref.pointLight);
              ref.pointLight = null;
            }
          }
          floorLampItems.push(ref);
        }
      }
      furnGroup.add(mesh);
    }
    applyLighting();
  }

  function updateFurnitureTransform(item) {
    if (!item) return false;
    const mesh = furnGroup.getObjectByName(item.id);
    if (!mesh) return false;
    mesh.position.set(item.x + item.w / 2, 0, item.y + item.d / 2);
    mesh.rotation.y = -((item.rot || 0) * Math.PI) / 180;
    if (item.type === 'acoustic-panel' && item.variant === 'mirror') {
      updateMirrorBounceLighting();
    }
    return true;
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const _upVec = new THREE.Vector3(0, 1, 0);
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _move = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _clampedTarget = new THREE.Vector3();
  const _targetDelta = new THREE.Vector3();
  const moveKeys = new Set();
  const NAV_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
  let lastFrameTime = performance.now();
  let downPos = null;
  let middleZooming = false;
  let lastMiddleDist = null;

  function getRoomDims() {
    return (lastConfig && lastConfig.room) || { length: 8.61, width: 3.22, height: 2.93 };
  }

  function nudgeTargetForward(step) {
    const { length: L, width: W, height: H } = getRoomDims();
    _dir.subVectors(controls.target, camera.position);
    if (_dir.lengthSq() < 1e-6) return;
    _dir.normalize();
    controls.target.addScaledVector(_dir, step);
    controls.target.set(
      clamp(controls.target.x, -0.4, L + 0.4),
      clamp(controls.target.y, 0.2, H - 0.3),
      clamp(controls.target.z, -0.4, W + 0.4)
    );
  }

  function endMiddleZoom() {
    if (!middleZooming) return;
    middleZooming = false;
    lastMiddleDist = null;
    controls.zoomSpeed = WHEEL_ZOOM_SPEED;
  }

  function setPointerFromEvent(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
    if (e.button === 1) {
      middleZooming = true;
      lastMiddleDist = camera.position.distanceTo(controls.target);
      controls.zoomSpeed = MIDDLE_ZOOM_SPEED;
    }
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos || !onSelect) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist > 6) return;
    setPointerFromEvent(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([furnGroup, elecGroup], true);
    for (const h of hits) {
      if (h.object.userData && h.object.userData.id) {
        onSelect(h.object.userData.kind, h.object.userData.id);
        break;
      }
    }
  });

  // Push-through scroll zoom: nudge orbit pivot forward when zoomed close so scroll never hits an invisible wall
  renderer.domElement.addEventListener('wheel', (e) => {
    if (e.deltaY >= 0 || walkState) return;
    const dist = camera.position.distanceTo(controls.target);
    if (dist >= 1.65) return;
    camAnim = null;
    nudgeTargetForward(clamp((1.65 - dist) * 0.32 + 0.12, 0.12, 0.42));
  }, { passive: true });

  // Double-click any item or floor spot to center the orbit pivot there
  renderer.domElement.addEventListener('dblclick', (e) => {
    setPointerFromEvent(e);
    raycaster.setFromCamera(pointer, camera);
    const { length: L, width: W, height: H } = getRoomDims();
    const hits = raycaster.intersectObjects([furnGroup, roomGroup, partGroup], true);
    const hit = hits.find((h) => (
      h.point.y < H - 0.15 &&
      h.point.x >= -0.2 && h.point.x <= L + 0.2 &&
      h.point.z >= -0.2 && h.point.z <= W + 0.2
    ));
    if (!hit) return;
    stopWalkthrough();
    if (onCameraInteract) onCameraInteract();
    const nextTarget = new THREE.Vector3(
      clamp(hit.point.x, -0.3, L + 0.3),
      clamp(hit.point.y, 0.35, H - 0.45),
      clamp(hit.point.z, -0.3, W + 0.3)
    );
    _dir.subVectors(camera.position, controls.target);
    const curDist = _dir.length() || 2.5;
    _dir.normalize();
    const desiredDist = clamp(curDist * 0.65, 1.35, 3.2);
    const nextPos = nextTarget.clone().addScaledVector(_dir, desiredDist);
    nextPos.y = Math.max(0.75, nextPos.y);
    camAnim = {
      fromPos: camera.position.clone(),
      toPos: nextPos,
      fromTarget: controls.target.clone(),
      toTarget: nextTarget,
      t: 0
    };
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
    const tourRoot = document.getElementById('tour-root');
    if (tourRoot && !tourRoot.classList.contains('hidden')) return;
    if (container.clientWidth === 0 || container.clientHeight === 0) return;
    const key = e.key.toLowerCase();
    if (!NAV_KEYS.has(key)) return;
    if (key.startsWith('arrow')) e.preventDefault();
    moveKeys.add(key);
  });
  window.addEventListener('keyup', (e) => {
    moveKeys.delete(e.key.toLowerCase());
  });
  window.addEventListener('pointerup', endMiddleZoom);
  window.addEventListener('pointercancel', endMiddleZoom);
  window.addEventListener('blur', () => {
    moveKeys.clear();
    endMiddleZoom();
  });

  function buildWalkthrough(config, preset) {
    const room = (config && config.room) || { length: 8.61, width: 3.22, height: 2.93, door: { offsetFromTop: 0.42, width: 0.95 } };
    const L = room.length;
    const W = room.width;
    const H = room.height;
    const eyeY = Math.min(1.60, H - 0.65);
    const door = room.door || { offsetFromTop: 0.42, width: 0.95 };
    const doorZ = clamp((door.offsetFromTop ?? 0.42) + (door.width ?? 0.95) * 0.5, 0.45, W - 0.45);
    const part = (preset && preset.partition) || { type: 'none', x: 5.06 };
    const hasPartition = Boolean(part && part.type && part.type !== 'none');
    const isFolding = Boolean(part && part.type === 'folding');
    const partX = hasPartition ? clamp(part.x ?? 5.06, 1.5, L - 1.5) : L * 0.59;
    const passZ = (part.type === 'fixed-glass' || part.type === 'glass-brick')
      ? clamp((part.doorY ?? 0.25) + (part.doorWidth ?? 0.85) * 0.58, 0.35, W - 0.55)
      : W * 0.48;

    const kfs = [
      { time: 0.00, pos: [-1.45, eyeY, doorZ], look: [Math.min(L - 0.5, 3.6), eyeY - 0.14, W * 0.50] },
      { time: 0.10, pos: [0.20, eyeY, doorZ], look: [Math.min(L - 0.4, 4.4), eyeY - 0.14, W * 0.50] },
      { time: 0.22, pos: [Math.min(partX - 0.95, 2.85), eyeY, clamp(W * 0.46, 0.65, W - 0.65)], look: [Math.min(L - 0.4, partX + 0.9), eyeY - 0.14, passZ] },
      { time: 0.36, pos: [partX, eyeY, passZ], look: [Math.min(L - 0.2, partX + 2.4), eyeY - 0.16, W * 0.52] },
      { time: 0.49, pos: [Math.max(partX + 1.05, L - 2.05), eyeY, clamp(W * 0.50, 0.65, W - 0.65)], look: [L + 0.2, eyeY - 0.15, W * 0.48] },
      { time: 0.56, pos: [Math.max(partX + 1.15, L - 1.75), eyeY, clamp(W * 0.55, 0.70, W - 0.65)], look: [Math.max(partX + 0.6, L - 2.1), eyeY - 0.14, W + 0.65] },
      { time: 0.63, pos: [Math.max(partX + 0.95, L - 2.15), eyeY, clamp(passZ + 0.15, 0.65, W - 0.65)], look: [Math.max(0.5, partX - 1.3), eyeY - 0.14, passZ] },
      { time: 0.76, pos: [partX, eyeY, passZ], look: [Math.max(0.2, partX - 2.5), eyeY - 0.14, W * 0.46] },
      { time: 0.90, pos: [Math.min(partX - 0.95, 2.65), eyeY, clamp(W * 0.48, 0.65, W - 0.65)], look: [0.15, eyeY - 0.12, doorZ] },
      { time: 1.00, pos: [Math.min(1.25, Math.max(0.85, partX * 0.35)), eyeY, doorZ], look: [-0.2, eyeY - 0.10, doorZ] }
    ];

    const posCurve = new THREE.CatmullRomCurve3(kfs.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
    const lookCurve = new THREE.CatmullRomCurve3(kfs.map((k) => new THREE.Vector3(...k.look)), false, 'centripetal');
    const startPos = new THREE.Vector3(...kfs[0].pos);
    const startLook = new THREE.Vector3(...kfs[0].look);
    return { kfs, posCurve, lookCurve, startPos, startLook, hasPartition, isFolding, partX };
  }

  function sampleWalkthroughParam(kfs, u) {
    const t = clamp(u, 0, 1);
    const lastIdx = kfs.length - 2;
    for (let i = 0; i <= lastIdx; i++) {
      const t0 = kfs[i].time;
      const t1 = kfs[i + 1].time;
      if (t <= t1 || i === lastIdx) {
        let local = t1 > t0 ? clamp((t - t0) / (t1 - t0), 0, 1) : 1;
        if (i === lastIdx) {
          local = local * (2 - local);
        }
        return (i + local) / (kfs.length - 1);
      }
    }
    return 1;
  }

  function stopWalkthrough({ returnToPreset = null } = {}) {
    if (!walkState) return;
    if (walkState.isFolding && walkState.origFoldTarget === 0) {
      foldTarget = walkState.origFoldTarget;
    }
    partitionDoorTarget = PARTITION_DOOR_REST;
    entryDoorTarget = ENTRY_DOOR_REST;
    walkState = null;
    if (onWalkthroughChange) onWalkthroughChange(false, returnToPreset);
    if (returnToPreset) setCameraPreset(returnToPreset);
  }

  function startWalkthrough() {
    if (walkState) stopWalkthrough();
    camAnim = null;
    const path = buildWalkthrough(lastConfig, lastPreset);
    if (entryDoorPivot) entryDoorTarget = 0.22;
    walkState = {
      ...path,
      origFoldTarget: foldTarget,
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      introDuration: 0.85,
      walkDuration: 19.0,
      elapsed: 0,
      lastTick: performance.now()
    };
    if (onWalkthroughChange) onWalkthroughChange(true);
  }

  function toggleWalkthrough() {
    if (walkState) stopWalkthrough({ returnToPreset: 'overview' });
    else startWalkthrough();
  }

  function isWalkthroughActive() {
    return Boolean(walkState);
  }

  function setCameraPreset(name) {
    stopWalkthrough();
    const presets = {
      overview: { pos: [0.15, 8.1, -0.25], target: [4.1, 0.5, 2.0] },
      door: { pos: [0.55, 1.6, 0.95], target: [2.92, 1.38, 1.21] },
      counseling: { pos: [5.35, 1.55, 2.45], target: [7.15, 0.85, 1.25] },
      workspace: { pos: [4.55, 1.65, 2.45], target: [2.67, 1.06, 1.48] },
      top: { pos: [4.26, 10.5, 1.61], target: [4.3, 0.0, 1.61] }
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
    fovTarget = clamp(Number(fov) || 74, 40, 100);
  }

  function setTheme(theme) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    applyLighting();
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    wake(800);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);

  // Render-on-demand: full frame rate only while something changes; idle ~2 fps.
  let wakeUntil = performance.now() + 2000;
  let lastRenderTime = 0;
  function wake(ms = 1200) {
    wakeUntil = Math.max(wakeUntil, performance.now() + ms);
  }
  document.addEventListener('visibilitychange', () => wake(600));

  function animate() {
    requestAnimationFrame(animate);
    const frameNow = performance.now();
    const dt = Math.min(0.1, Math.max(0, (frameNow - lastFrameTime) / 1000));
    lastFrameTime = frameNow;
    if (document.hidden || container.clientWidth === 0 || container.clientHeight === 0) {
      moveKeys.clear();
      if (walkState) walkState.lastTick = frameNow;
      return;
    }
    if (walkState) {
      walkState.elapsed += Math.min(0.1, Math.max(0, (frameNow - walkState.lastTick) / 1000));
      walkState.lastTick = frameNow;
      if (walkState.elapsed < walkState.introDuration) {
        const k = 1 - Math.pow(1 - clamp(walkState.elapsed / walkState.introDuration, 0, 1), 3);
        camera.position.lerpVectors(walkState.fromPos, walkState.startPos, k);
        controls.target.lerpVectors(walkState.fromTarget, walkState.startLook, k);
      } else {
        const u = clamp((walkState.elapsed - walkState.introDuration) / walkState.walkDuration, 0, 1);
        const s = sampleWalkthroughParam(walkState.kfs, u);
        walkState.posCurve.getPoint(s, camera.position);
        walkState.lookCurve.getPoint(s, controls.target);

        const nearEntry = camera.position.x < 1.8;
        if (entryDoorPivot) {
          entryDoorTarget = nearEntry ? 1.45 : ENTRY_DOOR_REST;
        }
        const nearPart = walkState.hasPartition && Math.abs(camera.position.x - walkState.partX) < 1.9;
        if (walkState.isFolding && walkState.origFoldTarget === 0) {
          foldTarget = nearPart ? 1 : 0;
        }
        if (partitionDoorPivot) {
          partitionDoorTarget = nearPart ? 1.38 : PARTITION_DOOR_REST;
        }
        if (u >= 1) {
          stopWalkthrough({ returnToPreset: 'overview' });
        }
      }
    } else if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + 0.06);
      const k = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, k);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, k);
      if (camAnim.t >= 1) camAnim = null;
    }
    if (!walkState && moveKeys.size > 0 && dt > 0) {
      camAnim = null;
      if (onCameraInteract) onCameraInteract();
      camera.getWorldDirection(_fwd);
      _fwd.y = 0;
      if (_fwd.lengthSq() < 1e-6) _fwd.set(1, 0, 0);
      _fwd.normalize();
      _right.crossVectors(_fwd, _upVec).normalize();
      _move.set(0, 0, 0);
      if (moveKeys.has('w') || moveKeys.has('arrowup')) _move.add(_fwd);
      if (moveKeys.has('s') || moveKeys.has('arrowdown')) _move.sub(_fwd);
      if (moveKeys.has('d') || moveKeys.has('arrowright')) _move.add(_right);
      if (moveKeys.has('a') || moveKeys.has('arrowleft')) _move.sub(_right);
      if (_move.lengthSq() > 0) {
        const curDist = camera.position.distanceTo(controls.target);
        const speed = clamp(1.8 + curDist * 0.25, 2.0, 4.2);
        _move.normalize().multiplyScalar(speed * dt);
        camera.position.add(_move);
        controls.target.add(_move);
      }
    }
    const camDist = camera.position.distanceTo(controls.target);
    controls.rotateSpeed = clamp(0.32 + camDist * 0.085, 0.35, 0.80);
    if (!walkState && !camAnim) {
      const { length: L, width: W, height: H } = getRoomDims();
      _clampedTarget.set(
        clamp(controls.target.x, -0.5, L + 0.5),
        clamp(controls.target.y, 0.0, H),
        clamp(controls.target.z, -0.5, W + 0.5)
      );
      _targetDelta.subVectors(_clampedTarget, controls.target);
      if (_targetDelta.lengthSq() > 1e-8) {
        controls.target.copy(_clampedTarget);
        camera.position.add(_targetDelta);
      }
    }
    if (Math.abs(foldCurrent - foldTarget) > 0.002) {
      foldCurrent += (foldTarget - foldCurrent) * 0.12;
      applyFoldingState(foldCurrent);
    }
    if (entryDoorPivot && Math.abs(entryDoorAngle - entryDoorTarget) > 0.002) {
      entryDoorAngle += (entryDoorTarget - entryDoorAngle) * 0.12;
      entryDoorPivot.rotation.y = entryDoorAngle;
    }
    if (partitionDoorPivot && Math.abs(partitionDoorAngle - partitionDoorTarget) > 0.002) {
      partitionDoorAngle += (partitionDoorTarget - partitionDoorAngle) * 0.12;
      partitionDoorPivot.rotation.y = partitionDoorAngle;
    }
    if (Math.abs(camera.fov - fovTarget) > 0.05) {
      camera.fov += (fovTarget - camera.fov) * 0.14;
      camera.updateProjectionMatrix();
    }
    if (humanFig) humanFig.visible = humanOn && !walkState;
    controls.update();
    const animating = Boolean(walkState || camAnim || moveKeys.size > 0 || middleZooming
      || Math.abs(foldCurrent - foldTarget) > 0.002
      || (entryDoorPivot && Math.abs(entryDoorAngle - entryDoorTarget) > 0.002)
      || (partitionDoorPivot && Math.abs(partitionDoorAngle - partitionDoorTarget) > 0.002)
      || Math.abs(camera.fov - fovTarget) > 0.05);
    if (animating) wake(250);
    if (middleZooming && !walkState) {
      const curDist = camera.position.distanceTo(controls.target);
      if (lastMiddleDist !== null && curDist < 1.65 && curDist < lastMiddleDist - 0.002) {
        nudgeTargetForward(clamp((lastMiddleDist - curDist) * 1.5, 0.02, 0.35));
      }
      lastMiddleDist = curDist;
    }
    if (frameNow < wakeUntil || frameNow - lastRenderTime > 500) {
      lastRenderTime = frameNow;
      renderer.render(scene, camera);
    }
  }
  animate();

  const api = {
    sync({ config, preset, showElectrical3D, groups = null }) {
      const rebuildAll = !groups;
      const presetChanged = Boolean(preset && preset.id !== lastPresetId);
      if (preset) lastPresetId = preset.id;
      lastConfig = config;
      lastPreset = preset;
      if (presetChanged || rebuildAll || groups.partition || groups.room) stopWalkthrough();

      if (rebuildAll || groups.room) {
        const res = rebuildRoom(THREE, {
          roomGroup, config, preset, textures, sharedMats, currentTheme, windowViewReady, windowBounce
        });
        windowGlassMatRef = res.windowGlassMatRef;
        windowBackdropMatRef = res.windowBackdropMatRef;
        wallMatRef = res.wallMatRef;
        liningMatRef = res.liningMatRef;
        ceilingMatRef = res.ceilingMatRef;
        entryDoorPivot = res.entryDoorPivot;
        entryDoorAngle = ENTRY_DOOR_REST;
        entryDoorTarget = ENTRY_DOOR_REST;
      }
      if (rebuildAll || groups.partition) {
        const pRes = rebuildPartition(THREE, { partGroup, config, preset, textures });
        foldingPanels = pRes.foldingPanels;
        foldTarget = pRes.foldTarget;
        partWallMatRef = pRes.partWallMatRef;
        partitionDoorPivot = pRes.partitionDoorPivot;
        partitionDoorAngle = PARTITION_DOOR_REST;
        partitionDoorTarget = PARTITION_DOOR_REST;
        if (presetChanged) foldCurrent = foldTarget;
        applyFoldingState(foldCurrent);
      }
      if (rebuildAll || groups.furniture) {
        rebuildFurniture(preset);
      }
      if (rebuildAll || groups.electrical) {
        rebuildElectrical(THREE, { elecGroup, config, preset, showElectrical3D });
      }
      if (rebuildAll || groups.pendants) {
        const pendRes = rebuildPendants(THREE, { pendantGroup, config, preset });
        pendantActive = pendRes.pendantActive;
        pendantCoords = pendRes.pendantCoords;
        ledCoveActive = Boolean(pendRes.ledCoveActive);
        ledCoveSpan = pendRes.ledCoveSpan || null;
      }
      applyLighting();
    },
    setWallColor(hex) {
      const col = hex || '#E8E2D5';
      if (wallMatRef) wallMatRef.color.set(col);
      if (liningMatRef) liningMatRef.color.set(col);
      if (ceilingMatRef) ceilingMatRef.color.set(col);
      if (partWallMatRef) partWallMatRef.color.set(col);
    },
    updateFurnitureTransform,
    setCameraPreset,
    startWalkthrough,
    stopWalkthrough,
    toggleWalkthrough,
    isWalkthroughActive,
    setLensFov,
    setTheme,
    setHuman,
    resize
  };
  // Any external call (sync, theme, camera preset, resize...) wakes the renderer.
  for (const key of Object.keys(api)) {
    const fn = api[key];
    if (typeof fn !== 'function') continue;
    api[key] = (...args) => {
      wake(1500);
      return fn(...args);
    };
  }
  return api;
}
