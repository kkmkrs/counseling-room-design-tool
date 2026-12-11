import { ELEC_CATALOG } from './constants.js';
import { escapeHtml } from './utils.js';

export function normalizeContractorLang(lang) {
  return lang === 'el' ? 'el' : 'en';
}

export function tPair(en, el, lang = 'en', { html = false } = {}) {
  const mode = normalizeContractorLang(lang);
  const text = mode === 'el' ? (el || en || '') : (en || '');
  return html ? escapeHtml(text) : text;
}

export function getElecTypeLabel(type, lang = 'en') {
  const meta = ELEC_CATALOG[type];
  if (!meta) return escapeHtml(type || '');
  return tPair(meta.label, meta.labelEl || meta.label, lang, { html: true });
}

const WALL_LABELS = {
  top: { en: 'WALL A (TOP)', el: 'ΤΟΙΧΟΣ A (ΕΠΑΝΩ)' },
  bottom: { en: 'WALL B (BOTTOM)', el: 'ΤΟΙΧΟΣ B (ΚΑΤΩ)' },
  left: { en: 'WALL C (DOOR)', el: 'ΤΟΙΧΟΣ C (ΠΟΡΤΑ)' },
  right: { en: 'WALL D (WINDOW)', el: 'ΤΟΙΧΟΣ D (ΠΑΡΑΘΥΡΟ)' },
  partition: { en: 'PARTITION', el: 'ΔΙΑΧΩΡΙΣΤΙΚΟ' },
  ceiling: { en: 'CEILING', el: 'ΟΡΟΦΗ' }
};

export function getWallLabel(wall, lang = 'en') {
  const key = (wall || '').toLowerCase();
  const entry = WALL_LABELS[key];
  if (!entry) return escapeHtml(String(wall || '').toUpperCase());
  return tPair(entry.en, entry.el, lang, { html: true });
}

export function getStatusLabel(status, lang = 'en') {
  if (status === 'existing') {
    return tPair('existing', 'ΥΦΙΣΤ.', lang);
  }
  return tPair('new', 'ΝΕΟ', lang);
}

export function getWallElevationTitle(wallId, len, partX, lang = 'en') {
  const lStr = Number(len || 0).toFixed(2);
  const pxStr = Number(partX || 0).toFixed(2);
  const titles = {
    top: {
      en: `WALL A — Top Straight Wall (0 → ${lStr} m)`,
      el: `ΤΟΙΧΟΣ A — Επάνω Τοίχος (0 → ${lStr} μ.)`
    },
    bottom: {
      en: `WALL B — Bottom Stepped Wall (0 → ${lStr} m)`,
      el: `ΤΟΙΧΟΣ B — Κάτω Τοίχος Κολόνες (0 → ${lStr} μ.)`
    },
    left: {
      en: `WALL C — Left Door Wall (0 → ${lStr} m)`,
      el: `ΤΟΙΧΟΣ C — Τοίχος Πόρτας (0 → ${lStr} μ.)`
    },
    right: {
      en: `WALL D — Right Window Wall (0 → ${lStr} m)`,
      el: `ΤΟΙΧΟΣ D — Τοίχος Παραθύρου (0 → ${lStr} μ.)`
    },
    partition: {
      en: `WALL E — Interior Partition @ ${pxStr} m (0 → ${lStr} m)`,
      el: `ΤΟΙΧΟΣ E — Διαχωριστικό @ ${pxStr} μ. (0 → ${lStr} μ.)`
    }
  };
  const item = titles[wallId];
  if (!item) return String(wallId || '').toUpperCase();
  return tPair(item.en, item.el, lang);
}

export function getRoomVerifyNote(room, lang = 'en') {
  const L = Number(room.length || 8.61).toFixed(2);
  const sketch = Number(room.straightWallSketched || 8.35).toFixed(2);
  const W = Number(room.width || 3.22).toFixed(2);
  const diffCm = Math.round(Math.abs((room.length || 8.61) - (room.straightWallSketched || 8.35)) * 100);
  const en = room.notes || `VERIFY ON SITE: Stepped bottom wall sums to ${L} m while top straight wall sketch reads ${sketch} m (${diffCm} cm discrepancy). Door wall sums to ${W} m.`;
  const el = `ΕΠΙΤΟΠΙΟΣ ΕΛΕΓΧΟΣ ΜΕ ΛΕΪΖΕΡ: Ο κάτω τοίχος αθροίζει ${L} μ. ενώ ο επάνω ευθύς τοίχος στο σχέδιο γράφει ${sketch} μ. (διαφορά ${diffCm} εκ.). Πλάτος πόρτας: ${W} μ. Επιβεβαιώστε πριν την παραγγελία διαχωριστικού.`;
  return tPair(en, el, lang);
}

export function getContractorStrings(lang = 'en') {
  const mode = normalizeContractorLang(lang);
  const p = (en, el, opts) => tPair(en, el, mode, opts);

  return {
    lang: mode,
    unitCm: mode === 'el' ? 'εκ.' : 'cm',
    elevationsTitle: p('Wall Elevations', 'Όψεις Τοίχων', { html: true }),
    scheduleTitle: p('Electrical Schedule', 'Ηλεκτρολογικός Πίνακας', { html: true }),
    scopeTitle: p('Renovation Scope', 'Τεχνική Περιγραφή Εργασιών', { html: true }),
    furnitureTitle: p('Furniture Guide', 'Οδηγός Επίπλων', { html: true }),
    elevationsSubtitle: (h) => p(`0.00 m – ${h.toFixed(2)} m`, `0.00 μ. – ${h.toFixed(2)} μ.`),
    printButton: p('Print PDF', 'Εκτύπωση PDF'),
    orphanedPartition: p('PARTITION (NO DIVIDER)', 'ΔΙΑΧΩΡΙΣΤΙΚΟ (ΧΩΡΙΣ ΧΩΡΙΣΜΑ)'),
    noElectrical: p('No electrical points defined in this layout.', 'Δεν έχουν οριστεί ηλεκτρολογικά σημεία.'),
    noFurniture: p('No furniture in this baseline preset.', 'Δεν υπάρχουν έπιπλα σε αυτή τη διάταξη.'),
    soundproofBadge: p('  [SOUNDPROOFED: 50mm Rockwool + 2×Gypsum]', '  [ΗΧΟΜΟΝΩΣΗ: 50mm Πετροβάμβακας + 2×Γυψοσανίδα]'),
    doorLabel: p('DOOR', 'ΠΟΡΤΑ'),
    doorElevation: (w, h) => p(`DOOR ${w.toFixed(2)}×${h.toFixed(2)}m`, `ΠΟΡΤΑ ${w.toFixed(2)}×${h.toFixed(2)}μ.`),
    partDoorElevation: (w) => p(`DOOR ${w.toFixed(2)}m`, `ΠΟΡΤΑ ${w.toFixed(2)}μ.`),
    windowElevation: (w, h, sill) => p(
      `WINDOW ${w.toFixed(2)}×${h.toFixed(2)}m (Sill ${sill.toFixed(2)}m)`,
      `ΠΑΡΑΘΥΡΟ ${w.toFixed(2)}×${h.toFixed(2)}μ. (Ποδιά ${sill.toFixed(2)}μ.)`
    ),
    planLabels: {
      soundproofLining: p('SOUNDPROOFING LINING (~7.5 cm)', 'ΗΧΟΜΟΝΩΣΗ (~7.5 εκ.)'),
      acousticCloud: p('ACOUSTIC CLOUD', 'ΠΑΝΕΛ ΟΡΟΦΗΣ'),
      acousticDoor: p('NEW ACOUSTIC DOOR', 'ΗΧΟΜΟΝΩΤΙΚΗ ΠΟΡΤΑ'),
      acousticWindow: p('NEW ACOUSTIC WINDOW', 'ΗΧΟΜΟΝΩΤΙΚΟ ΠΑΡΑΘΥΡΟ')
    },
    scheduleHeaders: [
      p('Code', 'Κωδ.', { html: true }),
      p('Type', 'Τύπος', { html: true }),
      p('Status', 'Κατάστ.', { html: true }),
      p('Wall / Location', 'Τοίχος', { html: true }),
      p('Pos Along Wall', 'Θέση', { html: true }),
      p('Height AFF', 'Ύψος', { html: true }),
      p('Circuit', 'Κύκλωμα', { html: true }),
      p('Contractor Notes', 'Οδηγίες Συνεργείου', { html: true })
    ],
    furnitureHeaders: [
      p('Zone', 'Ζώνη', { html: true }),
      p('Item', 'Έπιπλο', { html: true }),
      p('Size (W × D × H cm)', 'Διαστάσεις (εκ.)', { html: true }),
      p('Ordering & Clearance Guidance', 'Οδηγίες Παραγγελίας & Διέλευσης', { html: true })
    ],
    zones: {
      open: p('Open Room', 'Ενιαίος Χώρος'),
      front: p('Front (Welcome/Desk)', 'Μπροστά (Υποδοχή/Γραφεία)'),
      back: p('Back (Counseling)', 'Πίσω (Συμβουλευτική)')
    },
    scopeBanner: (wallText, cloudsText, dwText) => {
      const en = `Active Acoustic & Opening Scope: Soundproofed walls: ${wallText} • ${cloudsText} • ${dwText}`;
      const el = `Ενεργή Ηχομόνωση & Κουφώματα: Ηχομονωμένοι τοίχοι: ${wallText} • ${cloudsText} • ${dwText}`;
      return p(en, el, { html: true });
    },
    activeScopeParts: {
      none: p('None', 'Κανένας'),
      cloudsOn: p('2× Counseling ceiling acoustic clouds', '2× Πάνελ οροφής συμβουλευτικής'),
      cloudsOff: p('No ceiling clouds', 'Χωρίς πάνελ οροφής'),
      dwOn: p('Acoustic door + double-glazed window', 'Ηχομονωτική πόρτα + διπλό ακουστικό τζάμι'),
      dwOff: p('Existing door/window', 'Υφιστάμενη πόρτα/παράθυρο')
    },
    print: {
      page1Title: (roomName) => p(
        `CONTRACTOR FLOOR & ELECTRICAL PLAN — ${roomName}`,
        `ΚΑΤΟΨΗ & ΗΛΕΚΤΡΟΛΟΓΙΚΟ ΣΧΕΔΙΟ — ${roomName}`
      ),
      layoutPrefix: p('Layout:', 'Διάταξη:'),
      scaleLabel: p('Scale:', 'Κλίμακα:'),
      scaleValue: p('Dimensioned Plan (meters)', 'Διαστασιολογημένη Κάτοψη (μέτρα)'),
      ceilingLabel: p('Ceiling Height:', 'Ύψος Οροφής:'),
      doorLabel: p('Door:', 'Πόρτα:'),
      sillLabel: p('Sill:', 'Ποδιά:'),
      dateLabel: p('Date:', 'Ημερομηνία:'),
      siteCheckLabel: p('SITE CHECK:', 'ΕΠΙΤΟΠΙΟΣ ΕΛΕΓΧΟΣ:'),
      legendTitle: p('Legend (Red = Planned, Gray = Existing):', 'Υπόμνημα (Κόκκινο = Νέο, Γκρι = Υφιστάμενο):'),
      legendItems: [
        p('DP/SP: Power Outlet (30 cm AFF unless noted)', 'DP/SP: Πρίζα Σούκο (+30 εκ. εκτός αν ορίζεται αλλιώς)'),
        p('NET: Dual RJ45 Cat6 Data', 'NET: Διπλή Πρίζα Cat6 (RJ45)'),
        p('TV: TV / Media Box + Ø40 Conduit (140 cm AFF)', 'TV: Παροχή TV + Σπιράλ Ø40 (+140 εκ.)'),
        p('S1/S2: Wall Switch / Dimmer (115 cm AFF)', 'S1/S2: Διακόπτης / Ντίμερ / Αλε-Ρετούρ (+115 εκ.)'),
        (hCm) => p(`L1/L2: Ceiling Light (${hCm} cm AFF)`, `L1/L2: Φωτιστικό Οροφής (+${hCm} εκ.)`),
        p('LED: Indirect Beam LED Cove (267 cm AFF)', 'LED: Κρυφός Φωτισμός LED Δοκαριού (+267 εκ.)'),
        p('AC1/AC2: Dedicated 16A Spur (240 cm AFF)', 'AC1/AC2: Ανεξάρτητη Γραμμή A/C 16A (+240 εκ.)'),
        p('INT: Intercom / Entry Stub (145 cm AFF)', 'INT: Θυροτηλέφωνο / Είσοδος (+145 εκ.)')
      ],
      page2Title: (presetName) => p(
        `WALL ELEVATIONS, ELECTRICAL SCHEDULE & SCOPE — ${presetName}`,
        `ΟΨΕΙΣ ΤΟΙΧΩΝ, ΗΛΕΚΤΡΟΛΟΓΙΚΟΣ ΠΙΝΑΚΑΣ & ΕΡΓΑΣΙΕΣ — ${presetName}`
      ),
      page2Subtitle: p(
        'Heights shown Above Finished Floor (AFF). Confirm exact switch & partition alignment on site prior to chasing walls.',
        'Τα ύψη μετρώνται από το τελικό δάπεδο (AFF). Επιβεβαιώστε τις θέσεις διακοπτών & διαχωριστικού επί τόπου πριν τα σκαψίματα.'
      ),
      page2Count: p('Page 2 of 3', 'Σελίδα 2 από 3'),
      page3Title: (presetName) => p(
        `FURNITURE ORDERING & SIZING GUIDE — ${presetName}`,
        `ΟΔΗΓΟΣ ΔΙΑΣΤΑΣΕΩΝ & ΠΑΡΑΓΓΕΛΙΑΣ ΕΠΙΠΛΩΝ — ${presetName}`
      ),
      page3Subtitle: (w) => p(
        `Recommended maximum dimensions & clearances tailored to this ${w.toFixed(2)} m wide room.`,
        `Προτεινόμενες μέγιστες διαστάσεις & αποστάσεις διέλευσης για χώρο πλάτους ${w.toFixed(2)} μ.`
      ),
      page3Count: p('Page 3 of 3', 'Σελίδα 3 από 3')
    }
  };
}

export function buildLocalizedScope(room, preset, lang = 'en') {
  const mode = normalizeContractorLang(lang);
  const p = (en, el) => tPair(en, el, mode, { html: true });
  const sp = preset.soundproofing || { walls: [] };
  const part = preset.partition || { type: 'none', x: 5.06 };

  const wallNames = {
    top: { en: 'Top Straight Wall (A)', el: 'Επάνω Ευθύς Τοίχος (A)' },
    bottom: { en: 'Bottom Stepped Wall (B)', el: 'Κάτω Τοίχος Κολόνες (B)' },
    left: { en: 'Left Door Wall (C)', el: 'Αριστερός Τοίχος Πόρτας (C)' },
    right: { en: 'Right Window Wall (D)', el: 'Δεξιός Τοίχος Παραθύρου (D)' }
  };
  const spList = sp.walls || [];
  const activeWallsEn = spList.map((w) => wallNames[w]?.en || w.toUpperCase());
  const activeWallsEl = spList.map((w) => wallNames[w]?.el || w.toUpperCase());

  const dwEn = (sp.doorAcoustic || sp.windowAcoustic)
    ? `Replace window with acoustic laminated double-glazed thermal-break unit (sill ${room.window.sillHeight.toFixed(2)} m); replace entrance door (${room.door.width.toFixed(2)} × ${room.door.height.toFixed(2)} m) with solid-core acoustic door (≥38–42 dB Rw) + automatic drop-down threshold seal & perimeter gaskets.`
    : 'Retain existing entrance door and exterior window (no acoustic replacement selected).';
  const dwEl = (sp.doorAcoustic || sp.windowAcoustic)
    ? `Αντικατάσταση παραθύρου με θερμοδιακοπτόμενο ακουστικό κούφωμα (διπλά ηχομονωτικά τζάμια triplex, ποδιά ${room.window.sillHeight.toFixed(2)} μ.)· αντικατάσταση πόρτας εισόδου (${room.door.width.toFixed(2)} × ${room.door.height.toFixed(2)} μ.) με συμπαγή ηχομονωτική πόρτα (≥38–42 dB Rw), περιμετρικά λάστιχα & αυτόματο ανεμοφράκτη δαπέδου.`
    : 'Διατήρηση υφιστάμενης πόρτας εισόδου και εξωτερικού παραθύρου.';

  const soundEn = [
    activeWallsEn.length
      ? `Install 50 mm high-density rockwool + decoupled resilient channel + double acoustic gypsum board (~7.5 cm build-out) on: ${activeWallsEn.join(', ')}. Use airtight acoustic drywall backboxes (S1, INT1, E9) on Wall C.`
      : 'No wall soundproofing lining selected.',
    sp.ceilingClouds
      ? 'Suspend 2× acoustic ceiling clouds in the counseling zone.'
      : 'No ceiling acoustic clouds selected; rely on soft textiles & framed acoustic art.'
  ].join(' ');
  const soundEl = [
    activeWallsEl.length
      ? `Επένδυση με πετροβάμβακα 50 mm υψηλής πυκνότητας + αντικραδασμικό προφίλ + διπλή ηχομονωτική γυψοσανίδα (~7.5 εκ. πάχος) σε: ${activeWallsEl.join(', ')}. Υποχρεωτικά αεροστεγή ηχομονωτικά κουτιά διακοπτών/πριζών (S1, INT1, E9) στον Τοίχο C.`
      : 'Δεν επιλέχθηκε ηχομονωτική επένδυση τοίχου.',
    sp.ceilingClouds
      ? 'Ανάρτηση 2× ηχοαπορροφητικών πάνελ οροφής στη ζώνη συμβουλευτικής.'
      : 'Χωρίς πάνελ οροφής· ηχοαπορρόφηση με χαλιά, υφάσματα & ακουστικά κάδρα.'
  ].join(' ');

  const px = Number(part.x || 5.06).toFixed(2);
  const dw = Number(part.doorWidth || 0.85).toFixed(2);
  const partInfo = {
    folding: {
      en: `Acoustic bi-fold glass wall at ${px} m (2.50 m max panel height + double-gypsum/rockwool ceiling bulkhead notched tightly to bottom drop beam).`,
      el: `Πτυσσόμενο ηχομονωτικό γυάλινο διαχωριστικό στα ${px} μ. (μέγ. ύψος φύλλων 2.50 μ. + κλειστή μετώπη γυψοσανίδας με πετροβάμβακα έως την πλάκα οροφής, εφαρμοστή στο δοκάρι).`
    },
    'fixed-glass': {
      en: `Floor-to-ceiling acoustic double-glazed partition with ${dw} m acoustic door & drop-down seal at ${px} m.`,
      el: `Σταθερό ηχομονωτικό υαλοστάσιο δαπέδου-οροφής με πόρτα ${dw} μ. και αυτόματο ανεμοφράκτη στα ${px} μ.`
    },
    'glass-brick': {
      en: `Floor-to-ceiling 19×19 cm acoustic glass-brick wall with ${dw} m door at ${px} m (verify slab load capacity with civil engineer).`,
      el: `Τοίχος υαλότουβλων 19×19 εκ. δαπέδου-οροφής με πόρτα ${dw} μ. στα ${px} μ. (επιβεβαίωση αντοχής πλάκας από πολιτικό μηχανικό).`
    },
    none: {
      en: 'No interior zone partition (single open-plan layout).',
      el: 'Χωρίς εσωτερικό διαχωριστικό (ενιαίος χώρος).'
    }
  }[part.type || 'none'];

  const elecEn = 'Per ELOT HD 384: modular Type F Schuko frames (exact module count per schedule), 3×2.5 mm² on 16A MCBs for power & AC, 3×1.5 mm² on 10A for dimmable LED lighting, 30 mA RCD protection, separate conduits for Cat6/HDMI, NO floor chasing in terrazzo, and signed YDE certificate.';
  const elecEl = 'Κατά ΕΛΟΤ HD 384: πρίζες σούκο σε αρθρωτά πλαίσια (ακριβής αριθμός στοιχείων βάσει πίνακα), γραμμές 3×2.5 mm² (16A) για πρίζες & A/C, 3×1.5 mm² (10A) για φωτισμό LED/ντίμερ, ρελέ διαρροής 30 mA, ξεχωριστό σπιράλ για Cat6/HDMI, ΧΩΡΙΣ σκάψιμο στο μωσαϊκό, παράδοση με υπογεγραμμένη ΥΔΕ.';

  const hvacEn = '2-zone quiet inverter multi-split option (<20 dB indoor): AC1 primary unit in Back Zone (7.85 m) + AC2 2nd unit or full pre-installation (16A spur, double-pole isolator, insulated copper & gravity/pumped drain run in corner soffit to exterior window wall) in Front Zone (4.25 m).';
  const hvacEl = 'Δυνατότητα 2 μονάδων A/C multi-split (<20 dB): κύρια μονάδα AC1 στην πίσω ζώνη (7.85 μ.) + 2η μονάδα ή πλήρης προεγκατάσταση AC2 (γραμμή 16A, διπολικός διακόπτης, χαλκοσωλήνες & αποχέτευση σε ψευδοδοκάρι προς τον τοίχο παραθύρου) στη μπροστινή ζώνη (4.25 μ.).';

  const paintEn = 'Protect terrazzo floor with hardboard sheets during chasing; skim & patch all chased walls; prime + 2 coats low-VOC matte emulsion; polish existing terrazzo or install floating acoustic-underlay flooring.';
  const paintEl = 'Προστασία μωσαϊκού δαπέδου με χαρτόνι/νοβοπάν κατά τα σκαψίματα· στοκάρισμα & σπατουλάρισμα τοίχων· αστάρι + 2 χέρια ματ οικολογικό πλαστικό χρώμα· γυάλισμα υφιστάμενου μωσαϊκού.';

  return [
    { category: p('Window & Door Replacement', 'Κουφώματα (Παράθυρο & Πόρτα Εισόδου)'), details: p(dwEn, dwEl) },
    { category: p('Soundproofing & Acoustics', 'Ηχομόνωση & Ακουστική'), details: p(soundEn, soundEl) },
    { category: p('Partition / Folding Wall', 'Εσωτερικό Διαχωριστικό'), details: p(partInfo.en, partInfo.el) },
    { category: p('Electrical & Lighting (ELOT HD 384)', 'Ηλεκτρολογικά & Φωτισμός (ΕΛΟΤ HD 384)'), details: p(elecEn, elecEl) },
    { category: p('HVAC (2-Unit Multi-Split Option)', 'Κλιματισμός (Πρόβλεψη 2 Μονάδων A/C)'), details: p(hvacEn, hvacEl) },
    { category: p('Painting & Terrazzo Protection', 'Ελαιοχρωματισμοί & Προστασία Μωσαϊκού'), details: p(paintEn, paintEl) }
  ];
}
