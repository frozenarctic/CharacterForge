#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 CharacterDesign 姿势库导入 CharacterForge。

源目录默认 D:\ComfyUI_windows_portable\ComfyUI\models\CharacterDesign
（WSL: /mnt/d/ComfyUI_windows_portable/ComfyUI/models/CharacterDesign）。
只复制转换后的线稿、深度图和缩略图到项目 images/pose/，生成 data/pose.json。
"""
import json
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = Path('/mnt/d/ComfyUI_windows_portable/ComfyUI/models/CharacterDesign')
OUT = ROOT / 'images' / 'pose'
DATA = ROOT / 'data' / 'pose.json'

GROUPS = [
    {'id': 'full_standard', 'name_zh': '全身单人·标准系', 'name_en': 'Full body · Standard'},
    {'id': 'full_sexy', 'name_zh': '全身单人·性感系', 'name_en': 'Full body · Sexy'},
    {'id': 'upper', 'name_zh': '上半身单人', 'name_en': 'Upper body · Solo'},
    {'id': 'couple', 'name_zh': '双人缠绵', 'name_en': 'Couple · Intimate'},
    {'id': 'custom_female', 'name_zh': '形象照女', 'name_en': 'Portrait pose · Female'},
    {'id': 'custom_male', 'name_zh': '形象照男', 'name_en': 'Portrait pose · Male'},
]
SYSTEM_TO_GROUP = {
    '全身单人・标准系': 'full_standard',
    '全身单人・性感系': 'full_sexy',
    '上半身单人': 'upper',
    '双人缠绵': 'couple',
}
ANGLE_ID = {'正面': 'front', '俯视': 'high', '仰视': 'low', '侧面': 'side', '斜侧': 'diag', '背面': 'back'}
ANGLES = [
    {'id': 'front', 'name_zh': '正面', 'name_en': 'Front', 'camera_angle': 'front', 'camera_height': 'eye'},
    {'id': 'high', 'name_zh': '俯视', 'name_en': 'High angle', 'camera_angle': 'front', 'camera_height': 'high'},
    {'id': 'low', 'name_zh': '仰视', 'name_en': 'Low angle', 'camera_angle': 'front', 'camera_height': 'low'},
    {'id': 'side', 'name_zh': '侧面', 'name_en': 'Side', 'camera_angle': 'profile', 'camera_height': 'eye'},
    {'id': 'diag', 'name_zh': '斜侧', 'name_en': 'Three-quarter', 'camera_angle': 'three_quarter', 'camera_height': 'eye'},
    {'id': 'back', 'name_zh': '背面', 'name_en': 'Back', 'camera_angle': 'back', 'camera_height': 'eye'},
]
FACET_EN = {
    '半身': 'Half body', '全身': 'Full body', '站姿': 'standing', '坐姿': 'sitting', '跪姿': 'kneeling',
    '蹲姿': 'squatting', '动态': 'dynamic', '正面': 'front view', '斜侧': 'three-quarter view',
    '侧面': 'side view', '背面': 'back view', '双手交叠': 'hands folded together', '其它': 'other hand position',
    '抬起': 'hand raised', '自然垂放': 'arms hanging naturally', '叉腰': 'hand on hip', '抱胸': 'arms crossed',
    '插兜': 'hand in pocket', '单手持物': 'holding an object', '分开': 'legs apart', '并拢': 'legs together',
    '一前一后': 'one leg forward', '交叉': 'legs crossed', '屈膝': 'knees bent', '不可见': 'legs not visible',
    '形象照女': 'female portrait pose', '形象照男': 'male portrait pose',
}


def run_ffmpeg(src: Path, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        return
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src),
                    '-c:v', 'libwebp', '-quality', '86', '-frames:v', '1', str(dest)], check=True)


def copy(src: Path, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists() or dest.stat().st_size == 0:
        shutil.copy2(src, dest)


def main():
    poses_zh = json.loads((SRC / '_metadata' / 'pose-zh.json').read_text(encoding='utf-8'))
    poses_en = json.loads((SRC / '_metadata' / 'i18n' / 'en' / 'poses.json').read_text(encoding='utf-8'))
    custom = json.loads((SRC / '_metadata' / 'custom-pose-zh.json').read_text(encoding='utf-8'))

    for d in ('thumbs/line', 'thumbs/depth', 'originals/line', 'originals/depth'):
        (OUT / d).mkdir(parents=True, exist_ok=True)

    # group standard entries by base pose id
    groups = {}
    missing = []
    for row in poses_zh:
        ident = row['id']
        m = re.match(r'^(.*)_(front|high|low|side|diag)$', ident)
        if not m:
            continue
        base, angle = m.groups()
        g = groups.setdefault(base, {'rows': {}, 'system': row['体系'], 'number': row['姿势编号'],
                                     'category': row['分类'], 'name_zh': row['姿势名称']})
        g['rows'][angle] = row

    entries = []
    conversions = []

    def add_standard_assets(base, angle, fullid):
        rel_thumb_line = f'images/pose/thumbs/line/{fullid}.webp'
        rel_thumb_depth = f'images/pose/thumbs/depth/{fullid}.webp'
        rel_line = f'images/pose/originals/line/{fullid}.webp'
        rel_depth = f'images/pose/originals/depth/{fullid}.webp'
        src_thumb_line = SRC / 'thumbs' / 'pose' / f'{fullid}.webp'
        src_thumb_depth = SRC / 'thumbs' / 'pose' / 'depth' / f'{fullid}.webp'
        src_line = SRC / 'pose' / f'{fullid}.png'
        src_depth = SRC / 'pose' / 'depth' / f'{fullid}.webp'
        if src_thumb_line.exists():
            copy(src_thumb_line, ROOT / rel_thumb_line)
        else:
            missing.append(str(src_thumb_line))
        if src_thumb_depth.exists():
            copy(src_thumb_depth, ROOT / rel_thumb_depth)
        else:
            missing.append(str(src_thumb_depth))
        if src_depth.exists():
            copy(src_depth, ROOT / rel_depth)
        else:
            missing.append(str(src_depth))
        if src_line.exists():
            conversions.append((src_line, ROOT / rel_line))
        else:
            missing.append(str(src_line))
        return {'line_thumb': rel_thumb_line, 'depth_thumb': rel_thumb_depth,
                'line': rel_line, 'depth': rel_depth}

    for base, info in sorted(groups.items()):
        gid = SYSTEM_TO_GROUP.get(info['system'])
        if not gid:
            continue
        angles = {}
        for angle in ('front', 'high', 'low', 'side', 'diag'):
            row = info['rows'].get(angle)
            if not row:
                continue
            fullid = f'{base}_{angle}'
            angles[angle] = add_standard_assets(base, angle, fullid)
        if not angles:
            continue
        name_en = poses_en.get(base) or info['name_zh']
        entries.append({
            'id': base, 'group': gid, 'number': info['number'], 'category': info['category'],
            'name_zh': info['name_zh'], 'name_en': name_en,
            'angles': angles,
            'default_angle': 'front' if 'front' in angles else next(iter(angles)),
            'prompt_zh': f'呈「{info["name_zh"]}」姿态',
            'prompt_en': f'in a {name_en} pose',
            'tags': [info['system'], info['category'], info['name_zh']],
        })

    # custom poses
    for key, meta in sorted(custom.items()):
        parts = Path(key).parts
        if len(parts) < 4 or parts[0] != '自定义' or parts[1] != '姿势':
            continue
        sub = parts[2]  # 形象照女 / 形象照男
        if sub not in ('形象照女', '形象照男'):
            continue
        num = Path(key).stem
        gid = 'custom_female' if sub == '形象照女' else 'custom_male'
        ident = f'{gid}_{num}'
        facets = meta.get('facets', {})
        cat = (facets.get('姿势分类') or ['站姿'])[0]
        angle_zh = (facets.get('角度') or ['正面'])[0]
        angle = ANGLE_ID.get(angle_zh, 'front')
        framing = (facets.get('构图') or [''])[0]
        hands = (facets.get('手部') or [''])[0]
        legs = (facets.get('腿部') or [''])[0]
        src_line = SRC / key
        src_thumb_line = SRC / 'thumbs' / key.replace('.jpg', '.webp')
        src_depth = SRC / 'pose' / 'depth' / 'custom' / sub / f'{num}.webp'
        src_thumb_depth = SRC / 'thumbs' / 'pose' / 'depth' / 'custom' / sub / f'{num}.webp'
        rel_thumb_line = f'images/pose/thumbs/line/{ident}.webp'
        rel_thumb_depth = f'images/pose/thumbs/depth/{ident}.webp'
        rel_line = f'images/pose/originals/line/{ident}.webp'
        rel_depth = f'images/pose/originals/depth/{ident}.webp'
        if src_thumb_line.exists():
            copy(src_thumb_line, ROOT / rel_thumb_line)
        else:
            missing.append(str(src_thumb_line))
        if src_thumb_depth.exists():
            copy(src_thumb_depth, ROOT / rel_thumb_depth)
        else:
            missing.append(str(src_thumb_depth))
        if src_depth.exists():
            copy(src_depth, ROOT / rel_depth)
        else:
            missing.append(str(src_depth))
        if src_line.exists():
            conversions.append((src_line, ROOT / rel_line))
        else:
            missing.append(str(src_line))
        desc_zh = (meta.get('caption') or {}).get('description') or meta.get('description') or meta.get('title', '')
        en_bits = [FACET_EN.get(framing, ''), FACET_EN.get(cat, cat), FACET_EN.get(angle_zh, '')]
        en_bits = [x for x in en_bits if x]
        hand_en = FACET_EN.get(hands, '')
        leg_en = FACET_EN.get(legs, '')
        sentence_en = ', '.join(en_bits)
        if hand_en:
            sentence_en += f', {hand_en}'
        if leg_en:
            sentence_en += f', {leg_en}'
        entries.append({
            'id': ident, 'group': gid, 'number': num, 'category': cat,
            'name_zh': meta.get('title', ''), 'name_en': FACET_EN.get(meta.get('title', ''), '') or sentence_en,
            'angles': {angle: {'line_thumb': rel_thumb_line, 'depth_thumb': rel_thumb_depth,
                               'line': rel_line, 'depth': rel_depth}},
            'default_angle': angle,
            'prompt_zh': desc_zh,
            'prompt_en': f'the figure is in a pose: {sentence_en}',
            'tags': [sub, cat, angle_zh] + list(facets.get('标签', [])),
        })

    # convert line originals to webp in parallel
    done = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(run_ffmpeg, src, dest) for src, dest in conversions]
        for fut in as_completed(futs):
            fut.result()
            done += 1
            if done % 200 == 0:
                print('converted', done, '/', len(conversions), flush=True)

    categories = sorted({p['category'] for p in entries if p.get('category')})
    payload = {
        'groups': GROUPS,
        'categories': categories,
        'angles': ANGLES,
        'dump': [],
        'poses': entries,
    }
    payload.pop('dump', None)
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
    print('poses', len(entries), 'converted', done, 'missing', len(missing))
    if missing:
        print('missing sample', missing[:5])


if __name__ == '__main__':
    sys.exit(main())
