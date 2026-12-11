import { TUTORIAL_SEEN_KEY } from './constants.js';
import { $, clamp } from './utils.js';

const TOUR_STEPS = [
  {
    selector: '.sidebar',
    placement: 'right',
    title: 'Pick a Layout',
    body: 'Switch templates, room presets, dividers, and finishes here.'
  },
  {
    selector: '#pane-2d',
    placement: 'right',
    title: 'Arrange in 2D',
    body: 'Drag furniture to move, click to edit, and press <kbd>R</kbd> to rotate or <kbd>Del</kbd> to remove.'
  },
  {
    selector: '#pane-3d',
    placement: 'left',
    title: 'Explore in 3D',
    body: 'Drag to orbit, scroll or WASD to move, double-click to focus, or click Walk below.'
  },
  {
    selector: '.topbar-right',
    placement: 'bottom',
    title: 'Save & Share',
    body: 'Copy a share link, save proposals, or switch to Engineer mode for electrical and PDF plans.'
  }
];

let activeIndex = -1;
let boundResize = false;

function isTouchOrMobile() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 860px), (pointer: coarse)').matches;
}

function markTutorialSeen() {
  try {
    localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
  } catch {
    // Ignore storage issues
  }
}

function isVisibleTarget(el) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8;
}

function positionTour() {
  const root = $('tour-root');
  if (!root || activeIndex < 0) return;
  const step = TOUR_STEPS[activeIndex];
  const target = document.querySelector(step.selector);
  const spotlight = root.querySelector('.tour-spotlight');
  const card = root.querySelector('.tour-card');
  if (!spotlight || !card) return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 6;
  const cardW = card.offsetWidth || 290;
  const cardH = card.offsetHeight || 150;

  if (!isVisibleTarget(target)) {
    spotlight.classList.add('hidden');
    card.style.left = `${Math.round((vw - cardW) / 2)}px`;
    card.style.top = `${Math.round((vh - cardH) / 2)}px`;
    return;
  }

  const rect = target.getBoundingClientRect();
  spotlight.classList.remove('hidden');
  spotlight.style.left = `${Math.max(4, rect.left - pad)}px`;
  spotlight.style.top = `${Math.max(4, rect.top - pad)}px`;
  spotlight.style.width = `${Math.min(vw - 8, rect.width + pad * 2)}px`;
  spotlight.style.height = `${Math.min(vh - 8, rect.height + pad * 2)}px`;

  const gap = 14;
  let left = (vw - cardW) / 2;
  let top = (vh - cardH) / 2;

  if (step.placement === 'right' && rect.right + gap + cardW <= vw - 12) {
    left = rect.right + gap;
    top = rect.top + Math.min(36, Math.max(0, (rect.height - cardH) / 2));
  } else if (step.placement === 'left' && rect.left - gap - cardW >= 12) {
    left = rect.left - gap - cardW;
    top = rect.top + Math.min(36, Math.max(0, (rect.height - cardH) / 2));
  } else if (step.placement === 'bottom' && rect.bottom + gap + cardH <= vh - 12) {
    left = rect.right - cardW;
    top = rect.bottom + gap;
  } else if (rect.top - gap - cardH >= 12) {
    left = rect.left + (rect.width - cardW) / 2;
    top = rect.top - gap - cardH;
  }

  card.style.left = `${Math.round(clamp(left, 12, vw - cardW - 12))}px`;
  card.style.top = `${Math.round(clamp(top, 12, vh - cardH - 12))}px`;
}

function closeTutorial() {
  const root = $('tour-root');
  activeIndex = -1;
  markTutorialSeen();
  if (root) {
    root.classList.add('hidden');
    root.innerHTML = '';
  }
}

function renderStep(idx) {
  const root = $('tour-root');
  if (!root) return;
  activeIndex = clamp(idx, 0, TOUR_STEPS.length - 1);
  const step = TOUR_STEPS[activeIndex];
  const isLast = activeIndex === TOUR_STEPS.length - 1;
  const touch = isTouchOrMobile();
  let body = step.body;
  if (touch && step.selector === '#pane-2d') {
    body = 'Drag furniture to move, or tap an item to rotate, edit, or delete.';
  } else if (touch && step.selector === '#pane-3d') {
    body = 'Drag to orbit, pinch to zoom, or use the camera dock below to jump inside.';
  }

  const dots = TOUR_STEPS.map((_, i) =>
    `<span class="tour-dot${i === activeIndex ? ' active' : ''}"></span>`
  ).join('');

  root.innerHTML = `
    <div class="tour-backdrop"></div>
    <div class="tour-spotlight"></div>
    <div class="tour-card" role="dialog" aria-modal="true" aria-label="${step.title}">
      <div class="tour-head">
        <div class="tour-dots" aria-label="Step ${activeIndex + 1} of ${TOUR_STEPS.length}">${dots}</div>
        <button type="button" class="tour-close" aria-label="Close guide" title="Close (Esc)">×</button>
      </div>
      <h4 class="tour-title">${step.title}</h4>
      <p class="tour-body">${body}</p>
      <div class="tour-footer">
        <button type="button" class="btn btn-xs" id="tour-skip">Skip</button>
        <div class="tour-nav">
          ${activeIndex > 0 ? '<button type="button" class="btn btn-xs" id="tour-prev">Back</button>' : ''}
          <button type="button" class="btn btn-xs btn-primary" id="tour-next">${isLast ? 'Got it' : 'Next'}</button>
        </div>
      </div>
    </div>
  `;

  root.classList.remove('hidden');

  root.querySelector('.tour-backdrop').addEventListener('click', closeTutorial);
  root.querySelector('.tour-close').addEventListener('click', closeTutorial);
  $('tour-skip').addEventListener('click', closeTutorial);
  const prevBtn = $('tour-prev');
  if (prevBtn) prevBtn.addEventListener('click', () => renderStep(activeIndex - 1));
  $('tour-next').addEventListener('click', () => {
    if (isLast) closeTutorial();
    else renderStep(activeIndex + 1);
  });

  requestAnimationFrame(positionTour);
}

function onTourKeydown(e) {
  if (activeIndex < 0) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeTutorial();
  } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
    e.preventDefault();
    if (activeIndex >= TOUR_STEPS.length - 1) closeTutorial();
    else renderStep(activeIndex + 1);
  } else if (e.key === 'ArrowLeft' && activeIndex > 0) {
    e.preventDefault();
    renderStep(activeIndex - 1);
  }
}

export function startTutorial({ force = false } = {}) {
  if (!force) {
    try {
      if (localStorage.getItem(TUTORIAL_SEEN_KEY)) return;
    } catch {
      // Proceed if storage unavailable
    }
  }
  if (!boundResize) {
    boundResize = true;
    window.addEventListener('resize', positionTour);
    window.addEventListener('keydown', onTourKeydown);
  }
  renderStep(0);
}

export function initTutorial() {
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches) return;
  try {
    if (localStorage.getItem(TUTORIAL_SEEN_KEY)) return;
  } catch {
    return;
  }
  setTimeout(() => startTutorial({ force: false }), 450);
}
