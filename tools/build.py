# -*- coding: utf-8 -*-
"""校验并生成 HumanIDAtlas 网页数据。"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "core.json"
OUT = ROOT / "web" / "data" / "core.js"
REPORT = ROOT / "build" / "core-validation.json"


def main():
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    aesthetics_path = ROOT / "data" / "aesthetics.json"
    if aesthetics_path.exists():
        payload.update(json.loads(aesthetics_path.read_text(encoding="utf-8")))
    hair_modern_path = ROOT / "data" / "hair_modern.json"
    if hair_modern_path.exists():
        payload["hair_modern"] = json.loads(hair_modern_path.read_text(encoding="utf-8"))
    presentation_path = ROOT / "data" / "presentation.json"
    if presentation_path.exists():
        payload["presentation_spec"] = json.loads(presentation_path.read_text(encoding="utf-8"))
    face_path = ROOT / "data" / "face.json"
    if face_path.exists():
        face = json.loads(face_path.read_text(encoding="utf-8"))
        payload["axes"] = [face["face_shape_axis"] if axis["id"] == "face_shape" else axis for axis in payload["axes"]]
        payload["axes"].extend(face["new_axes"])
        for axis in payload["axes"]:
            if axis["id"] == "face_ratio":
                axis["name_zh"] = "三庭分布"
                axis["section"] = "frontal"
        payload["face_references"] = face["references"]
        for proto in payload["prototypes"]:
            update = face["prototype_face_shapes"].get(proto["id"])
            if not update:
                continue
            proto["shared"] = [[axis_id, update["shape"] if axis_id == "face_shape" else value_id]
                               for axis_id, value_id in proto["shared"] if axis_id != "face_length_width"]
            proto["shared"].append(["face_length_width", update["proportion"]])
    semantics_path = ROOT / "data" / "semantics.json"
    if semantics_path.exists():
        payload["semantics"] = json.loads(semantics_path.read_text(encoding="utf-8"))
    brow_eye_path = ROOT / "data" / "brow_eye.json"
    if brow_eye_path.exists():
        brow_eye = json.loads(brow_eye_path.read_text(encoding="utf-8"))
        feature_ids = set(brow_eye["feature_axis_ids"])
        for axis in payload["axes"]:
            if axis["id"] == "neck":
                axis["block"] = "BODY"
            elif axis["id"] in feature_ids:
                axis["block"] = "FEATURES"
            elif axis["block"] == "FACE":
                axis["block"] = "FORM"
        payload["axes"] = [brow_eye["eye_lid_axis"] if axis["id"] == "eye_lid_coverage" else axis for axis in payload["axes"]]
        payload["axes"].extend(brow_eye["new_axes"])
        payload["face_references"].update(brow_eye["references"])
        payload["brow_presets"] = brow_eye["brow_presets"]
        payload["eye_presets"] = brow_eye["eye_presets"]
        face_index = next(i for i, block in enumerate(payload["blocks"]) if block["id"] == "FACE")
        payload["blocks"][face_index:face_index + 1] = [{"id": "FORM", "name_zh": "面型"}, {"id": "FEATURES", "name_zh": "五官"}]
    eye_path = ROOT / "data" / "eye.json"
    if eye_path.exists():
        eye = json.loads(eye_path.read_text(encoding="utf-8"))
        eye_axis_ids = {axis["id"] for axis in eye["axes"]}
        removed_eye_ids = set(eye.get("removed_axis_ids", []))
        payload["axes"] = [axis for axis in payload["axes"] if axis["id"] not in eye_axis_ids and axis["id"] not in removed_eye_ids]
        payload["axes"].extend(eye["axes"])
        payload["eye_axis_ids"] = sorted(eye_axis_ids)
        payload["eye_presets"] = eye["eye_presets"]
        payload["face_references"].update(eye["references"])
        payload["iris_ethnicity"] = eye.get("iris_ethnicity", {})
    intimate_path = ROOT / "data" / "intimate.json"
    if intimate_path.exists():
        payload["axes"].extend(json.loads(intimate_path.read_text(encoding="utf-8"))["axes"])
    alignment_path = ROOT / "data" / "alignment.json"
    if alignment_path.exists():
        payload["alignment_goals"] = json.loads(alignment_path.read_text(encoding="utf-8"))["alignment_goals"]
    expansion_path = ROOT / "data" / "expansion.json"
    if expansion_path.exists():
        expansion = json.loads(expansion_path.read_text(encoding="utf-8"))
        payload["face_references"].update(expansion["references"])
        for proto in payload["prototypes"]:
            if proto["id"] in expansion["prototype_i18n"]:
                proto.update(expansion["prototype_i18n"][proto["id"]])
        payload["prototypes"].extend(expansion["extra_prototypes"])
        payload["prototype_modifiers_zh"].update(expansion["extra_modifiers_zh"])
        payload["appearance_goals"].extend(expansion["extra_appearance_goals"])
        payload["axes"] = [expansion["face_ratio_axis"] if axis["id"] == "face_ratio" else expansion["body_shape_axis"] if axis["id"] == "body_shape" else axis for axis in payload["axes"]]
        payload["axes"].extend(expansion["third_axes"])
        payload["axes"].extend(expansion["body_axes"])
        payload["leg_proportions"] = expansion["leg_proportions"]
        for axis in payload["axes"]:
            if axis["id"] == "body_composition" and not any(v["id"] == "lean" for v in axis["options"]):
                axis["options"].append({"id": "lean", "name_zh": "修长", "prompt_en": "lean elongated build"})
    refinement_path = ROOT / "data" / "refinement.json"
    if refinement_path.exists():
        refinement = json.loads(refinement_path.read_text(encoding="utf-8"))
        payload["face_references"].update(refinement["references"])
        removed = set(refinement["removed_axis_ids"])
        payload["axes"] = [axis for axis in payload["axes"] if axis["id"] not in removed]
        replacements = {
            "neck": refinement["neck_axis"],
            "body_composition": refinement["body_composition_axis"],
            "hip_volume": refinement["hip_volume_axis"],
            "abdomen_projection": refinement["abdomen_axis"],
        }
        payload["axes"] = [replacements.get(axis["id"], axis) for axis in payload["axes"]]
        payload["axes"].extend(refinement["neck_axes"])
        payload["axes"].extend(refinement["new_body_axes"])
        payload["body_type_bindings"] = refinement["body_type_bindings"]
        for axis in payload["axes"]:
            if axis["id"] == "body_shape":
                axis["name_zh"] = "身材类型"
                axis["section"] = "basic"
                for value in axis["options"]:
                    value.update(refinement["body_shape_summaries"][value["id"]])
            elif axis["id"] in {"waist_definition", "bust_projection", "hip_projection"}:
                axis["section"] = "advanced"
        for proto in payload["prototypes"]:
            proto["shared"] = [[axis_id, value_id] for axis_id, value_id in proto["shared"] if axis_id != "neck"]
            proto["shared"].append(["neck", refinement["animal_neck"][proto["id"]]])
            for variant in ("female_overrides", "male_overrides"):
                for binding in proto.get(variant, []):
                    if binding[0] == "neck":
                        binding[1] = {"average": "medium_balanced", "strong": "medium_thick", "slender": "long_slender"}.get(binding[1], binding[1])
    payload["blocks"].append({"id": "PRESENTATION", "name_zh": "画面设置"})
    errors = []
    axes = {a["id"]: a for a in payload["axes"]}
    values = {(a["id"], v["id"]) for a in payload["axes"] for v in a["options"]}
    face_references = payload.get("face_references", {})
    for axis in payload["axes"]:
        for value in axis["options"]:
            for reference in value.get("source", []):
                if reference not in face_references:
                    errors.append(f"{axis['id']}.{value['id']}: unknown source {reference}")
    prototype_ids = set()
    for proto in payload["prototypes"]:
        if proto["id"] in prototype_ids:
            errors.append(f"duplicate prototype: {proto['id']}")
        prototype_ids.add(proto["id"])
        for axis_id, value_id in proto["shared"]:
            if axis_id not in axes:
                errors.append(f"{proto['id']}: unknown axis {axis_id}")
            elif (axis_id, value_id) not in values:
                errors.append(f"{proto['id']}: unknown value {axis_id}.{value_id}")
        for variant in ("female_overrides", "male_overrides"):
            for axis_id, value_id in proto.get(variant, []):
                if (axis_id, value_id) not in values:
                    errors.append(f"{proto['id']}: unknown variant value {axis_id}.{value_id}")
    modern = payload.get("hair_modern", {})
    modern_groups = modern.get("groups", [])
    modern_lengths = modern.get("lengths", [])
    modern_styles = modern.get("styles", [])
    modern_group_ids = set()
    modern_tag_group = {}
    for group in modern_groups:
        gid = group.get("id")
        if not gid or gid in modern_group_ids:
            errors.append(f"hair_modern: duplicate or missing group id {gid}")
            continue
        modern_group_ids.add(gid)
        for tag in group.get("tags", []):
            if tag in modern_tag_group:
                errors.append(f"hair_modern: duplicate tag {tag}")
            modern_tag_group[tag] = gid
    modern_length_set = set(modern_lengths)
    if modern_length_set & set(modern_tag_group):
        errors.append("hair_modern: length tag overlaps filter groups")
    modern_unfiltered = set(modern.get("unfiltered_tags", []))
    if modern_unfiltered & (set(modern_tag_group) | modern_length_set):
        errors.append("hair_modern: unfiltered tag overlaps filter groups")
    modern_ids = set()
    for style in modern_styles:
        sid = style.get("id")
        if sid is None or sid in modern_ids:
            errors.append(f"hair_modern: duplicate or missing id {sid}")
            continue
        modern_ids.add(sid)
        for field in ("name_zh", "name_en", "gender", "length", "prompt_zh", "prompt_en", "preview", "original"):
            if not style.get(field):
                errors.append(f"hair_modern.{sid}: missing {field}")
        if style.get("gender") not in {"female", "male", "any"}:
            errors.append(f"hair_modern.{sid}: invalid gender {style.get('gender')}")
        if style.get("length") not in modern_length_set:
            errors.append(f"hair_modern.{sid}: invalid length {style.get('length')}")
        tags = style.get("tags", [])
        if not isinstance(tags, list) or not tags:
            errors.append(f"hair_modern.{sid}: missing tags")
        for tag in tags:
            if tag not in modern_tag_group and tag not in modern_length_set and tag not in modern_unfiltered:
                errors.append(f"hair_modern.{sid}: unknown tag {tag}")
        for gid, group_tags in style.get("tag_groups", {}).items():
            if gid not in modern_group_ids:
                errors.append(f"hair_modern.{sid}: unknown tag group {gid}")
                continue
            for tag in group_tags:
                if modern_tag_group.get(tag) != gid:
                    errors.append(f"hair_modern.{sid}: tag {tag} not in group {gid}")
        for field, directory in (("preview", "thumb"), ("original", "original")):
            path = style.get(field)
            if path and not (ROOT / path).exists():
                errors.append(f"hair_modern.{sid}: missing {directory} image {path}")
    for preset_kind in ("brow_presets", "eye_presets"):
        preset_ids = set()
        for preset in payload.get(preset_kind, []):
            if preset["id"] in preset_ids:
                errors.append(f"duplicate {preset_kind}: {preset['id']}")
            preset_ids.add(preset["id"])
            for axis_id, value_id in preset["bindings"].items():
                if (axis_id, value_id) not in values:
                    errors.append(f"{preset['id']}: unknown binding {axis_id}.{value_id}")
            if preset_kind == "eye_presets":
                for field in ("prompt_zh", "prompt_en", "tag_zh", "tag_en"):
                    if not preset.get(field):
                        errors.append(f"{preset['id']}: missing {field}")
                identity = preset.get("identity_bindings", {})
                compiled = preset.get("compiled_axes", [])
                if not identity or not compiled:
                    errors.append(f"{preset['id']}: missing identity bindings or compiled axes")
                if "eye_size" in preset["bindings"] or "eye_size" in identity:
                    errors.append(f"{preset['id']}: eye shape must not bind eye_size")
                for binding in (preset["bindings"], identity):
                    for axis_id, value_id in binding.items():
                        if (axis_id, value_id) not in values:
                            errors.append(f"{preset['id']}: unknown eye binding {axis_id}.{value_id}")
                        if axis_id not in compiled:
                            errors.append(f"{preset['id']}: binding {axis_id} missing from compiled_axes")
                for axis_id in compiled:
                    if axis_id not in axes:
                        errors.append(f"{preset['id']}: unknown compiled axis {axis_id}")
    eye_axis_ids = set(payload.get("eye_axis_ids", []))
    banned_eye_zh = (r"一双", r"两只", r"双眼(?!皮)", r"双目")
    banned_eye_en = (r"\ba pair of eyes\b", r"\btwo eyes\b", r"\bpalpebral\b", r"\binfold\b",
                     r"\bon-fold\b", r"\boutfold\b", r"\bcanthal tilt\b", r"\bscleral show\b",
                     r"\bepicanthal\b")
    for axis in payload["axes"]:
        if axis["id"] not in eye_axis_ids:
            continue
        for value in axis["options"]:
            label = f"{axis['id']}.{value['id']}"
            if not value.get("prompt_zh") or not value.get("prompt_en"):
                errors.append(f"{label}: missing visual bilingual prompt")
                continue
            if any(re.search(pattern, value["prompt_zh"]) for pattern in banned_eye_zh):
                errors.append(f"{label}: eye count phrase in zh prompt")
            for pattern in banned_eye_en:
                if re.search(pattern, value["prompt_en"], re.IGNORECASE):
                    errors.append(f"{label}: non-visual or count phrase {pattern} in en prompt")
    for preset in payload.get("eye_presets", []):
        for field in ("prompt_zh", "prompt_en", "tag_zh", "tag_en"):
            text = preset.get(field, "")
            if any(re.search(pattern, text) for pattern in banned_eye_zh):
                errors.append(f"{preset['id']}: eye count phrase in {field}")
            for pattern in banned_eye_en:
                if re.search(pattern, text, re.IGNORECASE):
                    errors.append(f"{preset['id']}: non-visual or count phrase {pattern} in {field}")
    for axis in payload["axes"]:
        if axis.get("block") != "BODY":
            continue
        for value in axis["options"]:
            for field in ("name_zh", "prompt_zh", "summary_zh"):
                if "明显" in value.get(field, ""):
                    errors.append(f"{axis['id']}.{value['id']}: wording '明显' in {field}")
            for field in ("name_zh", "prompt_zh", "prompt_en", "summary_zh", "summary_en"):
                text = value.get(field, "")
                if "侧面" in text or re.search(r"\bprofile\b", text, re.IGNORECASE):
                    errors.append(f"{axis['id']}.{value['id']}: angle-dependent wording in {field}")
    for axis in payload["axes"]:
        if not axis.get("nude_only"):
            continue
        if axis.get("block") != "BODY":
            errors.append(f"{axis['id']}: nude_only axis must be in BODY block")
        if axis.get("gender") not in (None, "female", "male"):
            errors.append(f"{axis['id']}: invalid nude_only gender")
        for value in axis["options"]:
            if not value.get("prompt_zh") or not value.get("prompt_en"):
                errors.append(f"{axis['id']}.{value['id']}: missing bilingual prompt")
            male = value.get("male")
            if male is not None:
                for field in ("name_zh", "prompt_zh", "prompt_en"):
                    if not male.get(field):
                        errors.append(f"{axis['id']}.{value['id']}.male: missing {field}")
    for axis in payload["axes"]:
        if axis.get("block") != "SKIN":
            continue
        for value in axis["options"]:
            text = " ".join(str(value.get(field, "")) for field in ("name_zh", "prompt_zh", "prompt_en", "summary_zh", "summary_en"))
            if re.search(r"鼻|面颊|脸颊|额头|下颌|耳部|耳朵", text):
                errors.append(f"{axis['id']}.{value['id']}: facial or body-part wording in SKIN axis")
    for value in axes.get("skin_complexion", {}).get("options", []):
        for field in ("overlay_zh", "overlay_en"):
            if not value.get(field):
                errors.append(f"skin_complexion.{value['id']}: missing {field}")
    for axis_id in ("breast_shape", "breast_firmness"):
        if axis_id in axes and axes[axis_id].get("gender") != "female":
            errors.append(f"{axis_id}: must be female-only")
        for value in axes.get(axis_id, {}).get("options", []):
            if not value.get("prompt_zh") or not value.get("prompt_en"):
                errors.append(f"{axis_id}.{value['id']}: missing bilingual prompt")
    if "bust_volume" in axes and axes["bust_volume"].get("gender"):
        errors.append("bust_volume: must be shared across genders")
    for value in axes.get("bust_volume", {}).get("options", []):
        female_text = " ".join(value.get(f, "") for f in ("name_zh", "prompt_zh", "prompt_en"))
        if re.search(r"宽厚|胸廓|胸肌|pectoral", female_text, re.IGNORECASE):
            errors.append(f"bust_volume.{value['id']}: unwanted female wording")
        if not value.get("prompt_zh") or not value.get("prompt_en"):
            errors.append(f"bust_volume.{value['id']}: missing bilingual prompt")
        male = value.get("male")
        if not isinstance(male, dict):
            errors.append(f"bust_volume.{value['id']}: missing male variant")
            continue
        for field in ("name_zh", "prompt_zh", "prompt_en"):
            if not male.get(field):
                errors.append(f"bust_volume.{value['id']}.male: missing {field}")
        male_text = " ".join(male.get(f, "") for f in ("name_zh", "prompt_zh", "prompt_en"))
        if re.search(r"乳房|breast", male_text, re.IGNORECASE):
            errors.append(f"bust_volume.{value['id']}.male: breast wording in male variant")
    for axis_id, pattern in (("waist_volume", r"宽厚|围度"), ("waist_definition", r"内收程度")):
        axis = axes.get(axis_id)
        if not axis:
            continue
        texts = [axis.get("name_zh", "")] + [o.get(f, "") for o in axis.get("options", []) for f in ("name_zh", "prompt_zh", "prompt_en")]
        if re.search(pattern, " ".join(texts)):
            errors.append(f"{axis_id}: unwanted wording matching {pattern}")
    for item in payload.get("leg_proportions", []):
        for field in ("name_zh", "prompt_zh"):
            text = item.get(field, "")
            if "明显" in text or "裆线" in text or "视觉占比" in text:
                errors.append(f"leg_proportions.{item['id']}: awkward wording in {field}")
    if "iris_color" in axes and "iris_color_alt" in axes:
        if [o["id"] for o in axes["iris_color"]["options"]] != [o["id"] for o in axes["iris_color_alt"]["options"]]:
            errors.append("iris_color_alt: options must mirror iris_color")
        for axis_id in ("iris_color", "iris_color_alt"):
            for value in axes[axis_id]["options"]:
                if not value.get("color_en"):
                    errors.append(f"{axis_id}.{value['id']}: missing color_en")
        for value in axes.get("iris_depth", {}).get("options", []):
            if not value.get("prefix_zh") or not value.get("prefix_en"):
                errors.append(f"iris_depth.{value['id']}: missing prefix")
    iris_ethnicity = payload.get("iris_ethnicity", {})
    ethnicity_ids = {item["id"] for item in payload.get("ethnicities", [])}
    for ethnicity_id, config in iris_ethnicity.items():
        if ethnicity_id not in ethnicity_ids:
            errors.append(f"iris_ethnicity: unknown ethnicity {ethnicity_id}")
        default = config.get("default")
        if default is not None:
            if (not isinstance(default, list) or len(default) != 2
                    or ("iris_color", default[0]) not in values
                    or ("iris_depth", default[1]) not in values):
                errors.append(f"iris_ethnicity.{ethnicity_id}: invalid default")
            elif default[0] not in config.get("recommended", []):
                errors.append(f"iris_ethnicity.{ethnicity_id}: default color not recommended")
        for color_id in config.get("recommended", []):
            if ("iris_color", color_id) not in values:
                errors.append(f"iris_ethnicity.{ethnicity_id}: unknown recommended color {color_id}")
    for type_id, bindings in payload.get("body_type_bindings", {}).items():
        for axis_id, value_id in bindings.items():
            if (axis_id, value_id) not in values:
                errors.append(f"{type_id}: unknown body binding {axis_id}.{value_id}")
    base_goal_ids = set(payload.get("base_goal_ids", []))
    goal_ids = set()
    for goal in payload.get("appearance_goals", []):
        if goal["id"] in goal_ids:
            errors.append(f"duplicate appearance goal: {goal['id']}")
        goal_ids.add(goal["id"])
        goal["role"] = "base" if goal["id"] in base_goal_ids else "style"
        if not goal.get("prompt_zh") or not goal.get("prompt_en"):
            errors.append(f"{goal['id']}: missing bilingual appearance prompt")
        if not goal.get("group_zh") or not goal.get("family"):
            errors.append(f"{goal['id']}: missing appearance group or family")
        for axis_id, value_id in goal.get("overrides", []):
            if (axis_id, value_id) not in values:
                errors.append(f"{goal['id']}: unknown override {axis_id}.{value_id}")
    alignment_ids = set()
    for goal in payload.get("alignment_goals", []):
        if goal["id"] in alignment_ids:
            errors.append(f"duplicate alignment goal: {goal['id']}")
        alignment_ids.add(goal["id"])
        if not goal.get("prompt_zh") or not goal.get("prompt_en") or not goal.get("name_en"):
            errors.append(f"{goal['id']}: missing bilingual alignment prompt")
        if not goal.get("group_zh") or goal.get("polarity") not in {"good", "neutral", "evil", "dark"}:
            errors.append(f"{goal['id']}: invalid alignment group or polarity")
    lip_shape_axis = axes.get("lip_shape")
    if lip_shape_axis:
        for value in lip_shape_axis["options"]:
            for field in ("prompt_zh", "prompt_en", "impression_zh", "impression_en",
                          "female_impression_zh", "female_impression_en",
                          "male_impression_zh", "male_impression_en"):
                if not value.get(field):
                    errors.append(f"lip_shape.{value['id']}: missing {field}")
            for field in ("summary_zh", "prompt_zh", "prompt_en", "impression_zh", "impression_en",
                          "female_impression_zh", "female_impression_en",
                          "male_impression_zh", "male_impression_en"):
                if re.search(r"嘴角|mouth corners?", value.get(field, ""), re.IGNORECASE):
                    errors.append(f"lip_shape.{value['id']}: mouth corner wording in {field}")
    semantics = payload.get("semantics", {})
    semantic_groups = semantics.get("groups", {})
    axis_map = semantics.get("axis_map", {})
    for axis_id in axes:
        mapping = axis_map.get(axis_id)
        if not mapping:
            errors.append(f"semantics: unmapped axis {axis_id}")
        elif mapping.get("group") not in semantic_groups:
            errors.append(f"semantics: unknown group for {axis_id}")
        if mapping and (not mapping.get("slot") or not isinstance(mapping.get("order"), int)):
            errors.append(f"semantics: incomplete mapping {axis_id}")
    for axis_id in axis_map:
        if axis_id not in axes:
            errors.append(f"semantics: unknown axis {axis_id}")
    for goal in payload.get("appearance_goals", []):
        natural = semantics.get("appearance", {}).get(goal["id"])
        if not natural:
            errors.append(f"semantics: missing appearance {goal['id']}")
        elif not natural.get("descriptors") and not (natural.get("statement_zh") and natural.get("statement_en")):
            errors.append(f"semantics: incomplete appearance {goal['id']}")
        for descriptor in natural.get("descriptors", []) if natural else []:
            if not descriptor.get("concept") or not descriptor.get("zh") or not descriptor.get("en"):
                errors.append(f"semantics: incomplete descriptor {goal['id']}")
    for proto in payload["prototypes"]:
        if not semantics.get("prototype_aura", {}).get(proto["id"]):
            errors.append(f"semantics: missing prototype aura {proto['id']}")
    for axis_id, phrase_values in semantics.get("value_phrases", {}).items():
        if axis_id not in axes:
            errors.append(f"semantics: unknown phrase axis {axis_id}")
        for value_id in phrase_values:
            if (axis_id, value_id) not in values:
                errors.append(f"semantics: unknown phrase value {axis_id}.{value_id}")
    spec = payload.get("presentation_spec", {})
    for field in ["shot_ranges", "angles", "lenses", "depths", "focuses", "heights", "compositions", "light_patterns", "temperatures"]:
        for item in spec.get(field, []):
            if not item.get("prompt_zh") or not item.get("prompt_en"):
                errors.append(f"{field}:{item.get('id')}: missing bilingual prompt")
    view_map = {v["id"]: v for v in spec.get("views", [])}
    for layout in spec.get("layouts", []):
        for view_id in layout["view_ids"]:
            if view_id not in view_map:
                errors.append(f"{layout['id']}: unknown view {view_id}")
    report = {
        "errors": errors,
        "counts": {
            "blocks": len(payload["blocks"]),
            "prototypes": len(payload["prototypes"]),
            "axes": len(payload["axes"]),
            "values": len(values),
            "hair_modern": len(modern_styles),
            "views": len(payload["presentation"]["views"]),
            "appearance_goals": len(payload.get("appearance_goals", [])),
            "alignment_goals": len(payload.get("alignment_goals", [])),
            "layouts": len(payload.get("presentation_spec", {}).get("layouts", [])),
            "semantic_groups": len(semantic_groups),
            "mapped_axes": len(axis_map),
            "brow_presets": len(payload.get("brow_presets", [])),
            "eye_presets": len(payload.get("eye_presets", [])),
            "eye_axes": len(payload.get("eye_axis_ids", [])),
        },
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("window.HUMAN_ID_ATLAS = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False))
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
