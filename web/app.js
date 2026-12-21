const D = window.HUMAN_ID_ATLAS;
const $ = id => document.getElementById(id);
const STORAGE = 'human-id-atlas-v1';
const A = Object.fromEntries(D.axes.map(a => [a.id, a]));
const P = Object.fromEntries(D.prototypes.map(p => [p.id, p]));
const MODERN_HAIR = D.hair_modern || {groups: [], lengths: [], styles: []};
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
    hairFilters: {search: '', gender: 'all', length: 'all', tags: {}}, hairStyle: '', headRatio: 7, legProportion: 'balanced',
    proportionMode: 'standard', shortStature: 'proportionate',
    faceIndex: '', presentation: 'underwear', language: 'zh', outputMode: 'natural', selectedPanel: 'full_front',
    shotRange: 'full_body', angle: 'front',
    lens: 'portrait', depth: 'moderate', focus: 'eyes', cameraHeight: 'eye',
    composition: 'centered', aspectRatio: '3:4', lightPattern: 'front_soft',
    temperature: 'neutral_5600', layout: 'identity_six',
  };
}
let state = freshState();
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE) || 'null');
  if (saved) state = Object.assign(freshState(), saved);
} catch (_) {}
state.appearance = Object.assign(freshState().appearance, state.appearance || {});
state.appearance.secondaryStyles = Array.isArray(state.appearance.secondaryStyles) ? state.appearance.secondaryStyles : [];
state.alignments = Array.isArray(state.alignments) ? state.alignments : [];
state.hairEra = state.hairEra === 'ancient' ? 'ancient' : 'modern';
state.hairFilters = Object.assign({search: '', gender: 'all', length: 'all', tags: {}}, state.hairFilters || {});
state.hairFilters.tags = state.hairFilters.tags && typeof state.hairFilters.tags === 'object' ? state.hairFilters.tags : {};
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
function modernHairGenderLabel(gender) { return gender === 'female' ? '女' : gender === 'male' ? '男' : '中性'; }
function modernHairFilteredStyles(ignoreGroupId) {
  const filters = state.hairFilters || {};
  const query = String(filters.search || '').trim().toLowerCase();
  let list = modernHairStyles();
  if (filters.gender === 'female') list = list.filter(style => style.gender === 'female' || style.gender === 'any');
  else if (filters.gender === 'male') list = list.filter(style => style.gender === 'male' || style.gender === 'any');
  if (filters.length && filters.length !== 'all') list = list.filter(style => style.length === filters.length);
  if (query) list = list.filter(style => [style.name_zh, style.name_en, style.prompt_zh, style.prompt_en, ...(style.tags || [])].join(' ').toLowerCase().includes(query));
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
  return {...shown, axisId, valueId, custom: false, text: lang === 'zh' ? shown.prompt_zh || shown.name_zh : shown.prompt_en};
}
function selectedText(axisId, lang = state.language) {
  return selectedSpec(axisId, lang)?.text || '';
}
function specText(item, lang = state.language) {
  if (!item) return '';
  return lang === 'zh' ? (item.prompt_zh || item.name_zh) : item.prompt_en;
}
function viewSpec(viewId) {
  return D.presentation_spec.views.find(v => v.id === viewId);
}
function renderViewPrompt(viewId, lang = state.language) {
  const view = viewSpec(viewId);
  const selectedView = viewId === state.selectedPanel;
  const shot = selectedView ? state.shotRange || view.shot : view.shot;
  const angleId = selectedView ? state.angle || view.angle : view.angle;
  const range = D.presentation_spec.shot_ranges.find(x => x.id === shot);
  const angle = D.presentation_spec.angles.find(x => x.id === angleId);
  const headView = ['head', 'head_shoulders', 'bust'].includes(shot);
  let mode = headView ? 'head' : 'full';
  if (angleId === 'back') mode = 'back';
  else if (['profile', 'rear_three_quarter'].includes(angleId)) mode = headView ? 'profile_head' : 'profile';
  else if (angleId === 'three_quarter') mode = headView ? 'quarter_head' : 'quarter';
  const core = compileGlobal(mode, lang, state.outputMode);
  const lens = D.presentation_spec.lenses.find(x => x.id === state.lens);
  const depth = D.presentation_spec.depths.find(x => x.id === state.depth);
  const focus = D.presentation_spec.focuses.find(x => x.id === state.focus);
  const height = D.presentation_spec.heights.find(x => x.id === state.cameraHeight);
  const composition = D.presentation_spec.compositions.find(x => x.id === state.composition);
  const light = D.presentation_spec.light_patterns.find(x => x.id === state.lightPattern);
  const temperature = D.presentation_spec.temperatures.find(x => x.id === state.temperature);
  if (state.outputMode === 'tags') {
    return [core, specText(range, lang), specText(angle, lang), specText(lens, lang), specText(depth, lang),
      specText(focus, lang), specText(height, lang), specText(composition, lang),
      lang === 'zh' ? `画幅${state.aspectRatio}` : `${state.aspectRatio} aspect ratio`, specText(view, lang),
      specText(light, lang), specText(temperature, lang)
    ].filter(Boolean).filter((text, index, array) => array.indexOf(text) === index).join(lang === 'zh' ? '，' : ', ');
  }
  const framing = viewId.startsWith('expr_') ? specText(view, lang) : `${specText(range, lang)}${lang === 'zh' ? '' : ' in '}${specText(angle, lang)}`;
  const sentences = [core];
  if (lang === 'zh') {
    sentences.push(sentence(`画面为${framing}，${specText(composition, lang)}，画幅${state.aspectRatio}`, lang));
    sentences.push(sentence(`使用${specText(lens, lang)}，${specText(depth, lang)}，${specText(focus, lang)}，${specText(height, lang)}`, lang));
    sentences.push(sentence(`照明采用${specText(light, lang)}，${specText(temperature, lang)}`, lang));
  } else {
    sentences.push(sentence(`The image is ${articlePhrase(framing)}, with ${specText(composition, lang)} and a ${state.aspectRatio} aspect ratio`, lang));
    sentences.push(sentence(`The image is captured with ${articlePhrase(specText(lens, lang))}, ${specText(depth, lang)}, ${specText(focus, lang)} and ${specText(height, lang)}`, lang));
    sentences.push(sentence(`Lighting uses ${specText(light, lang)}; the color temperature is ${specText(temperature, lang)}`, lang));
  }
  return sentences.filter(Boolean).join(lang === 'zh' ? '' : ' ');
}
function withLanguage(lang, fn) {
  const previous = state.language;
  state.language = lang;
  const result = fn();
  state.language = previous;
  return result;
}
function renderBlocks() {
  $('blocks').innerHTML = '<small>角色核心</small>' + D.blocks.map(block =>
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
    <h3>设定卡形式</h3><div class="values">
      <button data-presentation="underwear" class="${state.presentation === 'underwear' ? 'selected' : ''}">灰色比基尼泳衣</button>
      <button data-presentation="nude" class="${state.presentation === 'nude' ? 'selected' : ''}">裸身体型检查版</button>
    </div>${state.presentation === 'nude' ? '<p class="panel-intro">裸身模式已开启：私处与体毛轴位于「体型」面板最下方。</p>' : ''}`;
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
      <div class="card field"><label>面部形态指数（可选）</label><input id="faceIndex" type="number" min="60" max="120" step="0.1" value="${state.faceIndex}"><small>形态面高 ÷ 颧宽 × 100；仅作为比例约束</small></div>
      ${advanced.map(renderAxis).join('')}</details>`;
}
function renderHair() {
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
      return `<button type="button" class="hair-tag ${active ? 'selected' : ''}" data-hair-tag-group="${group.id}" data-hair-tag="${esc(tag)}" ${count === 0 && !active ? 'disabled' : ''}>${esc(tag)}<small>${count}</small></button>`;
    }).join('');
    return `<details class="hair-filter-group" open><summary>${esc(group.name_zh)}${selectedTags.length ? `（已选 ${selectedTags.length}）` : ''}</summary><div class="hair-tags">${tagButtons}</div></details>`;
  }).join('');
  const genders = [['all', '全部'], ['female', '女'], ['male', '男']].map(([id, label]) => `<button type="button" class="${filters.gender === id ? 'selected' : ''}" data-hair-gender="${id}">${label}</button>`).join('');
  const lengths = ['all', ...(MODERN_HAIR.lengths || [])].map(value => `<button type="button" class="${filters.length === value ? 'selected' : ''}" data-hair-length="${esc(value)}">${value === 'all' ? '全部长度' : esc(value)}</button>`).join('');
  const cards = visible.map(style => `
    <button type="button" class="card hair-card ${String(state.hairStyle) === String(style.id) ? 'selected' : ''}" data-hair-style="${style.id}" title="${esc(style.name_en || style.name_zh)}">
      <img src="../${esc(style.preview)}" alt="${esc(style.name_zh)}三视图预览" loading="lazy">
      <span class="hair-info"><strong>${esc(style.name_zh)}</strong><small>${esc(modernHairCardSummary(style))}</small></span>
    </button>`).join('');
  const currentPrompt = state.language === 'zh' ? selected?.prompt_zh : selected?.prompt_en;
  const detail = selected ? `
    <section class="card hair-detail">
      <div class="hair-detail-head">
        <div>
          <div class="hair-detail-title-row"><h3>${esc(selected.name_zh)}</h3><button type="button" class="hair-detail-cancel" data-hair-style="${selected.id}">取消选择</button></div>
          <small>${esc(selected.name_en || '')}</small>
        </div>
        <div class="hair-detail-meta"><span class="hair-pill">${esc(modernHairGenderLabel(selected.gender))}</span><span class="hair-pill">${esc(selected.length)}</span></div>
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
  $('panel').innerHTML = `<div class="hair-top-row"><h2>发型</h2><p class="hair-intro">同一标签组内多选为“或”，不同标签组之间为“且”。标签数量按当前筛选条件实时统计，灰色标签表示当前条件下无匹配。显示 ${visible.length} / ${styles.length} 款。</p></div>
    <div class="hair-era-tabs"><button type="button" class="${state.hairEra === 'modern' ? 'selected' : ''}" data-hair-era="modern">现代</button><button type="button" disabled title="古代发型下一步实现">古代</button></div>
    <div class="hair-toolbar">
      <input id="hairSearch" type="search" placeholder="搜索发型名、标签或提示词" value="${esc(filters.search || '')}">
      <div class="hair-length-tabs">${lengths}</div>
      <div class="hair-gender-tabs">${genders}</div>
      <button type="button" data-hair-reset>清空筛选</button>
    </div>
    <div class="hair-filters">${filterHtml}</div>
    ${detail}
    <div class="hair-grid">${cards || '<p class="panel-intro">没有符合条件的发型。</p>'}</div>`;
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
    ${state.presentation === 'nude' && nudeAxes.length ? `<h3>私处与体毛（裸身模式）</h3><p class="panel-intro">仅在裸身体型检查版中生效；切换回比基尼泳衣会清空这些选择。</p>${nudeAxes.map(axisCard).join('')}` : ''}`;
}
function renderPanel() {
  if (state.block === 'BASE') renderBase();
  else if (state.block === 'FORM') renderForm();
  else if (state.block === 'FEATURES') renderFeatures();
  else if (state.block === 'HAIR') renderHair();
  else if (state.block === 'SKIN') renderSkin();
  else if (state.block === 'BODY') renderBody();
  else renderSettings();
}
function renderSettings() {
  const groups = [
    ['shot_ranges', '景别', 'shotRange', state.shotRange],
    ['angles', '角度', 'angle', state.angle],
    ['lenses', '镜头', 'lens', state.lens],
    ['depths', '景深', 'depth', state.depth],
    ['focuses', '对焦', 'focus', state.focus],
    ['heights', '机位', 'cameraHeight', state.cameraHeight],
    ['compositions', '构图', 'composition', state.composition],
    ['aspect_ratios', '画幅', 'aspectRatio', state.aspectRatio],
  ];
  $('panel').innerHTML = `<h2>画面设置</h2><p class="panel-intro">拍摄、照明和布局独立配置，角色身份不被修改。界面只预览当前选中的面板。</p>
    <h3>拍摄</h3><div class="grid">${groups.map(([field, label, key, selected]) => `<div class="card field"><label>${label}</label><select id="${key}">${D.presentation_spec[field].map(v => `<option value="${v.id}" ${selected === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>`).join('')}</div>
    <h3>照明</h3><div class="grid">
      <div class="card field"><label>布光</label><select id="lightPattern">${D.presentation_spec.light_patterns.map(v => `<option value="${v.id}" ${state.lightPattern === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
      <div class="card field"><label>色温</label><select id="temperature">${D.presentation_spec.temperatures.map(v => `<option value="${v.id}" ${state.temperature === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
    </div>
    <h3>布局</h3><div class="grid">
      <div class="card field"><label>角色卡布局</label><select id="layout">${D.presentation_spec.layouts.map(v => `<option value="${v.id}" ${state.layout === v.id ? 'selected' : ''}>${v.name_zh}</option>`).join('')}</select></div>
      <div class="card field"><label>当前预览面板</label><select id="selectedPanel">${currentLayout().view_ids.map(id => `<option value="${id}" ${state.selectedPanel === id ? 'selected' : ''}>${viewSpec(id).name_zh}</option>`).join('')}</select></div>
    </div>`;
}
function currentLayout() {
  return D.presentation_spec.layouts.find(v => v.id === state.layout) || D.presentation_spec.layouts[0];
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
  return `${values.slice(0, -1).join('、')}而${values.at(-1)}`;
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
  return D.semantics.value_phrases[spec.axisId]?.[spec.valueId]?.[lang] || (lang === 'zh' ? spec.name_zh : spec.prompt_en);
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
  switch (spec.axisId) {
    case 'face_shape': return spec.prompt_zh || `脸型为${name}`;
    case 'face_ratio': return spec.prompt_zh || `面部${name}`;
    case 'cheekbone_projection': return value;
    case 'cheekbone_width': return `颧骨${name}`;
    case 'jaw_width': return `下颌${name}`;
    case 'jaw_angle_definition': return `下颌线${name}`;
    case 'chin_shape': return `下巴${name.replace('下巴', '')}`;
    case 'buccal_fullness': return `面颊${name}`;
    case 'face_volume': return `面部软组织${name}`;
    case 'nose_dorsum': return spec.prompt_zh || `鼻背${name}`;
    case 'nose_tip_definition': return `鼻尖${name}`;
    case 'lip_shape': return spec.prompt_zh || value;
    case 'lip_projection': return spec.prompt_zh || `唇部${name}`;
    case 'mouth_corners': return spec.prompt_zh || `嘴角${name}`;
    case 'mouth_width': return spec.prompt_zh || `嘴宽${name}`;
    case 'ear_protrusion': return value;
    case 'neck': return spec.prompt_zh || `颈部${name}`;
    case 'body_shape': return spec.prompt_zh || `身形${name}`;
    case 'body_composition': return `体态${name}`;
    case 'frame_size': return `骨架${name.replace('骨架', '')}`;
    default: return spec.prompt_zh || value;
  }
}
function englishNounGroup(specs, lang) {
  const normal = specs.filter(spec => !spec.custom && spec.prompt_en);
  const sentences = [];
  if (normal.length) sentences.push(sentence(`${personSubject(lang)} has ${joinEn(normal.map(spec => articlePhrase(spec.prompt_en)))}`, lang));
  return sentences.concat(customSentences(specs, lang));
}
function renderNose(specs, lang) {
  const normal = specs.filter(spec => !spec.custom);
  if (lang === 'en') {
    const height = normal.find(spec => spec.axisId === 'nose_bridge_height');
    const width = normal.find(spec => spec.axisId === 'nose_bridge_width');
    const items = [];
    if (height || width) {
      const descriptors = [height, width].filter(Boolean).map(spec => spec.prompt_en.replace(/ nose bridge.*$/, '').replace('low gentle', 'low, gentle'));
      items.push(`a ${joinEn(descriptors)} nose bridge`);
    }
    normal.filter(spec => spec !== height && spec !== width).forEach(spec => {
      items.push(articlePhrase(spec.prompt_en));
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
  const style = selectedModernHair();
  if (!style) return [];
  return [sentence(lang === 'zh' ? style.prompt_zh : style.prompt_en, lang)];
}
function renderIntimateSemantic(specs, lang) {
  const normal = specs.filter(spec => !spec.custom);
  const sentences = [];
  if (normal.length) {
    if (lang === 'zh') {
      sentences.push(sentence(`${personPossessive(lang)}的${normal.map(spec => spec.prompt_zh || spec.name_zh).join('，')}`, lang));
    } else {
      sentences.push(sentence(`${personSubject(lang)} has ${joinEn(normal.map(spec => spec.prompt_en))}`, lang));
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
      sentences.push(sentence(`${personSubject(lang)} has ${joinEn(others.map(spec => articlePhrase(spec.prompt_en)))}`, lang));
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
    return (zh || en) ? {...spec, prompt_zh: zh || spec.prompt_zh, prompt_en: en || spec.prompt_en} : spec;
  });
  const normal = basic.filter(spec => !spec.custom);
  const sentences = [];
  const standard = effectiveProportionMode() === 'standard';
  if (normal.length) {
    if (lang === 'zh') {
      const clauses = normal.map(spec => spec.summary_zh || spec.prompt_zh);
      if (showProportions && standard) clauses.push(bodyProportionClause(lang));
      sentences.push(sentence(`${personSubject(lang)}整体为${clauses.join('，')}`, lang));
    } else {
      const items = normal.map(spec => spec.summary_en || spec.prompt_en);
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
        ? `${personPossessive(lang)}的${normal.map(spec => spec.prompt_zh).join('，')}`
        : `${personSubject(lang)} has ${joinEn(normal.map(spec => articlePhrase(spec.prompt_en)))}`, lang));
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
        : `${personSubject(lang)} has ${joinEn(normal.map(spec => articlePhrase(spec.prompt_en)))}`, lang));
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
    const merged = `${size.prompt_en.replace(/ eyes$/, '')} ${shape.prompt_en}`;
    const rest = normal.filter(spec => spec !== shape && spec !== size);
    const items = [merged, ...rest.map(spec => articlePhrase(spec.prompt_en))];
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
  if (preset) sentences.push(sentence(lang === 'zh' ? `${personPossessive(lang)}的${preset.prompt_zh}` : preset.prompt_en, lang));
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
  const appearances = mode === 'back' ? [] : selectedAppearanceGoals().map(goal => D.semantics.appearance[goal.id]).filter(Boolean);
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
    if (descriptors.length) sentences.push(sentence(`${personSubject(lang)} has ${facePhrase}, and ${personPossessive(lang).toLowerCase()} overall presence is ${joinEn(descriptors.map(item => item.en))}`, lang));
    else sentences.push(sentence(`${personSubject(lang)} has ${facePhrase}`, lang));
  } else if (descriptors.length) sentences.push(sentence(`${personPossessive(lang)} overall presence is ${joinEn(descriptors.map(item => item.en))}`, lang));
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
function presentationText(lang) {
  const value = state.presentation === 'nude' ? 'nude' : 'underwear';
  return lang === 'zh' ? D.presentation[value + '_zh'] : D.presentation[value];
}
function compileNatural(mode, lang) {
  const sentences = compileNaturalLead(mode, lang);
  sentences.push(...compileAlignments(mode, lang));
  const groups = Object.entries(D.semantics.groups).sort((a, b) => a[1].order - b[1].order);
  groups.forEach(([groupId]) => {
    if (groupId === 'skin') sentences.push(sentence(presentationText(lang), lang));
    sentences.push(...renderSemanticGroup(groupId, groupSpecs(groupId, mode, lang), lang, mode));
  });
  if (['full', 'head', 'quarter', 'quarter_head'].includes(mode) && state.faceIndex !== '' && state.faceIndex != null) {
    sentences.push(sentence(lang === 'zh' ? `面部形态指数约为${state.faceIndex}` : `a morphological facial index of approximately ${state.faceIndex}`, lang));
  }
  D.axes.filter(axis => !D.semantics.axis_map[axis.id] && axisAllowed(axis, mode)).forEach(axis => {
    const text = selectedText(axis.id, lang);
    if (text) sentences.push(sentence(text, lang));
  });
  return [...new Set(sentences.filter(Boolean))].join(lang === 'zh' ? '' : ' ');
}
function compileTags(mode, lang) {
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
    if (!presentationAdded && axis.block === 'SKIN') {
      parts.push(stripSentence(presentationText(lang)));
      presentationAdded = true;
    }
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
  if (['full', 'head', 'quarter', 'quarter_head'].includes(mode) && state.faceIndex !== '' && state.faceIndex != null) {
    parts.push(lang === 'zh' ? `面部形态指数约${state.faceIndex}` : `morphological facial index approximately ${state.faceIndex}`);
  }
  const modernHair = selectedModernHair();
  if (modernHair) parts.push(stripSentence(lang === 'zh' ? modernHair.prompt_zh : modernHair.prompt_en));
  if (!['head', 'quarter_head', 'profile_head'].includes(mode)) {
    parts.push(...bodyProportionParts(lang));
  }
  if (!presentationAdded) parts.push(stripSentence(presentationText(lang)));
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
  if (state.hairStyle && !selectedModernHair()) warnings.push(`未知发型：${state.hairStyle}`);
  return [...new Set(warnings)];
}
function compileGlobal(mode = 'full', lang = state.language, outputMode = state.outputMode) {
  return outputMode === 'tags' ? compileTags(mode, lang) : compileNatural(mode, lang);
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
  if (!currentLayout().view_ids.includes(state.selectedPanel)) state.selectedPanel = currentLayout().view_ids[0];
  $('viewPrompts').innerHTML = `<section class="view-card"><label for="view-${state.selectedPanel}">${viewSpec(state.selectedPanel).name_zh}</label><textarea id="view-${state.selectedPanel}" data-view-prompt="${state.selectedPanel}" rows="7" spellcheck="false"></textarea></section>`;
  $(`view-${state.selectedPanel}`).value = renderViewPrompt(state.selectedPanel);
  save();
}
function render() {
  $('language').value = state.language;
  $('outputMode').value = state.outputMode;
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
    project: 'HumanIDAtlas', schema_version: 1,
    age: state.age, gender: state.gender, ethnicity: state.ethnicity,
    appearance: state.appearance, alignments: state.alignments,
    selected: state.selected, custom: state.custom, eyePreset: state.eyePreset, eye_preset_status: state.eyePreset ? featurePresetStatus(D.eye_presets.find(p => p.id === state.eyePreset) || {id: '', bindings: {}, identity_bindings: {}}) : 'off', hairStyle: state.hairStyle,
    lip_impression: lipImpressionInfo(),
    headRatio: state.headRatio, legProportion: state.legProportion, proportionMode: state.proportionMode,
    shortStature: state.shortStature, faceIndex: state.faceIndex, presentation: state.presentation,
    output_mode: state.outputMode, warnings: semanticWarnings(),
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

function openHairImageModal() {
  const style = selectedModernHair();
  const modal = $('hairImageModal');
  const img = $('hairImageModalImg');
  const title = $('hairImageModalTitle');
  const download = $('hairImageDownload');
  if (!style || !modal || !img) return;
  img.src = `../${style.original}`;
  img.alt = `${style.name_zh}原始三视图`;
  if (title) title.textContent = style.name_zh;
  if (download) {
    download.href = `../${style.original}`;
    download.download = style.original.split('/').pop();
  }
  modal.hidden = false;
}
function closeHairImageModal() {
  const modal = $('hairImageModal');
  if (modal) modal.hidden = true;
}
async function copyHairOriginalImage() {
  const style = selectedModernHair();
  if (!style) return;
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard || !navigator.clipboard.write) {
    toast('当前浏览器不支持复制图片');
    return;
  }
  try {
    const response = await fetch(`../${style.original}`);
    const blob = await response.blob();
    await navigator.clipboard.write([new ClipboardItem({[blob.type || 'image/png']: blob})]);
    toast('原图已复制');
  } catch (_) {
    toast('复制图片失败');
  }
}
$('blocks').addEventListener('click', event => {
  const button = event.target.closest('[data-block]');
  if (button) { state.block = button.dataset.block; render(); }
});
$('panel').addEventListener('click', event => {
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
  const hairGender = event.target.closest('[data-hair-gender]');
  if (hairGender) { state.hairFilters.gender = hairGender.dataset.hairGender; render(); return; }
  const hairTag = event.target.closest('[data-hair-tag]');
  if (hairTag) { toggleHairFilterTag(hairTag.dataset.hairTagGroup, hairTag.dataset.hairTag); return; }
  const hairReset = event.target.closest('[data-hair-reset]');
  if (hairReset) { resetHairFilters(); return; }
  const hairPreview = event.target.closest('[data-hair-preview-open]');
  if (hairPreview) { openHairImageModal(); return; }
  const hairLength = event.target.closest('[data-hair-length]');
  if (hairLength) { state.hairFilters.length = hairLength.dataset.hairLength; render(); return; }
  const copyHair = event.target.closest('[data-copy-hair]');
  if (copyHair) {
    const modernHair = selectedModernHair();
    if (modernHair) {
      const text = state.language === 'zh' ? modernHair.prompt_zh : modernHair.prompt_en;
      copyText(text, state.language === 'zh' ? '提示词已复制' : 'Prompt copied');
    }
    return;
  }
  const style = event.target.closest('[data-hair-style]');
  if (style) { selectHairStyle(style.dataset.hairStyle); return; }
  const presentation = event.target.closest('[data-presentation]');
  if (presentation) { setPresentation(presentation.dataset.presentation); }
});
$('panel').addEventListener('input', event => {
  if (event.target.id === 'hairSearch') {
    state.hairFilters.search = event.target.value;
    render();
    const input = document.getElementById('hairSearch');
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
    lens: 'lens', depth: 'depth', focus: 'focus', cameraHeight: 'cameraHeight',
    composition: 'composition', aspectRatio: 'aspectRatio', lightPattern: 'lightPattern',
    temperature: 'temperature', layout: 'layout', selectedPanel: 'selectedPanel'};
  const id = event.target.id;
  if (id === 'hairSearch') { state.hairFilters.search = event.target.value; render(); return; }
  if (map[id]) {
    state[id] = ['age', 'headRatio', 'faceIndex'].includes(id) ? Number(event.target.value) : event.target.value;
    if (id === 'headRatio' && state.headRatio === 2) state.proportionMode = 'chibi';
    if (id === 'faceIndex' && event.target.value === '') state[id] = '';
    if (id === 'ethnicity') {
      applyEthnicityIris();
      render();
      return;
    }
    if (['layout', 'proportionMode'].includes(id)) render(); else renderOutput();
  }
});
$('copyGlobal').onclick = () => copyText($('globalPrompt').value, '锁定段已复制');
if ($('hairImageClose')) $('hairImageClose').onclick = closeHairImageModal;
if ($('hairImageCopy')) $('hairImageCopy').onclick = copyHairOriginalImage;
if ($('hairImageModal')) $('hairImageModal').onclick = event => { if (event.target && event.target.id === 'hairImageModal') closeHairImageModal(); };
if (document.addEventListener) document.addEventListener('keydown', event => { if (event.key === 'Escape') closeHairImageModal(); });
$('copyAll').onclick = () => copyText($(`view-${state.selectedPanel}`).value, '当前面板指令已复制');
$('download').onclick = () => {
  const blob = new Blob([JSON.stringify(configJSON(), null, 2)], {type: 'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = 'human-id-atlas-character.json'; link.click();
  URL.revokeObjectURL(link.href);
};
$('clear').onclick = () => {
  if (!confirm('清空全部角色选择？')) return;
  state = freshState(); render();
};
$('outputMode').value = state.outputMode;
$('outputMode').addEventListener('change', event => {
  state.outputMode = event.target.value;
  renderOutput();
});
$('language').value = state.language;
$('language').addEventListener('change', event => {
  state.language = event.target.value;
  render();
});

render();
