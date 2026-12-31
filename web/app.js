const D = window.CHARACTER_FORGE;
const $ = id => document.getElementById(id);
const STORAGE = 'human-id-atlas-v1';
const A = Object.fromEntries(D.axes.map(a => [a.id, a]));
const P = Object.fromEntries(D.prototypes.map(p => [p.id, p]));
const MODERN_HAIR = D.hair_modern || {groups: [], lengths: [], styles: []};
const ANCIENT_HAIR = D.hair_ancient || {styles: []};
const POSE = D.pose || {groups: [], categories: [], angles: [], poses: []};
const LEGACY_HAIR_STYLE_MAP = {
  buzz_cut: 25, round_buzz: 25, crew_cut: 26, flat_top: 26, pixie: 31, bob: 109, bob_inward: 73, bob_outward: 75,
  lob: 10, long_straight: 143, curtain_hair: 1, hime_cut: 59, mullet: 98, wolf_cut: 140, layered_medium: 13, feather_cut: 103, princess_cut: 59,
  loose_wave: 105, big_waves: 19, water_waves: 21, french_curl: 17, wool_curl: 23, lazy_curl: 18, wooden_horse_curl: 24,
  high_ponytail: 62, low_ponytail: 150, twin_tails: 91, top_knot: 155, low_knot: 132, double_buns: 156, half_up: 122, claw_clip_updo: 83,
  segmented_ponytail: 126, side_ponytail: 123, slick_back: 97, side_part_short: 106, textured_short: 113, micro_fringe: 30, short_wolf: 8, undercut: 87,
  three_strand_braid: 63, french_braid: 128, dutch_braid: 148, fishtail_braid: 82, side_braid: 171, boxer_braid: 69, close_braid: 89,
  crown_braid: 144, thin_braids: 177, twin_braids: 81, single_braid: 92, lantern_braid: 70, cornrows: 188, box_braids: 64,
};

function freshState() {
  return {
    block: 'BASE', age: 20, gender: 'female', ethnicity: 'east_asian',
    appearance: {base: 'natural', primaryStyle: '', secondaryStyles: []}, alignments: [],
    selected: { iris_color: 'brown', iris_depth: 'dark' }, custom: {}, eyePreset: '', hairEra: 'modern',
    hairFilters: {search: '', gender: 'all', length: 'all', tags: {}}, hairStyle: '', hairAncientStyle: '', ancientFilters: {search: '', gender: 'all'}, hairColor: 'natural_dark_brown', poseId: '', poseAngle: '', poseDisplay: 'line', poseFilters: {search: '', group: 'all', category: 'all'}, headRatio: 7, legProportion: 'balanced',
    proportionMode: 'standard', shortStature: 'proportionate',
    faceIndex: '', presentation: 'unspecified', language: 'zh', outputMode: 'natural', promptDetail: 'detailed', selectedPanel: 'full_front',
    wardrobe: {mode: 'details', outfitId: '', garment_type: '', color_scheme: '', material: '', details: {}, surface: {}, accessories: [], custom: {zh: '', en: ''}},
    shotRange: 'full_body', angle: 'front',
    lens: 'portrait', projection: 'perspective', depth: 'moderate', focus: 'eyes', cameraHeight: 'eye',
    composition: 'centered', aspectRatio: '3:4', lightPattern: 'front_soft',
    temperature: 'neutral_5600', layout: 'single', cardPurpose: 'production', visualStyle: 'realistic', visualStylePreviousProportion: '',
    backgroundType: 'color', backgroundColor: '#808080', backgroundImageMeta: null,
    promptPrefixes: {visualStyle: false, identity: false, framing: false, backgroundLighting: false}, promptSectioned: true,
  };
}
let state = freshState();
let backgroundImageData = '';
let characterCardResult = null;
let characterCardBusy = false;
let cropEditorOpen = false;
let cropGuidesVisible = false;
let activeCropViewId = '';
let generationSettings = {provider: 'seedream-main', tier: '2K'};
let generationServerStatus = {state: 'unknown', model: 'doubao-seedream-5-5-261028', tiers: ['1K', '1.5K', '2K'], apiKeyAvailable: null};
let generationProviders = [];
let generationDefaultProvider = 'seedream-main';
let generationManagerOpen = false;
let providerEditor = null;
let generationHistory = [];
let characterRecordDetailsOpen = false;
let lightingNotice = '';
const BackgroundStore = window.CharacterBackgroundStore || (() => {
  const memory = new Map();
  return {async put(id, value) { memory.set(id, value); }, async get(id) { return memory.get(id) || ''; }, async remove(id) { memory.delete(id); }};
})();
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE) || 'null');
  if (saved) state = Object.assign(freshState(), saved);
} catch (_) {}
state.appearance = Object.assign(freshState().appearance, state.appearance || {});
state.wardrobe = Object.assign(freshState().wardrobe, state.wardrobe || {});
state.wardrobe.details = state.wardrobe.details && typeof state.wardrobe.details === 'object' ? state.wardrobe.details : {};
state.wardrobe.surface = state.wardrobe.surface && typeof state.wardrobe.surface === 'object' ? state.wardrobe.surface : {};
state.wardrobe.custom = Object.assign({zh: '', en: ''}, state.wardrobe.custom || {});
state.wardrobe.accessories = Array.isArray(state.wardrobe.accessories) ? state.wardrobe.accessories : [];
if (!['outfit', 'details'].includes(state.wardrobe.mode)) state.wardrobe.mode = state.wardrobe.outfitId ? 'outfit' : 'details';
state.appearance.secondaryStyles = Array.isArray(state.appearance.secondaryStyles) ? state.appearance.secondaryStyles : [];
state.alignments = Array.isArray(state.alignments) ? state.alignments : [];
if (!D.presentation_spec.layouts.some(layout => layout.id === state.layout)) state.layout = 'single';
if (!D.presentation_spec.projections.some(item => item.id === state.projection)) state.projection = 'perspective';
if (!D.presentation_spec.aspect_ratios.some(item => item.id === state.aspectRatio)) state.aspectRatio = currentLayout().default_aspect_ratio;
if (!['production', 'display'].includes(state.cardPurpose)) state.cardPurpose = 'production';
if (!D.presentation_spec.visual_styles.some(style => style.id === state.visualStyle)) state.visualStyle = 'realistic';
if (state.visualStyle === 'chibi') state.proportionMode = 'chibi';
state.backgroundColor = /^#[0-9a-fA-F]{6}$/.test(state.backgroundColor || '') ? state.backgroundColor.toUpperCase() : '#808080';
state.backgroundType = state.backgroundType === 'image' && state.backgroundImageMeta ? 'image' : 'color';
if (state.backgroundImageMeta && typeof state.backgroundImageMeta !== 'object') state.backgroundImageMeta = null;
state.promptPrefixes = Object.assign({visualStyle: false, identity: false, framing: false, backgroundLighting: false}, state.promptPrefixes || {});
state.promptSectioned = state.promptSectioned !== false;
if (!['detailed', 'brief'].includes(state.promptDetail)) state.promptDetail = 'detailed';
if (state.presentation === 'underwear') state.presentation = 'unspecified';
if (!['unspecified', 'outfit', 'nude'].includes(state.presentation)) state.presentation = 'unspecified';
state.hairEra = state.hairEra === 'ancient' ? 'ancient' : 'modern';
state.hairFilters = Object.assign({search: '', gender: 'all', length: 'all', tags: {}}, state.hairFilters || {});
state.hairFilters.tags = state.hairFilters.tags && typeof state.hairFilters.tags === 'object' ? state.hairFilters.tags : {};
state.hairAncientStyle = state.hairAncientStyle ? String(state.hairAncientStyle) : '';
state.ancientFilters = Object.assign({search: '', gender: 'all'}, state.ancientFilters || {});
state.poseId = state.poseId ? String(state.poseId) : '';
state.poseAngle = state.poseAngle ? String(state.poseAngle) : '';
state.poseDisplay = state.poseDisplay === 'depth' ? 'depth' : 'line';
state.poseFilters = Object.assign({search: '', group: 'all', category: 'all'}, state.poseFilters || {});
if (state.presentation !== 'nude') clearNudeSelections();
function migrateNumericProportions() {
  state.headRatio = Math.min(10, Math.max(2, Math.round(Number(state.headRatio) || 7)));
  if (state.legRatio != null) {
    const ratio = Number(state.legRatio);
    state.legProportion = ratio <= 0.44 ? 'very_short' : ratio < 0.49 ? 'short' : ratio <= 0.52 ? 'balanced' : ratio < 0.58 ? 'long' : 'very_long';
    delete state.legRatio;
  }
}
migrateNumericProportions();
if (state.goal) {
  if (D.appearance_goals.find(goal => goal.id === state.goal && goal.role === 'base')) state.appearance.base = state.goal;
  else if (D.alignment_goals.some(goal => goal.id === state.goal)) state.alignments = [state.goal];
  else state.appearance.primaryStyle = state.goal;
  delete state.goal;
}
function migrateLegacyFaceSelection() {
  if (state.selected.face_shape === 'long_narrow') {
    state.selected.face_shape = 'oblong';
    state.selected.face_length_width = 'long_narrow';
  } else if (state.selected.face_shape === 'broad') {
    state.selected.face_shape = 'square';
    state.selected.face_length_width = 'short_wide';
  }
  if (state.selected.body_shape === 'balanced') state.selected.body_shape = 'rectangle';
  else if (state.selected.body_shape === 'rounded') {
    state.selected.body_shape = 'oval';
    state.selected.body_composition = 'soft';
  } else if (state.selected.body_shape === 'lean') {
    state.selected.body_shape = 'rectangle';
    state.selected.body_composition = 'lean';
  }
  if (state.selected.neck) {
    state.selected.neck = {slender: 'long_slender', average: 'medium_balanced', strong: 'medium_thick'}[state.selected.neck] || state.selected.neck;
  }
  if (state.selected.frame_size) {
    const frame = state.selected.frame_size;
    if (frame === 'small') {
      state.selected.shoulder_width = 'narrow';
      state.selected.arm_build = 'slim';
      state.selected.leg_build = 'slim';
    } else if (frame === 'large') {
      state.selected.shoulder_width = 'broad';
      state.selected.arm_build = 'full';
      state.selected.leg_build = 'full';
    } else state.selected.shoulder_width = 'average';
    delete state.selected.frame_size;
  }
  delete state.selected.bust_hip_relation;
  delete state.selected.torso_curve;
  delete state.selected.bust_projection;
  delete state.custom.bust_projection;
  if (state.selected.chest_volume) {
    if (!state.selected.bust_volume) {
      const chestMigration = {flat: 'flat', thin: 'small', average: 'average', full: 'full', athletic: 'large'};
      state.selected.bust_volume = chestMigration[state.selected.chest_volume] || state.selected.chest_volume;
    }
    delete state.selected.chest_volume;
    delete state.custom.chest_volume;
  }
  if (state.selected.bust_volume === 'broad') state.selected.bust_volume = 'full';
  if (state.selected.bust_volume === 'flat') {
    delete state.selected.breast_shape;
    delete state.selected.breast_firmness;
  }
  if (state.selected.breast_shape === 'conical' && ['full', 'large'].includes(state.selected.bust_volume)) {
    delete state.selected.bust_volume;
  }
  if (state.selected.body_composition === 'soft') state.selected.body_composition = 'rounded';
  if (state.selected.body_composition === 'athletic') {
    state.selected.body_composition = 'average';
    state.selected.muscle_definition = 'defined';
  }
  for (const axisId of ['arm_build', 'leg_build']) {
    if (state.selected[axisId] === 'full') state.selected[axisId] = 'thick';
    else if (state.selected[axisId] === 'muscular') {
      state.selected[axisId] = 'thick';
      if (!state.selected.muscle_definition) state.selected.muscle_definition = 'defined';
    }
  }
  const lipShapeMigration = {
    balanced: 'standard',
    round: 'leaf_shaped',
    small_defined: 'pouty',
    heart_shaped: 'petal',
    bow_shaped: 'm_shaped',
    defined_bow: 'm_shaped',
    upper_thin_lower_full: 'standard',
    fuller_upper: 'standard',
    fuller_lower: 'standard',
  };
  if (state.selected.lip_shape === 'slightly_protruding') {
    state.selected.lip_projection = state.selected.lip_projection || 'slightly_protruding';
    delete state.selected.lip_shape;
  } else if (state.selected.lip_shape === 'full_protruding') {
    state.selected.lip_projection = state.selected.lip_projection || 'protruding';
    state.selected.lip_shape = 'full';
  } else if (lipShapeMigration[state.selected.lip_shape]) {
    state.selected.lip_shape = lipShapeMigration[state.selected.lip_shape];
  }
  if (state.selected.lip_shape === 'smiling') {
    if (state.selected.mouth_corners && state.selected.mouth_corners !== 'upturned') delete state.selected.lip_shape;
    else state.selected.mouth_corners = 'upturned';
  }
}
migrateLegacyFaceSelection();
function migrateLegacySkinSelection() {
  const selected = state.selected;
  const oldTone = selected.skin_depth;
  const oldUndertone = selected.skin_undertone;
  if (oldTone || oldUndertone) {
    const depthMap = { light: 'fair', medium: 'light_beige', medium_deep: 'bronze', deep: 'deep_brown' };
    let tone = depthMap[oldTone];
    if (oldUndertone === 'olive' && ['light', 'medium', 'medium_deep'].includes(oldTone)) tone = 'olive';
    else if (oldUndertone === 'warm' && oldTone === 'light') tone = 'ivory';
    else if (oldUndertone === 'warm' && oldTone === 'medium') tone = 'wheat';
    else if (oldUndertone === 'olive' && !oldTone) tone = 'olive';
    if (tone && !selected.skin_tone) selected.skin_tone = tone;
    if (oldUndertone === 'ruddy') selected.skin_complexion = selected.skin_complexion || 'rosy';
    else if (oldUndertone === 'sallow') selected.skin_complexion = selected.skin_complexion || 'sallow';
    delete selected.skin_depth;
    delete selected.skin_undertone;
  }
  if (selected.skin_pores === 'visible_oily') selected.skin_pores = 'visible';
  else if (selected.skin_pores === 'rough') selected.skin_pores = 'enlarged';
  if (isFantasySkinTone(selected.skin_tone)) {
    delete selected.skin_complexion;
    delete state.custom.skin_complexion;
  }
  if (selected.translucency === 'opaque' && ['faint', 'visible'].includes(selected.vein_visibility)) selected.translucency = 'high';
}
migrateLegacySkinSelection();
function migrateLegacyHairSelection() {
  const selected = state.selected;
  ['hair_texture', 'hair_curl', 'hair_color', 'hair_color_alt', 'hair_dye', 'hair_length', 'hair_strand', 'hair_volume',
   'hair_bangs', 'hair_parting', 'hair_sidelocks', 'hair_accessory', 'bun_position'].forEach(axisId => {
    delete selected[axisId];
    delete state.custom[axisId];
  });
  if (state.hairStyle && !findModernHair(state.hairStyle)) {
    const mapped = LEGACY_HAIR_STYLE_MAP[state.hairStyle];
    state.hairStyle = mapped && findModernHair(mapped) ? String(mapped) : '';
  }
  if (state.hairStyle && !findModernHair(state.hairStyle)) state.hairStyle = '';
  if (state.hairAncientStyle && !findAncientHair(state.hairAncientStyle)) state.hairAncientStyle = '';
  if (state.ancientFilters && typeof state.ancientFilters !== 'object') state.ancientFilters = {search: '', gender: 'all'};
  if (state.ancientFilters && typeof state.ancientFilters.search !== 'string') state.ancientFilters.search = '';
  if (state.ancientFilters && !['all', 'female', 'male'].includes(state.ancientFilters.gender)) state.ancientFilters.gender = 'all';
  if (state.poseId && !findPose(state.poseId)) state.poseId = '';
  if (state.poseId && (!state.poseAngle || !(selectedPose() || {}).angles || !selectedPose().angles[state.poseAngle])) {
    const p = selectedPose();
    state.poseAngle = p && p.angles ? (p.default_angle && p.angles[p.default_angle] ? p.default_angle : Object.keys(p.angles)[0] || '') : '';
  }
  if (!state.poseFilters || typeof state.poseFilters !== 'object') state.poseFilters = {search: '', group: 'all', category: 'all'};
  if (typeof state.poseFilters.search !== 'string') state.poseFilters.search = '';
  if (typeof state.poseFilters.group !== 'string') state.poseFilters.group = 'all';
  if (typeof state.poseFilters.category !== 'string') state.poseFilters.category = 'all';
  if (!['line', 'depth'].includes(state.poseDisplay)) state.poseDisplay = 'line';
  if (!findHairColor(state.hairColor)) state.hairColor = defaultHairColorId();
  if (state.hairEra !== 'ancient') state.hairEra = 'modern';
  state.hairFilters = Object.assign({search: '', gender: 'all', length: 'all', tags: {}}, state.hairFilters || {});
  state.hairFilters.tags = state.hairFilters.tags && typeof state.hairFilters.tags === 'object' ? state.hairFilters.tags : {};
}

migrateLegacyHairSelection();
function migrateLegacyEyeSelection() {
  if (!D.eye_presets.some(preset => preset.id === state.eyePreset)) state.eyePreset = '';
  const selected = state.selected;
  if (selected.eye_shape === 'large_round') {
    selected.eye_shape = 'round';
    if (!selected.eye_size) selected.eye_size = 'large';
  } else if (selected.eye_shape === 'large_long') {
    selected.eye_shape = 'long';
    if (!selected.eye_size) selected.eye_size = 'large';
  } else if (selected.eye_shape === 'sharp') selected.eye_shape = 'angular';
  if (selected.eyelid_crease === 'onfold') selected.eyelid_crease = 'infold';
  if (selected.eye_lid_coverage === 'natural') selected.eye_lid_coverage = 'none';
  const irisColorMigration = {
    near_black: ['brown', 'dark'],
    dark_brown: ['brown', 'dark'],
    dark: ['brown', 'dark'],
    dark_clear: ['brown', 'dark'],
    light_brown: ['brown', 'light'],
    brown: ['brown', 'medium'],
    amber: ['amber', 'medium'],
    hazel: ['hazel', 'medium'],
    green: ['green', 'medium'],
    blue_green: ['blue_green', 'medium'],
    gray_green: ['gray_green', 'medium'],
    blue: ['blue', 'medium'],
    gray_blue: ['gray_blue', 'medium'],
    gray: ['gray', 'medium'],
  };
  if (irisColorMigration[selected.iris_color]) {
    const [color, depth] = irisColorMigration[selected.iris_color];
    selected.iris_color = color;
    if (!selected.iris_depth) selected.iris_depth = depth;
  }
  if (!selected.iris_color) {
    selected.iris_color = 'brown';
    if (!selected.iris_depth) selected.iris_depth = 'dark';
  }
  const heterochromiaOn = selected.iris_heterochromia && selected.iris_heterochromia !== 'same';
  if (!heterochromiaOn) {
    delete selected.iris_color_alt;
    delete state.custom.iris_color_alt;
  } else if (!selected.iris_color_alt && selected.iris_color) {
    selected.iris_color_alt = selected.iris_color;
    if (selected.iris_color === 'custom' && state.custom.iris_color) {
      state.custom.iris_color_alt = {...state.custom.iris_color};
    }
  }
  if (selected.iris_size) {
    selected.iris_white_ratio = {small: 'high', medium: 'natural', large: 'low'}[selected.iris_size] || 'natural';
    delete selected.iris_size;
  }
  if (selected.scleral_show === 'none') selected.scleral_show = 'natural';
  Object.keys(selected).forEach(axisId => { if (!A[axisId]) delete selected[axisId]; });
  Object.keys(state.custom).forEach(axisId => { if (!A[axisId]) delete state.custom[axisId]; });
}
migrateLegacyEyeSelection();
if (state.block === 'FACE') state.block = 'FORM';

function save() {
  try { localStorage.setItem(STORAGE, JSON.stringify(state)); } catch (_) {}
}
function esc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function ageStage(lang = state.language) {
  const age = Number(state.age);
  const female = state.gender === 'female';
  const bands = [
    [1, {zh: female ? '女婴' : '男婴', en: female ? 'female infant' : 'male infant'}],
    [3, {zh: female ? '女幼儿' : '男幼儿', en: female ? 'toddler girl' : 'toddler boy'}],
    [6, {zh: female ? '女幼童' : '男幼童', en: female ? 'preschool girl' : 'preschool boy'}],
    [12, {zh: female ? '女童' : '男童', en: female ? 'girl' : 'boy'}],
    [17, {zh: female ? '少女' : '少年', en: female ? 'teenage girl' : 'teenage boy'}],
    [29, {zh: female ? '年轻女性' : '年轻男性', en: female ? 'young woman' : 'young man'}],
    [39, {zh: female ? '青年女性' : '青年男性', en: female ? 'adult woman' : 'adult man'}],
    [59, {zh: female ? '中年女性' : '中年男性', en: female ? 'middle-aged woman' : 'middle-aged man'}],
    [74, {zh: female ? '年长女性' : '年长男性', en: female ? 'older woman' : 'older man'}],
    [120, {zh: female ? '老年女性' : '老年男性', en: female ? 'elderly woman' : 'elderly man'}],
  ];
  return (bands.find(([max]) => age <= max) || bands.at(-1))[1][lang];
}
function ageIdentity(lang = state.language) {
  const stage = ageStage(lang);
  if (state.age === '' || state.age == null) return stage;
  return lang === 'zh' ? `${state.age}岁${stage}` : `${state.age}-year-old ${stage}`;
}
function option(axisId, valueId) {
  const axis = A[axisId];
  return axis && axis.options.find(v => v.id === valueId);
}
function displayOption(value) {
  if (!value) return value;
  const variant = value[state.gender];
  return variant && typeof variant === 'object' ? {...value, ...variant} : value;
}
function effectivePrototype(p) {
  const overrides = p[state.gender + '_overrides'] || [];
  const bindings = p.shared.map(([axisId, valueId]) => {
    const override = overrides.find(([axis]) => axis === axisId);
    return [axisId, override ? override[1] : valueId];
  });
  overrides.forEach(([axisId, valueId]) => {
    if (!bindings.some(([axis]) => axis === axisId)) bindings.push([axisId, valueId]);
  });
  return bindings;
}
function prototypeStatus(p) {
  const bindings = effectivePrototype(p);
  const hits = bindings.filter(([axisId, valueId]) => state.selected[axisId] === valueId).length;
  return hits === 0 ? 'off' : hits === bindings.length ? 'full' : 'mixed';
}
function applyPrototype(p) {
  const bindings = effectivePrototype(p);
  if (prototypeStatus(p) === 'full') {
    bindings.forEach(([axisId, valueId]) => {
      if (state.selected[axisId] === valueId) delete state.selected[axisId];
    });
  } else {
    bindings.forEach(([axisId, valueId]) => { state.selected[axisId] = valueId; });
  }
  render();
}
function bodyTypeProfileStatus(typeId) {
  const bindings = Object.entries(D.body_type_bindings[typeId] || {});
  if (!bindings.length) return 'off';
  const hits = bindings.filter(([axisId, valueId]) => state.selected[axisId] === valueId).length;
  return hits === bindings.length ? 'full' : hits === 0 ? 'off' : 'mixed';
}
function selectBodyShape(typeId) {
  const bindings = Object.entries(D.body_type_bindings[typeId] || {});
  if (state.selected.body_shape === typeId && bodyTypeProfileStatus(typeId) === 'full') {
    delete state.selected.body_shape;
    bindings.forEach(([axisId, valueId]) => {
      if (state.selected[axisId] === valueId) delete state.selected[axisId];
    });
  } else {
    state.selected.body_shape = typeId;
    bindings.forEach(([axisId, valueId]) => { state.selected[axisId] = valueId; });
  }
  render();
}
function resolveEyeConflicts(axisId, valueId) {
  const selected = state.selected;
  const remove = ids => ids.forEach(id => { delete selected[id]; });
  if (axisId === 'upper_iris_coverage' && valueId !== 'none') {
    if (['upper', 'upper_lower', 'surrounding'].includes(selected.scleral_show)) remove(['scleral_show']);
  }
  if (axisId === 'scleral_show' && ['upper', 'upper_lower', 'surrounding'].includes(valueId)) {
    if (selected.upper_iris_coverage && selected.upper_iris_coverage !== 'none') remove(['upper_iris_coverage']);
  }
  if (axisId === 'scleral_show' && valueId !== 'natural' && selected.iris_white_ratio === 'low') {
    remove(['iris_white_ratio']);
  }
  if (axisId === 'iris_white_ratio' && valueId === 'low') {
    if (selected.scleral_show && selected.scleral_show !== 'natural') remove(['scleral_show']);
  }
  if (axisId === 'scleral_show' && valueId === 'surrounding') {
    if (selected.iris_white_ratio === 'low' || selected.iris_white_ratio === 'natural') remove(['iris_white_ratio']);
  }
  if (axisId === 'sclera_vessels' && valueId === 'none') remove(['sclera_vessel_distribution']);
  if (axisId === 'sclera_vessel_distribution') {
    if (!selected.sclera_vessels || selected.sclera_vessels === 'none') selected.sclera_vessels = 'fine';
  }
}
function clearNudeSelections() {
  D.axes.filter(axis => axis.nude_only).forEach(axis => {
    delete state.selected[axis.id];
    delete state.custom[axis.id];
  });
}
function setPresentation(value) {
  if (state.presentation === 'nude' && value !== 'nude') clearNudeSelections();
  state.presentation = value;
  render();
}
function resolveBreastConflicts(axisId, valueId) {
  const selected = state.selected;
  if (axisId === 'bust_volume' && valueId === 'flat') {
    delete selected.breast_shape;
    delete selected.breast_firmness;
  }
  if ((axisId === 'breast_shape' || axisId === 'breast_firmness') && selected.bust_volume === 'flat') {
    delete selected.bust_volume;
  }
  if (axisId === 'breast_shape' && valueId === 'conical' && ['full', 'large'].includes(selected.bust_volume)) {
    delete selected.bust_volume;
  }
  if (axisId === 'bust_volume' && ['full', 'large'].includes(valueId) && selected.breast_shape === 'conical') {
    delete selected.breast_shape;
  }
}
function resolveWaistAbdomenConflicts(axisId, valueId) {
  const selected = state.selected;
  if (axisId === 'abdomen_projection' && valueId === 'pregnant') {
    selected.waist_volume = 'full';
    selected.waist_definition = 'straight';
    delete selected.abdomen_definition;
    return;
  }
  if (axisId === 'abdomen_projection' && ['full', 'prominent'].includes(valueId)) {
    if (selected.waist_volume === 'narrow') delete selected.waist_volume;
    if (['defined', 'strong'].includes(selected.waist_definition)) delete selected.waist_definition;
    return;
  }
  if (!['full', 'prominent', 'pregnant'].includes(selected.abdomen_projection)) return;
  if (axisId === 'waist_volume' && valueId === 'narrow') delete selected.abdomen_projection;
  if (axisId === 'waist_definition' && ['defined', 'strong'].includes(valueId)) delete selected.abdomen_projection;
}
function modernHairGroups() { return MODERN_HAIR.groups || []; }
function modernHairStyles() { return MODERN_HAIR.styles || []; }
function findModernHair(id) {
  if (id === '' || id === null || id === undefined) return null;
  return modernHairStyles().find(style => String(style.id) === String(id)) || null;
}
function selectedModernHair() { return findModernHair(state.hairStyle); }
function ancientHairStyles() { return ANCIENT_HAIR.styles || []; }
function findAncientHair(id) {
  if (id === '' || id === null || id === undefined) return null;
  return ancientHairStyles().find(style => String(style.id) === String(id)) || null;
}
function selectedAncientHair() { return findAncientHair(state.hairAncientStyle); }
function selectedHairStyle() { return state.hairEra === 'ancient' ? selectedAncientHair() : selectedModernHair(); }
function ancientHairFilteredStyles() {
  const filters = state.ancientFilters || {};
  const query = String(filters.search || '').trim().toLowerCase();
  let list = ancientHairStyles();
  if (filters.gender === 'female') list = list.filter(style => style.gender === 'female' || style.gender === 'any');
  else if (filters.gender === 'male') list = list.filter(style => style.gender === 'male' || style.gender === 'any');
  if (query) list = list.filter(style => [style.name_zh, style.name_en, style.era, style.structure, style.prompt_zh, style.prompt_en, ...(style.aliases || [])].join(' ').toLowerCase().includes(query));
  return list;
}
function poseStyles() { return POSE.poses || []; }
function poseGroups() { return POSE.groups || []; }
function findPose(id) { return poseStyles().find(p => String(p.id) === String(id)) || null; }
function selectedPose() { return findPose(state.poseId); }
function poseAngleSpec(angleId) { return (POSE.angles || []).find(a => a.id === angleId) || null; }
function poseFilteredStyles() {
  const f = state.poseFilters || {};
  const q = String(f.search || '').trim().toLowerCase();
  let list = poseStyles();
  if (f.group && f.group !== 'all') list = list.filter(p => p.group === f.group);
  if (f.category && f.category !== 'all') list = list.filter(p => p.category === f.category);
  if (q) list = list.filter(p => [p.name_zh, p.name_en, p.category, p.prompt_zh, p.prompt_en, ...(p.tags || [])].join(' ').toLowerCase().includes(q));
  return list;
}
function poseImagePath(pose, angleId, display = state.poseDisplay, original = false) {
  if (!pose || !pose.angles) return '';
  const a = pose.angles[angleId] || pose.angles[pose.default_angle] || Object.values(pose.angles)[0];
  if (!a) return '';
  if (display === 'depth') return original ? a.depth : a.depth_thumb;
  return original ? a.line : a.line_thumb;
}
function poseShotRange(pose) {
  if (!pose) return state.shotRange;
  if (pose.framing === 'half' || pose.group === 'upper') return 'bust';
  return 'full_body';
}
function applyPoseAngle(angleId) {
  const pose = selectedPose();
  if (!pose || !pose.angles || !pose.angles[angleId]) return;
  state.poseAngle = angleId;
  const spec = poseAngleSpec(angleId);
  if (spec) {
    if (spec.camera_angle) state.angle = spec.camera_angle;
    if (spec.camera_height) state.cameraHeight = spec.camera_height;
  }
}
function selectPose(poseId) {
  const pose = findPose(poseId);
  if (!pose) return;
  if (String(state.poseId) === String(poseId)) {
    state.poseId = ''; state.poseAngle = ''; render(); return;
  }
  state.poseId = String(poseId);
  if ((pose.framing === 'half' || pose.group === 'upper') && layoutHasFullBody(currentLayout())) setLayout('single');
  state.shotRange = poseShotRange(pose);
  const keys = Object.keys(pose.angles || {});
  const def = pose.default_angle && pose.angles && pose.angles[pose.default_angle] ? pose.default_angle : keys[0];
  state.poseAngle = def || '';
  applyPoseAngle(state.poseAngle);
  render();
}
function posePromptText(lang = state.language) {
  const pose = selectedPose();
  if (!pose) return '';
  return specText(pose, lang) || (lang === 'zh' ? pose.name_zh : pose.name_en);
}
function hairColors() { return MODERN_HAIR.hair_colors || []; }
function hairColorGroups() { return MODERN_HAIR.color_groups || []; }
function defaultHairColorId() {
  const fallback = MODERN_HAIR.default_color;
  const colors = hairColors();
  if (colors.some(color => color.id === fallback)) return fallback;
  return colors.length ? colors[0].id : '';
}
function findHairColor(id) { return hairColors().find(color => color.id === id) || null; }
function selectedHairColor() { return findHairColor(state.hairColor) || findHairColor(defaultHairColorId()); }
const HAIR_PROPER_START = ['Japanese', 'French', 'Korean', 'Hollywood', 'Barbie', 'Dutch', 'A-line'];
function capitalizeHairColor(value) {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : '';
}
function hairStyleEnglishForColor(value) {
  const text = String(value || '');
  if (!text) return '';
  if (HAIR_PROPER_START.some(word => text.startsWith(word))) return text;
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}
function literaryHairColorText(color, lang) {
  if (!color) return '';
  const prose = state.promptDetail === 'detailed' && state.outputMode === 'natural'
    ? D.prose?.hair_colors?.[color.id]?.[lang] : '';
  if (prose) return lang === 'zh' ? `${prose}，` : `${prose},`;
  return lang === 'zh' ? color.prompt_zh : color.prompt_en;
}
function hairDescriptionText(lang = state.language) {
  const style = selectedHairStyle();
  if (!style) return '';
  const color = selectedHairColor();
  const colorText = literaryHairColorText(color, lang);
  const styleText = specText(style, lang);
  if (state.hairEra === 'ancient') {
    if (lang === 'zh') return `${colorText}头发梳成${style.name_zh}，${styleText}`;
    return `${colorText ? `${capitalizeHairColor(colorText)} ` : ''}hair styled in the ${style.name_en} style: ${styleText}`;
  }
  if (lang === 'zh') return `${colorText}${styleText}`;
  return colorText ? `${capitalizeHairColor(colorText)} ${hairStyleEnglishForColor(styleText)}` : styleText;
}
function modernHairGenderLabel(gender) { return gender === 'female' ? '女' : gender === 'male' ? '男' : '中性'; }
function modernHairFilteredStyles(ignoreGroupId) {
  const filters = state.hairFilters || {};
  const query = String(filters.search || '').trim().toLowerCase();
  let list = modernHairStyles();
  if (filters.gender === 'female') list = list.filter(style => style.gender === 'female' || style.gender === 'any');
  else if (filters.gender === 'male') list = list.filter(style => style.gender === 'male' || style.gender === 'any');
  if (filters.length && filters.length !== 'all') list = list.filter(style => style.length === filters.length);
  if (query) list = list.filter(style => [style.name_zh, style.name_en, style.prompt_zh, style.prompt_en, ...(style.tags || []), ...(style.aliases || [])].join(' ').toLowerCase().includes(query));
  modernHairGroups().forEach(group => {
    if (group.id === ignoreGroupId) return;
    const selected = (filters.tags && filters.tags[group.id]) || [];
    if (!selected.length) return;
    list = list.filter(style => selected.some(tag => (style.tags || []).includes(tag)));
  });
  return list;
}
function modernHairCardSummary(style) {
  const parts = [style.length];
  ['bangs', 'parting', 'curl', 'cut', 'style', 'other'].forEach(groupId => {
    const tags = (style.tag_groups && style.tag_groups[groupId]) || [];
    if (tags.length) parts.push(tags[0]);
  });
  return [...new Set(parts)].slice(0, 3).join(' · ');
}
function selectHairStyle(styleId) {
  if (state.hairEra === 'ancient') {
    const style = findAncientHair(styleId);
    if (!style) return;
    state.hairAncientStyle = String(state.hairAncientStyle) === String(styleId) ? '' : String(styleId);
    render();
    return;
  }
  const style = findModernHair(styleId);
  if (!style) return;
  state.hairStyle = String(state.hairStyle) === String(styleId) ? '' : String(styleId);
  render();
}
function toggleHairFilterTag(groupId, tag) {
  state.hairFilters.tags = state.hairFilters.tags || {};
  const current = state.hairFilters.tags[groupId] || [];
  state.hairFilters.tags[groupId] = current.includes(tag) ? current.filter(item => item !== tag) : [...current, tag];
  render();
}
function resetHairFilters() {
  state.hairFilters = {search: '', gender: 'all', length: 'all', tags: {}};
  render();
}
function resolveSkinConflicts(axisId, valueId) {
  const selected = state.selected;
  if (axisId === 'vein_visibility' && ['faint', 'visible'].includes(valueId) && selected.translucency === 'opaque') {
    selected.translucency = 'high';
  }
  if (axisId === 'translucency' && valueId === 'opaque' && ['faint', 'visible'].includes(selected.vein_visibility)) {
    delete selected.vein_visibility;
  }
}
function applyBodyCompositionDefaults(valueId) {
  const selected = state.selected;
  const presets = {
    rounded: {waist_volume: 'full', waist_definition: 'gentle', abdomen_projection: 'full'},
    full: {waist_volume: 'full', waist_definition: 'gentle', abdomen_projection: 'full'},
    heavy: {waist_volume: 'broad', waist_definition: 'straight', abdomen_projection: 'prominent'},
  };
  const preset = presets[valueId];
  if (!preset) return;
  Object.assign(selected, preset);
  if (['defined_lines', 'abs'].includes(selected.abdomen_definition)) delete selected.abdomen_definition;
}
function heterochromiaEnabled() {
  const value = state.selected.iris_heterochromia;
  return Boolean(value && value !== 'same');
}
function irisEthnicityConfig() {
  return (D.iris_ethnicity || {})[state.ethnicity] || null;
}
function recommendedIris(valueId) {
  const config = irisEthnicityConfig();
  return Boolean(config && (config.recommended || []).includes(valueId));
}
function applyEthnicityIris() {
  const config = irisEthnicityConfig();
  if (!config || !config.default) return;
  const syncAlt = heterochromiaEnabled() && (!state.selected.iris_color_alt || heterochromiaColorsSame());
  const [color, depth] = config.default;
  state.selected.iris_color = color;
  state.selected.iris_depth = depth;
  if (syncAlt) state.selected.iris_color_alt = color;
}
function clearAltIris() {
  delete state.selected.iris_color_alt;
  delete state.custom.iris_color_alt;
}
function heterochromiaColorsSame() {
  const main = state.selected.iris_color;
  const alt = state.selected.iris_color_alt;
  if (!main || !alt || main !== alt) return false;
  if (main === 'custom') {
    const a = state.custom.iris_color || {};
    const b = state.custom.iris_color_alt || {};
    return (a.zh || '') === (b.zh || '') && (a.en || '') === (b.en || '');
  }
  return true;
}
function setAltSameAsMain() {
  const main = state.selected.iris_color;
  if (!main) return;
  state.selected.iris_color_alt = main;
  if (main === 'custom' && state.custom.iris_color) {
    state.custom.iris_color_alt = {...state.custom.iris_color};
  }
}
function toggleHeterochromia() {
  if (heterochromiaEnabled()) {
    delete state.selected.iris_heterochromia;
    clearAltIris();
  } else {
    state.selected.iris_heterochromia = 'complete';
    setAltSameAsMain();
  }
  render();
}
function selectValue(axisId, valueId) {
  if (axisId === 'body_shape') { selectBodyShape(valueId); return; }
  if (axisId === 'iris_heterochromia') {
    if (state.selected.iris_heterochromia === valueId) {
      delete state.selected.iris_heterochromia;
      clearAltIris();
    } else {
      state.selected.iris_heterochromia = valueId;
      if (valueId === 'same') clearAltIris();
    }
    render();
    return;
  }
  const before = compileGlobal('identity');
  const selected = state.selected;
  if (selected[axisId] === valueId) {
    delete selected[axisId];
    if (axisId === 'lip_shape' && valueId === 'smiling' && selected.mouth_corners === 'upturned') delete selected.mouth_corners;
    if (axisId === 'mouth_corners' && selected.lip_shape === 'smiling') delete selected.lip_shape;
  } else {
    selected[axisId] = valueId;
    if (axisId === 'lip_shape' && valueId === 'smiling') selected.mouth_corners = 'upturned';
    if (axisId === 'mouth_corners' && valueId !== 'upturned' && selected.lip_shape === 'smiling') delete selected.lip_shape;
    if (axisId === 'iris_color' && heterochromiaEnabled() && !selected.iris_color_alt) setAltSameAsMain();
    if (axisId === 'skin_tone' && isFantasySkinTone(valueId)) {
      delete selected.skin_complexion;
      delete state.custom.skin_complexion;
    }
    if (axisId === 'body_composition') applyBodyCompositionDefaults(valueId);
    resolveEyeConflicts(axisId, valueId);
    resolveBreastConflicts(axisId, valueId);
    resolveWaistAbdomenConflicts(axisId, valueId);
    resolveSkinConflicts(axisId, valueId);
  }
  render();
  if (before === compileGlobal('identity')) toast('该特征已包含在整体脸型中，选择仅作确认，不重复堆词');
}
function toggleGoal(kind, goalId) {
  if (kind === 'base') state.appearance.base = goalId;
  else if (kind === 'style') {
    if (state.appearance.primaryStyle === goalId) {
      state.appearance.primaryStyle = state.appearance.secondaryStyles.shift() || '';
    } else if (state.appearance.secondaryStyles.includes(goalId)) {
      state.appearance.secondaryStyles = state.appearance.secondaryStyles.filter(id => id !== goalId);
    } else if (!state.appearance.primaryStyle) state.appearance.primaryStyle = goalId;
    else if (state.appearance.secondaryStyles.length < 2) state.appearance.secondaryStyles.push(goalId);
    else { toast('主风格与辅助风格合计最多 3 项'); return; }
  } else if (kind === 'alignment') {
    if (state.alignments.includes(goalId)) state.alignments = state.alignments.filter(id => id !== goalId);
    else if (state.alignments.length < 2) state.alignments.push(goalId);
    else { toast('正邪倾向最多选择 2 项'); return; }
  }
  render();
}
function promoteStyle(goalId) {
  if (!state.appearance.secondaryStyles.includes(goalId)) return;
  state.appearance.secondaryStyles = state.appearance.secondaryStyles.filter(id => id !== goalId);
  if (state.appearance.primaryStyle) state.appearance.secondaryStyles.unshift(state.appearance.primaryStyle);
  state.appearance.primaryStyle = goalId;
  render();
}
function applyCustom(axisId) {
  const zh = $(`custom-zh-${axisId}`).value.trim();
  const en = $(`custom-en-${axisId}`).value.trim();
  if (zh || en) {
    state.custom[axisId] = {zh, en};
    state.selected[axisId] = 'custom';
    if (axisId === 'mouth_corners' && state.selected.lip_shape === 'smiling') delete state.selected.lip_shape;
    if (axisId === 'iris_color' && heterochromiaEnabled() && !state.selected.iris_color_alt) setAltSameAsMain();
    resolveBreastConflicts(axisId, 'custom');
  } else {
    delete state.custom[axisId];
    if (state.selected[axisId] === 'custom') delete state.selected[axisId];
  }
  render();
}
function faceShapeIcon(valueId) {
  const paths = {
    oval: 'M50 8 C75 8 84 30 80 62 C76 94 64 110 50 112 C36 110 24 94 20 62 C16 30 25 8 50 8Z',
    round: 'M50 10 C76 10 88 28 86 58 C84 90 70 106 50 106 C30 106 16 90 14 58 C12 28 24 10 50 10Z',
    square: 'M25 15 L75 15 L82 40 L80 88 L72 105 L28 105 L20 88 L18 40Z',
    rectangle: 'M30 8 L70 8 L78 34 L76 92 L68 110 L32 110 L24 92 L22 34Z',
    oblong: 'M50 6 C70 6 78 28 75 65 C72 94 62 112 50 114 C38 112 28 94 25 65 C22 28 30 6 50 6Z',
    inverted_triangle: 'M18 18 Q50 4 82 18 L78 48 Q70 80 50 110 Q30 80 22 48Z',
    diamond: 'M50 12 Q70 18 82 52 Q74 86 50 110 Q26 86 18 52 Q30 18 50 12Z',
    pear: 'M35 12 Q50 8 65 12 L70 45 L84 82 Q78 108 50 110 Q22 108 16 82 L30 45Z',
  };
  return `<svg viewBox="0 0 100 120" aria-hidden="true"><path class="face-outline" d="${paths[valueId] || paths.oval}"/><path class="face-feature" d="M32 50 Q38 47 44 50 M56 50 Q62 47 68 50 M50 53 L47 69 L53 69 M41 83 Q50 87 59 83"/></svg>`;
}
function faceShapeAxisCard(axis) {
  return `<section class="card axis-card"><h3>${axis.name_zh}</h3><p class="panel-intro">正面轮廓原型；长宽、转折和局部骨骼可继续微调。与模板相同的局部选择只作确认，不重复堆词。</p><div class="face-shape-grid">${axis.options.map(value =>
    `<button data-axis="${axis.id}" data-value="${value.id}" class="face-shape-card ${state.selected[axis.id] === value.id ? 'selected' : ''}" title="${esc(value.prompt_en)}">${faceShapeIcon(value.id)}<strong>${value.name_zh}</strong><small>${value.summary_zh}</small></button>`).join('')}</div>
    <details class="custom-area"><summary>自定义整体脸型</summary><div class="grid"><div class="field"><label>中文描述</label><input id="custom-zh-face_shape" data-custom="face_shape" value="${esc(state.custom.face_shape?.zh || '')}"></div><div class="field"><label>英文提示词</label><input id="custom-en-face_shape" data-custom="face_shape" value="${esc(state.custom.face_shape?.en || '')}"></div><button data-apply-custom="face_shape">应用自定义</button></div></details></section>`;
}
function browShapeIcon(valueId) {
  const paths = {
    straight: 'M10 33 Q60 27 110 30', soft_angled: 'M10 34 Q45 25 70 20 Q95 20 110 32',
    rounded: 'M10 34 Q60 0 110 34', hard_angled: 'M10 34 L70 12 L110 32',
    s_shaped: 'M10 30 Q30 5 55 25 Q80 45 110 20', upswept: 'M10 36 Q60 30 110 8',
  };
  return `<svg viewBox="0 0 120 50" aria-hidden="true"><path class="brow-outline" d="${paths[valueId]}"/></svg>`;
}
function eyeShapeIcon(valueId) {
  const paths = {
    almond: 'M10 30 Q60 3 110 30 Q60 57 10 30Z', round: 'M12 30 Q60 0 108 30 Q60 60 12 30Z',
    long: 'M8 30 Q60 14 112 30 Q60 46 8 30Z', wide: 'M6 30 Q60 7 114 30 Q60 53 6 30Z',
    angular: 'M8 32 L48 11 L112 24 L64 50Z',
  };
  return `<svg viewBox="0 0 120 60" aria-hidden="true"><path class="eye-outline" d="${paths[valueId] || paths.almond}"/><circle class="eye-iris" cx="60" cy="30" r="9"/></svg>`;
}
function eyePresetIcon(presetId) {
  const specs = {
    almond: ['M10 24 Q60 3 110 24 Q60 45 10 24Z', 0, false], round: ['M14 24 Q60 0 106 24 Q60 48 14 24Z', 0, false],
    danfeng: ['M8 25 Q58 13 112 10 Q72 31 8 25Z', 0, false], ruifeng: ['M8 25 Q58 12 112 12 Q72 32 8 25Z', 0, true],
    shuifeng: ['M8 25 Q58 14 112 13 Q70 31 8 25Z', 0, 'heavy'], willow: ['M8 26 Q58 8 112 18 Q66 40 8 26Z', 0, false],
    peach: ['M10 25 Q60 2 110 22 Q62 44 10 25Z', 0, false], fox: ['M8 25 Q58 12 114 8 Q72 30 8 25Z', 0, false],
    deer: ['M12 24 Q60 3 108 24 Q60 45 12 24Z', 0, false], droopy: ['M10 23 Q60 4 110 24 Q60 45 10 23Z', 9, false],
    hunter: ['M9 25 Q58 13 111 20 Q68 38 9 25Z', 0, true],
  };
  const [d, rotate, cover] = specs[presetId] || specs.almond;
  return `<svg viewBox="0 0 120 48" aria-hidden="true"><g transform="rotate(${rotate} 60 24)"><path class="eye-outline" d="${d}"/><circle class="eye-iris" cx="58" cy="24" r="8"/>${cover ? `<path class="eye-lid-cover" d="M12 23 Q58 5 109 19 Q70 27 12 23Z"/>` : ''}</g></svg>`;
}
function featureShapeAxisCard(axis, kind) {
  const icon = kind === 'brow' ? browShapeIcon : eyeShapeIcon;
  return `<section class="card axis-card"><h3>${axis.name_zh}</h3><div class="feature-shape-grid">${axis.options.map(value =>
    `<button data-axis="${axis.id}" data-value="${value.id}" class="feature-shape-card ${state.selected[axis.id] === value.id ? 'selected' : ''}" title="${esc(value.prompt_zh)}">${icon(value.id)}<strong>${value.name_zh}</strong></button>`).join('')}</div>
    <details class="custom-area"><summary>自定义${axis.name_zh}</summary><div class="grid"><div class="field"><label>中文描述</label><input id="custom-zh-${axis.id}" data-custom="${axis.id}" value="${esc(state.custom[axis.id]?.zh || '')}"></div><div class="field"><label>英文提示词</label><input id="custom-en-${axis.id}" data-custom="${axis.id}" value="${esc(state.custom[axis.id]?.en || '')}"></div><button data-apply-custom="${axis.id}">应用自定义</button></div></details></section>`;
}
function selectedSpec(axisId, lang = state.language) {
  const valueId = state.selected[axisId];
  if (valueId === 'custom') {
    const custom = state.custom[axisId];
    if (!custom) return null;
    return {axisId, valueId, custom: true, text: lang === 'zh' ? custom.zh || custom.en : custom.en || custom.zh};
  }
  const found = option(axisId, valueId);
  if (!found) return null;
  const shown = displayOption(found);
  return {...shown, axisId, valueId, custom: false, text: specText(shown, lang)};
}
function selectedText(axisId, lang = state.language) {
  return selectedSpec(axisId, lang)?.text || '';
}
function specText(item, lang = state.language) {
  if (!item) return '';
  if (state.promptDetail === 'brief') return lang === 'zh' ? (item.brief_zh || item.prompt_zh || item.name_zh) : (item.brief_en || item.prompt_en);
  return lang === 'zh' ? (item.prompt_zh || item.name_zh) : item.prompt_en;
}
function wardrobeEntry(group, id) {
  return (D.wardrobe?.[group] || []).find(entry => entry.id === id) || null;
}
function wardrobeText(lang, angleId) {
  if (state.presentation !== 'outfit') return '';
  const wardrobe = state.wardrobe;
  const profile = promptContentProfile();
  if (['head', 'expression'].includes(profile)) {
    const visible = [];
    const neckline = wardrobeEntry('design_details', wardrobe.details.neckline);
    if (neckline) visible.push(specText(neckline, lang));
    wardrobe.accessories.filter(id => ['hairpin', 'hairband', 'crown', 'veil', 'necklace'].includes(id)).forEach(id => {
      const entry = wardrobeEntry('accessories', id);
      if (entry) visible.push(specText(entry, lang));
    });
    const custom = wardrobe.custom[lang] || wardrobe.custom[lang === 'zh' ? 'en' : 'zh'];
    if (custom) visible.push(custom);
    return visible.filter(Boolean).join(lang === 'zh' ? '，' : ', ');
  }
  if (angleId === 'back') {
    const visible = [];
    const type = wardrobeEntry('garment_types', wardrobe.garment_type);
    const material = wardrobeEntry('materials', wardrobe.material);
    if (type) visible.push(specText(type, lang));
    if (material) visible.push(specText(material, lang));
    const back = wardrobeEntry('design_details', wardrobe.details.back);
    if (back) visible.push(specText(back, lang));
    if (wardrobe.surface.technique && ['back', 'all_over'].includes(wardrobe.surface.coverage)) {
      const technique = wardrobeEntry('surface_decorations', wardrobe.surface.technique);
      if (technique) visible.push(specText(technique, lang));
      const coverage = wardrobeEntry('surface_decorations', wardrobe.surface.coverage);
      if (coverage) visible.push(specText(coverage, lang));
    }
    wardrobe.accessories.filter(id => ['cape', 'silk_sash', 'waist_belt', 'jade_pendant', 'bracers'].includes(id)).forEach(id => {
      const entry = wardrobeEntry('accessories', id);
      if (entry) visible.push(specText(entry, lang));
    });
    return visible.filter(Boolean).join(lang === 'zh' ? '，' : ', ');
  }
  const parts = [];
  const type = wardrobeEntry('garment_types', wardrobe.garment_type);
  const color = wardrobeEntry('color_schemes', wardrobe.color_scheme);
  const material = wardrobeEntry('materials', wardrobe.material);
  if (color) parts.push(specText(color, lang));
  if (type) parts.push(specText(type, lang));
  if (material) parts.push(specText(material, lang));
  ['technique', 'coverage', 'density', 'color'].forEach(slot => {
    const entry = wardrobeEntry('surface_decorations', wardrobe.surface[slot]);
    if (entry) parts.push(specText(entry, lang));
  });
  ['neckline', 'closure', 'sleeve', 'decoration', 'waist', 'back', 'length'].forEach(slot => {
    const entry = wardrobeEntry('design_details', wardrobe.details[slot]);
    if (entry) parts.push(specText(entry, lang));
  });
  wardrobe.accessories.forEach(id => {
    const entry = wardrobeEntry('accessories', id);
    if (entry) parts.push(specText(entry, lang));
  });
  const custom = wardrobe.custom[lang] || wardrobe.custom[lang === 'zh' ? 'en' : 'zh'];
  if (custom) parts.push(custom);
  return parts.filter(Boolean).join(lang === 'zh' ? '，' : ', ');
}
function viewSpec(viewId) {
  return D.presentation_spec.views.find(v => v.id === viewId);
}
function currentLayout() {
  return D.presentation_spec.layouts.find(v => v.id === state.layout) || D.presentation_spec.layouts[0];
}
function currentLayoutVariant() {
  const layout = currentLayout();
  return (layout.variants || []).find(v => v.aspect_ratio === state.aspectRatio) || (layout.variants || [])[0] || {panels: []};
}
function currentVisualStyle() {
  return D.presentation_spec.visual_styles.find(style => style.id === state.visualStyle) || D.presentation_spec.visual_styles[0];
}
function setVisualStyle(styleId) {
  const style = D.presentation_spec.visual_styles.find(item => item.id === styleId);
  if (!style) return;
  if (styleId === 'chibi') {
    if (state.visualStyle !== 'chibi') state.visualStylePreviousProportion = state.proportionMode;
    state.proportionMode = 'chibi';
  } else if (state.visualStyle === 'chibi' || state.proportionMode === 'chibi') {
    state.proportionMode = state.visualStylePreviousProportion || 'standard';
  }
  state.visualStyle = styleId;
}
function promptContentProfile() {
  if (state.layout === 'expression_six') return 'expression';
  if (state.layout === 'single' && ['head', 'head_shoulders', 'bust'].includes(state.shotRange)) return 'head';
  return state.layout === 'single' ? 'compact' : 'full';
}
function compactBodyText(lang) {
  if (state.visualStyle === 'chibi' || state.proportionMode === 'chibi') {
    return sentence(lang === 'zh' ? '她为Q版人物，头部比例较大，四肢简化，各视图比例统一。' : 'She is a chibi character with an enlarged head and simplified limbs, using consistent proportions across all views.', lang);
  }
  const shape = displayOption(option('body_shape', state.selected.body_shape) || {});
  if (lang === 'zh') return sentence(`她整体为${shape.name_zh || '匀称'}身材，身体比例匀称。`, lang);
  return sentence(`She has ${articlePhrase(state.promptDetail === 'brief' ? shape.brief_en || shape.prompt_en || 'a balanced figure' : shape.prompt_en || 'a balanced figure')} with balanced proportions.`, lang);
}
function compactSkinText(lang) {
  const tone = selectedText('skin_tone', lang);
  if (lang === 'zh') return sentence(`${tone ? `${tone}，` : ''}皮肤细腻，带自然光泽。`, lang);
  return sentence(`${tone ? `${tone} and ` : 'Her skin has '}a refined natural texture and a subtle natural sheen.`, lang);
}
function styleAdjustedCore(core, lang) {
  if (currentVisualStyle().camera_mode === 'photographic') return core;
  return core.replaceAll('真实皮肤纹理', '自然面部特征').replaceAll('realistic skin texture', 'natural facial features')
    .replaceAll('皮肤保留自然细纹理', '面部特征清晰').replaceAll('natural fine skin texture', 'clear facial features')
    .replaceAll('发丝质感真实自然', '发丝轮廓清晰').replaceAll('realistic individual strands', 'clear hair detail');
}
function isMultiLayout() { return state.layout !== 'single'; }
function layoutHasFullBody(layout) {
  if (layout.id === 'single') return false;
  return (layout.variants || []).some(variant => variant.panels.some(panel => panel.view_id.startsWith('full_')));
}
function layoutCompatibleForPose(layout) {
  const pose = selectedPose();
  if (!pose || (pose.framing !== 'half' && pose.group !== 'upper')) return true;
  return !layoutHasFullBody(layout);
}
function poseSupportKind() {
  const pose = selectedPose();
  if (!pose) return 'standing';
  if (pose.support_kind) return pose.support_kind;
  if (pose.framing === 'half' || pose.group === 'upper') return 'upper';
  const text = `${pose.category || ''}${pose.name_zh || ''}`;
  if (/坐/.test(text)) return 'sitting';
  if (/跪/.test(text)) return 'kneeling';
  if (/蹲/.test(text)) return 'squatting';
  if (/卧|趴|躺/.test(text)) return 'lying';
  return 'standing';
}
function poseAlignmentPrompt(lang = state.language) {
  const kind = poseSupportKind();
  const prompts = {
    standing: ['', ''],
    sitting: ['全身视图保持相同人物比例，臀部与支撑面的接触点及座椅位置一致，不要求脚底对齐。', 'Keep the same figure scale and consistent buttock-to-seat contact in every full-body view; foot alignment is not required for the sitting pose.'],
    kneeling: ['全身视图保持相同人物比例，膝盖、小腿和脚掌与支撑面的接触关系一致，不要求站立基线。', 'Keep the same figure scale and consistent knee, calf and foot contact with the support surface, without imposing a standing baseline.'],
    squatting: ['全身视图保持相同人物比例，脚掌接触点与蹲姿重心一致，不要求脚底同线。', 'Keep the same figure scale, foot contact and squatting center of gravity without forcing the feet onto one line.'],
    lying: ['全身视图保持相同人物比例，身体与床面或地面的接触线一致，不使用站立基线。', 'Keep the same figure scale and body contact with the bed or ground, without a standing baseline.'],
    upper: ['', ''],
  };
  return prompts[kind][lang === 'zh' ? 0 : 1];
}
function poseViewCompatibilityPrompt(lang = state.language) {
  if (!selectedPose()) return '';
  return lang === 'zh'
    ? '【统一动作】三个全身视图沿用姿势设置中的同一动作，仅观察方向不同。'
    : 'POSE: The three full-body views preserve the selected pose and differ only in viewing direction.';
}
function setLayout(layoutId) {
  const layout = D.presentation_spec.layouts.find(item => item.id === layoutId);
  if (!layout || !layoutCompatibleForPose(layout)) return;
  state.layout = layoutId;
  state.aspectRatio = currentLayout().default_aspect_ratio;
  ensureCompatibleLighting();
}
function allowedLightPatterns() {
  const angles = isMultiLayout() ? [...new Set(currentPanelViews().map(id => viewSpec(id).angle))] : [state.angle];
  return D.presentation_spec.light_patterns.filter(light => !light.angles || angles.every(angle => light.angles.includes(angle)));
}
function ensureCompatibleLighting() {
  const allowed = allowedLightPatterns();
  if (allowed.some(light => light.id === state.lightPattern)) { lightingNotice = ''; return; }
  const previous = D.presentation_spec.light_patterns.find(light => light.id === state.lightPattern);
  const fallback = allowed.find(light => light.id === 'front_soft') || allowed[0];
  if (fallback) {
    lightingNotice = previous ? `「${previous.name_zh}」不覆盖当前全部视角，已切换为「${fallback.name_zh}」。` : '';
    state.lightPattern = fallback.id;
  }
}
function singleViewIds() { return D.presentation_spec.views.filter(v => !v.id.startsWith('expr_')).map(v => v.id); }
function currentPanelViews() {
  return isMultiLayout() ? currentLayoutVariant().panels.map(panel => panel.view_id) : [state.selectedPanel];
}
function viewCompileMode(shot, angleId) {
  const headView = ['head', 'head_shoulders', 'bust'].includes(shot);
  if (angleId === 'back') return 'back';
  if (['profile', 'rear_three_quarter'].includes(angleId)) return headView ? 'profile_head' : 'profile';
  if (angleId === 'three_quarter') return headView ? 'quarter_head' : 'quarter';
  return headView ? 'head' : 'full';
}
function joinPrompt(parts, lang = state.language) {
  const clean = parts.filter(Boolean).filter((text, index, array) => array.indexOf(text) === index);
  if (state.outputMode === 'tags') return clean.join(lang === 'zh' ? '，' : ', ');
  return clean.join(lang === 'zh' ? '' : ' ');
}
function withoutClothingReferences(text, lang) {
  if (state.presentation !== 'unspecified') return text;
  if (lang === 'zh') {
    return text.replaceAll('肤色与服装颜色自然', '肤色自然')
      .replaceAll('、服装', '')
      .replaceAll('与服装。', '。')
      .replaceAll('与服装，', '，');
  }
  return text.replaceAll('natural skin and garment colors', 'natural skin colors')
    .replaceAll(', outfit', '')
    .replaceAll(' and outfit', '');
}
function compileLayoutPrompt(lang = state.language) {
  const variant = currentLayoutVariant();
  let text = lang === 'zh' ? variant.prompt_zh : variant.prompt_en;
  if (state.aspectRatio !== variant.aspect_ratio) text = text.replaceAll(variant.aspect_ratio, state.aspectRatio);
  text = text.replace(/^一张\d+:\d+的/, '').replace(/^A \d+:\d+ /, '').replace(/^A single \d+:\d+ /, 'A single ');
  if (!isMultiLayout() && state.shotRange === 'full_body') {
    text += lang === 'zh'
      ? '全身构图必须从头顶到足底完整入镜，头顶、双手和双脚均不得被画面边缘或背景参考图裁切，人物四周保留适当留白。'
      : 'The full figure must be visible from the top of the head to the soles of the feet. Do not crop the hair, hands or feet at the image edges or when using a background reference; retain comfortable margins around the figure.';
  }
  if (isMultiLayout() && (variant.panels || []).some(panel => panel.view_id.startsWith('full_'))) {
    if (poseSupportKind() !== 'standing') {
      if (lang === 'zh') {
        text = text.replaceAll('头顶高度与脚底基线一致', '人物比例与支撑关系一致')
          .replaceAll('头顶与脚底基线对应', '支撑面一致')
          .replaceAll('头顶与脚底对齐', '支撑关系一致')
          .replaceAll('支撑脚底严格对齐同一水平线', '支撑点保持一致')
          .replaceAll('脚底对齐', '支撑点对齐')
          .replaceAll('脚底位于同一水平线', '支撑点保持一致');
      } else {
        text = text.replaceAll('ground line', 'support alignment')
          .replaceAll('aligned feet', 'aligned support contacts')
          .replaceAll('aligned head and ground levels', 'consistent scale and support contacts');
      }
    }
    text += poseViewCompatibilityPrompt(lang);
    text += poseAlignmentPrompt(lang);
  }
  if (isMultiLayout() && !selectedPose() && (variant.panels || []).some(panel => panel.view_id.startsWith('full_'))) {
    text += lang === 'zh'
      ? '【统一动作】三个全身视图双臂自然下垂，掌心朝向大腿，手指自然微屈并朝下，不翻腕。'
      : 'POSE: In all three full-body views, both arms hang naturally with palms facing the thighs and fingers slightly curled downward, without rotating the wrists.';
  }
  if (isMultiLayout() && !text.includes('连续无接缝') && !text.includes('无缝连续') && !text.includes('continuous seamless')) {
    if (lang === 'zh') {
      const marker = '单张画面内等比四列幅视图——';
      const seamless = '所有视图共用连续无接缝的统一影棚背景，无分割线、边框或卡片间隙，仅保留自然人物间距；';
      if (text.includes(marker)) text = text.replace(marker, `${marker}${seamless}`);
      else if (text.includes('【画面布局】')) text = text.replace('【画面布局】', `【画面布局】${seamless}`);
      else text = seamless + text;
    } else {
      const marker = 'LAYOUT: One image with four equal columns:';
      const seamless = 'All views share one continuous seamless studio background with no dividers, borders or panel gaps, only natural figure spacing. ';
      if (text.includes(marker)) text = text.replace(marker, `${marker}${seamless}`);
      else if (text.includes('LAYOUT: ')) text = text.replace('LAYOUT: ', `LAYOUT: ${seamless}`);
      else text = seamless + text;
    }
  }
  text = withoutClothingReferences(text, lang);
  if (lang === 'en') text = text.replace(/([.!?])(?=[A-Z])/g, '$1 ');
  return state.outputMode === 'tags' ? text : sentence(text, lang);
}
function outputConstraintsPrompt(lang) {
  const variant = currentLayoutVariant();
  if (state.cardPurpose === 'display' && isMultiLayout()) {
    const names = (variant.panels || []).map(panel => specText(viewSpec(panel.view_id), lang));
    return lang === 'zh'
      ? `仅允许在各区域下方添加简洁的视角标签：${names.join('、')}，不生成其他文字或装饰。`
      : `Only small view labels are allowed below the corresponding panels: ${names.join(', ')}. Do not add other text or decoration.`;
  }
  return lang === 'zh' ? '不生成文字、编号、标签或装饰边框。' : 'Do not generate text, numbers, labels or decorative borders.';
}
function compileBackgroundPrompt(lang = state.language) {
  const multi = isMultiLayout();
  if (state.promptDetail === 'brief') {
    if (state.backgroundType === 'image' && state.backgroundImageMeta) {
      return sentence(lang === 'zh' ? `使用附带的背景参考图，匹配人物透视与照明${multi ? '，各视图场景一致' : ''}` : `Use the attached background reference and match the character's perspective and lighting${multi ? ', with a consistent scene across views' : ''}`, lang);
    }
    const color = D.presentation_spec.background_colors.find(item => item.hex === state.backgroundColor);
    const name = color ? (lang === 'zh' ? color.name_zh : color.name_en) : (lang === 'zh' ? '自定义颜色' : 'custom color');
    return sentence(lang === 'zh' ? `${multi ? '各视图' : '画面'}使用${name}纯色背景，色值 ${state.backgroundColor}，人物轮廓清晰分离` : `Use a flat ${name} background with hex value ${state.backgroundColor}${multi ? ' across all views' : ''}, keeping the character silhouette clearly separated`, lang);
  }
  let text;
  if (state.backgroundType === 'image' && state.backgroundImageMeta) {
    text = lang === 'zh'
      ? '使用附带的背景参考图作为画面背景，保留其主要场景结构、色彩和材质，人物与背景的透视、光照和色调相互匹配，背景参考图不作为角色身份参考'
      : 'Use the attached background reference image for the scene, preserving its main spatial structure, colors and materials. Match the character to its perspective, lighting and color treatment, and do not use the background image as a character identity reference';
    if (multi) text += lang === 'zh' ? '，所有面板共享一致的背景环境' : ', with a consistent background environment across all panels';
  } else {
    const color = D.presentation_spec.background_colors.find(item => item.hex === state.backgroundColor);
    const name = color ? (lang === 'zh' ? color.name_zh : color.name_en) : (lang === 'zh' ? '自定义颜色' : 'custom color');
    text = lang === 'zh'
      ? `${multi ? '所有面板' : '画面'}使用平整均匀的${name}背景，背景色值为 ${state.backgroundColor}，无纹理、无渐变、无杂物，人物轮廓与背景清晰分离`
      : `Use a flat, uniform ${name} background with hex value ${state.backgroundColor} ${multi ? 'across all panels' : 'for the image'}, without texture, gradients or clutter, keeping the character silhouette clearly separated from the background`;
  }
  return state.outputMode === 'tags' ? text : sentence(text, lang);
}
function compileCameraPrompt(lang = state.language, viewId = null) {
  const lens = D.presentation_spec.lenses.find(x => x.id === state.lens);
  const projection = D.presentation_spec.projections.find(x => x.id === state.projection);
  const depth = D.presentation_spec.depths.find(x => x.id === state.depth);
  const focus = D.presentation_spec.focuses.find(x => x.id === state.focus);
  const composition = D.presentation_spec.compositions.find(x => x.id === state.composition);
  const view = viewSpec(viewId || state.selectedPanel);
  const selectedView = !view || view.id === state.selectedPanel;
  const shot = selectedView ? state.shotRange : view.shot;
  const angleId = selectedView ? state.angle : view.angle;
  const heightId = !selectedView && view.camera_height ? view.camera_height : state.cameraHeight;
  const height = D.presentation_spec.heights.find(x => x.id === heightId);
  const range = D.presentation_spec.shot_ranges.find(x => x.id === shot);
  const angle = D.presentation_spec.angles.find(x => x.id === angleId);
  let focusText = specText(focus, lang);
  if (isMultiLayout() && state.focus === 'eyes' && currentPanelViews().some(id => viewSpec(id)?.angle === 'back')) {
    focusText = lang === 'zh' ? (state.promptDetail === 'brief' ? '所有视图主体清晰对焦' : '所有视图主体清晰对焦，可见面部、发丝、手足与身体结构清楚') : (state.promptDetail === 'brief' ? 'sharp focus on the subject in every view' : 'sharp focus on the subject in every view, with visible facial features, hair, hands, feet and body structure clearly rendered');
  }
  const cameraMode = currentVisualStyle().camera_mode;
  const lensText = cameraMode === 'photographic' ? specText(lens, lang) : (lang === 'zh' ? '平视构图，透视自然' : 'balanced eye-level composition with natural perspective');
  const depthText = cameraMode === 'photographic' ? specText(depth, lang) : (cameraMode === 'lineart' ? (lang === 'zh' ? '无摄影景深效果' : 'no photographic depth-of-field effect') : '');
  if (cameraMode !== 'photographic') focusText = lang === 'zh' ? '角色主体与细节清晰' : 'clear subject and detail rendering';
  const shared = [lensText, specText(projection, lang), depthText, focusText, specText(height, lang)].filter(Boolean);
  if (state.outputMode === 'tags') {
    const parts = [];
    if (!isMultiLayout()) parts.push(specText(range, lang), specText(angle, lang));
    parts.push(...shared, specText(composition, lang), lang === 'zh' ? `画幅${state.aspectRatio}` : `${state.aspectRatio} aspect ratio`);
    return parts.filter(Boolean).join(lang === 'zh' ? '，' : ', ');
  }
  if (state.promptDetail === 'brief') {
    if (isMultiLayout()) return sentence(lang === 'zh' ? `全卡使用${shared.join('，')}，${specText(composition, lang)}，画幅${state.aspectRatio}` : `The full card uses ${joinEn(shared)}, ${specText(composition, lang)} and a ${state.aspectRatio} aspect ratio`, lang);
    const framing = view && view.id.startsWith('expr_') ? specText(view, lang) : `${specText(range, lang)}${lang === 'zh' ? '' : ' in '}${specText(angle, lang)}`;
    return sentence(lang === 'zh' ? `${framing}，${shared.join('，')}，${specText(composition, lang)}，画幅${state.aspectRatio}` : `${framing}, ${joinEn(shared)}, ${specText(composition, lang)} and a ${state.aspectRatio} aspect ratio`, lang);
  }
  if (isMultiLayout()) {
    return lang === 'zh'
      ? sentence(`全卡使用${shared.join('，')}，${specText(composition, lang)}，画幅${state.aspectRatio}`, lang)
      : sentence(`The full card uses ${joinEn(shared)}, ${specText(composition, lang)} and a ${state.aspectRatio} aspect ratio`, lang);
  }
  const framing = view && view.id.startsWith('expr_') ? specText(view, lang) : `${specText(range, lang)}${lang === 'zh' ? '' : ' in '}${specText(angle, lang)}`;
  if (lang === 'zh') return sentence(`画面为${framing}，${specText(composition, lang)}，画幅${state.aspectRatio}。使用${shared.join('，')}`, lang);
  return sentence(`The image is ${articlePhrase(framing)}, with ${specText(composition, lang)} and a ${state.aspectRatio} aspect ratio. It is captured with ${joinEn(shared)}`, lang);
}
function compileLightingPrompt(lang = state.language) {
  const light = D.presentation_spec.light_patterns.find(x => x.id === state.lightPattern);
  const temperature = D.presentation_spec.temperatures.find(x => x.id === state.temperature);
  if (state.outputMode === 'tags') return withoutClothingReferences([specText(light, lang), specText(temperature, lang), isMultiLayout() ? (lang === 'zh' ? '所有面板照明一致' : 'consistent lighting across all panels') : ''].filter(Boolean).join(lang === 'zh' ? '，' : ', '), lang);
  let text = lang === 'zh' ? `照明采用${specText(light, lang)}，${specText(temperature, lang)}` : `Lighting uses ${specText(light, lang)} with ${specText(temperature, lang)}`;
  if (isMultiLayout()) text += lang === 'zh' ? (state.promptDetail === 'brief' ? '，各视图照明一致' : '，所有面板保持相同的照明方向、强度、柔硬程度、色温和色彩还原') : (state.promptDetail === 'brief' ? ', with consistent lighting across all views' : ', with the same direction, intensity, softness, color temperature and color rendering across all panels');
  return sentence(withoutClothingReferences(text, lang), lang);
}
function compileCameraPreview(lang = state.language) {
  return joinPrompt([compileCameraPrompt(lang), compileBackgroundPrompt(lang)], lang);
}
function compileVisualStylePrompt(lang = state.language) {
  const style = currentVisualStyle();
  let text = stripSentence(specText(style, lang));
  if (isMultiLayout()) text += lang === 'zh' ? (state.promptDetail === 'brief' ? '，各视图画风一致' : '，所有视图使用相同的线条、上色方式、材质处理和画风') : (state.promptDetail === 'brief' ? ' Use a consistent visual style across all views' : ' All views use the same linework, shading, material treatment and visual style');
  return state.outputMode === 'tags' ? text : sentence(text, lang);
}
function renderViewPrompt(viewId, lang = state.language) {
  const view = viewSpec(viewId);
  const selectedView = viewId === state.selectedPanel;
  const shot = selectedView ? state.shotRange || view.shot : view.shot;
  const angleId = selectedView ? state.angle || view.angle : view.angle;
  const profile = promptContentProfile();
  const core = styleAdjustedCore(compileGlobal(viewCompileMode(shot, angleId), lang, state.outputMode, profile, angleId), lang);
  return joinPrompt([core, compileVisualStylePrompt(lang), compileCameraPrompt(lang, viewId), compileBackgroundPrompt(lang), compileLightingPrompt(lang)], lang);
}
function compilePromptSections(lang = state.language) {
  const profile = promptContentProfile();
  const mode = isMultiLayout() ? 'identity' : viewCompileMode(state.shotRange || viewSpec(state.selectedPanel).shot, state.angle || viewSpec(state.selectedPanel).angle);
  const identity = styleAdjustedCore(compileGlobal(mode, lang, state.outputMode, profile), lang);
  const framing = joinPrompt([compileLayoutPrompt(lang), compileCameraPrompt(lang, state.selectedPanel)], lang);
  const backgroundLighting = joinPrompt([compileBackgroundPrompt(lang), compileLightingPrompt(lang), outputConstraintsPrompt(lang)], lang);
  const sections = [
    {id: 'visualStyle', content: compileVisualStylePrompt(lang)},
    {id: 'identity', content: identity},
    {id: 'framing', content: framing},
    {id: 'backgroundLighting', content: backgroundLighting},
  ];
  return sections.filter(section => section.content);
}
function renderCardPrompt(lang = state.language) {
  const labels = {
    visualStyle: lang === 'zh' ? '画面风格' : 'Visual style',
    identity: lang === 'zh' ? '人物' : 'Character',
    framing: lang === 'zh' ? '景别与构图' : 'Framing and composition',
    backgroundLighting: lang === 'zh' ? '背景与照明' : 'Background and lighting',
  };
  const sections = compilePromptSections(lang).map(section => ({
    ...section,
    content: state.promptPrefixes[section.id] ? `【${labels[section.id]}】\n${section.content}` : section.content,
  }));
  if (state.outputMode === 'tags') return sections.map(section => section.content).join(lang === 'zh' ? '，' : ', ');
  if (state.promptSectioned) return sections.map(section => section.content).join('\n');
  return sections.map(section => section.content).join(lang === 'zh' ? '' : ' ');
}
function withLanguage(lang, fn) {
  const previous = state.language;
  state.language = lang;
  const result = fn();
  state.language = previous;
  return result;
}
function renderBlocks() {
  $('blocks').innerHTML = D.blocks.map(block =>
    `<button data-block="${block.id}" class="${state.block === block.id ? 'active' : ''}">${block.name_zh}</button>`).join('');
}
function axisCard(axis) {
  const selected = state.selected[axis.id];
  const selectedOption = axis.options.find(v => v.id === selected);
  const impressionNote = selectedOption?.impression_zh
    ? `<p class="panel-intro">气质：${esc(selectedOption.impression_zh)}（女性：${esc(selectedOption.female_impression_zh || '')}；男性：${esc(selectedOption.male_impression_zh || '')}）</p>`
    : '';
  const renderValue = raw => {
    const v = displayOption(raw);
    const adjusted = axis.id === 'body_shape' && selected === v.id && bodyTypeProfileStatus(v.id) === 'mixed';
    const recommended = (axis.id === 'iris_color' || axis.id === 'iris_color_alt') && recommendedIris(v.id);
    const className = `${selected === v.id ? 'selected' : ''} ${adjusted ? 'mixed' : ''} ${recommended ? 'recommended' : ''}`;
    const tooltip = [v.prompt_zh, v.prompt_en, v.impression_zh ? `气质：${v.impression_zh}` : '', v.female_impression_zh ? `女性气质：${v.female_impression_zh}` : '', v.male_impression_zh ? `男性气质：${v.male_impression_zh}` : ''].filter(Boolean).join('\n');
    return `<button data-axis="${axis.id}" data-value="${v.id}" class="${className}" title="${esc(tooltip)}">${v.name_zh}${adjusted ? ' · 已微调' : ''}</button>`;
  };
  const grouped = axis.options.some(v => v.group_zh);
  const valuesMarkup = grouped
    ? (() => {
        const groups = [];
        axis.options.forEach(v => {
          const name = v.group_zh || '';
          let group = groups.find(item => item.name === name);
          if (!group) { group = {name, items: []}; groups.push(group); }
          group.items.push(v);
        });
        return groups.map(group => `<div class="value-group">${group.name ? `<span class="value-group-label">${esc(group.name)}</span>` : ''}<div class="values">${group.items.map(renderValue).join('')}</div></div>`).join('');
      })()
    : `<div class="values">${axis.options.map(renderValue).join('')}</div>`;
  return `<section class="card axis-card"><h3>${axis.name_zh}</h3>${impressionNote}${valuesMarkup}
    <details class="custom-area"><summary>自定义${axis.name_zh}</summary><div class="grid">
      <div class="field"><label>中文描述</label><input id="custom-zh-${axis.id}" data-custom="${axis.id}" value="${esc(state.custom[axis.id]?.zh || '')}" placeholder="用户或 AI 另外补充"></div>
      <div class="field"><label>英文提示词</label><input id="custom-en-${axis.id}" data-custom="${axis.id}" value="${esc(state.custom[axis.id]?.en || '')}" placeholder="English prompt"></div>
      <button data-apply-custom="${axis.id}">应用自定义</button>
    </div></details></section>`;
}
function selectedAppearanceGoals() {
  const ids = [state.appearance.base, state.appearance.primaryStyle, ...state.appearance.secondaryStyles];
  return ids.map(id => D.appearance_goals.find(goal => goal.id === id)).filter(Boolean);
}
function selectedAlignments() {
  return state.alignments.map(id => D.alignment_goals.find(goal => goal.id === id)).filter(Boolean);
}
function isGoalSelected(goal, kind) {
  if (kind === 'base') return state.appearance.base === goal.id;
  if (kind === 'alignment') return state.alignments.includes(goal.id);
  return state.appearance.primaryStyle === goal.id || state.appearance.secondaryStyles.includes(goal.id);
}
function goalButton(goal, kind) {
  let status = '';
  let badge = '';
  if (kind === 'base' && state.appearance.base === goal.id) status = 'selected';
  if (kind === 'style') {
    if (state.appearance.primaryStyle === goal.id) { status = 'selected primary'; badge = '主'; }
    else {
      const index = state.appearance.secondaryStyles.indexOf(goal.id);
      if (index >= 0) { status = 'selected secondary'; badge = `辅${index + 1}`; }
    }
  }
  if (kind === 'alignment' && state.alignments.includes(goal.id)) status = 'selected';
  return `<button class="goal-button ${status}" data-goal-kind="${kind}" data-goal-id="${goal.id}" title="${esc(goal.prompt_zh)}">${goal.name_zh}${badge ? `<span class="goal-badge">${badge}</span>` : ''}</button>`;
}
function goalGroupsMarkup(goals, kind) {
  const groups = new Map();
  goals.forEach(goal => {
    if (!groups.has(goal.group_zh)) groups.set(goal.group_zh, []);
    groups.get(goal.group_zh).push(goal);
  });
  return [...groups.entries()].map(([group, items], index) => {
    const selectedCount = items.filter(goal => isGoalSelected(goal, kind)).length;
    return `<details class="goal-group" ${selectedCount || index === 0 ? 'open' : ''}><summary>${group}<small>${selectedCount}/${items.length}</small></summary><div class="values">${items.map(goal => goalButton(goal, kind)).join('')}</div></details>`;
  }).join('');
}
function appearanceSelectionSummary() {
  const primary = D.appearance_goals.find(goal => goal.id === state.appearance.primaryStyle);
  const base = D.appearance_goals.find(goal => goal.id === state.appearance.base);
  const secondary = state.appearance.secondaryStyles.map(id => D.appearance_goals.find(goal => goal.id === id)).filter(Boolean);
  return `<div class="selection-strip"><span>基准：<strong>${base?.name_zh || '未选择'}</strong></span><span>主风格：<strong>${primary?.name_zh || '未选择'}</strong></span><span>辅助：<strong>${secondary.map(goal => goal.name_zh).join('、') || '无'}</strong></span>${secondary.map(goal => `<button class="mini" data-set-primary="${goal.id}">将${goal.name_zh}设为主风格</button>`).join('')}</div>`;
}
function renderBase() {
  const goals = D.appearance_goals;
  const alignments = selectedAlignments();
  $('panel').innerHTML = `<h2>基底</h2><p class="panel-intro">基础身份只负责定调；族裔进入提示词，但不自动附加固定五官。</p>
    <div class="grid">
      <div class="card field"><label>年龄</label><input id="age" type="number" min="0" max="120" step="1" value="${state.age}"></div>
      <div class="card field"><label>性别</label><select id="gender"><option value="female" ${state.gender === 'female' ? 'selected' : ''}>女性</option><option value="male" ${state.gender === 'male' ? 'selected' : ''}>男性</option></select></div>
      <div class="card field"><label>族裔（可选）</label><select id="ethnicity">${D.ethnicities.map(v => `<option value="${v.id}" ${state.ethnicity === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
    </div>
    <h3>美丑与风格</h3><p class="panel-intro">美丑基准单选；主风格 1 项，辅助风格最多 2 项。点击已选项可取消。</p>
    ${appearanceSelectionSummary()}
    <h4>美丑基准</h4><div class="values">${goals.filter(goal => goal.role === 'base').map(goal => goalButton(goal, 'base')).join('')}</div>
    <h4>风格气质</h4>${goalGroupsMarkup(goals.filter(goal => goal.role === 'style'), 'style')}
    <h3>正邪倾向</h3><p class="panel-intro">独立于美丑，可选择最多 2 项，用于定义角色的道德与神态倾向。当前：${alignments.map(goal => goal.name_zh).join('、') || '未选择'}。</p>
    ${goalGroupsMarkup(D.alignment_goals, 'alignment')}
    ${state.presentation === 'nude' ? '<p class="panel-intro">裸身模式已开启：私处与体毛轴位于「体型」面板最下方。</p>' : ''}`;
}
function isEyePreset(preset) {
  return Boolean(preset?.identity_bindings) && D.eye_presets.some(item => item.id === preset.id);
}
function eyePresetIdentityFull(preset) {
  return Object.entries(preset.identity_bindings).every(([axisId, valueId]) => state.selected[axisId] === valueId);
}
function featurePresetStatus(preset) {
  if (isEyePreset(preset)) {
    const bindings = Object.entries(preset.identity_bindings);
    const hits = bindings.filter(([axisId, valueId]) => state.selected[axisId] === valueId).length;
    if (state.eyePreset === preset.id) return hits === bindings.length ? 'full' : hits === 0 ? 'off' : 'mixed';
    return hits === 0 ? 'off' : 'mixed';
  }
  const bindings = Object.entries(preset.bindings);
  const hits = bindings.filter(([axisId, valueId]) => state.selected[axisId] === valueId).length;
  return hits === 0 ? 'off' : hits === bindings.length ? 'full' : 'mixed';
}
function featurePresetAdjusted(preset) {
  if (!isEyePreset(preset) || state.eyePreset !== preset.id || !eyePresetIdentityFull(preset)) return false;
  return Object.entries(preset.bindings).some(([axisId, valueId]) => state.selected[axisId] !== valueId);
}
function featurePresetMarkup(presets, kind) {
  return `<div class="feature-preset-grid">${presets.map(preset => {
    const status = featurePresetStatus(preset);
    const countBindings = kind === 'eye' ? preset.identity_bindings : preset.bindings;
    const total = Object.keys(countBindings).length;
    const hits = Object.entries(countBindings).filter(([axisId, valueId]) => state.selected[axisId] === valueId).length;
    const adjusted = featurePresetAdjusted(preset);
    return `<button class="feature-preset ${status} ${adjusted ? 'adjusted' : ''}" data-feature-preset="${preset.id}" data-preset-kind="${kind}" title="${esc(preset.summary_zh || '')}">${kind === 'eye' ? eyePresetIcon(preset.id) : ''}<span>${hits}/${total}</span><strong>${preset.name_zh}${adjusted ? ' · 微调' : ''}</strong>${kind === 'eye' ? `<small>${preset.summary_zh}</small>` : ''}</button>`;
  }).join('')}</div>`;
}
function applyFeaturePreset(preset) {
  const bindings = Object.entries(preset.bindings);
  if (isEyePreset(preset)) {
    const cancel = state.eyePreset === preset.id && featurePresetStatus(preset) === 'full' && !featurePresetAdjusted(preset);
    if (cancel) {
      bindings.forEach(([axisId, valueId]) => {
        if (state.selected[axisId] === valueId) delete state.selected[axisId];
      });
      state.eyePreset = '';
    } else {
      bindings.forEach(([axisId, valueId]) => { state.selected[axisId] = valueId; });
      state.eyePreset = preset.id;
    }
    render();
    return;
  }
  if (featurePresetStatus(preset) === 'full') {
    bindings.forEach(([axisId, valueId]) => {
      if (state.selected[axisId] === valueId) delete state.selected[axisId];
    });
  } else bindings.forEach(([axisId, valueId]) => { state.selected[axisId] = valueId; });
  render();
}
function renderAnimalFacePanel() {
  const zh = state.language === 'zh';
  return `<h3>动物系脸型</h3><p class="panel-intro">点击动物系自动补齐关联特征；浅色虚线表示混合，再次点击可补全或取消。</p>
    <div class="prototype-grid">${D.prototypes.map(p => {
      const status = prototypeStatus(p);
      const total = effectivePrototype(p).length;
      const hits = effectivePrototype(p).filter(([axisId, valueId]) => state.selected[axisId] === valueId).length;
      const name = zh ? p.name_zh : p.name_en || p.id;
      const role = zh ? p.role_zh : p.role_en || p.role_zh;
      const modifier = zh ? D.prototype_modifiers_zh[p.id] || '' : p.modifier_en;
      return `<button class="prototype ${status}" data-prototype="${p.id}"><span class="state-count">${hits}/${total}</span><strong>${name}</strong><small class="role">${role}</small><small>${modifier}</small></button>`;
    }).join('')}</div>`;
}
function heterochromiaControlMarkup() {
  const enabled = heterochromiaEnabled();
  const current = state.selected.iris_heterochromia;
  const options = A.iris_heterochromia.options.filter(o => o.id !== 'same');
  return `<section class="card axis-card"><h3>虹膜异色</h3>
    <div class="values"><button data-heterochromia-toggle class="${enabled ? 'selected' : ''}">${enabled ? '异色开关：已开启' : '异色开关：关闭'}</button></div>
    ${enabled
      ? `<p class="panel-intro">开启后默认与主色相同；改为不同颜色后生成异色描述。主色为左眼，异色为右眼；异色与主色共用瞳色深浅。</p><div class="values">${options.map(o => `<button data-axis="iris_heterochromia" data-value="${o.id}" class="${current === o.id ? 'selected' : ''}" title="${esc(o.prompt_zh)}">${o.name_zh}</button>`).join('')}</div>`
      : '<p class="panel-intro">开启后可定义另一只眼或局部区域的异色；关闭时清空异色设置。</p>'}
  </section>`;
}
function renderFeatures() {
  const axes = D.axes.filter(axis => axis.block === 'FEATURES');
  const browMain = axes.filter(axis => axis.section === 'brow');
  const browAdvanced = axes.filter(axis => axis.section === 'brow_advanced');
  const pick = ids => ids.map(id => A[id]).filter(Boolean);
  const eyeShapeGroup = pick(['eye_shape', 'eye_size', 'eye_tilt', 'eyelid_crease']);
  const eyeIrisMain = pick(['iris_color', 'iris_depth']);
  const eyeIrisGroup = pick(['iris_white_ratio', 'scleral_show', 'sclera_base', 'sclera_redness', 'sclera_vessels']);
  const eyeLashGroup = pick(['eyelash_style']);
  const eyeAdvancedStructure = pick(['eye_opening_height', 'eye_canthus', 'outer_canthus', 'epicanthal_fold', 'eye_spacing', 'eye_socket', 'eyelid_fullness', 'eye_lid_coverage', 'upper_iris_coverage', 'eye_undereye', 'lower_lid_fullness', 'eye_bags', 'eye_symmetry', 'brow_projection']);
  const eyeAdvancedIris = pick(['limbal_ring', 'iris_pattern']);
  const eyeAdvancedWhite = pick(['sclera_vessel_distribution']);
  const nose = axes.filter(axis => axis.id.startsWith('nose_') || axis.id === 'nasal_base_projection');
  const lips = pick(['lip_shape', 'mouth_corners', 'mouth_width', 'lip_projection']);
  const ears = axes.filter(axis => axis.id.startsWith('ear_'));
  const renderAxis = axis => axis.id === 'brow_shape' ? featureShapeAxisCard(axis, 'brow') : axis.id === 'eye_shape' ? featureShapeAxisCard(axis, 'eye') : axisCard(axis);
  $('panel').innerHTML = `<h2>五官</h2><p class="panel-intro">眉毛在前，眼睛随后。条目均描述可见外观；眼型名称定义形状，眼睛大小独立控制。</p>
    ${renderAnimalFacePanel()}
    <h3>眉毛</h3><h4>眉形风格预设</h4>${featurePresetMarkup(D.brow_presets, 'brow')}
    ${browMain.map(renderAxis).join('')}
    <details class="advanced-face"><summary>眉头、眉峰、眉尾与位置高级微调</summary>${browAdvanced.map(renderAxis).join('')}</details>
    <h3>眼睛</h3><h4>眼型预设</h4><p class="panel-intro">点击预设直接产生对应眼型名称；眼睛大小不随眼型联动，眼皮、瞳色和睫毛保持独立。</p>${featurePresetMarkup(D.eye_presets, 'eye')}
    <h4>眼形、占比与走势</h4>${eyeShapeGroup.map(renderAxis).join('')}
    <h4>睫毛</h4>${eyeLashGroup.map(renderAxis).join('')}
    <h4>虹膜与眼白</h4>${eyeIrisMain.map(renderAxis).join('')}${heterochromiaControlMarkup()}${heterochromiaEnabled() ? renderAxis(A.iris_color_alt) : ''}${eyeIrisGroup.map(renderAxis).join('')}
    <details class="advanced-face"><summary>眼角、眼窝、眼皮遮盖与下睑精细调整</summary>${eyeAdvancedStructure.map(renderAxis).join('')}</details>
    <details class="advanced-face"><summary>虹膜边缘、纹理与异色</summary>${eyeAdvancedIris.map(renderAxis).join('')}</details>
    <details class="advanced-face"><summary>血丝分布精细调整</summary>${eyeAdvancedWhite.map(renderAxis).join('')}</details>
    <h3>鼻子</h3>${nose.map(renderAxis).join('')}
    <h3>嘴唇</h3><p class="panel-intro">先选择唇形；微笑唇会自动关联嘴角微翘。</p>${lips.map(renderAxis).join('')}
    <h3>耳廓</h3>${ears.map(renderAxis).join('')}`;
}
function renderForm() {
  const axes = D.axes.filter(axis => axis.block === 'FORM');
  const renderAxis = axis => axis.id === 'face_shape' ? faceShapeAxisCard(axis) : axisCard(axis);
  const frontal = axes.filter(axis => axis.section === 'frontal' || axis.id === 'face_ratio')
    .sort((a, b) => D.semantics.axis_map[a.id].order - D.semantics.axis_map[b.id].order);
  const profile = axes.filter(axis => ['profile', 'cranial'].includes(axis.section));
  const neck = axes.filter(axis => axis.section === 'neck');
  const neckAdvanced = axes.filter(axis => axis.section === 'neck_advanced');
  const advanced = axes.filter(axis => axis.section === 'advanced');
  const local = axes.filter(axis => !frontal.includes(axis) && !profile.includes(axis) && !neck.includes(axis) && !neckAdvanced.includes(axis) && !advanced.includes(axis));
  $('panel').innerHTML = `<h2>面型与动物系脸型</h2>
    ${renderAnimalFacePanel()}
    <h3>正面轮廓</h3><p class="panel-intro">八种轮廓原型与长宽比例、三庭和转折分别控制。</p>${frontal.map(renderAxis).join('')}
    <h3>侧面颅面</h3><p class="panel-intro">凸凹描述整体侧貌；额部、中面、唇颌、下颌与颏部独立决定形成方式。</p>${profile.map(renderAxis).join('')}
    <h3>颈部与颈肩过渡</h3>${neck.map(renderAxis).join('')}
    <details class="advanced-face"><summary>颈长、颈围、肌肉与喉部高级微调</summary>${neckAdvanced.map(renderAxis).join('')}</details>
    <h3>五官与局部微调</h3>${local.map(renderAxis).join('')}
    <h3>高级颅面</h3><details class="advanced-face"><summary>展开高级颅面与数值比例</summary>
      <div class="card field"><label>面部形态指数（可选，分析记录）</label><input id="faceIndex" type="number" min="60" max="120" step="0.1" value="${state.faceIndex}"><small>形态面高 ÷ 颧宽 × 100；仅作分析元数据，不进入出图提示词</small></div>
      ${advanced.map(renderAxis).join('')}</details>`;
}
function renderHair() {
  if (state.hairEra === 'ancient') { renderAncientHair(); return; }
  const filters = state.hairFilters;
  const styles = modernHairStyles();
  const selected = selectedModernHair();
  const visible = modernHairFilteredStyles();
  const filterHtml = modernHairGroups().map(group => {
    const selectedTags = (filters.tags && filters.tags[group.id]) || [];
    const baseList = modernHairFilteredStyles(group.id);
    const tagButtons = group.tags.map(tag => {
      const count = baseList.filter(style => (style.tags || []).includes(tag)).length;
      const active = selectedTags.includes(tag);
      const tagAliases = (MODERN_HAIR.tag_aliases || {})[tag] || [];
      const title = tagAliases.length ? ` title="${esc(tagAliases.join('、'))}"` : '';
      return `<button type="button" class="hair-tag ${active ? 'selected' : ''}" data-hair-tag-group="${group.id}" data-hair-tag="${esc(tag)}"${title} ${count === 0 && !active ? 'disabled' : ''}>${esc(tag)}<small>${count}</small></button>`;
    }).join('');
    return `<details class="hair-filter-group" open><summary>${esc(group.name_zh)}${selectedTags.length ? `（已选 ${selectedTags.length}）` : ''}</summary><div class="hair-tags">${tagButtons}</div></details>`;
  }).join('');
  const genders = [['all', '全部'], ['female', '女'], ['male', '男']].map(([id, label]) => `<button type="button" class="${filters.gender === id ? 'selected' : ''}" data-hair-gender="${id}">${label}</button>`).join('');
  const lengths = ['all', ...(MODERN_HAIR.lengths || [])].map(value => `<button type="button" class="${filters.length === value ? 'selected' : ''}" data-hair-length="${esc(value)}">${value === 'all' ? '全部长度' : esc(value)}</button>`).join('');
  const cards = visible.map(style => {
    const aliases = style.aliases || [];
    const aliasHtml = aliases.length ? `<span class="hair-alias">${esc(aliases.join('、'))}</span>` : '';
    return `
    <button type="button" class="card hair-card ${String(state.hairStyle) === String(style.id) ? 'selected' : ''}" data-hair-style="${style.id}" title="${esc(style.name_en || style.name_zh)}">
      <img src="../${esc(style.preview)}" alt="${esc(style.name_zh)}三视图预览" loading="lazy">
      <span class="hair-info"><strong class="hair-card-title">${esc(style.name_zh)}${aliasHtml}</strong><small>${esc(modernHairCardSummary(style))}</small></span>
    </button>`;
  }).join('');
  const currentPrompt = selected ? hairDescriptionText(state.language) : '';
  const activeColor = selectedHairColor();
  const colorHtml = `<section class="hair-color-section">
      <div class="hair-color-head"><h3>头发颜色</h3><span class="hair-color-current"><i class="hair-color-dot" style="background:${esc(activeColor?.swatch || '#888888')}"></i>${esc(activeColor ? activeColor.name_zh : '未选择')}</span></div>
      <p class="hair-color-hint">发色独立于发型；卡片预览图仅展示发型轮廓，最终提示词按所选发色与发型拼接。</p>
      ${hairColorGroups().map(group => `<div class="hair-color-group"><span class="hair-color-group-title">${esc(group.name_zh)}</span><div class="hair-color-chips">${hairColors().filter(color => color.group === group.id).map(color => `<button type="button" class="hair-color-chip ${activeColor && color.id === activeColor.id ? 'selected' : ''}" data-hair-color="${esc(color.id)}" title="${esc(color.name_en || color.name_zh)}"><i style="background:${esc(color.swatch || '#888888')}"></i>${esc(color.name_zh)}</button>`).join('')}</div></div>`).join('')}
    </section>`;
  const selectedAliases = selected?.aliases || [];
  const selectedAliasHtml = selectedAliases.length ? `<span class="hair-alias">${esc(selectedAliases.join('、'))}</span>` : '';
  const detail = selected ? `
    <section class="card hair-detail">
      <div class="hair-detail-head">
        <div>
          <div class="hair-detail-title-row"><h3>${esc(selected.name_zh)}</h3>${selectedAliasHtml}<button type="button" class="hair-detail-cancel" data-hair-style="${selected.id}">取消选择</button></div>
          <small>${esc(selected.name_en || '')}</small>
        </div>
        <div class="hair-detail-meta"><span class="hair-pill hair-color-pill"><i class="hair-color-dot" style="background:${esc(activeColor?.swatch || '#888888')}"></i>${esc(activeColor ? activeColor.name_zh : '未选发色')}</span><span class="hair-pill">${esc(modernHairGenderLabel(selected.gender))}</span><span class="hair-pill">${esc(selected.length)}</span></div>
      </div>
      <div class="hair-detail-tags">${selected.tags.map(tag => `<span class="hair-pill">${esc(tag)}</span>`).join('')}</div>
      <div class="hair-detail-body">
        <img class="hair-detail-preview" src="../${esc(selected.preview)}" alt="${esc(selected.name_zh)}三视图预览" data-hair-preview-open="1" title="点击查看原图">
        <div class="hair-detail-text">
          <div class="hair-prompt-head"><label for="hairPrompt">${state.language === 'zh' ? '描述提示词' : 'Prompt'}</label><button type="button" data-copy-hair="current">${state.language === 'zh' ? '复制提示词' : 'Copy prompt'}</button></div>
          <textarea id="hairPrompt" rows="5" readonly>${esc(currentPrompt || '')}</textarea>
        </div>
      </div>
    </section>` : '';
  $('panel').innerHTML = `<div class="hair-top-row"><h2>发型</h2><p class="hair-intro">同一标签组内多选为“或”，不同标签组之间为“且”。标签数量按当前筛选条件实时统计，灰色标签表示当前条件下无匹配。显示 ${visible.length} / ${styles.length} 款。</p><a class="hair-studio-link" href="hair-studio.html" target="_blank" rel="noopener">制作发型</a></div>
    <div class="hair-era-tabs"><button type="button" class="${state.hairEra === 'modern' ? 'selected' : ''}" data-hair-era="modern">现代</button><button type="button" class="${state.hairEra === 'ancient' ? 'selected' : ''}" data-hair-era="ancient">古代</button></div>
    ${colorHtml}
    <div class="hair-toolbar">
      <input id="hairSearch" type="search" placeholder="搜索发型名、别名、标签或提示词" value="${esc(filters.search || '')}">
      <div class="hair-length-tabs">${lengths}</div>
      <div class="hair-gender-tabs">${genders}</div>
      <button type="button" data-hair-reset>清空筛选</button>
    </div>
    <div class="hair-filters">${filterHtml}</div>
    ${detail}
    <div class="hair-grid">${cards || '<p class="panel-intro">没有符合条件的发型。</p>'}</div>`;
}
function renderAncientHair() {
  const filters = state.ancientFilters || {search: ''};
  const styles = ancientHairStyles();
  const selected = selectedAncientHair();
  const visible = ancientHairFilteredStyles();
  const activeColor = selectedHairColor();
  const colorHtml = `<section class="hair-color-section">
      <div class="hair-color-head"><h3>头发颜色</h3><span class="hair-color-current"><i class="hair-color-dot" style="background:${esc(activeColor?.swatch || '#888888')}"></i>${esc(activeColor ? activeColor.name_zh : '未选择')}</span></div>
      <p class="hair-color-hint">发色独立于发型；古代发髻默认自然深棕，最终提示词按所选发色、发髻名称与描述拼接。</p>
      ${hairColorGroups().map(group => `<div class="hair-color-group"><span class="hair-color-group-title">${esc(group.name_zh)}</span><div class="hair-color-chips">${hairColors().filter(color => color.group === group.id).map(color => `<button type="button" class="hair-color-chip ${activeColor && color.id === activeColor.id ? 'selected' : ''}" data-hair-color="${esc(color.id)}" title="${esc(color.name_en || color.name_zh)}"><i style="background:${esc(color.swatch || '#888888')}"></i>${esc(color.name_zh)}</button>`).join('')}</div></div>`).join('')}
    </section>`;
  const cards = visible.map(style => {
    const aliases = style.aliases || [];
    const aliasHtml = aliases.length ? `<span class="hair-alias">${esc(aliases.join('、'))}</span>` : '';
    return `<button type="button" class="card hair-card ${String(state.hairAncientStyle) === String(style.id) ? 'selected' : ''}" data-hair-style="${esc(style.id)}" title="${esc(style.name_en || style.name_zh)}">
      <img src="../${esc(style.preview)}" alt="${esc(style.name_zh)}三视图预览" loading="lazy">
      <span class="hair-info"><strong class="hair-card-title">${esc(style.name_zh)}${aliasHtml}</strong><small>${esc(style.era)} · ${esc(style.structure)}</small></span>
    </button>`;
  }).join('');
  const currentPrompt = selected ? hairDescriptionText(state.language) : '';
  const selectedAliases = selected?.aliases || [];
  const selectedAliasHtml = selectedAliases.length ? `<span class="hair-alias">${esc(selectedAliases.join('、'))}</span>` : '';
  const detail = selected ? `
    <section class="card hair-detail">
      <div class="hair-detail-head">
        <div>
          <div class="hair-detail-title-row"><h3>${esc(selected.name_zh)}</h3>${selectedAliasHtml}<button type="button" class="hair-detail-cancel" data-hair-style="${esc(selected.id)}">取消选择</button></div>
          <small>${esc(selected.name_en || '')}</small>
        </div>
        <div class="hair-detail-meta"><span class="hair-pill hair-color-pill"><i class="hair-color-dot" style="background:${esc(activeColor?.swatch || '#888888')}"></i>${esc(activeColor ? activeColor.name_zh : '未选发色')}</span><span class="hair-pill">${esc(selected.era)}</span><span class="hair-pill">${esc(selected.structure)}</span></div>
      </div>
      <div class="hair-detail-tags"><span class="hair-pill">${esc(selected.gender === 'male' ? '男' : selected.gender === 'any' ? '中性' : '女')}</span>${(selected.aliases || []).map(alias => `<span class="hair-pill">${esc(alias)}</span>`).join('')}</div>
      <div class="hair-detail-body">
        <img class="hair-detail-preview" src="../${esc(selected.preview)}" alt="${esc(selected.name_zh)}三视图预览" data-hair-preview-open="1" title="点击查看原图">
        <div class="hair-detail-text">
          <div class="hair-prompt-head"><label for="hairPrompt">${state.language === 'zh' ? '描述提示词' : 'Prompt'}</label><button type="button" data-copy-hair="current">${state.language === 'zh' ? '复制提示词' : 'Copy prompt'}</button></div>
          <textarea id="hairPrompt" rows="5" readonly>${esc(currentPrompt || '')}</textarea>
        </div>
      </div>
    </section>` : '';
  const ancientGenders = [['all', '全部'], ['female', '女'], ['male', '男']].map(([id, label]) => `<button type="button" class="${(filters.gender || 'all') === id ? 'selected' : ''}" data-ancient-gender="${id}">${label}</button>`).join('');
  $('panel').innerHTML = `<div class="hair-top-row"><h2>发型</h2><p class="hair-intro">古代发髻 · 提示词自动带入发髻名称。显示 ${visible.length} / ${styles.length} 款。</p></div>
    <div class="hair-era-tabs"><button type="button" class="${state.hairEra === 'modern' ? 'selected' : ''}" data-hair-era="modern">现代</button><button type="button" class="${state.hairEra === 'ancient' ? 'selected' : ''}" data-hair-era="ancient">古代</button></div>
    ${colorHtml}
    <div class="hair-toolbar">
      <input id="ancientHairSearch" type="search" placeholder="搜索发髻名称、别名、朝代或结构" value="${esc(filters.search || '')}">
      <div class="hair-gender-tabs">${ancientGenders}</div>
      <button type="button" data-ancient-hair-reset>清空搜索</button>
    </div>
    ${detail}
    <div class="hair-grid">${cards || '<p class="panel-intro">没有符合条件的古代发髻。</p>'}</div>`;
}
function isFantasySkinTone(valueId) {
  const tone = option('skin_tone', valueId);
  return Boolean(tone && tone.group_zh === '奇幻肤色');
}
function renderSkin() {
  const axes = D.axes.filter(a => a.block === 'SKIN' && !(a.id === 'skin_complexion' && isFantasySkinTone(state.selected.skin_tone)));
  $('panel').innerHTML = `<h2>皮肤</h2><p class="panel-intro">肤色、皮肤血色、透明度、皮下血管、毛孔、汗毛、粗糙度与表面光泽分别定义；奇幻肤色使用完整颜色，不叠加血色状态。</p>${axes.map(axisCard).join('')}`;
}
function axisGenderAllowed(axis) {
  return !axis.gender || axis.gender === state.gender;
}
function renderBody() {
  const axes = D.axes.filter(axis => axis.block === 'BODY');
  const basic = axes.filter(axis => axis.section === 'basic' && axisGenderAllowed(axis));
  const orderedIds = ['shoulder_width', 'bust_volume', 'breast_shape', 'breast_firmness', 'waist_volume', 'waist_definition', 'abdomen_projection', 'abdomen_definition', 'hip_volume', 'hip_projection', 'back_posture', 'arm_build', 'leg_build'];
  const flatChest = state.gender === 'female' && state.selected.bust_volume === 'flat';
  const pregnant = state.selected.abdomen_projection === 'pregnant';
  const details = orderedIds.map(id => A[id]).filter(axis => axis && axisGenderAllowed(axis)
    && !(flatChest && ['breast_shape', 'breast_firmness'].includes(axis.id))
    && !(pregnant && axis.id === 'abdomen_definition'));
  const nudeAxes = ['vulva_shape', 'clitoris', 'penis_size', 'foreskin', 'testicles', 'intimate_color', 'pubic_hair']
    .map(id => A[id]).filter(axis => axis && axisGenderAllowed(axis));
  $('panel').innerHTML = `<h2>体型</h2><p class="panel-intro">先用身材类型、身形构成、肌肉线条、头身和腿部比例完成基本定型，下方按肩、胸、腰、腹、臀、背和四肢顺序微调。腰部粗细描述腰部本身宽度；腰线弧度描述腰侧向内收的曲线。圆润、丰满、厚重身形会自动搭配相应的腰部与腹部形态，孕期隆起会自动搭配丰满腰身与直腰。</p>
    <h3>基本定型</h3>${basic.map(axisCard).join('')}
    <div class="grid">
      <div class="card field"><label>整数头身</label><select id="headRatio">${Array.from({length: 9}, (_, i) => i + 2).map(value => `<option value="${value}" ${state.headRatio === value ? 'selected' : ''}>${value} 头身</option>`).join('')}</select><small>2 头身为强 Q 版；7–8 头身适合自然至修长成人</small></div>
      <div class="card field"><label>腿部比例</label><select id="legProportion">${D.leg_proportions.map(item => `<option value="${item.id}" ${state.legProportion === item.id ? 'selected' : ''}>${item.name_zh}</option>`).join('')}</select></div>
      <div class="card field"><label>比例模式</label><select id="proportionMode"><option value="standard" ${state.proportionMode === 'standard' ? 'selected' : ''}>标准人物</option><option value="chibi" ${state.proportionMode === 'chibi' ? 'selected' : ''}>Q版人物</option><option value="short" ${state.proportionMode === 'short' ? 'selected' : ''}>短身材／侏儒体型</option></select></div>
      ${state.proportionMode === 'short' ? `<div class="card field"><label>短身材结构</label><select id="shortStature"><option value="proportionate" ${state.shortStature === 'proportionate' ? 'selected' : ''}>等比短身材</option><option value="disproportionate" ${state.shortStature === 'disproportionate' ? 'selected' : ''}>四肢相对缩短型</option><option value="achondroplasia" ${state.shortStature === 'achondroplasia' ? 'selected' : ''}>软骨发育不全体型</option></select></div>` : ''}
    </div>
    ${details.map(axisCard).join('')}
    ${state.presentation === 'nude' && nudeAxes.length ? `<h3>私处与体毛（裸身模式）</h3><p class="panel-intro">仅在裸身体型检查版中生效；切换为其他设定卡形式会清空这些选择。</p>${nudeAxes.map(axisCard).join('')}` : ''}`;
}
function wardrobeSelect(group, current, label, slot = '') {
  const id = slot ? `wardrobe-${slot}` : `wardrobe-${group}`;
  const entries = D.wardrobe?.[group] || [];
  return `<div class="card field"><label>${label}</label><select id="${id}"><option value="">不指定</option>${entries.map(entry => `<option value="${esc(entry.id)}" ${current === entry.id ? 'selected' : ''}>${esc(entry.name_zh)}</option>`).join('')}</select></div>`;
}
function applyOutfit(outfitId) {
  const outfit = wardrobeEntry('outfits', outfitId);
  if (!outfit) return;
  const values = JSON.parse(JSON.stringify(outfit.values));
  state.wardrobe = {...state.wardrobe, ...values, mode: 'outfit', outfitId, custom: state.wardrobe.custom};
  setPresentation('outfit');
}
function setWardrobeMode(mode) {
  if (!['outfit', 'details'].includes(mode)) return;
  if (mode === 'outfit' && state.wardrobe.outfitId) {
    applyOutfit(state.wardrobe.outfitId);
    return;
  }
  state.wardrobe.mode = mode;
  setPresentation('outfit');
}
function markWardrobeCustomized() {
  state.wardrobe.mode = 'details';
}
function setWardrobeField(group, value) {
  const field = {garment_types: 'garment_type', color_schemes: 'color_scheme', materials: 'material'}[group];
  if (field) state.wardrobe[field] = value;
  else if (['neckline', 'closure', 'sleeve', 'decoration', 'waist', 'back', 'length'].includes(group)) state.wardrobe.details[group] = value;
  else if (['technique', 'coverage', 'density', 'color'].includes(group)) state.wardrobe.surface[group] = value;
  else return;
  markWardrobeCustomized();
}
function renderWardrobe() {
  const wardrobe = state.wardrobe;
  const detailLabels = {neckline: '领口', closure: '闭合方式', sleeve: '袖型', decoration: '装饰结构', waist: '腰部', back: '背部', length: '衣长'};
  const surfaceLabels = {technique: '表面工艺', coverage: '装饰位置', density: '分布密度', color: '图案颜色'};
  const detailGroups = Object.fromEntries(Object.keys(detailLabels).map(slot => [slot, D.wardrobe.design_details.filter(entry => entry.slot === slot)]));
  const surfaceGroups = Object.fromEntries(Object.keys(surfaceLabels).map(slot => [slot, D.wardrobe.surface_decorations.filter(entry => (entry.slot || 'technique') === slot)]));
  $('panel').innerHTML = `<h2>服装</h2><p class="panel-intro">先选类型，再按需要添加色彩、面料、结构、表面装饰和配饰。未指定的内容交由模型发挥。</p>
    <div class="values">
      <button data-presentation="unspecified" class="${state.presentation === 'unspecified' ? 'selected' : ''}">不指定</button>
      <button data-wardrobe-mode="outfit" class="${state.presentation === 'outfit' && wardrobe.mode === 'outfit' ? 'selected' : ''}">完整套装</button>
      <button data-wardrobe-mode="details" class="${state.presentation === 'outfit' && wardrobe.mode === 'details' ? 'selected' : ''}">细节组合</button>
      <button data-presentation="nude" class="${state.presentation === 'nude' ? 'selected' : ''}">裸身</button>
    </div>
    ${state.presentation === 'nude' ? '<p class="panel-intro">裸身模式使用原有裸身提示词，私处与体毛轴位于「体型」面板最下方。</p>' : ''}
    ${state.presentation === 'outfit' ? `
      <h3>完整套装</h3><div class="values">${D.wardrobe.outfits.map(outfit => `<button data-outfit-id="${esc(outfit.id)}" class="${wardrobe.mode === 'outfit' && wardrobe.outfitId === outfit.id ? 'selected' : ''}" title="${esc((outfit.tags || []).join('、'))}">${esc(outfit.name_zh)}</button>`).join('')}</div>
      <h3>类型与色彩</h3><div class="grid">${wardrobeSelect('garment_types', wardrobe.garment_type, '衣服类型')}${wardrobeSelect('color_schemes', wardrobe.color_scheme, '色彩搭配')}${wardrobeSelect('materials', wardrobe.material, '面料与质感')}</div>
      <h3>设计细节</h3><div class="grid">${Object.entries(detailGroups).map(([slot, entries]) => entries.length ? wardrobeSelect('design_details', wardrobe.details[slot] || '', detailLabels[slot], slot) : '').join('')}</div>
      <h3>表面装饰</h3><div class="grid">${Object.entries(surfaceGroups).map(([slot, entries]) => entries.length ? wardrobeSelect('surface_decorations', wardrobe.surface[slot] || '', surfaceLabels[slot], slot) : '').join('')}</div>
      <h3>配饰与鞋履</h3><div class="values">${D.wardrobe.accessories.map(entry => `<button data-wardrobe-accessory="${esc(entry.id)}" class="${wardrobe.accessories.includes(entry.id) ? 'selected' : ''}">${esc(entry.name_zh)}</button>`).join('')}</div>
      <h3>自定义补充</h3><div class="grid"><div class="card field"><label>中文描述</label><textarea id="wardrobeCustomZh" rows="3">${esc(wardrobe.custom.zh)}</textarea></div><div class="card field"><label>英文描述</label><textarea id="wardrobeCustomEn" rows="3">${esc(wardrobe.custom.en)}</textarea></div></div>
      <div class="character-card-actions"><button data-wardrobe-custom-apply>应用自定义</button><button data-wardrobe-reset>清空服装选择</button></div>
      <h3>服装提示词预览</h3><div class="card settings-prompt"><textarea rows="4" readonly>${esc(wardrobeText(state.language, state.angle))}</textarea></div>` : ''}`;
}
function renderGenerationPanel() {
  const status = generationServerStatus;
  let serviceText = {
    unknown: '状态待检测',
    checking: '检测中…',
    ready: '服务正常',
    error: '服务异常',
  }[status.state] || '状态未知';
  if (status.state === 'ready') serviceText += status.apiKeyAvailable ? ' · 密钥已配置' : ' · 缺少密钥';
  const keyText = status.apiKeyAvailable === true ? 'API Key 已配置' : status.apiKeyAvailable === false ? `未检测到 ${status.credentialRef || 'VOLCENGINE_API_KEY'}` : '密钥状态待检测';
  const backgroundText = state.backgroundType === 'image' && state.backgroundImageMeta
    ? `背景参考：${state.backgroundImageMeta.name || '已上传图片'}`
    : '文本生成';
  $('panel').innerHTML = `<h2>渲染</h2>
    <div class="generation-toolbar">
      <span class="generation-service ${status.state}" title="${esc(keyText)}">${serviceText}</span>
      <select id="generationProvider" aria-label="生成后端">${(generationProviders.length ? generationProviders : [{id: 'seedream-main', name: 'Seedream API'}]).map(provider => `<option value="${esc(provider.id)}" ${generationSettings.provider === provider.id ? 'selected' : ''}>${esc(provider.name)}</option>`).join('')}</select>
      <input id="generationModel" value="${esc(status.model)}" aria-label="生成模型" readonly>
      <select id="generationTier" aria-label="分辨率档位">${status.tiers.map(tier => `<option value="${tier}" ${generationSettings.tier === tier ? 'selected' : ''}>${tier}</option>`).join('')}</select>
      <button type="button" data-generation-refresh ${status.state === 'checking' ? 'disabled' : ''}>重新检测</button>
      <button type="button" data-provider-manager>${generationManagerOpen ? '收起 API 管理' : '管理 API'}</button>
      <button type="button" class="primary" data-generate-card ${characterCardBusy ? 'disabled' : ''}>${characterCardBusy ? '正在渲染…' : '开始渲染'}</button>
    </div>
    <div class="generation-context"><span>${esc(currentLayout().name_zh)} · ${esc(state.aspectRatio)} · ${characterPanelsForRequest().length} 个视图 · ${backgroundText}</span><button type="button" data-open-card-root>打开图片目录</button></div>
    <div id="generationResult">${renderCharacterCardResult()}</div>
    <div id="generationHistory">${renderGenerationHistory()}</div>
    ${renderGenerationManager()}`;
}
function renderPanel() {
  if (state.block === 'RENDER') { renderGenerationPanel(); return; }
  if (state.block === 'WARDROBE') { renderWardrobe(); return; }
  if (state.block === 'BASE') renderBase();
  else if (state.block === 'FORM') renderForm();
  else if (state.block === 'FEATURES') renderFeatures();
  else if (state.block === 'HAIR') renderHair();
  else if (state.block === 'SKIN') renderSkin();
  else if (state.block === 'BODY') renderBody();
  else if (state.block === 'POSE') renderPose();
  else renderSettings();
}
function renderPose() {
  const filters = state.poseFilters || {search: '', group: 'all', category: 'all'};
  const groups = poseGroups();
  const poses = poseStyles();
  const selected = selectedPose();
  const visible = poseFilteredStyles();
  const display = state.poseDisplay === 'depth' ? 'depth' : 'line';
  const groupTabs = [{id: 'all', name_zh: '全部'}, ...groups].map(g => `<button type="button" class="${(filters.group || 'all') === g.id ? 'selected' : ''}" data-pose-group="${esc(g.id)}">${esc(g.name_zh)}</button>`).join('');
  const categoryOptions = ['all', ...(POSE.categories || [])].map(c => `<option value="${esc(c)}" ${(filters.category || 'all') === c ? 'selected' : ''}>${c === 'all' ? '全部分类' : esc(c)}</option>`).join('');
  const displayTabs = `<button type="button" class="${display === 'line' ? 'selected' : ''}" data-pose-display="line">线稿</button><button type="button" class="${display === 'depth' ? 'selected' : ''}" data-pose-display="depth">深度</button>`;
  const cards = visible.map(pose => {
    const angleKeys = Object.keys(pose.angles || {});
    const a = pose.default_angle && pose.angles[pose.default_angle] ? pose.default_angle : angleKeys[0];
    const img = poseImagePath(pose, a, display, false);
    const g = groups.find(x => x.id === pose.group);
    const active = selected && String(selected.id) === String(pose.id);
    return `<button type="button" class="card hair-card pose-card ${active ? 'selected' : ''}" data-pose-id="${esc(pose.id)}" title="${esc(pose.name_en || pose.name_zh)}">
      <img src="../${esc(img)}" alt="${esc(pose.name_zh)}姿势预览" loading="lazy">
      <span class="hair-info"><strong class="hair-card-title">${esc(pose.name_zh)}</strong><small>${esc((g ? g.name_zh : '') + ' · ' + (pose.category || ''))}</small></span>
    </button>`;
  }).join('');
  let detail = '';
  if (selected) {
    const angleKeys = Object.keys(selected.angles || {});
    const currentAngle = selected.angles && selected.angles[state.poseAngle] ? state.poseAngle : (selected.default_angle || angleKeys[0]);
    const g = groups.find(x => x.id === selected.group);
    const angleButtons = angleKeys.map(aid => {
      const spec = poseAngleSpec(aid);
      return `<button type="button" class="${state.poseAngle === aid ? 'selected' : ''}" data-pose-angle="${esc(aid)}">${esc(spec ? spec.name_zh : aid)}</button>`;
    }).join('');
    const preview = poseImagePath(selected, currentAngle, display, true);
    const promptText = posePromptText(state.language);
    const angleText = (() => {
      const spec = poseAngleSpec(currentAngle);
      const a = D.presentation_spec.angles.find(x => x.id === state.angle);
      const h = D.presentation_spec.heights.find(x => x.id === state.cameraHeight);
      const r = D.presentation_spec.shot_ranges.find(x => x.id === state.shotRange);
      return `${spec ? spec.name_zh : currentAngle} → ${r ? r.name_zh : state.shotRange} / ${a ? a.name_zh : state.angle} / ${h ? h.name_zh : state.cameraHeight}`;
    })();
    detail = `<section class="card hair-detail">
      <div class="hair-detail-head">
        <div>
          <div class="hair-detail-title-row"><h3>${esc(selected.name_zh)}</h3><button type="button" class="hair-detail-cancel" data-pose-id="${esc(selected.id)}">取消选择</button></div>
          <small>${esc(selected.name_en || '')}</small>
        </div>
        <div class="hair-detail-meta"><span class="hair-pill">${esc(g ? g.name_zh : selected.group)}</span><span class="hair-pill">${esc(selected.category || '')}</span><span class="hair-pill">已同步拍摄：${esc(angleText)}</span></div>
      </div>
      <div class="hair-detail-tags"><div class="hair-gender-tabs">${angleButtons}</div><div class="hair-gender-tabs">${displayTabs}</div></div>
      <div class="hair-detail-body pose-detail-body">
        <img class="hair-detail-preview" src="../${esc(preview)}" alt="${esc(selected.name_zh)}${display === 'depth' ? '深度图' : '线稿图'}" data-pose-preview-open="1" title="点击查看原图">
        <div class="hair-detail-text">
          <div class="hair-prompt-head"><label for="posePrompt">${state.language === 'zh' ? '姿势提示词' : 'Pose prompt'}</label><button type="button" data-copy-pose="current">${state.language === 'zh' ? '复制提示词' : 'Copy prompt'}</button></div>
          <textarea id="posePrompt" rows="5" readonly>${esc(promptText || '')}</textarea>
        </div>
      </div>
    </section>`;
  }
  $('panel').innerHTML = `<div class="hair-top-row"><h2>姿势</h2><p class="hair-intro">选择姿势后会把姿势描述写入提示词；选择标注角度会同步更新画面拍摄角度与机位。显示 ${visible.length} / ${poses.length} 款。</p></div>
    <div class="hair-toolbar">
      <input id="poseSearch" type="search" placeholder="搜索姿势名称、分类或标签" value="${esc(filters.search || '')}">
      <select id="poseCategory">${categoryOptions}</select>
      <div class="hair-gender-tabs">${displayTabs}</div>
      <button type="button" data-pose-reset>清空筛选</button>
    </div>
    <div class="hair-toolbar"><div class="hair-gender-tabs">${groupTabs}</div></div>
    ${detail}
    <div class="hair-grid">${cards || '<p class="panel-intro">没有符合条件的姿势。</p>'}</div>`;
}
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}
function imageDimensions(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({width: image.naturalWidth, height: image.naturalHeight});
    image.onerror = () => reject(new Error('图片格式无法读取'));
    image.src = src;
  });
}
async function handleBackgroundFile(file) {
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast('背景图仅支持 JPEG、PNG、WebP'); return; }
  if (file.size > 15 * 1024 * 1024) { toast('背景图不能超过 15 MB'); return; }
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const dimensions = await imageDimensions(dataUrl);
    if (state.backgroundImageMeta?.id) await BackgroundStore.remove(state.backgroundImageMeta.id);
    const id = `bg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await BackgroundStore.put(id, dataUrl);
    backgroundImageData = dataUrl;
    state.backgroundImageMeta = {id, name: file.name, size: file.size, type: file.type, ...dimensions};
    state.backgroundType = 'image';
    render();
  } catch (error) { toast(error.message || '背景图读取失败'); }
}
async function restoreBackgroundImage() {
  if (state.backgroundType !== 'image' || !state.backgroundImageMeta?.id) return;
  backgroundImageData = await BackgroundStore.get(state.backgroundImageMeta.id);
  if (!backgroundImageData) {
    state.backgroundType = 'color';
    state.backgroundImageMeta = null;
  }
  if (state.block === 'PRESENTATION') render();
}
async function removeBackgroundImage() {
  if (state.backgroundImageMeta?.id) await BackgroundStore.remove(state.backgroundImageMeta.id);
  backgroundImageData = '';
  state.backgroundImageMeta = null;
  state.backgroundType = 'color';
  render();
}
function settingsPromptBlock(id, title) {
  return `<section class="settings-prompt card"><div class="hair-prompt-head"><label for="${id}">${title}</label><button type="button" data-copy-settings="${id}">复制提示词</button></div><textarea id="${id}" rows="4" readonly></textarea></section>`;
}
function renderSettings() {
  const groups = [];
  if (!isMultiLayout()) {
    groups.push(['shot_ranges', '景别', 'shotRange', state.shotRange], ['angles', '角度', 'angle', state.angle]);
  }
  groups.push(
    ['lenses', '镜头', 'lens', state.lens],
    ['projections', '投影', 'projection', state.projection],
    ['depths', '景深', 'depth', state.depth],
    ['focuses', '对焦', 'focus', state.focus],
    ['heights', '机位', 'cameraHeight', state.cameraHeight],
    ['compositions', '构图', 'composition', state.composition],
    ['aspect_ratios', '画幅', 'aspectRatio', state.aspectRatio],
    ['visual_styles', '画面风格', 'visualStyle', state.visualStyle],
  );
  const selectCard = ([field, label, key, selected]) => `<div class="card field"><label>${label}</label><select id="${key}">${D.presentation_spec[field].map(v => `<option value="${v.id}" ${selected === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>`;
  const colors = D.presentation_spec.background_colors.map(color => `<button type="button" class="background-color-chip ${state.backgroundColor === color.hex ? 'selected' : ''}" data-background-color="${color.hex}" title="${color.name_zh} ${color.hex}"><i style="background:${color.hex}"></i>${color.name_zh}</button>`).join('');
  const meta = state.backgroundImageMeta;
  const imagePreview = state.backgroundType === 'image' && meta ? `<div class="background-image-preview"><img src="${esc(backgroundImageData)}" alt="背景参考图"><div><strong>${esc(meta.name || '背景参考图')}</strong><small>${esc(meta.width || '?')}×${esc(meta.height || '?')} · ${esc(((meta.size || 0) / 1024 / 1024).toFixed(2))} MB</small><button type="button" data-background-remove>移除背景图</button></div></div>` : '';
  const panelList = isMultiLayout() ? `<div class="card layout-panel-list"><span class="field-label">面板顺序 · 共 ${currentLayoutVariant().panels.length} 格</span><ol>${currentLayoutVariant().panels.map(panel => `<li>${esc(viewSpec(panel.view_id).name_zh)}</li>`).join('')}</ol></div>` : `<div class="card field"><label>单幅视角</label><select id="selectedPanel">${singleViewIds().map(id => `<option value="${id}" ${state.selectedPanel === id ? 'selected' : ''}>${viewSpec(id).name_zh}</option>`).join('')}</select></div>`;
  $('panel').innerHTML = `<h2>画面</h2><p class="panel-intro">拍摄、照明和布局分别预览；最终提示词会合并全部角色设定与当前画面配置。</p>
    <h3>拍摄</h3><div class="grid">${groups.map(selectCard).join('')}</div>
    ${isMultiLayout() ? '<p class="settings-note">多视图的景别与角度由布局逐面板定义；镜头、投影、景深、对焦和机位作为全卡共享设置。</p>' : ''}
    <div class="card background-field"><span class="field-label">背景</span><div class="background-type-row"><select id="backgroundType"><option value="color" ${state.backgroundType === 'color' ? 'selected' : ''}>纯色背景</option><option value="image" ${state.backgroundType === 'image' ? 'selected' : ''}>图像背景</option></select><input id="backgroundColorPicker" type="color" value="${state.backgroundColor}" title="自定义背景颜色"><input id="backgroundColor" type="text" value="${state.backgroundColor}" maxlength="7" aria-label="背景色 HEX"></div><div class="background-color-chips">${colors}</div><input id="backgroundImageFile" type="file" accept="image/png,image/jpeg,image/webp"><div class="settings-note">图片仅作为背景参考；JPEG、PNG、WebP，最大 15 MB。</div>${imagePreview}</div>
    ${settingsPromptBlock('visualStylePromptPreview', '风格提示词')}
    ${settingsPromptBlock('cameraPromptPreview', '拍摄提示词')}
    <h3>照明</h3><div class="grid">
      <div class="card field"><label>布光</label><select id="lightPattern">${allowedLightPatterns().map(v => `<option value="${v.id}" ${state.lightPattern === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
      <div class="card field"><label>色温</label><select id="temperature">${D.presentation_spec.temperatures.map(v => `<option value="${v.id}" ${state.temperature === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
    </div>
    ${lightingNotice ? `<p class="settings-note">${esc(lightingNotice)}</p>` : ''}
    ${settingsPromptBlock('lightingPromptPreview', '照明提示词')}
    <h3>布局</h3><div class="grid">
      <div class="card field"><label>角色卡布局</label><select id="layout">${D.presentation_spec.layouts.map(v => `<option value="${v.id}" ${state.layout === v.id ? 'selected' : ''} ${layoutCompatibleForPose(v) ? '' : 'disabled'}>${v.name_zh}${layoutCompatibleForPose(v) ? '' : '（上半身姿势不适用）'}</option>`).join('')}</select></div>
      <div class="card field"><label>角色卡用途</label><select id="cardPurpose">${D.presentation_spec.card_purposes.map(v => `<option value="${v.id}" ${state.cardPurpose === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
      ${panelList}
    </div><button type="button" data-layout-ratio>恢复推荐画幅 ${currentLayout().default_aspect_ratio}</button>
    ${settingsPromptBlock('layoutPromptPreview', '布局提示词')}`;
  $('visualStylePromptPreview').value = compileVisualStylePrompt();
  $('cameraPromptPreview').value = compileCameraPreview();
  $('lightingPromptPreview').value = compileLightingPrompt();
  $('layoutPromptPreview').value = compileLayoutPrompt();
}
function stripSentence(value) {
  return String(value || '').trim().replace(/[。！？!.\s]+$/g, '');
}
function sentence(value, lang = state.language) {
  const text = stripSentence(value);
  if (!text) return '';
  if (lang === 'zh') return `${text}。`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}
function joinEn(items) {
  const values = items.filter(Boolean);
  if (values.length < 2) return values[0] || '';
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(', ')} and ${values.at(-1)}`;
}
function joinZhDescriptors(items) {
  const values = items.filter(Boolean);
  if (values.length < 2) return values[0] || '';
  return values.join('；');
}
function articlePhrase(value) {
  const text = String(value || '').trim();
  if (!text || /^(a|an|the|no|without|different|matching)\s/i.test(text)) return text;
  if (/\b(hair|skin|sclera|tissue|coverage|width|depth|spacing|fullness|texture|asymmetry|proportions|thirds|eyes|eyelids|monolids|corners|irises|sockets|cheeks|cheekbones|ears|lips|pores|features|contours|vessels|openings)\b/i.test(text)) return text;
  return `${/^[aeiou]/i.test(text) || /^85-/.test(text) ? 'an' : 'a'} ${text}`;
}
function personSubject(lang) {
  return lang === 'zh' ? (state.gender === 'female' ? '她' : '他') : (state.gender === 'female' ? 'She' : 'He');
}
function personPossessive(lang) {
  return lang === 'zh' ? personSubject(lang) : (state.gender === 'female' ? 'Her' : 'His');
}
const PROFILE_AXIS_IDS = new Set(['profile_convexity', 'facial_divergence', 'forehead_profile', 'midface_projection',
  'perioral_projection', 'lip_projection', 'mandible_sagittal', 'chin_projection', 'brow_projection', 'nasal_base_projection', 'mandibular_plane']);
const CRANIAL_AXIS_IDS = new Set(['occipital_contour', 'head_length_width']);
const FRONTAL_AXIS_IDS = new Set(['face_shape', 'face_length_width', 'contour_transition', 'face_ratio', 'forehead_width', 'eye_spacing']);
function axisAllowed(axis, mode) {
  if (!axisGenderAllowed(axis)) return false;
  if (axis.nude_only && state.presentation !== 'nude') return false;
  if (axis.nude_only && mode === 'back') return false;
  if (mode === 'identity') return true;
  if (mode === 'back') return axis.block === 'HAIR' || axis.block === 'BODY' || CRANIAL_AXIS_IDS.has(axis.id);
  if (['head', 'quarter_head', 'profile_head'].includes(mode) && axis.block === 'BODY') return false;
  if (['profile', 'profile_head'].includes(mode)) return !FRONTAL_AXIS_IDS.has(axis.id);
  if (['quarter', 'quarter_head'].includes(mode)) return true;
  if (PROFILE_AXIS_IDS.has(axis.id) || CRANIAL_AXIS_IDS.has(axis.id)) return false;
  return true;
}
function naturalValue(spec, lang) {
  if (spec[`prose_${lang}`]) return spec[`prose_${lang}`];
  if (state.promptDetail === 'brief') return specText(spec, lang);
  return D.semantics.value_phrases[spec.axisId]?.[spec.valueId]?.[lang] || specText(spec, lang);
}
function groupSpecs(groupId, mode, lang) {
  return D.axes.filter(axis => D.semantics.axis_map[axis.id]?.group === groupId && axisAllowed(axis, mode))
    .map(axis => selectedSpec(axis.id, lang)).filter(Boolean)
    .sort((a, b) => D.semantics.axis_map[a.axisId].order - D.semantics.axis_map[b.axisId].order);
}
function customSentences(specs, lang) {
  return specs.filter(spec => spec.custom && spec.text).map(spec => sentence(spec.text, lang));
}
function zhAxisClause(spec) {
  const name = spec.name_zh;
  const value = naturalValue(spec, 'zh');
  const text = specText(spec, 'zh');
  switch (spec.axisId) {
    case 'face_shape': return state.promptDetail === 'brief' ? `面部呈${text}` : text || `脸型为${name}`;
    case 'eye_shape': return state.promptDetail === 'brief' ? `眼形为${text}` : text || value;
    case 'face_ratio': return text || `面部${name}`;
    case 'cheekbone_projection': return value;
    case 'cheekbone_width': return `颧骨${name}`;
    case 'jaw_width': return `下颌${name}`;
    case 'jaw_angle_definition': return `下颌线${name}`;
    case 'chin_shape': return `下巴${name.replace('下巴', '')}`;
    case 'buccal_fullness': return `面颊${name}`;
    case 'face_volume': return `面部软组织${name}`;
    case 'nose_dorsum': return text || `鼻背${name}`;
    case 'nose_tip_definition': return `鼻尖${name}`;
    case 'lip_shape': return state.promptDetail === 'brief' ? `唇形为${text}` : text || value;
    case 'lip_projection': return text || `唇部${name}`;
    case 'mouth_corners': return text || `嘴角${name}`;
    case 'mouth_width': return text || `嘴宽${name}`;
    case 'ear_protrusion': return value;
    case 'neck': return text || `颈部${name}`;
    case 'body_shape': return text || `身形${name}`;
    case 'body_composition': return `体态${name}`;
    case 'frame_size': return `骨架${name.replace('骨架', '')}`;
    default: return text || value;
  }
}
function englishNounGroup(specs, lang) {
  const normal = specs.filter(spec => !spec.custom && specText(spec, 'en'));
  const sentences = [];
  if (normal.length) sentences.push(sentence(`${personSubject(lang)} has ${joinEn(normal.map(spec => articlePhrase(specText(spec, 'en'))))}`, lang));
  return sentences.concat(customSentences(specs, lang));
}
function renderNose(specs, lang) {
  const normal = specs.filter(spec => !spec.custom);
  if (lang === 'en') {
    const height = normal.find(spec => spec.axisId === 'nose_bridge_height');
    const width = normal.find(spec => spec.axisId === 'nose_bridge_width');
    const items = [];
    if (height || width) {
      const descriptors = [height, width].filter(Boolean).map(spec => specText(spec, 'en').replace(/ nose bridge.*$/, '').replace('low gentle', 'low, gentle'));
      items.push(`${articlePhrase(joinEn(descriptors))} nose bridge`);
    }
    normal.filter(spec => spec !== height && spec !== width).forEach(spec => {
      items.push(articlePhrase(specText(spec, 'en')));
    });
    return (items.length ? [sentence(`${personSubject(lang)} has ${joinEn(items)}`, lang)] : []).concat(customSentences(specs, lang));
  }
  const height = normal.find(spec => spec.axisId === 'nose_bridge_height');
  const width = normal.find(spec => spec.axisId === 'nose_bridge_width');
  const clauses = [];
  if (height && width) clauses.push(`鼻梁${height.name_zh}而${width.name_zh}`);
  else if (height) clauses.push(`鼻梁${height.name_zh}`);
  else if (width) clauses.push(`鼻骨${width.name_zh}`);
  normal.filter(spec => spec !== height && spec !== width).forEach(spec => clauses.push(zhAxisClause(spec)));
  return (clauses.length ? [sentence(`${personPossessive(lang)}的${clauses.join('，')}`, lang)] : []).concat(customSentences(specs, lang));
}
function renderHairSemantic(specs, lang) {
  const style = selectedHairStyle();
  const color = selectedHairColor();
  if (!style) {
    if (!color) return [];
    if (lang === 'zh') return [sentence(`${personPossessive(lang)}的头发呈${color.prompt_zh}`, lang)];
    return [sentence(`${personSubject(lang)} has ${color.prompt_en} hair`, lang)];
  }
  return [sentence(hairDescriptionText(lang), lang)];
}
function renderIntimateSemantic(specs, lang) {
  const normal = specs.filter(spec => !spec.custom);
  const sentences = [];
  if (normal.length) {
    if (lang === 'zh') {
      sentences.push(sentence(`${personPossessive(lang)}的${normal.map(spec => specText(spec, 'zh')).join('，')}`, lang));
    } else {
      sentences.push(sentence(`${personSubject(lang)} has ${joinEn(normal.map(spec => specText(spec, 'en')))}`, lang));
    }
  }
  return sentences.concat(customSentences(specs, lang));
}
function renderSkinSemantic(specs, lang) {
  const normal = specs.filter(spec => !spec.custom);
  const tone = normal.find(spec => spec.axisId === 'skin_tone');
  const complexion = normal.find(spec => spec.axisId === 'skin_complexion');
  const others = normal.filter(spec => !['skin_tone', 'skin_complexion'].includes(spec.axisId));
  const sentences = [];
  if (tone || complexion) {
    if (lang === 'zh') {
      if (tone && complexion && complexion.overlay_zh) {
        sentences.push(sentence(`${personPossessive(lang)}的${naturalValue(tone, 'zh')}，${complexion.overlay_zh}`, lang));
      } else if (tone) {
        sentences.push(sentence(`${personPossessive(lang)}的${naturalValue(tone, 'zh')}`, lang));
      } else {
        sentences.push(sentence(`${personPossessive(lang)}的${naturalValue(complexion, 'zh')}`, lang));
      }
    } else {
      if (tone && complexion && complexion.overlay_en) {
        sentences.push(sentence(`${personSubject(lang)} has ${articlePhrase(tone.prompt_en)} with ${complexion.overlay_en}`, lang));
      } else if (tone) {
        sentences.push(sentence(`${personSubject(lang)} has ${articlePhrase(tone.prompt_en)}`, lang));
      } else {
        sentences.push(sentence(`${personSubject(lang)} has ${articlePhrase(complexion.prompt_en)}`, lang));
      }
    }
  }
  if (others.length) {
    if (lang === 'zh') {
      sentences.push(sentence(`${personPossessive(lang)}的${others.map(spec => naturalValue(spec, 'zh')).join('，')}`, lang));
    } else {
      sentences.push(sentence(`${personSubject(lang)} has ${joinEn(others.map(spec => articlePhrase(specText(spec, 'en'))))}`, lang));
    }
  }
  return sentences.concat(customSentences(specs, lang));
}
function effectiveProportionMode() {
  return state.headRatio === 2 ? 'chibi' : state.proportionMode;
}
function bodyProportionSentence(lang) {
  const mode = effectiveProportionMode();
  const adult = Number(state.age) >= 18;
  if (mode === 'chibi') {
    if (lang === 'zh') return sentence(state.headRatio === 2
      ? `${personSubject(lang)}采用Q版超级变形比例，约2头身，头部明显放大，躯干紧凑简化，四肢短而圆润`
      : `${personSubject(lang)}采用风格化Q版比例，约${state.headRatio}头身，头部相对较大，身体紧凑`, lang);
    return sentence(state.headRatio === 2
      ? `${personSubject(lang)} has chibi super-deformed proportions, approximately two heads tall, with an oversized head, a compact simplified torso and short stubby limbs`
      : `${personSubject(lang)} has stylized chibi-influenced proportions, approximately ${state.headRatio} heads tall, with a relatively large head and a compact body`, lang);
  }
  if (mode === 'short') {
    if (lang === 'zh') {
      const identity = adult ? '成年短身材' : '短身材人物';
      if (state.shortStature === 'disproportionate') return sentence(`${personSubject(lang)}为${identity}，躯干相对保留，手臂和腿相对较短`, lang);
      if (state.shortStature === 'achondroplasia') return sentence(`${personSubject(lang)}具有软骨发育不全的体型，躯干接近常规比例，手臂和腿较短，上臂和大腿尤其明显`, lang);
      return sentence(`${personSubject(lang)}为${identity}，头、躯干和四肢保持成熟且协调的等比关系`, lang);
    }
    const identity = adult ? 'a short-statured adult' : 'a short-statured child';
    if (state.shortStature === 'disproportionate') return sentence(`${personSubject(lang)} is ${identity} with dwarfism, a relatively average-sized torso and proportionately shortened arms and legs`, lang);
    if (state.shortStature === 'achondroplasia') return sentence(`${personSubject(lang)} is ${identity} with achondroplasia, an average-sized trunk, short arms and legs, especially shortened upper arms and thighs`, lang);
    return sentence(`${personSubject(lang)} is ${identity} with evenly scaled mature body proportions`, lang);
  }
  const leg = D.leg_proportions.find(item => item.id === state.legProportion) || D.leg_proportions.find(item => item.id === 'balanced');
  return sentence(lang === 'zh' ? `${personSubject(lang)}约${state.headRatio}头身，${leg.prompt_zh}` : `${personSubject(lang)} is approximately ${state.headRatio} heads tall, with ${leg.prompt_en}`, lang);
}
function bodyProportionParts(lang) {
  const mode = effectiveProportionMode();
  if (mode === 'chibi') return lang === 'zh'
    ? ['Q版超级变形比例', `约${state.headRatio}头身`, '头部明显放大', '躯干紧凑简化', '四肢短而圆润']
    : ['chibi super-deformed proportions', `approximately ${state.headRatio} heads tall`, 'an oversized head', 'a compact simplified torso', 'short stubby limbs'];
  if (mode === 'short') {
    if (state.shortStature === 'achondroplasia') return [lang === 'zh' ? '软骨发育不全体型' : 'achondroplasia', lang === 'zh' ? '躯干接近常规比例' : 'an average-sized trunk', lang === 'zh' ? '手臂和腿较短' : 'short arms and legs'];
    if (state.shortStature === 'disproportionate') return [lang === 'zh' ? '成年短身材' : 'an adult with dwarfism', lang === 'zh' ? '躯干相对保留' : 'a relatively average-sized torso', lang === 'zh' ? '四肢相对缩短' : 'proportionately shortened arms and legs'];
    return [lang === 'zh' ? '等比短身材' : 'a short-statured adult', lang === 'zh' ? '成熟且协调的等比身体比例' : 'evenly scaled mature body proportions'];
  }
  const leg = D.leg_proportions.find(item => item.id === state.legProportion) || D.leg_proportions[2];
  return [lang === 'zh' ? `约${state.headRatio}头身` : `approximately ${state.headRatio} heads tall`, lang === 'zh' ? leg.prompt_zh : leg.prompt_en];
}
function bodyProportionClause(lang) {
  const leg = D.leg_proportions.find(item => item.id === state.legProportion) || D.leg_proportions[2];
  return lang === 'zh' ? `约${state.headRatio}头身，${leg.prompt_zh}` : `approximately ${state.headRatio} heads tall, with ${leg.prompt_en}`;
}
function bodyLimbModifier() {
  const composition = state.selected.body_composition;
  const muscle = state.selected.muscle_definition;
  const muscular = composition === 'muscular' || muscle === 'defined';
  const soft = ['rounded', 'full', 'heavy'].includes(composition) || muscle === 'soft';
  if (muscular && !soft) return 'muscular';
  if (soft && !muscular) return 'soft';
  return '';
}
function bodyLimbText(axisId, valueId, lang) {
  if (valueId !== 'thick') return '';
  const modifier = bodyLimbModifier();
  if (!modifier) return '';
  if (axisId === 'arm_build') {
    if (lang === 'zh') return modifier === 'muscular' ? '手臂粗壮结实，肌肉线条清晰' : '手臂粗壮，皮下柔软，线条圆润';
    return modifier === 'muscular' ? 'thick muscular arms with clearly defined contours' : 'thick arms with soft fleshy contours';
  }
  if (axisId === 'leg_build') {
    if (lang === 'zh') return modifier === 'muscular' ? '大腿与小腿粗壮结实，肌肉线条清晰' : '大腿与小腿粗壮，皮下柔软有肉感';
    return modifier === 'muscular' ? 'thick muscular thighs and calves with clearly defined contours' : 'thick thighs and calves with soft fleshy contours';
  }
  return '';
}
function renderBodySemantic(specs, lang, mode) {
  const showProportions = !['head', 'quarter_head', 'profile_head'].includes(mode);
  const basic = specs.filter(spec => ['body_shape', 'body_composition'].includes(spec.axisId));
  const other = specs.filter(spec => !basic.includes(spec)).map(spec => {
    if (spec.custom || spec.valueId !== 'thick' || !['arm_build', 'leg_build'].includes(spec.axisId)) return spec;
    const zh = bodyLimbText(spec.axisId, spec.valueId, 'zh');
    const en = bodyLimbText(spec.axisId, spec.valueId, 'en');
    return (zh || en) ? {...spec, prompt_zh: zh || spec.prompt_zh, prompt_en: en || spec.prompt_en, brief_zh: zh || spec.brief_zh, brief_en: en || spec.brief_en} : spec;
  });
  const normal = basic.filter(spec => !spec.custom);
  const sentences = [];
  const standard = effectiveProportionMode() === 'standard';
  if (normal.length) {
    if (lang === 'zh') {
      const clauses = normal.map(spec => state.promptDetail === 'brief' ? specText(spec, 'zh') : spec.summary_zh || spec.prompt_zh);
      if (showProportions && standard) clauses.push(bodyProportionClause(lang));
      sentences.push(sentence(`${personSubject(lang)}整体为${clauses.join('，')}`, lang));
    } else {
      const items = normal.map(spec => state.promptDetail === 'brief' ? specText(spec, 'en') : spec.summary_en || spec.prompt_en);
      let text = `${personSubject(lang)} has ${joinEn(items)}`;
      if (showProportions && standard) text += `, and is ${bodyProportionClause(lang)}`;
      sentences.push(sentence(text, lang));
    }
    if (showProportions && !standard) sentences.push(bodyProportionSentence(lang));
  } else if (showProportions) sentences.push(bodyProportionSentence(lang));
  sentences.push(...customSentences(basic, lang));
  sentences.push(...renderAxisClusters(other, [
    ['bust_volume', 'breast_shape', 'breast_firmness', 'waist_volume', 'hip_volume', 'abdomen_projection', 'abdomen_definition', 'waist_definition'],
    ['shoulder_width', 'hip_projection', 'back_posture', 'arm_build', 'leg_build', 'muscle_definition'],
  ], lang));
  return sentences;
}
function renderProfileSemantic(specs, lang) {
  const groups = [
    ['profile_convexity', 'facial_divergence'],
    ['forehead_profile', 'brow_projection', 'midface_projection', 'nasal_base_projection'],
    ['perioral_projection', 'mandible_sagittal', 'chin_projection', 'mandibular_plane'],
  ];
  const sentences = [];
  groups.forEach(ids => {
    const selected = specs.filter(spec => ids.includes(spec.axisId));
    if (!selected.length) return;
    const normal = selected.filter(spec => !spec.custom);
    if (normal.length) {
      sentences.push(sentence(lang === 'zh'
        ? `${personPossessive(lang)}的${normal.map(spec => specText(spec, 'zh')).join('，')}`
        : `${personSubject(lang)} has ${joinEn(normal.map(spec => articlePhrase(specText(spec, 'en'))))}`, lang));
    }
    sentences.push(...customSentences(selected, lang));
  });
  return sentences;
}
function renderAxisClusters(specs, clusters, lang) {
  const sentences = [];
  clusters.forEach(ids => {
    const selected = specs.filter(spec => ids.includes(spec.axisId));
    if (!selected.length) return;
    const normal = selected.filter(spec => !spec.custom);
    if (normal.length) {
      sentences.push(sentence(lang === 'zh'
        ? `${personPossessive(lang)}的${normal.map(zhAxisClause).join('，')}`
        : `${personSubject(lang)} has ${joinEn(normal.map(spec => articlePhrase(specText(spec, 'en'))))}`, lang));
    }
    sentences.push(...customSentences(selected, lang));
  });
  return sentences;
}
function renderBrowsSemantic(specs, lang) {
  return renderAxisClusters(specs, [
    ['brow_shape', 'brow_arch_height', 'brow_arch_position', 'brow_head', 'brow_tail_direction', 'brow_tail_shape', 'brow_length'],
    ['brow_thickness', 'brow_density', 'brow_texture', 'brow_color'],
    ['brow_spacing', 'brow_eye_distance', 'brow_symmetry'],
  ], lang);
}
function activeEyePreset() {
  return D.eye_presets.find(preset => preset.id === state.eyePreset && eyePresetIdentityFull(preset)) || null;
}
function renderEyeOutlineGroup(specs, lang) {
  const normal = specs.filter(spec => !spec.custom);
  const shape = normal.find(spec => spec.axisId === 'eye_shape');
  const size = normal.find(spec => spec.axisId === 'eye_size');
  if (lang === 'en' && shape && size) {
    const merged = `${specText(size, 'en').replace(/ eyes$/, '')} ${specText(shape, 'en')}`;
    const rest = normal.filter(spec => spec !== shape && spec !== size);
    const items = [merged, ...rest.map(spec => articlePhrase(specText(spec, 'en')))];
    return [sentence(`${personSubject(lang)} has ${joinEn(items)}`, lang)].concat(customSentences(specs, lang));
  }
  return renderAxisClusters(specs, [specs.map(spec => spec.axisId)], lang);
}
function renderScleraGroup(specs, lang) {
  const base = specs.filter(spec => ['sclera_base', 'sclera_redness'].includes(spec.axisId));
  const vesselSpecs = specs.filter(spec => ['sclera_vessels', 'sclera_vessel_distribution'].includes(spec.axisId));
  const sentences = renderAxisClusters(base, [base.map(spec => spec.axisId)], lang);
  const vessels = vesselSpecs.find(spec => spec.axisId === 'sclera_vessels' && !spec.custom);
  const distribution = vesselSpecs.find(spec => spec.axisId === 'sclera_vessel_distribution' && !spec.custom);
  if (vessels && distribution) {
    sentences.push(sentence(lang === 'zh'
      ? `眼白上可见${vessels.base_zh}，${distribution.suffix_zh}`
      : `${personSubject(lang)} has ${vessels.base_en} ${distribution.suffix_en}`, lang));
    sentences.push(...customSentences(vesselSpecs, lang));
  } else {
    sentences.push(...renderAxisClusters(vesselSpecs, [vesselSpecs.map(spec => spec.axisId)], lang));
  }
  return sentences;
}
function combinedIrisColorText(lang) {
  const colorId = state.selected.iris_color;
  const depthId = state.selected.iris_depth;
  const color = colorId && colorId !== 'custom' ? option('iris_color', colorId) : null;
  const depth = depthId && depthId !== 'custom' ? option('iris_depth', depthId) : null;
  if (!color || !depth) return '';
  return lang === 'zh' ? `虹膜呈${depth.prefix_zh}${color.name_zh}` : `${depth.prefix_en} ${color.color_en} eyes`;
}
function irisColorPhrase(axisId, valueId, lang) {
  if (!valueId) return '';
  if (valueId === 'custom') {
    const custom = state.custom[axisId];
    return custom ? (lang === 'zh' ? custom.zh || custom.en : custom.en || custom.zh) : '';
  }
  const color = option(axisId, valueId);
  if (!color) return '';
  const depthId = state.selected.iris_depth;
  const depth = depthId && depthId !== 'custom' ? option('iris_depth', depthId) : null;
  if (depth) return lang === 'zh' ? `${depth.prefix_zh}${color.name_zh}` : `${depth.prefix_en} ${color.color_en}`;
  return lang === 'zh' ? color.name_zh : color.color_en;
}
function heterochromiaSpecialText(hcId, lang) {
  const mainId = state.selected.iris_color;
  const altId = state.selected.iris_color_alt;
  if (!mainId || !altId || mainId === 'custom' || altId === 'custom') return '';
  if (!['complete', 'sectoral', 'central'].includes(hcId)) return '';
  if (!option('iris_color', mainId) || !option('iris_color_alt', altId)) return '';
  const main = irisColorPhrase('iris_color', mainId, lang);
  const alt = irisColorPhrase('iris_color_alt', altId, lang);
  if (!main || !alt) return '';
  if (lang === 'zh') {
    if (hcId === 'complete') return `${personPossessive(lang)}的左眼虹膜呈${main}，右眼虹膜呈${alt}`;
    if (hcId === 'sectoral') return `${personPossessive(lang)}的虹膜呈${main}，局部有一块${alt}区域`;
    return `${personPossessive(lang)}的虹膜呈${main}，瞳孔周围有一圈${alt}环`;
  }
  if (hcId === 'complete') {
    const poss = state.gender === 'female' ? 'her' : 'his';
    const cap = poss.charAt(0).toUpperCase() + poss.slice(1);
    return `${cap} left iris is ${main} and ${poss} right iris is ${alt}`;
  }
  if (hcId === 'sectoral') return `${personSubject(lang)} has ${main} eyes with ${articlePhrase(`${alt} patch`)} in one iris`;
  return `${personSubject(lang)} has ${main} eyes with ${articlePhrase(`${alt} ring`)} around the pupils`;
}
function heterochromiaTagText(hcId, lang) {
  const mainId = state.selected.iris_color;
  const altId = state.selected.iris_color_alt;
  if (!mainId || !altId || mainId === 'custom' || altId === 'custom') return '';
  if (!['complete', 'sectoral', 'central'].includes(hcId)) return '';
  if (!option('iris_color', mainId) || !option('iris_color_alt', altId)) return '';
  const main = irisColorPhrase('iris_color', mainId, lang);
  const alt = irisColorPhrase('iris_color_alt', altId, lang);
  if (!main || !alt) return '';
  if (lang === 'zh') {
    if (hcId === 'complete') return `左眼虹膜呈${main}，右眼虹膜呈${alt}`;
    if (hcId === 'sectoral') return `虹膜呈${main}，局部有一块${alt}区域`;
    return `虹膜呈${main}，瞳孔周围有一圈${alt}环`;
  }
  if (hcId === 'complete') return `left iris ${main} and right iris ${alt}`;
  if (hcId === 'sectoral') return `${main} eyes with ${articlePhrase(`${alt} patch`)} in one iris`;
  return `${main} eyes with ${articlePhrase(`${alt} ring`)} around the pupils`;
}
function renderIrisSemantic(specs, lang) {
  const hcId = state.selected.iris_heterochromia;
  const enabled = heterochromiaEnabled();
  const sameColor = enabled && heterochromiaColorsSame();
  const colorSpec = specs.find(spec => spec.axisId === 'iris_color');
  const depthSpec = specs.find(spec => spec.axisId === 'iris_depth');
  const altSpec = specs.find(spec => spec.axisId === 'iris_color_alt');
  const hcSpec = specs.find(spec => spec.axisId === 'iris_heterochromia');
  if (enabled && !sameColor) {
    const special = heterochromiaSpecialText(hcId, lang);
    if (special) return [sentence(special, lang)];
    const sentences = [];
    const colorSpecs = [colorSpec, depthSpec, altSpec].filter(Boolean);
    if (colorSpecs.length) sentences.push(...renderAxisClusters(colorSpecs, [colorSpecs.map(spec => spec.axisId)], lang));
    if (hcSpec) sentences.push(...renderAxisClusters([hcSpec], [[hcSpec.axisId]], lang));
    return sentences;
  }
  const sentences = [];
  if (colorSpec || depthSpec) {
    const combined = combinedIrisColorText(lang);
    if (combined && colorSpec && depthSpec && !colorSpec.custom && !depthSpec.custom) {
      sentences.push(sentence(lang === 'zh' ? `${personPossessive(lang)}的${combined}` : `${personSubject(lang)} has ${articlePhrase(combined)}`, lang));
    } else {
      if (colorSpec) sentences.push(...renderAxisClusters([colorSpec], [[colorSpec.axisId]], lang));
      if (depthSpec) sentences.push(...renderAxisClusters([depthSpec], [[depthSpec.axisId]], lang));
    }
  }
  if (!enabled && hcSpec) sentences.push(...renderAxisClusters([hcSpec], [[hcSpec.axisId]], lang));
  else if (enabled && sameColor && hcSpec && hcSpec.custom) sentences.push(...renderAxisClusters([hcSpec], [[hcSpec.axisId]], lang));
  return sentences;
}
function renderEyesSemantic(specs, lang) {
  const preset = activeEyePreset();
  const suppressed = new Set(preset?.compiled_axes || []);
  const remaining = specs.filter(spec => !suppressed.has(spec.axisId));
  const outline = remaining.filter(spec => ['eye_shape', 'eye_size', 'eye_tilt', 'eye_opening_height', 'eye_canthus', 'outer_canthus', 'epicanthal_fold', 'eye_lid_coverage', 'eyelid_crease', 'eyelid_fullness', 'upper_iris_coverage'].includes(spec.axisId));
  const whiteSpecs = remaining.filter(spec => ['sclera_base', 'sclera_redness', 'sclera_vessels', 'sclera_vessel_distribution'].includes(spec.axisId));
  const sentences = [];
  if (preset) sentences.push(sentence(lang === 'zh' ? (state.promptDetail === 'brief' ? `${personPossessive(lang)}的眼形为${specText(preset, 'zh')}` : `${personPossessive(lang)}的${specText(preset, 'zh')}`) : specText(preset, 'en'), lang));
  sentences.push(...renderEyeOutlineGroup(outline, lang));
  sentences.push(...renderAxisClusters(remaining, [
    ['eye_spacing', 'eye_socket', 'eye_symmetry'],
    ['eye_undereye', 'lower_lid_fullness', 'eye_bags'],
    ['eyelash_style'],
  ], lang));
  sentences.push(...renderIrisSemantic(remaining.filter(spec => ['iris_color', 'iris_depth', 'iris_heterochromia', 'iris_color_alt'].includes(spec.axisId)), lang));
  sentences.push(...renderAxisClusters(remaining, [
    ['iris_white_ratio', 'scleral_show'],
  ], lang));
  sentences.push(...renderScleraGroup(whiteSpecs, lang));
  sentences.push(...renderAxisClusters(remaining, [
    ['limbal_ring', 'iris_pattern'],
  ], lang));
  return sentences;
}
function renderFaceContourSemantic(specs, lang) {
  const shape = specs.find(spec => spec.axisId === 'face_shape' && !spec.custom)?.valueId;
  const implied = {
    round: {chin_shape: 'rounded'},
    inverted_triangle: {chin_shape: 'pointed', jaw_width: 'narrow'},
    diamond: {chin_shape: 'pointed', jaw_width: 'narrow', cheekbone_width: 'wide', forehead_width: 'narrow'},
    pear: {jaw_width: 'wide', forehead_width: 'narrow'},
  }[shape] || {};
  const filtered = specs.filter(spec => implied[spec.axisId] !== spec.valueId);
  if (lang === 'en') return englishNounGroup(filtered, lang);
  const normal = filtered.filter(spec => !spec.custom);
  const sentences = normal.length ? [sentence(`${personPossessive(lang)}的${normal.map(zhAxisClause).join('，')}`, lang)] : [];
  return sentences.concat(customSentences(filtered, lang));
}
function renderSemanticGroup(groupId, specs, lang, mode) {
  if (!specs.length && !['hair', 'body', 'intimate'].includes(groupId)) return [];
  if (groupId === 'intimate') return renderIntimateSemantic(specs, lang);
  if (groupId === 'face_contour') return renderFaceContourSemantic(specs, lang);
  if (groupId === 'profile') return renderProfileSemantic(specs, lang);
  if (groupId === 'brows') return renderBrowsSemantic(specs, lang);
  if (groupId === 'eyes') return renderEyesSemantic(specs, lang);
  if (groupId === 'neck') return renderAxisClusters(specs, [
    ['neck'], ['neck_length', 'neck_thickness', 'neck_shoulder_transition', 'neck_scm_definition', 'laryngeal_prominence', 'cervicomental_contour'],
  ], lang);
  if (groupId === 'nose') return renderNose(specs, lang);
  if (groupId === 'hair') return renderHairSemantic(specs, lang);
  if (groupId === 'skin') return renderSkinSemantic(specs, lang);
  if (groupId === 'body') return renderBodySemantic(specs, lang, mode);
  if (lang === 'en') return englishNounGroup(specs, lang);
  const normal = specs.filter(spec => !spec.custom);
  const sentences = normal.length ? [sentence(`${personPossessive(lang)}的${normal.map(zhAxisClause).join('，')}`, lang)] : [];
  return sentences.concat(customSentences(specs, lang));
}
function prototypeArchetype(proto) {
  return proto.label_en.replace(/ (eyes|features|face)$/, '');
}
function compileNaturalLead(mode, lang) {
  const pronoun = state.gender === 'female' ? '她' : '他';
  const ethnicity = D.ethnicities.find(item => item.id === state.ethnicity);
  const prototypes = mode === 'back' ? [] : D.prototypes.filter(proto => prototypeStatus(proto) === 'full');
  if (state.promptDetail === 'brief') {
    const typeName = lang === 'zh'
      ? `${prototypes.map(proto => proto.name_zh).join('与')}${prototypes.length > 1 ? '混合' : ''}脸型`
      : prototypes.length > 1 ? `${joinEn(prototypes.map(proto => prototypeArchetype(proto)))} facial type` : prototypes[0]?.label_en || '';
    const prototypeText = prototypes.length ? [typeName, ...prototypes.map(proto => (lang === 'zh' ? proto.brief_zh || D.prototype_modifiers_zh[proto.id] : proto.brief_en || proto.modifier_en)).filter(Boolean)] : [];
    const appearanceText = mode === 'back' ? [] : selectedAppearanceGoals().map(goal => specText(goal, lang)).filter(Boolean);
    const descriptors = [...new Set([...prototypeText, ...appearanceText])];
    if (lang === 'zh') {
      const age = state.age !== '' && state.age != null ? `${state.age}岁的` : '';
      const ethnicityName = ethnicity?.prompt_en ? ethnicity.name_zh : '';
      return [sentence(`${pronoun}是一位${age}${ethnicityName}${ageStage('zh')}${descriptors.length ? `，${descriptors.join('，')}` : ''}`, lang)];
    }
    const ageNumber = Number(state.age);
    const ageArticle = [8, 11, 18].includes(ageNumber) || (ageNumber >= 80 && ageNumber < 90) ? 'an' : 'a';
    const age = state.age !== '' && state.age != null ? `${state.age}-year-old ` : '';
    return [sentence(`${personSubject(lang)} is ${ageArticle} ${age}${ethnicity?.prompt_en ? `${ethnicity.prompt_en} ` : ''}${ageStage('en')}${descriptors.length ? `, ${joinEn(descriptors)}` : ''}`, lang)];
  }
  const appearances = mode === 'back' ? [] : selectedAppearanceGoals().map(goal => ({descriptors: [{concept: D.semantics.appearance[goal.id]?.descriptors?.at(-1)?.concept || goal.id, zh: goal.prompt_zh, en: goal.prompt_en}]}));
  const descriptors = [];
  const concepts = new Set();
  [...appearances.flatMap(appearance => appearance.descriptors || []), ...prototypes.flatMap(proto => D.semantics.prototype_aura[proto.id] || [])].forEach(item => {
    if (!concepts.has(item.concept)) {
      concepts.add(item.concept);
      descriptors.push(item);
    }
  });
  if (lang === 'zh') {
    const age = state.age !== '' && state.age != null ? `${state.age}岁的` : '';
    const ethnicityName = ethnicity?.prompt_en ? ethnicity.name_zh : '';
    let lead = `${pronoun}是一位${age}${ethnicityName}${ageStage('zh')}`;
    if (prototypes.length) {
      const names = prototypes.map(proto => proto.name_zh).join('与');
      lead += `，具有${names}${prototypes.length > 1 ? '混合' : ''}脸型`;
    }
    if (descriptors.length) lead += `，容貌气质${joinZhDescriptors(descriptors.map(item => item.zh))}`;
    const sentences = [sentence(lead, lang)];
    appearances.forEach(appearance => {
      if (appearance.statement_zh) sentences.push(sentence(appearance.statement_zh, lang));
    });
    return sentences;
  }
  const ageNumber = Number(state.age);
  const ageArticle = [8, 11, 18].includes(ageNumber) || (ageNumber >= 80 && ageNumber < 90) ? 'an' : 'a';
  const age = state.age !== '' && state.age != null ? `${state.age}-year-old ` : '';
  const sentences = [sentence(`${personSubject(lang)} is ${ageArticle} ${age}${ethnicity?.prompt_en ? `${ethnicity.prompt_en} ` : ''}${ageStage('en')}`, lang)];
  if (prototypes.length) {
    const typeNames = prototypes.map(proto => prototypeArchetype(proto));
    const facePhrase = prototypes.length > 1 ? `a blended ${joinEn(typeNames)} facial type` : `a ${typeNames[0]} face`;
    if (descriptors.length) sentences.push(sentence(`${personSubject(lang)} has ${facePhrase}, and ${personPossessive(lang).toLowerCase()} overall presence is ${descriptors.map(item => item.en).join('; ')}`, lang));
    else sentences.push(sentence(`${personSubject(lang)} has ${facePhrase}`, lang));
  } else if (descriptors.length) sentences.push(sentence(`${personPossessive(lang)} overall presence is ${descriptors.map(item => item.en).join('; ')}`, lang));
  appearances.forEach(appearance => {
    if (!appearance.statement_en) return;
    const statement = state.gender === 'male' ? appearance.statement_en.replace(/^Her/, 'His') : appearance.statement_en;
    sentences.push(sentence(statement, lang));
  });
  return sentences;
}
function compileAlignments(mode, lang) {
  if (mode === 'back') return [];
  return selectedAlignments().map(goal => {
    let text = specText(goal, lang);
    if (state.gender === 'male') {
      text = lang === 'zh' ? text.replace(/^她/, '他') : text.replace(/^She\b/, 'He').replace(/\bher\b/g, 'his');
    }
    return sentence(text, lang);
  });
}
function implicitSingleViewPoseText(lang, angleId = state.angle) {
  if (selectedPose() || state.layout !== 'single') return '';
  const poses = {
    zh: {
      front: '头部与身体正对镜头，目光直视镜头',
      three_quarter: '头部与身体朝向同一侧，呈四分之三侧面，视线随头部朝向自然平视',
      profile: '头部与身体朝向同一侧，呈90度正侧面，目光平视前方',
      rear_three_quarter: '头部与身体朝向同一侧，呈后四分之三侧面，视线随头部朝向自然平视',
      back: '头部与身体背对镜头，目光平视前方',
    },
    en: {
      front: 'head and body facing the camera directly, gaze looking straight into the camera',
      three_quarter: 'head and body turned in the same direction in a three-quarter pose, gaze naturally level in the direction the head faces',
      profile: 'head and body turned in the same direction in a 90-degree side pose, gaze looking straight ahead',
      rear_three_quarter: 'head and body turned away in the same direction in a rear three-quarter pose',
      back: 'head and body facing away from the camera, gaze looking straight ahead',
    },
  };
  return poses[lang][angleId] || poses[lang].front;
}
function presentationText(lang, angleId) {
  const value = state.presentation === 'nude' ? 'nude' : 'unspecified';
  const brief = state.promptDetail === 'brief';
  const key = brief ? `${value}_brief_${lang}` : (lang === 'zh' ? `${value}_zh` : value);
  let text = D.presentation[key] || (lang === 'zh' ? D.presentation[`${value}_zh`] : D.presentation[value]);
  if (selectedPose() || ['head', 'expression'].includes(promptContentProfile())) {
    if (lang === 'zh') {
      text = text.replace('自然站姿，双臂自然下垂，肘部与手腕放松，掌心朝向大腿，手指自然微屈并朝向地面，', '');
      text = text.replace('自然站立，双臂自然下垂，', '');
    } else {
      text = text.replace('neutral standing pose with both arms hanging naturally at the sides, relaxed elbows and wrists, palms facing the thighs, fingers naturally slightly curled and pointing downward, ', '');
      text = text.replace('natural standing pose with arms relaxed at the sides, ', '');
    }
  }
  if (state.layout === 'expression_six' || selectedAlignments().length) {
    if (lang === 'zh') text = text.replace('中性表情，', '').replace('中性表情', '').replace(/^[，\s]+|[，\s]+$/g, '');
    else text = text.replace('neutral expression, ', '').replace('neutral expression', '').replace(/^[,\s]+|[,\s]+$/g, '');
  }
  const implicitPose = implicitSingleViewPoseText(lang, angleId);
  const clothing = wardrobeText(lang, angleId);
  if (state.presentation === 'nude' && ['head', 'expression'].includes(promptContentProfile())) {
    return [lang === 'zh' ? '肩颈与胸部自然裸露' : 'bare shoulders and upper chest', implicitPose].filter(Boolean).join(lang === 'zh' ? '，' : ', ');
  }
  return [text, implicitPose, clothing].filter(Boolean).join(lang === 'zh' ? '，' : ', ');
}
function poseAllowedForMode(mode) {
  return !['head', 'quarter_head', 'profile_head'].includes(mode);
}
function poseText(lang) {
  const pose = selectedPose();
  if (!pose || ['expression_six', 'head_five'].includes(state.layout) || ['head', 'expression'].includes(promptContentProfile())) return '';
  return posePromptText(lang);
}
function literarySpec(spec) {
  const entry = D.prose?.axis_options?.[`${spec.axisId}.${spec.valueId}`];
  if (!entry || spec.custom) return spec;
  return {
    ...spec,
    prompt_zh: entry.zh, prompt_en: entry.en,
    summary_zh: entry.zh, summary_en: entry.en,
    prose_zh: entry.zh, prose_en: entry.en,
  };
}
function literaryGroupParts(groupId, mode, lang) {
  const specs = groupSpecs(groupId, mode, lang).map(literarySpec);
  const normal = specs.filter(spec => !spec.custom);
  return {
    normal: renderSemanticGroup(groupId, normal, lang, mode),
    custom: customSentences(specs, lang),
  };
}
function literaryGaze(mode) {
  if (mode === 'back') return null;
  const prototype = D.prototypes.find(proto => prototypeStatus(proto) === 'full');
  const entry = prototype
    ? D.prose?.prototypes?.[prototype.id]
    : D.prose?.appearance?.[state.appearance.primaryStyle];
  return entry?.gaze_zh && entry?.gaze_en ? {zh: entry.gaze_zh, en: entry.gaze_en} : null;
}
function literaryPortrait(groupIds, mode, lang, gaze = null) {
  const groups = groupIds.map(groupId => literaryGroupParts(groupId, mode, lang));
  const normal = groups.flatMap(group => group.normal);
  const custom = groups.flatMap(group => group.custom);
  if (lang === 'en') {
    const gazeSentence = normal.length && gaze ? sentence(`${personPossessive(lang).toLowerCase()} gaze is ${gaze.en}`, lang) : '';
    return [...normal, gazeSentence, ...custom].filter(Boolean);
  }
  const clauses = normal.map(text => stripSentence(text).replace(/^(她|他)的/, '').replace(/^(她|他)(?=整体|约|采用)/, ''));
  if (clauses.length && gaze) clauses.push(gaze.zh);
  const portrait = clauses.length ? sentence(`${personPossessive(lang)}的${clauses.join('；')}`, lang) : '';
  return [portrait, ...custom].filter(Boolean);
}
function compileLiteraryLead(mode, lang) {
  const ethnicity = D.ethnicities.find(item => item.id === state.ethnicity);
  const prototypes = mode === 'back' ? [] : D.prototypes.filter(proto => prototypeStatus(proto) === 'full');
  const base = mode === 'back' ? null : D.appearance_goals.find(goal => goal.id === state.appearance.base);
  const styles = mode === 'back' ? [] : [state.appearance.primaryStyle, ...state.appearance.secondaryStyles]
    .map(id => D.appearance_goals.find(goal => goal.id === id)).filter(Boolean);
  const protoEntry = proto => D.prose?.prototypes?.[proto.id];
  const appearanceEntry = goal => D.prose?.appearance?.[goal.id];
  if (lang === 'zh') {
    const age = state.age !== '' && state.age != null ? `${state.age}岁的` : '';
    const ethnicityName = ethnicity?.prompt_en ? ethnicity.name_zh : '';
    let lead = `一位${age}${ethnicityName}${ageStage('zh')}`;
    const protoTexts = prototypes.map(proto => protoEntry(proto)?.lead_zh || `${proto.name_zh}容貌`);
    if (protoTexts.length) lead += `，${protoTexts.join('；')}`;
    styles.forEach((goal, index) => {
      const text = appearanceEntry(goal)?.lead_zh || goal.prompt_zh;
      lead += `${index === 0 ? '，气质' : '，兼有'}${text}`;
    });
    const sentences = [sentence(lead, lang)];
    const baseText = base ? appearanceEntry(base)?.lead_zh || base.prompt_zh : '';
    if (baseText) sentences.push(sentence(baseText, lang));
    return sentences;
  }
  const ageNumber = Number(state.age);
  const ageArticle = [8, 11, 18].includes(ageNumber) || (ageNumber >= 80 && ageNumber < 90) ? 'An' : 'A';
  const age = state.age !== '' && state.age != null ? `${state.age}-year-old ` : '';
  const lead = `${ageArticle} ${age}${ethnicity?.prompt_en ? `${ethnicity.prompt_en} ` : ''}${ageStage('en')}`;
  const sentences = [sentence(lead, lang)];
  const prototypeText = prototypes.map(proto => protoEntry(proto)?.lead_en || proto.label_en);
  if (prototypeText.length) sentences.push(sentence(`${personSubject(lang)} has ${joinEn(prototypeText)}`, lang));
  const styleText = styles.map(goal => appearanceEntry(goal)?.lead_en || goal.prompt_en);
  if (styleText.length) sentences.push(sentence(`${personPossessive(lang)} presence is ${styleText[0]}`, lang));
  if (styleText.length > 1) sentences.push(sentence(`${personSubject(lang)} also appears ${joinEn(styleText.slice(1))}`, lang));
  const baseText = base ? appearanceEntry(base)?.lead_en || base.prompt_en : '';
  if (baseText) sentences.push(sentence(baseText, lang));
  return sentences;
}
function compileLiteraryIdentity(mode, lang, profile = 'full', angleId = state.angle) {
  const sentences = compileLiteraryLead(mode, lang);
  sentences.push(...compileAlignments(mode, lang));
  const hairParts = literaryGroupParts('hair', mode, lang);
  sentences.push(...hairParts.normal, ...hairParts.custom);
  const gaze = literaryGaze(mode);
  const portraitOne = literaryPortrait(['face_contour', 'brows', 'eyes'], mode, lang, gaze);
  const portraitTwo = literaryPortrait(['nose', 'lips', 'ears_neck', 'neck'], mode, lang);
  const groups = Object.entries(D.semantics.groups).sort((a, b) => a[1].order - b[1].order);
  groups.forEach(([groupId]) => {
    if (groupId === 'face_contour') {
      sentences.push(...portraitOne);
      return;
    }
    if (['brows', 'eyes'].includes(groupId)) return;
    if (groupId === 'nose') {
      sentences.push(...portraitTwo);
      return;
    }
    if (['lips', 'ears_neck', 'neck'].includes(groupId)) return;
    if (groupId === 'hair') return;
    if (groupId === 'skin') {
      sentences.push(sentence(presentationText(lang, angleId), lang));
      if (['head', 'expression'].includes(profile)) sentences.push(compactSkinText(lang));
      else {
        const parts = literaryGroupParts(groupId, mode, lang);
        sentences.push(...parts.normal, ...parts.custom);
      }
      return;
    }
    if (groupId === 'body') {
      if (['head', 'expression'].includes(profile)) return;
      if (profile === 'compact') sentences.push(compactBodyText(lang));
      else {
        const parts = literaryGroupParts(groupId, mode, lang);
        sentences.push(...parts.normal, ...parts.custom);
      }
      if (poseAllowedForMode(mode)) {
        const poseSentence = poseText(lang);
        if (poseSentence) sentences.push(sentence(poseSentence, lang));
      }
      return;
    }
    if (groupId === 'intimate' && ['head', 'expression'].includes(profile)) return;
    const parts = literaryGroupParts(groupId, mode, lang);
    sentences.push(...parts.normal, ...parts.custom);
  });
  D.axes.filter(axis => !D.semantics.axis_map[axis.id] && axisAllowed(axis, mode)).forEach(axis => {
    const text = selectedText(axis.id, lang);
    if (text) sentences.push(sentence(text, lang));
  });
  return [...new Set(sentences.filter(Boolean))].join(lang === 'zh' ? '' : ' ');
}
function compileNatural(mode, lang, profile = 'full', angleId = state.angle) {
  if (state.promptDetail === 'detailed') return compileLiteraryIdentity(mode, lang, profile, angleId);
  const sentences = compileNaturalLead(mode, lang);
  sentences.push(...compileAlignments(mode, lang));
  const groups = Object.entries(D.semantics.groups).sort((a, b) => a[1].order - b[1].order);
  groups.forEach(([groupId]) => {
    if (groupId === 'skin') {
      sentences.push(sentence(presentationText(lang, angleId), lang));
      if (['head', 'expression'].includes(profile)) sentences.push(compactSkinText(lang));
      else sentences.push(...renderSemanticGroup(groupId, groupSpecs(groupId, mode, lang), lang, mode));
    } else if (groupId === 'body') {
      if (['head', 'expression'].includes(profile)) return;
      if (profile === 'compact') sentences.push(compactBodyText(lang));
      else sentences.push(...renderSemanticGroup(groupId, groupSpecs(groupId, mode, lang), lang, mode));
      if (poseAllowedForMode(mode)) {
        const poseSentence = poseText(lang);
        if (poseSentence) sentences.push(sentence(poseSentence, lang));
      }
    } else {
      if (groupId === 'intimate' && ['head', 'expression'].includes(profile)) return;
      sentences.push(...renderSemanticGroup(groupId, groupSpecs(groupId, mode, lang), lang, mode));
    }
  });
  D.axes.filter(axis => !D.semantics.axis_map[axis.id] && axisAllowed(axis, mode)).forEach(axis => {
    const text = selectedText(axis.id, lang);
    if (text) sentences.push(sentence(text, lang));
  });
  return [...new Set(sentences.filter(Boolean))].join(lang === 'zh' ? '' : ' ');
}
function compileTags(mode, lang, profile = 'full', angleId = state.angle) {
  const parts = [];
  if (state.age !== '' && state.age != null) parts.push(ageIdentity(lang));
  const ethnicity = D.ethnicities.find(item => item.id === state.ethnicity);
  if (ethnicity?.prompt_en) parts.push(lang === 'zh' ? ethnicity.name_zh : ethnicity.prompt_en);
  if (mode !== 'back') {
    selectedAppearanceGoals().forEach(goal => parts.push(specText(goal, lang)));
    selectedAlignments().forEach(goal => parts.push(lang === 'zh' ? goal.name_zh : goal.name_en));
    D.prototypes.filter(proto => prototypeStatus(proto) === 'full').forEach(proto => {
      parts.push(lang === 'zh' ? proto.name_zh : proto.label_en);
      parts.push(lang === 'zh' ? D.prototype_modifiers_zh[proto.id] || '' : proto.modifier_en);
    });
  }
  const preset = mode === 'back' ? null : activeEyePreset();
  if (preset) parts.push(lang === 'zh' ? preset.tag_zh : preset.tag_en);
  const hcSwitch = heterochromiaEnabled();
  const sameColor = hcSwitch && heterochromiaColorsSame();
  const hcActive = hcSwitch && !sameColor;
  const hcSpecial = hcActive ? heterochromiaTagText(state.selected.iris_heterochromia, lang) : '';
  const combinedIris = combinedIrisColorText(lang);
  const suppressed = new Set(preset?.compiled_axes || []);
  if (hcSpecial || sameColor) {
    suppressed.add('iris_heterochromia');
    suppressed.add('iris_color_alt');
  }
  if (combinedIris) suppressed.add('iris_depth');
  let presentationAdded = false;
  D.axes.forEach(axis => {
    if (['head', 'expression'].includes(profile) && axis.block === 'SKIN') {
      if (!presentationAdded) {
        parts.push(stripSentence(presentationText(lang, angleId)));
        parts.push(stripSentence(compactSkinText(lang)));
        presentationAdded = true;
      }
      return;
    }
    if (!presentationAdded && axis.block === 'SKIN') {
      parts.push(stripSentence(presentationText(lang, angleId)));
      presentationAdded = true;
    }
    if (['head', 'expression'].includes(profile) && (axis.block === 'BODY' || axis.nude_only)) return;
    if (profile === 'compact' && axis.block === 'BODY') return;
    if (!axisAllowed(axis, mode) || suppressed.has(axis.id)) return;
    if (axis.id === 'iris_color') {
      if (hcSpecial) { parts.push(hcSpecial); return; }
      if (combinedIris) { parts.push(combinedIris); return; }
    }
    if (axis.id === 'iris_color_alt' && !hcActive) return;
    if ((axis.id === 'arm_build' || axis.id === 'leg_build') && state.selected[axis.id] !== 'custom') {
      const limbText = bodyLimbText(axis.id, state.selected[axis.id], lang);
      if (limbText) { parts.push(limbText); return; }
    }
    const text = selectedText(axis.id, lang);
    if (text) parts.push(text);
  });
  const hairStyle = selectedHairStyle();
  const hairColor = selectedHairColor();
  if (hairStyle && state.hairEra === 'ancient') {
    parts.push(stripSentence(hairDescriptionText(lang)));
  } else {
    if (hairColor) parts.push(lang === 'zh' ? `${hairColor.prompt_zh}头发` : `${hairColor.prompt_en} hair`);
    if (hairStyle) parts.push(stripSentence(lang === 'zh' ? hairStyle.prompt_zh : hairStyle.prompt_en));
  }
  if (profile === 'compact') parts.push(stripSentence(compactBodyText(lang)));
  else if (!['head', 'quarter_head', 'profile_head'].includes(mode)) {
    parts.push(...bodyProportionParts(lang));
  }
  if (poseAllowedForMode(mode)) {
    const poseSentence = poseText(lang);
    if (poseSentence) parts.push(stripSentence(poseSentence));
  }
  if (!presentationAdded) parts.push(stripSentence(presentationText(lang, angleId)));
  return [...new Set(parts.filter(Boolean))].join(lang === 'zh' ? '，' : ', ');
}
function semanticWarnings() {
  const warnings = D.axes.filter(axis => !D.semantics.axis_map[axis.id]).map(axis => `缺少语义分组：${axis.id}`);
  D.axes.forEach(axis => {
    const groupId = D.semantics.axis_map[axis.id]?.group;
    if (groupId && !D.semantics.groups[groupId]) warnings.push(`未知语义组：${axis.id} → ${groupId}`);
  });
  Object.entries(state.selected).forEach(([axisId, valueId]) => {
    if (!A[axisId]) warnings.push(`未知轴：${axisId}`);
    else if (valueId === 'custom' && !state.custom[axisId]) warnings.push(`缺少自定义内容：${axisId}`);
    else if (valueId !== 'custom' && !option(axisId, valueId)) warnings.push(`未知选项：${axisId}.${valueId}`);
  });
  if (state.appearance.base && !D.appearance_goals.some(goal => goal.id === state.appearance.base && goal.role === 'base')) warnings.push(`未知美丑基准：${state.appearance.base}`);
  [state.appearance.primaryStyle, ...state.appearance.secondaryStyles].filter(Boolean).forEach(id => {
    if (!D.appearance_goals.some(goal => goal.id === id && goal.role === 'style')) warnings.push(`未知风格：${id}`);
  });
  state.alignments.forEach(id => {
    if (!D.alignment_goals.some(goal => goal.id === id)) warnings.push(`未知正邪倾向：${id}`);
  });
  if (state.appearance.secondaryStyles.length > 2) warnings.push('辅助风格超过 2 项');
  if (state.alignments.length > 2) warnings.push('正邪倾向超过 2 项');
  if (state.selected.upper_iris_coverage && state.selected.upper_iris_coverage !== 'none'
      && ['upper', 'upper_lower', 'surrounding'].includes(state.selected.scleral_show)) {
    warnings.push('眼部冲突：上眼皮遮挡虹膜与上方眼白露出不能同时成立');
  }
  if (state.selected.iris_white_ratio === 'low' && state.selected.scleral_show && state.selected.scleral_show !== 'natural') {
    warnings.push('眼部冲突：眼白偏少与额外眼白露出不能同时成立');
  }
  if (state.selected.scleral_vessels === 'none' && state.selected.sclera_vessel_distribution) {
    warnings.push('眼部冲突：血丝不可见与血丝分布不能同时成立');
  }
  if (['complete', 'sectoral', 'central'].includes(state.selected.iris_heterochromia)) {
    if (!state.selected.iris_color) warnings.push('已开启虹膜异色但未指定主瞳色');
    if (!state.selected.iris_color_alt) warnings.push('已开启虹膜异色但未指定异色色系');
  }
  if (['rounded', 'full', 'heavy'].includes(state.selected.body_composition)
      && ['defined_lines', 'abs'].includes(state.selected.abdomen_definition)) {
    warnings.push('体型冲突：偏高体脂身形与清晰马甲线或腹肌不宜同时成立');
  }
  if (['very_thin', 'slim'].includes(state.selected.body_composition)
      && ['full', 'broad'].includes(state.selected.waist_volume)) {
    warnings.push('体型提示：纤瘦身形与腰部偏粗可能不够协调');
  }
  if (state.selected.body_composition === 'heavy'
      && (state.selected.waist_volume === 'narrow' || state.selected.waist_definition === 'strong')) {
    warnings.push('体型提示：厚重身形与细腰或蜂腰可能不够协调');
  }
  if (state.selected.vein_visibility === 'visible'
      && ['deep_brown', 'ebony'].includes(state.selected.skin_tone)) {
    warnings.push('皮肤提示：深肤色与清晰可见的青色血管可能不够协调');
  }
  if (state.hairEra === 'ancient' ? (state.hairAncientStyle && !selectedAncientHair()) : (state.hairStyle && !selectedModernHair())) warnings.push(`未知发型：${state.hairEra === 'ancient' ? state.hairAncientStyle : state.hairStyle}`);
  if (state.hairColor && !findHairColor(state.hairColor)) warnings.push(`未知发色：${state.hairColor}`);
  return [...new Set(warnings)];
}
function compileGlobal(mode = 'full', lang = state.language, outputMode = state.outputMode, profile = 'full', angleId = state.angle) {
  return outputMode === 'tags' ? compileTags(mode, lang, profile, angleId) : compileNatural(mode, lang, profile, angleId);
}
function characterGroupName() {
  const parts = [`${state.age}岁`, ageStage('zh')];
  selectedAppearanceGoals().forEach(goal => parts.push(goal.name_zh));
  D.prototypes.filter(proto => prototypeStatus(proto) === 'full').forEach(proto => parts.push(proto.name_zh));
  if (activeEyePreset()) parts.push(activeEyePreset().name_zh);
  const outfit = state.wardrobe?.mode === 'outfit' ? wardrobeEntry('outfits', state.wardrobe?.outfitId) : null;
  if (outfit) parts.push(outfit.name_zh);
  return [...new Set(parts.filter(Boolean))].join('_') || '未命名角色';
}
function characterPanelsForRequest() {
  if (!isMultiLayout()) return [{view_id: state.selectedPanel, reference_role: viewSpec(state.selectedPanel).reference_role || 'single', x: 0, y: 0, w: 1, h: 1}];
  return currentLayoutVariant().panels.map(panel => ({
    view_id: panel.view_id, reference_role: viewSpec(panel.view_id).reference_role || '',
    x: panel.x, y: panel.y, w: panel.w, h: panel.h,
  }));
}
async function loadGenerationProviders() {
  if (typeof fetch !== 'function') return;
  try {
    const response = await fetch('/api/generation/providers', {cache: 'no-store'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || 'API 配置读取失败');
    generationProviders = data.providers || [];
    generationDefaultProvider = data.default_id || 'seedream-main';
    if (!generationProviders.some(provider => provider.id === generationSettings.provider)) generationSettings.provider = generationDefaultProvider;
  } catch (error) {
    toast(error.message || 'API 配置读取失败');
  }
  if (state.block === 'RENDER') renderPanel();
}
function renderProviderEditor() {
  if (!providerEditor) return '';
  const provider = providerEditor;
  return `<div class="provider-editor card"><h3>${provider.id ? '编辑 API 配置' : '新增 API 配置'}</h3><div class="grid">
    <div class="card field"><label>配置名称</label><input id="providerName" value="${esc(provider.name || '')}" placeholder="例如：Seedream 备用账号"></div>
    <div class="card field"><label>模型 ID</label><input id="providerModel" value="${esc(provider.model || 'doubao-seedream-5-5-261028')}"></div>
    <div class="card field"><label>接口地址</label><input id="providerBaseUrl" value="${esc(provider.base_url || 'https://ark.cn-beijing.volces.com/api/v3/images/generations')}"></div>
    <div class="card field"><label>密钥变量名</label><input id="providerCredentialRef" value="${esc(provider.credential_ref || '')}" placeholder="留空自动生成"></div>
    <div class="card field"><label>API Key</label><input id="providerApiKey" type="password" value="" autocomplete="new-password" placeholder="${provider.id ? '留空保留现有密钥' : '请输入密钥'}"></div>
    <div class="card field"><label>可选档位</label><input id="providerTiers" value="${esc((provider.tiers || ['1K', '1.5K', '2K']).join(','))}"></div>
    <div class="card field"><label>默认档位</label><select id="providerDefaultTier">${['1K', '1.5K', '2K'].map(tier => `<option value="${tier}" ${(provider.default_tier || '2K') === tier ? 'selected' : ''}>${tier}</option>`).join('')}</select></div>
    <label class="provider-enabled"><input id="providerEnabled" type="checkbox" ${provider.enabled === false ? '' : 'checked'}>启用该配置</label>
  </div><p class="settings-note">密钥只写入本地 .env；配置与密钥状态可读取，密钥内容不会回传到页面。</p><div class="character-card-actions"><button class="primary" data-provider-save>保存配置</button><button data-provider-cancel>取消</button></div></div>`;
}
function renderGenerationManager() {
  if (!generationManagerOpen) return '';
  return `<section class="generation-manager card"><div class="output-head"><h3>API 配置管理</h3><div class="character-card-actions"><button data-provider-add>新增 API</button><button data-provider-manager-close>收起</button></div></div>${generationProviders.map(provider => `<div class="provider-item ${provider.enabled === false ? 'disabled' : ''}"><div><strong>${esc(provider.name)}</strong><small>${esc(provider.model)} · ${esc(provider.credential_ref)} · ${provider.has_key ? '已配置密钥' : '未配置密钥'}${provider.id === generationDefaultProvider ? ' · 默认' : ''}${provider.enabled === false ? ' · 已停用' : ''}</small></div><div class="character-card-actions"><button data-provider-edit="${esc(provider.id)}">编辑</button><button data-provider-default="${esc(provider.id)}" ${provider.id === generationDefaultProvider ? 'disabled' : ''}>设为默认</button><button data-provider-test="${esc(provider.id)}">检查</button>${provider.id !== 'seedream-main' ? `<button class="danger" data-provider-delete="${esc(provider.id)}">删除</button>` : ''}</div></div>`).join('')}${renderProviderEditor()}</section>`;
}
function normalizeCharacterCard(record) {
  return {...record, panels: (record.panels || []).map(panel => ({...panel, crop: {x: panel.x, y: panel.y, w: panel.w, h: panel.h}}))};
}
function characterDownloadName(result) {
  return result.number ? `${result.group_name || '角色'}_${String(result.number).padStart(3, '0')}` : result.card_id;
}
function renderGenerationHistory() {
  return `<details class="generation-history"><summary>生成记录 <span>${generationHistory.length}</span></summary><div class="generation-history-actions"><button type="button" data-history-refresh>刷新记录</button><button type="button" data-open-card-root>打开图片目录</button></div>${generationHistory.length ? `<div class="generation-history-grid">${generationHistory.map(record => `<article class="generation-history-item ${characterCardResult?.card_id === record.card_id ? 'selected' : ''}"><button class="generation-history-preview" type="button" data-history-select="${esc(record.card_id)}" title="查看 ${esc(record.group_name)} ${esc(record.number || '')}"><img src="${esc(record.original_url)}" alt="${esc(record.layout_name || '角色卡')}" loading="lazy"><span>${esc(record.group_name || '未分组')} · ${record.number ? String(record.number).padStart(3, '0') : '旧版'}</span></button><small>${esc(record.layout_name || '')} · ${esc((record.created_at || '').replace('T', ' '))}</small><div><button type="button" data-history-reuse="${esc(record.card_id)}">复用设置</button><button type="button" data-history-open="${esc(record.card_id)}">目录</button><button class="danger" type="button" data-history-delete="${esc(record.card_id)}">删除</button></div></article>`).join('')}</div>` : '<p class="character-card-meta">暂无生成记录。</p>'}</details>`;
}
async function loadGenerationHistory() {
  if (typeof fetch !== 'function') return;
  try {
    const response = await fetch('/api/character-card/list', {cache: 'no-store'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '生成记录读取失败');
    generationHistory = data.records || [];
  } catch (error) {
    toast(error.message || '生成记录读取失败');
  }
  updateGenerationHistory();
}
function updateGenerationHistory() {
  const container = $('generationHistory');
  if (container) container.innerHTML = renderGenerationHistory();
}
function selectGenerationRecord(cardId) {
  const record = generationHistory.find(item => item.card_id === cardId);
  if (!record) return;
  characterCardResult = normalizeCharacterCard(record);
  cropEditorOpen = false;
  cropGuidesVisible = false;
  activeCropViewId = '';
  characterRecordDetailsOpen = true;
  renderOutput();
  loadCharacterRecordDetails(cardId);
  const panel = $('panel');
  if (panel && typeof panel.scrollTo === 'function') panel.scrollTo({top: 0, behavior: 'smooth'});
}
async function loadCharacterRecordDetails(cardId) {
  if (typeof fetch !== 'function') return;
  try {
    const response = await fetch(`/api/character-card/detail?card_id=${encodeURIComponent(cardId)}`, {cache: 'no-store'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '记录详情读取失败');
    if (characterCardResult?.card_id === cardId) {
      characterCardResult = normalizeCharacterCard(data.record);
      renderOutput();
    }
  } catch (error) {
    toast(error.message || '记录详情读取失败');
  }
}
function restoreCharacterSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const defaults = freshState();
  const allowed = Object.fromEntries(Object.entries(snapshot).filter(([key]) => Object.prototype.hasOwnProperty.call(defaults, key)));
  state = Object.assign(defaults, allowed);
  state.appearance = Object.assign(freshState().appearance, state.appearance || {});
  state.appearance.secondaryStyles = Array.isArray(state.appearance.secondaryStyles) ? state.appearance.secondaryStyles : [];
  state.alignments = Array.isArray(state.alignments) ? state.alignments : [];
  state.selected = state.selected && typeof state.selected === 'object' ? state.selected : {};
  state.custom = state.custom && typeof state.custom === 'object' ? state.custom : {};
  state.wardrobe = Object.assign(freshState().wardrobe, state.wardrobe || {});
  state.wardrobe.details = state.wardrobe.details && typeof state.wardrobe.details === 'object' ? state.wardrobe.details : {};
  state.wardrobe.surface = state.wardrobe.surface && typeof state.wardrobe.surface === 'object' ? state.wardrobe.surface : {};
  state.wardrobe.custom = Object.assign({zh: '', en: ''}, state.wardrobe.custom || {});
  state.wardrobe.accessories = Array.isArray(state.wardrobe.accessories) ? state.wardrobe.accessories : [];
  if (!['outfit', 'details'].includes(state.wardrobe.mode)) state.wardrobe.mode = state.wardrobe.outfitId ? 'outfit' : 'details';
  state.promptPrefixes = Object.assign(freshState().promptPrefixes, state.promptPrefixes || {});
  if (!D.presentation_spec.layouts.some(layout => layout.id === state.layout)) state.layout = 'single';
  if (!D.presentation_spec.aspect_ratios.some(item => item.id === state.aspectRatio)) state.aspectRatio = currentLayout().default_aspect_ratio;
  if (!D.presentation_spec.visual_styles.some(style => style.id === state.visualStyle)) state.visualStyle = 'realistic';
  return true;
}
async function reuseGenerationRecord(cardId) {
  try {
    const response = await fetch(`/api/character-card/detail?card_id=${encodeURIComponent(cardId)}`, {cache: 'no-store'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '记录设置读取失败');
    const record = data.record;
    const hasSnapshot = restoreCharacterSnapshot(record.character_state);
    if (!hasSnapshot) {
      state.presentation = 'unspecified';
      clearNudeSelections();
      if (D.presentation_spec.layouts.some(layout => layout.id === record.layout_id)) state.layout = record.layout_id;
      if (D.presentation_spec.aspect_ratios.some(item => item.id === record.aspect_ratio)) state.aspectRatio = record.aspect_ratio;
    }
    state.block = 'RENDER';
    backgroundImageData = '';
    characterCardResult = normalizeCharacterCard(record);
    cropEditorOpen = false;
    cropGuidesVisible = false;
    activeCropViewId = '';
    characterRecordDetailsOpen = true;
    await loadGenerationProviders();
    let providerMissing = false;
    if (record.provider_id) {
      if (generationProviders.some(provider => provider.id === record.provider_id)) generationSettings.provider = record.provider_id;
      else providerMissing = generationProviders.length > 0;
    }
    if (record.image?.tier) generationSettings.tier = record.image.tier;
    ensureCompatibleLighting();
    await restoreBackgroundImage();
    render();
    loadGenerationStatus();
    let message = hasSnapshot ? '已复用该记录的全部角色与画面设置' : '旧记录未保存人物快照，已复用布局、画幅与渲染档位';
    if (providerMissing) message += '；原 API 配置不存在，沿用当前配置';
    toast(message);
  } catch (error) {
    toast(error.message || '复用设置失败');
  }
}
async function deleteGenerationRecord(cardId) {
  const record = generationHistory.find(item => item.card_id === cardId) || characterCardResult;
  if (!record || !confirm(`确定删除「${record.group_name || record.card_id} ${record.number ? String(record.number).padStart(3, '0') : ''}」的图片与元数据吗？`)) return;
  try {
    const response = await fetch('/api/character-card/delete', {
      method: 'DELETE', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({card_id: record.card_id, relative_path: record.relative_path || ''}),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '图片删除失败');
    if (characterCardResult?.card_id === cardId) characterCardResult = null;
    await loadGenerationHistory();
    renderOutput();
    toast('生成图片已删除');
  } catch (error) {
    toast(error.message || '图片删除失败');
  }
}
async function saveProviderEditor() {
  const existingId = providerEditor?.id || '';
  const data = {
    name: $('providerName').value, model: $('providerModel').value,
    base_url: $('providerBaseUrl').value, credential_ref: $('providerCredentialRef').value,
    api_key: $('providerApiKey').value, tiers: $('providerTiers').value,
    default_tier: $('providerDefaultTier').value, enabled: $('providerEnabled').checked,
  };
  try {
    const response = await fetch(`/api/generation/providers${existingId ? `/${encodeURIComponent(existingId)}` : ''}`, {
      method: existingId ? 'PUT' : 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'API 配置保存失败');
    providerEditor = null;
    await loadGenerationProviders();
    await loadGenerationStatus();
    toast('API 配置已保存');
  } catch (error) { toast(error.message || 'API 配置保存失败'); }
}
async function setDefaultProvider(providerId) {
  const provider = generationProviders.find(item => item.id === providerId);
  if (!provider) return;
  try {
    const response = await fetch(`/api/generation/providers/${encodeURIComponent(providerId)}`, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...provider, make_default: true})});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '默认配置切换失败');
    generationSettings.provider = providerId;
    await loadGenerationProviders();
    await loadGenerationStatus();
  } catch (error) { toast(error.message || '默认配置切换失败'); }
}
async function testProvider(providerId) {
  try {
    const response = await fetch(`/api/generation/providers/${encodeURIComponent(providerId)}/test`, {method: 'POST'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '配置测试失败');
    toast(data.message || '配置读取正常');
  } catch (error) { toast(error.message || '配置测试失败'); }
}
async function deleteProviderConfig(providerId) {
  if (!confirm('确定删除这个 API 配置及其本地密钥吗？')) return;
  try {
    const response = await fetch(`/api/generation/providers/${encodeURIComponent(providerId)}`, {method: 'DELETE'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || 'API 配置删除失败');
    if (generationSettings.provider === providerId) generationSettings.provider = generationDefaultProvider;
    await loadGenerationProviders();
    await loadGenerationStatus();
    toast('API 配置已删除');
  } catch (error) { toast(error.message || 'API 配置删除失败'); }
}
async function loadGenerationStatus() {
  if (typeof fetch !== 'function') return;
  generationServerStatus.state = 'checking';
  if (state.block === 'RENDER') renderPanel();
  try {
    const response = await fetch(`/api/character-card/status?provider_id=${encodeURIComponent(generationSettings.provider)}`, {cache: 'no-store'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || `状态检测失败（HTTP ${response.status}）`);
    generationServerStatus = {
      state: 'ready', model: data.model, tiers: data.tiers || ['1K', '1.5K', '2K'], credentialRef: data.credential_ref,
      apiKeyAvailable: Boolean(data.api_key_available),
    };
    if (!generationServerStatus.tiers.includes(generationSettings.tier)) generationSettings.tier = data.default_tier || '2K';
  } catch (_) {
    generationServerStatus.state = 'error';
  }
  if (state.block === 'RENDER') renderPanel();
}
async function generateCharacterCard() {
  if (characterCardBusy) return;
  if (state.backgroundType === 'image' && !backgroundImageData) { toast('请先上传背景参考图'); return; }
  characterCardBusy = true;
  characterCardResult = null;
  characterRecordDetailsOpen = false;
  renderOutput();
  try {
    const response = await fetch('/api/character-card/generate', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        prompt: renderCardPrompt(), aspect_ratio: state.aspectRatio,
        character_group: characterGroupName(),
        character_state: state,
        layout_id: state.layout, layout_name: currentLayout().name_zh,
        panels: characterPanelsForRequest(),
        provider_id: generationSettings.provider,
        tier: generationSettings.tier,
        background_image: state.backgroundType === 'image' ? backgroundImageData : '',
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || `生成失败（HTTP ${response.status}）`);
    characterCardResult = normalizeCharacterCard(data);
    await loadGenerationHistory();
    toast('角色卡已生成');
  } catch (error) {
    characterCardResult = {error: error.message || '角色卡生成失败'};
    toast(characterCardResult.error);
  } finally {
    characterCardBusy = false;
    renderOutput();
  }
}
function characterCropGuides(result) {
  if (!cropEditorOpen || !cropGuidesVisible) return '';
  return `<svg class="crop-guides" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${result.panels.map(panel => `<rect id="crop-guide-${esc(panel.view_id)}" class="crop-guide ${panel.view_id === activeCropViewId ? 'active' : ''}" x="${panel.crop.x * 100}" y="${panel.crop.y * 100}" width="${panel.crop.w * 100}" height="${panel.crop.h * 100}" data-crop-view="${esc(panel.view_id)}"><title>${esc(viewSpec(panel.view_id)?.name_zh || panel.view_id)}</title></rect>`).join('')}</svg>`;
}
function characterCropEditor(result) {
  if (!cropEditorOpen || !result.panels.length) return '';
  const panel = result.panels.find(item => item.view_id === activeCropViewId) || result.panels[0];
  return `<div class="crop-editor"><div class="crop-editor-tools"><label><input id="cropGuidesToggle" type="checkbox" ${cropGuidesVisible ? 'checked' : ''}>显示裁切线</label><select id="cropViewSelect" aria-label="裁切视图">${result.panels.map(item => `<option value="${esc(item.view_id)}" ${item.view_id === panel.view_id ? 'selected' : ''}>${esc(viewSpec(item.view_id)?.name_zh || item.view_id)}</option>`).join('')}</select></div><div class="character-crop-region">${['x', 'y', 'w', 'h'].map(key => `<label>${key.toUpperCase()}%<input type="number" min="0" max="100" step="0.1" value="${(panel.crop[key] * 100).toFixed(1)}" data-crop-panel="${esc(panel.view_id)}" data-crop-key="${key}"></label>`).join('')}</div><div class="character-card-actions"><button type="button" data-crop-download="${esc(panel.view_id)}">下载裁切</button><button type="button" data-crop-reset="${esc(panel.view_id)}">重置区域</button></div></div>`;
}
async function openCharacterCardFolder(cardId = '') {
  const result = cardId ? generationHistory.find(item => item.card_id === cardId) : characterCardResult;
  try {
    const response = await fetch('/api/character-card/open', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({card_id: result?.card_id || '', relative_path: result?.relative_path || ''}),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || '打开目录失败');
    toast(`已打开目录：${data.path}`);
  } catch (error) {
    toast(error.message || '打开目录失败');
  }
}
function characterRecordSettings(result) {
  if (!characterRecordDetailsOpen) return '';
  const hasSnapshot = result.character_state && typeof result.character_state === 'object' && !Array.isArray(result.character_state);
  const prompt = result.prompt || '';
  return `<section class="character-record-settings"><h3>设置与当时提示词</h3><div class="character-card-meta">布局：${esc(result.layout_name || result.layout_id || '未记录')} · 画幅：${esc(result.aspect_ratio || '未记录')} · 档位：${esc(result.image?.tier || '未记录')} · API：${esc(result.provider_name || result.provider_id || '旧记录未记录')}</div>${hasSnapshot ? '<div class="character-card-meta">人物选项快照：完整，可复用人物、发型、服装、姿势和画面设置。</div>' : '<div class="prompt-warnings">此旧记录未保存人物选项快照。复用时仅恢复布局、画幅和档位，人物保持当前选项，服装默认设为「不指定」。</div>'}<details class="character-record-prompt"><summary>查看当时最终提示词</summary><textarea rows="7" readonly>${esc(prompt || '正在读取记录详情…')}</textarea></details></section>`;
}
function renderCharacterCardResult() {
  if (characterCardBusy) return '<div class="character-card-meta">正在通过一次请求生成完整角色卡，请稍候…</div>';
  if (!characterCardResult) return '<div class="character-card-meta">尚未渲染。确认右侧提示词后，点击「开始渲染」。</div>';
  if (characterCardResult.error) return `<div class="prompt-warnings">${esc(characterCardResult.error)}</div>`;
  const result = characterCardResult;
  const image = result.image || {};
  const directory = result.relative_path ? result.relative_path.split('/').slice(0, -1).join('/') : `images/character-cards/${result.card_id}`;
  const active = result.panels.find(panel => panel.view_id === activeCropViewId) || result.panels[0];
  activeCropViewId = active?.view_id || '';
  return `<div class="character-card-preview"><div class="character-card-image-frame"><img src="${esc(result.original_url)}" alt="${esc(result.layout_name || '角色卡')}">${characterCropGuides(result)}</div><div class="character-card-actions"><button type="button" class="primary" data-current-card-reuse>复用此图设置</button><button type="button" data-record-details-toggle>${characterRecordDetailsOpen ? '收起设置' : '设置与当时提示词'}</button><a class="hair-download" href="${esc(result.original_url)}" download="${esc(characterDownloadName(result))}.png">下载整卡</a><button type="button" data-open-card-folder>打开所在文件夹</button><button type="button" class="danger" data-current-card-delete>删除图片</button>${result.panels.length ? `<button type="button" data-crop-toggle>${cropEditorOpen ? '收起裁切' : '面板裁切与下载 ▾'}</button>` : ''}</div><div class="character-card-meta">${esc(result.layout_name)} · ${esc(result.aspect_ratio)} · ${esc(image.width || '?')}×${esc(image.height || '?')} · ${esc(image.model || '')}${image.tier ? ` · ${esc(image.tier)}` : ''}</div><div class="character-card-meta">保存位置：${esc(directory)}/</div>${characterRecordSettings(result)}${characterCropEditor(result)}</div>`;
}
function syncCropGuide(viewId) {
  const panel = characterCardResult?.panels.find(item => item.view_id === viewId);
  const rect = $(`crop-guide-${viewId}`);
  if (!panel || !rect || typeof rect.setAttribute !== 'function') return;
  const values = {x: panel.crop.x * 100, y: panel.crop.y * 100, width: panel.crop.w * 100, height: panel.crop.h * 100};
  Object.entries(values).forEach(([key, value]) => rect.setAttribute(key, value));
}
function resetCharacterCrop(viewId) {
  const panel = characterCardResult?.panels.find(item => item.view_id === viewId);
  if (!panel) return;
  panel.crop = {x: panel.x, y: panel.y, w: panel.w, h: panel.h};
  renderOutput();
}
function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function downloadCharacterCrop(viewId) {
  if (!characterCardResult) return;
  const panel = characterCardResult.panels.find(item => item.view_id === viewId);
  if (!panel) return;
  const image = new Image();
  image.onload = () => {
    const crop = panel.crop;
    const sx = Math.max(0, Math.round(crop.x * image.naturalWidth));
    const sy = Math.max(0, Math.round(crop.y * image.naturalHeight));
    const width = Math.max(1, Math.min(image.naturalWidth - sx, Math.round(crop.w * image.naturalWidth)));
    const height = Math.max(1, Math.min(image.naturalHeight - sy, Math.round(crop.h * image.naturalHeight)));
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(image, sx, sy, width, height, 0, 0, width, height);
    canvas.toBlob(blob => { if (blob) downloadBlob(blob, `${characterCardResult.card_id}_${viewId}.png`); }, 'image/png');
  };
  image.onerror = () => toast('原图读取失败，无法裁切');
  image.src = characterCardResult.original_url;
}
function updateGenerationResult() {
  const container = $('generationResult');
  if (container) container.innerHTML = renderCharacterCardResult();
}
function renderOutput() {
  const full = D.prototypes.filter(p => prototypeStatus(p) === 'full');
  const mixed = D.prototypes.filter(p => prototypeStatus(p) === 'mixed');
  const customCount = Object.keys(state.custom).length;
  const appearances = selectedAppearanceGoals();
  const alignments = selectedAlignments();
  $('summaryAge').textContent = `${state.age} 岁 · ${ageStage('zh')}`;
  $('summary').innerHTML = `<div>美丑与风格：${appearances.length ? appearances.map(goal => goal.name_zh).join('、') : '未选择'}</div>
    <div>正邪倾向：${alignments.length ? alignments.map(goal => goal.name_zh).join('、') : '未选择'}</div>
    <div>完整动物系脸型：${full.length ? full.map(p => p.name_zh).join('、') : '未选择'}</div>
    <div>混合动物系脸型：${mixed.length ? mixed.map(p => p.name_zh).join('、') : '无'}</div>
    <div>眼部预设：${activeEyePreset()?.name_zh || '未锁定名称'}${state.eyePreset && !activeEyePreset() ? '（已改为自定义结构）' : ''}</div>
    <div>规范选项：${Object.keys(state.selected).length} 项 · 自定义：${customCount} 项</div>`;
  $('globalPrompt').value = compileGlobal('identity');
  const warnings = semanticWarnings();
  $('promptWarnings').textContent = warnings.length ? `编译检查：\n${warnings.join('\n')}` : '';
  if (!singleViewIds().includes(state.selectedPanel)) state.selectedPanel = 'full_front';
  const profileLabels = {head: '头肩精简', compact: '单幅精简', expression: '表情精简', full: '完整设定'};
  const prefixControls = `<div class="prompt-prefix-controls"><span>提示词前缀</span>${[['visualStyle', '画面风格'], ['identity', '人物'], ['framing', '景别与构图'], ['backgroundLighting', '背景与照明']].map(([id, label]) => `<label><input type="checkbox" data-prefix="${id}" ${state.promptPrefixes[id] ? 'checked' : ''}>${label}</label>`).join('')}<label><input id="promptSectioned" type="checkbox" ${state.promptSectioned ? 'checked' : ''}>分段显示</label></div>`;
  $('globalSection').hidden = state.block === 'RENDER';
  const action = state.block === 'RENDER' ? '' : '<button type="button" data-open-render>去渲染 →</button>';
  $('viewPrompts').innerHTML = `<section class="view-card"><div class="output-head"><label for="view-${state.selectedPanel}">最终角色卡提示词 · ${esc(currentLayout().name_zh)} · ${profileLabels[promptContentProfile()]}</label>${action}</div>${prefixControls}<textarea id="view-${state.selectedPanel}" data-view-prompt="${state.selectedPanel}" rows="7" spellcheck="false"></textarea></section>`;
  $(`view-${state.selectedPanel}`).value = renderCardPrompt();
  updateGenerationResult();
  updateGenerationHistory();
  save();
}
function render() {
  $('language').value = state.language;
  $('outputMode').value = state.outputMode;
  $('promptDetail').value = state.promptDetail;
  renderBlocks();
  renderPanel();
  renderOutput();
}
function lipImpressionInfo() {
  const shapeId = state.selected.lip_shape;
  if (!shapeId) return null;
  if (shapeId === 'custom') return {shape: 'custom', custom: state.custom.lip_shape || null};
  const shape = option('lip_shape', shapeId);
  if (!shape) return null;
  const female = state.gender === 'female';
  return {
    shape: shape.id,
    name_zh: shape.name_zh,
    summary_zh: shape.summary_zh || '',
    impression_zh: shape.impression_zh || '',
    impression_en: shape.impression_en || '',
    female_impression_zh: shape.female_impression_zh || '',
    female_impression_en: shape.female_impression_en || '',
    male_impression_zh: shape.male_impression_zh || '',
    male_impression_en: shape.male_impression_en || '',
    active_impression_zh: female ? shape.female_impression_zh || '' : shape.male_impression_zh || '',
    active_impression_en: female ? shape.female_impression_en || '' : shape.male_impression_en || '',
  };
}
function configJSON() {
  const viewIds = [...new Set(D.presentation_spec.layouts.flatMap(layout => layout.view_ids))];
  return {
    project: 'CharacterForge', schema_version: 2,
    age: state.age, gender: state.gender, ethnicity: state.ethnicity,
    appearance: state.appearance, alignments: state.alignments,
    selected: state.selected, custom: state.custom, eyePreset: state.eyePreset, eye_preset_status: state.eyePreset ? featurePresetStatus(D.eye_presets.find(p => p.id === state.eyePreset) || {id: '', bindings: {}, identity_bindings: {}}) : 'off', hairStyle: state.hairStyle, hairEra: state.hairEra, hairAncientStyle: state.hairAncientStyle, hairColor: state.hairColor,
    poseId: state.poseId, poseAngle: state.poseAngle, poseDisplay: state.poseDisplay,
    lip_impression: lipImpressionInfo(),
    headRatio: state.headRatio, legProportion: state.legProportion, proportionMode: state.proportionMode,
    shortStature: state.shortStature, faceIndex: state.faceIndex, presentation: state.presentation, wardrobe: state.wardrobe,
    presentation_settings: {
      shotRange: state.shotRange, angle: state.angle, lens: state.lens, projection: state.projection,
      depth: state.depth, focus: state.focus, cameraHeight: state.cameraHeight, composition: state.composition,
      aspectRatio: state.aspectRatio, lightPattern: state.lightPattern, temperature: state.temperature,
      layout: state.layout, cardPurpose: state.cardPurpose, visualStyle: state.visualStyle, contentProfile: promptContentProfile(),
      promptPrefixes: state.promptPrefixes, promptSectioned: state.promptSectioned,
      background: {type: state.backgroundType, color: state.backgroundColor, imageMeta: state.backgroundImageMeta, imageData: state.backgroundType === 'image' ? backgroundImageData : ''},
    },
    card_prompt: {zh: withLanguage('zh', () => renderCardPrompt('zh')), en: withLanguage('en', () => renderCardPrompt('en'))},
    output_mode: state.outputMode, prompt_detail: state.promptDetail, warnings: semanticWarnings(),
    prototypes: Object.fromEntries(D.prototypes.map(p => [p.id, prototypeStatus(p)])),
    identity_prompts: {
      zh: withLanguage('zh', () => compileGlobal('identity', 'zh')),
      en: withLanguage('en', () => compileGlobal('identity', 'en')),
    },
    prompts: Object.fromEntries(viewIds.map(viewId => [viewId, {
      zh: withLanguage('zh', () => renderViewPrompt(viewId, 'zh')),
      en: withLanguage('en', () => renderViewPrompt(viewId, 'en')),
    }])),
  };
}
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 1400);
}
async function copyText(text, message) {
  try { await navigator.clipboard.writeText(text); } catch (_) {
    const area = document.createElement('textarea');
    area.value = text; document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
  }
  toast(message);
}

function openImageModal(src, titleText, filename, altText) {
  const modal = $('hairImageModal');
  const img = $('hairImageModalImg');
  const title = $('hairImageModalTitle');
  const download = $('hairImageDownload');
  if (!modal || !img) return;
  img.src = src;
  img.alt = altText || titleText || '';
  if (title) title.textContent = titleText || '';
  if (download) {
    download.href = src;
    download.download = filename || '';
  }
  modal.dataset.copySrc = src;
  modal.hidden = false;
}
function openHairImageModal() {
  const style = selectedHairStyle();
  if (!style) return;
  openImageModal(`../${style.original}`, style.name_zh, style.original.split('/').pop(), `${style.name_zh}原始三视图`);
}
function openPoseImageModal() {
  const pose = selectedPose();
  if (!pose) return;
  const angleKeys = Object.keys(pose.angles || {});
  const currentAngle = pose.angles && pose.angles[state.poseAngle] ? state.poseAngle : (pose.default_angle || angleKeys[0]);
  const path = poseImagePath(pose, currentAngle, state.poseDisplay, true);
  if (!path) return;
  const label = state.poseDisplay === 'depth' ? '深度图' : '线稿图';
  openImageModal(`../${path}`, `${pose.name_zh} · ${label}`, path.split('/').pop(), `${pose.name_zh}${label}`);
}
function closeHairImageModal() {
  const modal = $('hairImageModal');
  if (modal) modal.hidden = true;
}
async function copyHairOriginalImage() {
  const modal = $('hairImageModal');
  const src = modal && modal.dataset.copySrc ? modal.dataset.copySrc : (selectedHairStyle() ? `../${selectedHairStyle().original}` : '');
  if (!src) return;
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard || !navigator.clipboard.write) {
    toast('当前浏览器不支持复制图片');
    return;
  }
  try {
    const response = await fetch(src);
    const blob = await response.blob();
    await navigator.clipboard.write([new ClipboardItem({[blob.type || 'image/png']: blob})]);
    toast('原图已复制');
  } catch (_) {
    toast('复制图片失败');
  }
}
$('blocks').addEventListener('click', event => {
  const button = event.target.closest('[data-block]');
  if (button) {
    state.block = button.dataset.block;
    render();
    if (state.block === 'RENDER') { loadGenerationProviders(); loadGenerationStatus(); loadGenerationHistory(); }
  }
});
$('panel').addEventListener('click', event => {
  const copySettings = event.target.closest('[data-copy-settings]');
  if (copySettings) { copyText($(copySettings.dataset.copySettings).value, '提示词已复制'); return; }
  const backgroundColor = event.target.closest('[data-background-color]');
  if (backgroundColor) { state.backgroundType = 'color'; state.backgroundColor = backgroundColor.dataset.backgroundColor; render(); return; }
  if (event.target.closest('[data-background-remove]')) { removeBackgroundImage(); return; }
  if (event.target.closest('[data-layout-ratio]')) { state.aspectRatio = currentLayout().default_aspect_ratio; render(); return; }
  if (event.target.closest('[data-generate-card]')) { generateCharacterCard(); return; }
  const cropDownload = event.target.closest('[data-crop-download]');
  if (cropDownload) { downloadCharacterCrop(cropDownload.dataset.cropDownload); return; }
  const cropReset = event.target.closest('[data-crop-reset]');
  if (cropReset) { resetCharacterCrop(cropReset.dataset.cropReset); return; }
  const heterochromiaToggle = event.target.closest('[data-heterochromia-toggle]');
  if (heterochromiaToggle) { toggleHeterochromia(); return; }
  const featurePreset = event.target.closest('[data-feature-preset]');
  if (featurePreset) {
    const list = featurePreset.dataset.presetKind === 'brow' ? D.brow_presets : D.eye_presets;
    applyFeaturePreset(list.find(preset => preset.id === featurePreset.dataset.featurePreset));
    return;
  }
  const goal = event.target.closest('[data-goal-kind]');
  if (goal) { toggleGoal(goal.dataset.goalKind, goal.dataset.goalId); return; }
  const primary = event.target.closest('[data-set-primary]');
  if (primary) { promoteStyle(primary.dataset.setPrimary); return; }
  const proto = event.target.closest('[data-prototype]');
  if (proto) { applyPrototype(P[proto.dataset.prototype]); return; }
  const value = event.target.closest('[data-value]');
  if (value) { selectValue(value.dataset.axis, value.dataset.value); return; }
  const custom = event.target.closest('[data-apply-custom]');
  if (custom) { applyCustom(custom.dataset.applyCustom); return; }
  const hairEra = event.target.closest('[data-hair-era]');
  if (hairEra) { state.hairEra = hairEra.dataset.hairEra; render(); return; }
  const hairColorButton = event.target.closest('[data-hair-color]');
  if (hairColorButton) { state.hairColor = hairColorButton.dataset.hairColor; render(); return; }
  const hairGender = event.target.closest('[data-hair-gender]');
  if (hairGender) { state.hairFilters.gender = hairGender.dataset.hairGender; render(); return; }
  const hairTag = event.target.closest('[data-hair-tag]');
  if (hairTag) { toggleHairFilterTag(hairTag.dataset.hairTagGroup, hairTag.dataset.hairTag); return; }
  const hairReset = event.target.closest('[data-hair-reset]');
  if (hairReset) { resetHairFilters(); return; }
  const poseGroup = event.target.closest('[data-pose-group]');
  if (poseGroup) { state.poseFilters.group = poseGroup.dataset.poseGroup; render(); return; }
  const poseDisplay = event.target.closest('[data-pose-display]');
  if (poseDisplay) { state.poseDisplay = poseDisplay.dataset.poseDisplay === 'depth' ? 'depth' : 'line'; render(); return; }
  const poseReset = event.target.closest('[data-pose-reset]');
  if (poseReset) { state.poseFilters = {search: '', group: 'all', category: 'all'}; render(); return; }
  const poseAngle = event.target.closest('[data-pose-angle]');
  if (poseAngle) { applyPoseAngle(poseAngle.dataset.poseAngle); render(); return; }
  const posePreview = event.target.closest('[data-pose-preview-open]');
  if (posePreview) { openPoseImageModal(); return; }
  const copyPose = event.target.closest('[data-copy-pose]');
  if (copyPose) { const text = posePromptText(state.language); if (text) copyText(text, state.language === 'zh' ? '姿势提示词已复制' : 'Pose prompt copied'); return; }
  const poseStyle = event.target.closest('[data-pose-id]');
  if (poseStyle) { selectPose(poseStyle.dataset.poseId); return; }
  const ancientHairReset = event.target.closest('[data-ancient-hair-reset]');
  if (ancientHairReset) { state.ancientFilters = {search: '', gender: 'all'}; render(); return; }
  const ancientGender = event.target.closest('[data-ancient-gender]');
  if (ancientGender) { state.ancientFilters.gender = ancientGender.dataset.ancientGender; render(); return; }
  const hairPreview = event.target.closest('[data-hair-preview-open]');
  if (hairPreview) { openHairImageModal(); return; }
  const hairLength = event.target.closest('[data-hair-length]');
  if (hairLength) { state.hairFilters.length = hairLength.dataset.hairLength; render(); return; }
  const copyHair = event.target.closest('[data-copy-hair]');
  if (copyHair) {
    const hairStyle = selectedHairStyle();
    if (hairStyle) {
      const text = hairDescriptionText(state.language);
      copyText(text, state.language === 'zh' ? '提示词已复制' : 'Prompt copied');
    }
    return;
  }
  const style = event.target.closest('[data-hair-style]');
  if (style) { selectHairStyle(style.dataset.hairStyle); return; }
  if (event.target.closest('[data-generate-card]')) { generateCharacterCard(); return; }
  if (event.target.closest('[data-open-card-folder]')) { openCharacterCardFolder(); return; }
  if (event.target.closest('[data-open-card-root]')) { openCharacterCardFolder(); return; }
  if (event.target.closest('[data-history-refresh]')) { loadGenerationHistory(); return; }
  const historySelect = event.target.closest('[data-history-select]');
  if (historySelect) { selectGenerationRecord(historySelect.dataset.historySelect); return; }
  const historyReuse = event.target.closest('[data-history-reuse]');
  if (historyReuse) { reuseGenerationRecord(historyReuse.dataset.historyReuse); return; }
  const historyOpen = event.target.closest('[data-history-open]');
  if (historyOpen) { openCharacterCardFolder(historyOpen.dataset.historyOpen); return; }
  const historyDelete = event.target.closest('[data-history-delete]');
  if (historyDelete) { deleteGenerationRecord(historyDelete.dataset.historyDelete); return; }
  if (event.target.closest('[data-current-card-reuse]')) { reuseGenerationRecord(characterCardResult?.card_id); return; }
  if (event.target.closest('[data-record-details-toggle]')) { characterRecordDetailsOpen = !characterRecordDetailsOpen; updateGenerationResult(); return; }
  if (event.target.closest('[data-current-card-delete]')) { deleteGenerationRecord(characterCardResult?.card_id); return; }
  if (event.target.closest('[data-crop-toggle]')) { cropEditorOpen = !cropEditorOpen; updateGenerationResult(); return; }
  const cropView = event.target.closest('[data-crop-view]');
  if (cropView) { activeCropViewId = cropView.dataset.cropView; updateGenerationResult(); return; }
  const wardrobeMode = event.target.closest('[data-wardrobe-mode]');
  if (wardrobeMode) { setWardrobeMode(wardrobeMode.dataset.wardrobeMode); return; }
  const outfit = event.target.closest('[data-outfit-id]');
  if (outfit) { applyOutfit(outfit.dataset.outfitId); return; }
  const accessory = event.target.closest('[data-wardrobe-accessory]');
  if (accessory) {
    const id = accessory.dataset.wardrobeAccessory;
    state.wardrobe.accessories = state.wardrobe.accessories.includes(id)
      ? state.wardrobe.accessories.filter(item => item !== id)
      : [...state.wardrobe.accessories, id];
    markWardrobeCustomized();
    render();
    return;
  }
  if (event.target.closest('[data-wardrobe-custom-apply]')) {
    state.wardrobe.custom = {zh: $('wardrobeCustomZh').value.trim(), en: $('wardrobeCustomEn').value.trim()};
    markWardrobeCustomized();
    render();
    return;
  }
  if (event.target.closest('[data-wardrobe-reset]')) { state.wardrobe = freshState().wardrobe; setPresentation('outfit'); return; }
  const generationCropDownload = event.target.closest('[data-crop-download]');
  if (generationCropDownload) { downloadCharacterCrop(generationCropDownload.dataset.cropDownload); return; }
  const generationCropReset = event.target.closest('[data-crop-reset]');
  if (generationCropReset) { resetCharacterCrop(generationCropReset.dataset.cropReset); return; }
  if (event.target.closest('[data-generation-refresh]')) { loadGenerationStatus(); return; }
  if (event.target.closest('[data-provider-manager]')) { generationManagerOpen = !generationManagerOpen; renderPanel(); loadGenerationProviders(); return; }
  if (event.target.closest('[data-provider-manager-close]')) { generationManagerOpen = false; providerEditor = null; renderPanel(); return; }
  if (event.target.closest('[data-provider-add]')) { providerEditor = {}; renderPanel(); return; }
  const providerEdit = event.target.closest('[data-provider-edit]');
  if (providerEdit) { providerEditor = {...generationProviders.find(item => item.id === providerEdit.dataset.providerEdit)}; renderPanel(); return; }
  const providerDefault = event.target.closest('[data-provider-default]');
  if (providerDefault) { setDefaultProvider(providerDefault.dataset.providerDefault); return; }
  const providerTest = event.target.closest('[data-provider-test]');
  if (providerTest) { testProvider(providerTest.dataset.providerTest); return; }
  const providerDelete = event.target.closest('[data-provider-delete]');
  if (providerDelete) { deleteProviderConfig(providerDelete.dataset.providerDelete); return; }
  if (event.target.closest('[data-provider-save]')) { saveProviderEditor(); return; }
  if (event.target.closest('[data-provider-cancel]')) { providerEditor = null; renderPanel(); return; }
  const presentation = event.target.closest('[data-presentation]');
  if (presentation) { setPresentation(presentation.dataset.presentation); }
});
$('panel').addEventListener('input', event => {
  const cropInput = event.target.closest('[data-crop-panel]');
  if (cropInput && characterCardResult) {
    const panel = characterCardResult.panels.find(item => item.view_id === cropInput.dataset.cropPanel);
    if (!panel) return;
    const value = Number(cropInput.value);
    if (Number.isFinite(value)) {
      panel.crop[cropInput.dataset.cropKey] = Math.min(1, Math.max(0, value / 100));
      syncCropGuide(cropInput.dataset.cropPanel);
    }
    return;
  }
  if (event.target.id === 'poseSearch') {
    state.poseFilters.search = event.target.value;
    render();
    const input = document.getElementById('poseSearch');
    if (input) { input.focus(); if (typeof input.setSelectionRange === 'function') input.setSelectionRange(input.value.length, input.value.length); }
    return;
  }
  if (event.target.id === 'hairSearch' || event.target.id === 'ancientHairSearch') {
    const ancient = event.target.id === 'ancientHairSearch';
    if (ancient) state.ancientFilters.search = event.target.value;
    else state.hairFilters.search = event.target.value;
    render();
    const input = document.getElementById(event.target.id);
    if (input) {
      input.focus();
      if (typeof input.setSelectionRange === 'function') input.setSelectionRange(input.value.length, input.value.length);
    }
  }
});
$('panel').addEventListener('change', event => {
  const map = {age: 'age', gender: 'gender', ethnicity: 'ethnicity',
    headRatio: 'headRatio', legProportion: 'legProportion', proportionMode: 'proportionMode', shortStature: 'shortStature',
    faceIndex: 'faceIndex', shotRange: 'shotRange', angle: 'angle',
    lens: 'lens', projection: 'projection', depth: 'depth', focus: 'focus', cameraHeight: 'cameraHeight',
    composition: 'composition', aspectRatio: 'aspectRatio', lightPattern: 'lightPattern',
    temperature: 'temperature', layout: 'layout', cardPurpose: 'cardPurpose', selectedPanel: 'selectedPanel', backgroundType: 'backgroundType', visualStyle: 'visualStyle'};
  const id = event.target.id;
  if (id.startsWith('wardrobe-')) {
    const group = id.slice(9);
    setWardrobeField(group, event.target.value);
    render();
    return;
  }
  if (id === 'cropGuidesToggle') { cropGuidesVisible = event.target.checked; updateGenerationResult(); return; }
  if (id === 'cropViewSelect') { activeCropViewId = event.target.value; updateGenerationResult(); return; }
  if (id === 'generationProvider') { generationSettings.provider = event.target.value; renderPanel(); loadGenerationStatus(); return; }
  if (id === 'generationTier') { generationSettings.tier = event.target.value; renderPanel(); return; }
  if (id === 'hairSearch') { state.hairFilters.search = event.target.value; render(); return; }
  if (id === 'poseCategory') { state.poseFilters.category = event.target.value; render(); return; }
  if (id === 'ancientHairSearch') { state.ancientFilters.search = event.target.value; render(); return; }
  if (id === 'backgroundImageFile') { handleBackgroundFile(event.target.files && event.target.files[0]); return; }
  if (id === 'backgroundColorPicker') { state.backgroundType = 'color'; state.backgroundColor = event.target.value.toUpperCase(); render(); return; }
  if (id === 'backgroundColor') {
    if (!/^#[0-9a-fA-F]{6}$/.test(event.target.value)) { toast('请输入 6 位 HEX 颜色，例如 #808080'); return; }
    state.backgroundType = 'color'; state.backgroundColor = event.target.value.toUpperCase(); render(); return;
  }
  if (map[id]) {
    state[id] = ['age', 'headRatio', 'faceIndex'].includes(id) ? Number(event.target.value) : event.target.value;
    if (id === 'layout') setLayout(state.layout);
    if (id === 'visualStyle') setVisualStyle(state.visualStyle);
    if (id === 'selectedPanel') {
      const view = viewSpec(state.selectedPanel);
      state.shotRange = view.shot; state.angle = view.angle; state.cameraHeight = view.camera_height || 'eye';
    }
    if (['angle', 'selectedPanel'].includes(id)) ensureCompatibleLighting();
    if (id === 'headRatio' && state.headRatio === 2) state.proportionMode = 'chibi';
    if (id === 'faceIndex' && event.target.value === '') state[id] = '';
    if (id === 'ethnicity') {
      applyEthnicityIris();
      render();
      return;
    }
    if (['layout', 'proportionMode', 'aspectRatio', 'selectedPanel', 'shotRange', 'angle', 'lens', 'projection', 'depth', 'focus', 'cameraHeight', 'composition', 'lightPattern', 'temperature', 'cardPurpose', 'visualStyle'].includes(id)) render(); else renderOutput();
  }
});
$('viewPrompts').addEventListener('click', event => {
  if (event.target.closest('[data-open-render]')) { state.block = 'RENDER'; render(); loadGenerationProviders(); loadGenerationStatus(); loadGenerationHistory(); return; }
  if (event.target.closest('[data-generate-card]')) { generateCharacterCard(); return; }
  const download = event.target.closest('[data-crop-download]');
  if (download) { downloadCharacterCrop(download.dataset.cropDownload); return; }
  const reset = event.target.closest('[data-crop-reset]');
  if (reset) { resetCharacterCrop(reset.dataset.cropReset); }
});
$('viewPrompts').addEventListener('input', event => {
  const input = event.target.closest('[data-crop-panel]');
  if (!input || !characterCardResult) return;
  const panel = characterCardResult.panels.find(item => item.view_id === input.dataset.cropPanel);
  if (!panel) return;
  const value = Number(input.value);
  if (Number.isFinite(value)) panel.crop[input.dataset.cropKey] = Math.min(1, Math.max(0, value / 100));
});
$('viewPrompts').addEventListener('change', event => {
  const prefix = event.target.closest('[data-prefix]');
  if (prefix) {
    state.promptPrefixes[prefix.dataset.prefix] = prefix.checked;
    renderOutput();
    return;
  }
  if (event.target.id === 'promptSectioned') {
    state.promptSectioned = event.target.checked;
    renderOutput();
  }
});
$('copyGlobal').onclick = () => copyText($('globalPrompt').value, '锁定段已复制');
if ($('hairImageClose')) $('hairImageClose').onclick = closeHairImageModal;
if ($('hairImageCopy')) $('hairImageCopy').onclick = copyHairOriginalImage;
if ($('hairImageModal')) $('hairImageModal').onclick = event => { if (event.target && event.target.id === 'hairImageModal') closeHairImageModal(); };
if (document.addEventListener) document.addEventListener('keydown', event => { if (event.key === 'Escape') closeHairImageModal(); });
$('copyAll').onclick = () => copyText($(`view-${state.selectedPanel}`).value, '最终提示词已复制');
$('download').onclick = () => {
  const blob = new Blob([JSON.stringify(configJSON(), null, 2)], {type: 'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = 'character-forge-character.json'; link.click();
  URL.revokeObjectURL(link.href);
};
$('clear').onclick = () => {
  if (!confirm('清空全部角色选择？')) return;
  if (state.backgroundImageMeta?.id) BackgroundStore.remove(state.backgroundImageMeta.id);
  backgroundImageData = '';
  characterCardResult = null;
  state = freshState(); render();
};
$('outputMode').value = state.outputMode;
$('outputMode').addEventListener('change', event => {
  state.outputMode = event.target.value;
  renderOutput();
});
$('promptDetail').value = state.promptDetail;
$('promptDetail').addEventListener('change', event => {
  state.promptDetail = event.target.value === 'brief' ? 'brief' : 'detailed';
  renderOutput();
});
$('language').value = state.language;
$('language').addEventListener('change', event => {
  state.language = event.target.value;
  render();
});

ensureCompatibleLighting();
render();
restoreBackgroundImage();
if (state.block === 'RENDER') { loadGenerationProviders(); loadGenerationStatus(); loadGenerationHistory(); }
