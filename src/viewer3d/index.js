import { clamp } from '../utils.js';
import {
  createTerrazzoTexture,
  createWoodTexture,
  createFrostedGlassTexture,
  createGlassBrickTexture,
  createNightCityTexture,
  createSharedMaterials,
  disposeGroup
} from './textures.js';
import { buildFurnitureMesh } from './furniture.js';
import { rebuildRoom, rebuildPartition, rebuildPendants, rebuildElectrical } from './room.js';

export function createViewer3D(THREE, OrbitControls, container, { onSelect, onCameraInteract, Reflector } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(document.body.dataset.theme === 'dark' ? '#081313' : '#e6efec');

  const width = container.clientWidth || 600;
  const height = container.clientHeight || 480;
  const camera = new THREE.PerspectiveCamera(74, width / height, 0.05, 60);
  camera.position.set(0.15, 8.1, -0.25);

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
  controls.target.set(4.1, 0.5, 2.0);
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.addEventListener('start', () => {
    camAnim = null;
    if (onCameraInteract) onCameraInteract();
  });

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

  const roomGroup = new THREE.Group();
  const furnGroup = new THREE.Group();
  const elecGroup = new THREE.Group();
  const partGroup = new THREE.Group();
  const pendantGroup = new THREE.Group();
  scene.add(roomGroup, furnGroup, elecGroup, partGroup, pendantGroup);

  const textures = {
    terrazzoTex: createTerrazzoTexture(THREE),
    oakTex: createWoodTexture(THREE, '#bd9062', '#8f653c'),
    birchTex: createWoodTexture(THREE, '#dfd0b7', '#bda888'),
    frostedTex: createFrostedGlassTexture(THREE),
    brickTex: createGlassBrickTexture(THREE),
    nightCityTex: createNightCityTexture(THREE)
  };
  const sharedMats = createSharedMaterials(THREE);

  let currentTheme = document.body.dataset.theme === 'dark' ? 'dark' : 'light';
  let pendantActive = false;
  let pendantCoords = { frontX: 2.5, backX: 6.7, y: 2.12, z: 1.61 };
  let windowGlassMatRef = null;
  let nightBackdropMesh = null;
  let wallMatRef = null;
  let liningMatRef = null;
  let partWallMatRef = null;
  let floorLampItems = [];
  let activeMirrors = [];

  let foldingPanels = [];
  let foldTarget = 0;
  let foldCurrent = 0;
  let lastPresetId = null;
  let camAnim = null;
  let fovTarget = 74;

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
        windowGlassMatRef.opacity = 0.42;
      }
      if (nightBackdropMesh) nightBackdropMesh.visible = true;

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
        windowGlassMatRef.opacity = 0.32;
      }
      if (nightBackdropMesh) nightBackdropMesh.visible = false;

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
    let smallLightCount = 0;
    for (const item of preset.furniture || []) {
      const mesh = buildFurnitureMesh(THREE, item, sharedMats, Reflector);
      if (mesh.userData && Array.isArray(mesh.userData.mirrors)) {
        activeMirrors.push(...mesh.userData.mirrors);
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
    return true;
  }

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

  function setCameraPreset(name) {
    const presets = {
      overview: { pos: [0.15, 8.1, -0.25], target: [4.1, 0.5, 2.0] },
      door: { pos: [0.55, 1.6, 0.95], target: [6.4, 1.05, 1.6] },
      counseling: { pos: [5.35, 1.55, 2.45], target: [7.15, 0.85, 1.25] },
      workspace: { pos: [4.55, 1.65, 2.45], target: [1.85, 0.8, 1.05] },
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
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);

  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden || container.clientWidth === 0 || container.clientHeight === 0) {
      return;
    }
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
    sync({ config, preset, showElectrical3D, groups = null }) {
      const rebuildAll = !groups;
      const presetChanged = Boolean(preset && preset.id !== lastPresetId);
      if (preset) lastPresetId = preset.id;

      if (rebuildAll || groups.room) {
        const res = rebuildRoom(THREE, {
          roomGroup, config, preset, textures, sharedMats, currentTheme, windowBounce
        });
        windowGlassMatRef = res.windowGlassMatRef;
        nightBackdropMesh = res.nightBackdropMesh;
        wallMatRef = res.wallMatRef;
        liningMatRef = res.liningMatRef;
      }
      if (rebuildAll || groups.partition) {
        const pRes = rebuildPartition(THREE, { partGroup, config, preset, textures });
        foldingPanels = pRes.foldingPanels;
        foldTarget = pRes.foldTarget;
        partWallMatRef = pRes.partWallMatRef;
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
      }
      applyLighting();
    },
    setWallColor(hex) {
      const col = hex || '#E8E2D5';
      if (wallMatRef) wallMatRef.color.set(col);
      if (liningMatRef) liningMatRef.color.set(col);
      if (partWallMatRef) partWallMatRef.color.set(col);
    },
    updateFurnitureTransform,
    setCameraPreset,
    setLensFov,
    setTheme,
    resize
  };
}
