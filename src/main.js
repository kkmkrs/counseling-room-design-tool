import { THEME_STORAGE_KEY, CONTRACTOR_LANG_STORAGE_KEY, SNAPSHOT_AUTHOR_KEY } from './constants.js';
import { $, showToast } from './utils.js';
import { state, loadConfig, getActivePreset, setDirty, updateHistoryButtons } from './state.js';
import { setupPlanInteraction } from './plan2d.js';
import { loadSnapshots, renderSnapshotsUI } from './snapshots.js';
import { parseShareFromHash, applySharedPayload } from './share.js';
import { initTutorial } from './tutorial.js';
import {
  refreshAll,
  selectItem,
  switchTab,
  setTheme,
  setContractorLang,
  setStage,
  setPlacementType,
  isMobileViewport,
  setSidebarCollapsed,
  setViewMode,
  updateWalkthroughButton,
  bindUIEvents
} from './ui.js';
import { createViewer3D } from './viewer3d/index.js';
import { syncHumanTo3D } from './scale-human.js';

async function initViewer3D() {
  if (state.viewer3d || !state.config) return;
  try {
    const THREE = await import('three');
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
    let Reflector = null;
    try {
      ({ Reflector } = await import('three/addons/objects/Reflector.js'));
    } catch (e) {
      console.warn('Reflector addon unavailable, using metallic mirror fallback:', e);
    }

    state.viewer3d = createViewer3D(THREE, OrbitControls, $('viewer-3d-container'), {
      Reflector,
      onSelect: (kind, id) => {
        selectItem(kind, id);
        switchTab('inspector');
      },
      onCameraInteract: () => {
        document.querySelectorAll('#cam-presets button[data-cam]').forEach((b) => b.classList.remove('active'));
      },
      onWalkthroughChange: updateWalkthroughButton
    });
    state.viewer3d.sync({
      config: state.config,
      preset: getActivePreset(),
      showElectrical3D: state.stage === 'engineer' && state.layers.electrical3d
    });
    if (state.viewer3d.setTheme) state.viewer3d.setTheme(state.theme);
    syncHumanTo3D();
  } catch (err) {
    console.warn('3D viewer failed to load or initialize:', err);
    const fb = $('viewer-3d-fallback');
    if (fb) fb.classList.remove('hidden');
  }
}

async function handleShareHash(isStartup = false) {
  const shared = await parseShareFromHash(location.hash);
  if (!shared) return false;
  if (!applySharedPayload(shared)) return false;
  if (!isStartup) {
    refreshAll({ inspector: true, dirty: false });
  }
  showToast(`Opened shared layout: "${shared.name || 'Shared Layout'}"`, 'success');
  return true;
}

async function init() {
  try {
    await loadConfig();
    await loadSnapshots();
    const openedShare = await handleShareHash(true);

    let savedTheme = 'light';
    let savedLang = 'en';
    try {
      const savedAuthor = localStorage.getItem(SNAPSHOT_AUTHOR_KEY);
      if (savedAuthor && $('snap-author')) $('snap-author').value = savedAuthor;
      const t = localStorage.getItem(THEME_STORAGE_KEY);
      if (t === 'light' || t === 'dark') savedTheme = t;
      const cl = localStorage.getItem(CONTRACTOR_LANG_STORAGE_KEY);
      if (cl === 'en' || cl === 'el') savedLang = cl;
    } catch {
      // Ignore storage errors
    }

    bindUIEvents();
    setupPlanInteraction({
      onRefresh: (opts) => refreshAll(opts),
      onSelectItem: (kind, id, opts) => selectItem(kind, id, opts),
      onSwitchTab: (tab) => {
        switchTab(tab);
        if (tab === 'inspector') setSidebarCollapsed(false);
      },
      onCancelPlacement: () => setPlacementType(null)
    });
    renderSnapshotsUI(() => refreshAll({ inspector: true, dirty: true }));
    setDirty(false);
    updateHistoryButtons();
    setContractorLang(savedLang, { persist: false });
    setTheme(savedTheme, { persist: false });
    setStage('design');
    if (isMobileViewport()) {
      setSidebarCollapsed(true);
      setViewMode('3d');
    }
    if (!openedShare) initTutorial();

    window.addEventListener('hashchange', () => {
      handleShareHash(false);
    });

    await initViewer3D();
  } catch (err) {
    console.error('Studio startup error:', err);
    const banner = $('app-banner');
    if (banner) {
      banner.textContent = 'Startup error: ' + err.message;
      banner.classList.remove('hidden');
    }
  }
}

init();
