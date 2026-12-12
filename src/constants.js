export const SVG_NS = 'http://www.w3.org/2000/svg';
export const SCALE = 100; // 1 meter = 100 SVG units
export const ML = 96;
export const MT = 88;
export const MR = 96;
export const MB = 108;

export const SURFACE_LAMP_TYPES = ['desk', 'credenza', 'coffee-table', 'bookshelf'];

export const ELEC_CATALOG = {
  DP: { label: '2× Power Outlet', labelEl: 'Διπλή Πρίζα Σούκο', defaultAff: 0.3, prefix: 'E', defaultCircuit: 'P-NEW' },
  SP: { label: '1× Power Outlet', labelEl: 'Μονή Πρίζα Σούκο', defaultAff: 0.3, prefix: 'E', defaultCircuit: 'P-NEW' },
  NET: { label: 'Data / RJ45', labelEl: 'Δίκτυο Cat6 (RJ45)', defaultAff: 0.3, prefix: 'N', defaultCircuit: 'DATA' },
  TV: { label: 'TV / Media Box', labelEl: 'Παροχή TV / Media', defaultAff: 1.4, prefix: 'TV', defaultCircuit: 'P-FRONT' },
  SW1: { label: '1-Way Switch', labelEl: 'Απλός Διακόπτης', defaultAff: 1.15, prefix: 'S', defaultCircuit: 'L-NEW' },
  SW2: { label: 'Dimmer / 2-Way Switch', labelEl: 'Αλε-Ρετούρ / Ντίμερ', defaultAff: 1.15, prefix: 'S', defaultCircuit: 'L-NEW' },
  CL: { label: 'Ceiling Light Point', labelEl: 'Φωτιστικό Οροφής', defaultAff: 2.93, prefix: 'L', defaultCircuit: 'L-NEW' },
  LED: { label: 'Indirect LED Cove', labelEl: 'Κρυφός Φωτισμός LED', defaultAff: 2.67, prefix: 'LED', defaultCircuit: 'L-BACK' },
  WL: { label: 'Wall Sconce', labelEl: 'Απλίκα Τοίχου', defaultAff: 1.85, prefix: 'WL', defaultCircuit: 'L-BACK' },
  AC: { label: 'AC Dedicated Spur', labelEl: 'Γραμμή A/C 16A', defaultAff: 2.35, prefix: 'AC', defaultCircuit: 'AC-DED' },
  INT: { label: 'Intercom / Entry Stub', labelEl: 'Θυροτηλέφωνο', defaultAff: 1.35, prefix: 'INT', defaultCircuit: 'LOW-V' }
};

export const FURNITURE_DEFAULTS = {
  desk: { label: 'Workspace Desk', w: 1.4, d: 0.7, h: 0.75, color: '#C49A6C' },
  'modular-chair': { label: 'Modular Chair', w: 0.54, d: 0.54, h: 0.82, color: '#6E7F74' },
  'office-chair': { label: 'Task Chair', w: 0.6, d: 0.6, h: 0.95, color: '#434A52' },
  sofa: { label: 'Client Sofa', w: 1.75, d: 0.85, h: 0.82, color: '#B8A99A' },
  armchair: { label: 'Counseling Armchair', w: 0.8, d: 0.82, h: 0.85, color: '#6E7F74' },
  'guest-chair': { label: 'Welcome Chair', w: 0.65, d: 0.65, h: 0.8, color: '#7E8C7D' },
  'coffee-table': { label: 'Coffee / Side Table', w: 0.7, d: 0.7, h: 0.45, color: '#B68D65' },
  bookshelf: { label: 'Bookcase & Storage', w: 0.9, d: 0.36, h: 1.95, color: '#C49A6C' },
  wardrobe: { label: 'Storage Wardrobe', w: 0.95, d: 0.5, h: 2.1, color: '#EDEAE2' },
  credenza: { label: 'Console / Credenza', w: 1.1, d: 0.42, h: 0.85, color: '#C49A6C' },
  plant: { label: 'Potted Plant', w: 0.42, d: 0.42, h: 1.3, color: '#4F7754' },
  'floor-lamp': { label: 'Floor Lamp', w: 0.38, d: 0.38, h: 1.62, color: '#E6B87A' },
  rug: { label: 'Area Rug', w: 2.2, d: 1.9, h: 0.015, color: '#D6CBB9' },
  'acoustic-panel': { label: 'Framed Acoustic Art', w: 1.4, d: 0.04, h: 1.0, color: '#D8CFC2' },
  curtain: { label: 'Curtain & Rod', w: 2.68, d: 0.14, h: 2.75, color: '#E8DFD3' }
};

export const WALL_FEATURE_VARIANTS = {
  art: 'Framed Acoustic Art',
  whiteboard: 'Whiteboard',
  tv: 'TV / Display Screen',
  mirror: 'Framed Wall Mirror'
};

export const CHAIR_VARIANTS = {
  'scandi-oak': 'Sculpted Bent-Oak + Cushion',
  'shell-upholstered': 'Upholstered Tub Chair',
  'stacking-wood': 'Minimal Stacking Studio Chair',
  'ergo-mesh': 'Compact Ergonomic Mesh Task'
};

export const SOFA_VARIANTS = {
  tailored: 'Tailored',
  rounded: 'Rounded',
  armless: 'Armless'
};

export const COFFEE_TABLE_VARIANTS = {
  rect: 'Rectangle',
  round: 'Round',
  oval: 'Oval'
};

export const DESK_VARIANTS = {
  rect: '4-Leg Straight',
  'rounded-pedestal': 'Rounded + Center Leg'
};

export const BOOKSHELF_VARIANTS = {
  cabinet: 'Closed Cabinet',
  open: 'Open (4 Pillars)'
};

export const CURTAIN_DRAPE_STATES = {
  parted: 'Parted',
  open: 'Open',
  single: 'One Side',
  closed: 'Closed'
};

export const CURTAIN_PART_FITS = {
  'clear-door': 'Clear Door',
  full: 'Full Wall'
};

export const CURTAIN_FABRICS = {
  opaque: 'Soft Blackout',
  sheer: 'Sheer Linen'
};

export const FURNITURE_COLOR_SWATCHES = [
  { color: '#6E7F74', title: 'Sage Green' },
  { color: '#B8A99A', title: 'Warm Oatmeal' },
  { color: '#B57A5E', title: 'Terracotta' },
  { color: '#C49A6C', title: 'Natural Oak' },
  { color: '#7A573B', title: 'Walnut' },
  { color: '#434A52', title: 'Charcoal' },
  { color: '#D8CFC2', title: 'Soft Linen' },
  { color: '#4F6578', title: 'Slate Blue' }
];

export const DESK_INSIGHTS = {
  'coaching-wall': 'Two side-by-side desks along the straight wall preserve a 1.1+ m clear spine from the door, with softly angled welcome seats near the tea station for low-stress arrival.',
  'welcome-reception': 'Opens into a warm welcome lounge first, keeps a straight >1.05 m corridor to the counseling door, and anchors the L-reception desk at the threshold with a clear staff walk-in gap behind it.',
  'art-craft-island': 'Joins both desks into a shared studio island rotated along the room length, giving all 4 creators >65 cm chair pull-back clearance and central reach for art materials.',
  'workshop-6': 'Aligns both desks end-to-end into an elongated workshop table so 6 participants sit with generous wall clearance behind every chair.'
};

export const THEME_STORAGE_KEY = 'counseling_room_theme_v2';
export const SNAPSHOT_STORAGE_KEY = 'counseling_room_snapshots_v1';
export const SNAPSHOT_AUTHOR_KEY = 'counseling_room_author_v1';
export const LOCAL_CONFIG_STORAGE_KEY = 'counseling_room_config_draft_v1';
export const LOCAL_DRAFT_STORAGE_KEY = 'counseling_room_draft_v2';
export const TUTORIAL_SEEN_KEY = 'counseling_room_tour_v1';
export const CONTRACTOR_LANG_STORAGE_KEY = 'counseling_room_contractor_lang_v1';

export const EMPTY_ROOM_PRESET_ID = 'option-0-empty';
export const PROPOSAL_PRESET_ID = 'active-proposal-layout';
export const SHARED_PRESET_ID = 'shared-link-layout';
