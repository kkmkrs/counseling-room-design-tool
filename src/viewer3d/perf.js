// Quality tier: low-power on touch-first, low-core, or low-memory devices.
// Override with ?quality=low|high in the URL or localStorage 'counseling_room_quality'.
function detectLowPower() {
  try {
    const q = new URLSearchParams(window.location.search).get('quality')
      || window.localStorage.getItem('counseling_room_quality');
    if (q === 'low') return true;
    if (q === 'high') return false;
  } catch (_) { /* ignore */ }
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 8;
  const mem = navigator.deviceMemory || 8;
  return Boolean(coarse || cores <= 4 || mem <= 4);
}

export const LOW_POWER = detectLowPower();
