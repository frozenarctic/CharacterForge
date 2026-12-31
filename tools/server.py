#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CharacterForge 本地服务、角色卡生成与发型制作工作台后端。

提供：
- 项目静态文件（/web/index.html 等）；
- 发型分类、草稿生成、质检确认入库 API；
- 单幅或多视图角色卡单次生成、分组编号、背景附件与生成记录管理；
- 通过 tools/seedream-draw/scripts/generate_image.py 调用可配置的方舟图像 API。

只绑定本机回环地址，API Key 从 .env 或环境变量读取，不写日志、不回传前端。
"""

from __future__ import annotations

import argparse
import base64
import binascii
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import threading
import time
import uuid
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "hair_modern.json"
DRAFTS_DIR = ROOT / "images" / "hair" / "modern" / "drafts"
ORIGINALS_DIR = ROOT / "images" / "hair" / "modern" / "originals"
THUMBS_DIR = ROOT / "images" / "hair" / "modern" / "thumbs"
CARDS_DIR = ROOT / "images" / "character-cards"
TEMPLATE_FILE = ROOT / "images" / "hair" / "modern" / "templates" / "mannequin_3view.png"
GEN_SCRIPT = ROOT / "tools" / "seedream-draw" / "scripts" / "generate_image.py"
BUILD_SCRIPT = ROOT / "tools" / "build.py"
TEST_SCRIPT = ROOT / "tools" / "test.js"

MODEL_ID = "doubao-seedream-5-5-261028"
RATIO = "3:2"
TIER = "2K"
MAX_PROMPT_ZH = 300
MAX_PROMPT_EN_WORDS = 600
MAX_BODY = 25 * 1024 * 1024
MAX_CARD_PROMPT = 50000
MAX_BACKGROUND_BYTES = 15 * 1024 * 1024

GENERATION_TEMPLATE = (
    "参考图1模板：保持完全相同的白色无脸人头模型、正面/左侧面/背面三栏排版、"
    "浅灰色圆领T恤、浅暖灰背景、柔和正面光和构图，只将发型替换为：{desc}。"
    "脸部保持空白无五官，不改变服装、背景和视角，无文字无水印。"
)

GENDERS = ["female", "male", "any"]
TAG_SYNONYMS = {
    "狼尾": "鲻鱼头",
    "鲻鱼": "鲻鱼头",
    "鸡冠头": "莫西干",
    "鸡冠": "莫西干",
    "公主切": "姬发式",
    "空气感": "空气刘海",
    "半丸子": "半扎发",
}
ALIAS_HINTS = [
    (("狼尾",), "狼尾"),
    (("鸡冠",), "鸡冠头"),
    (("公主切",), "公主切"),
    (("半丸子", "半扎丸子"), "半丸子头"),
]
LENGTH_HINTS = [
    ("中长发", ("中长发", "中长", "齐肩", "锁骨")),
    ("长发", ("长发", "及腰", "披肩", "过胸")),
    ("短发", ("短发", "齐耳", "齐颈", "齐下巴", "波波", "寸", "栗子头")),
]

_key_lock = threading.Lock()
_key_cache: dict[str, str] = {}
_publish_lock = threading.Lock()
_card_path_lock = threading.Lock()
_provider_lock = threading.Lock()
ENV_FILE = ROOT / ".env"
PROVIDERS_FILE = ROOT / "config" / "providers.local.json"
DEFAULT_PROVIDER_ID = "seedream-main"


def log(message: str) -> None:
    print(f"[character-forge] {message}", flush=True)


def read_data() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def write_json_atomic(path: Path, data: dict) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


# ---------------------------------------------------------------- API Key


def read_env_value(name: str) -> str:
    if not ENV_FILE.is_file():
        return ""
    values = {}
    for raw in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values.get(name, "").strip()


def write_env_value(name: str, value: str) -> None:
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", name):
        raise ApiError("密钥变量名不合法")
    if "\n" in value or "\r" in value or len(value) > 8192:
        raise ApiError("密钥内容不合法")
    lines = ENV_FILE.read_text(encoding="utf-8").splitlines() if ENV_FILE.is_file() else []
    found = False
    output = []
    for raw in lines:
        if re.match(rf"^\s*{re.escape(name)}\s*=", raw):
            found = True
            if value:
                output.append(f"{name}={value}")
        else:
            output.append(raw)
    if not found and value:
        output.append(f"{name}={value}")
    temp = ENV_FILE.with_name(f".env.tmp.{os.getpid()}.{threading.get_ident()}")
    temp.write_text("\n".join(output) + ("\n" if output else ""), encoding="utf-8")
    try:
        temp.chmod(0o600)
        os.replace(temp, ENV_FILE)
    finally:
        if temp.exists():
            temp.unlink()
    if value:
        os.environ[name] = value
    else:
        os.environ.pop(name, None)
    with _key_lock:
        _key_cache.pop(name, None)


def find_api_key(env_name: str = "VOLCENGINE_API_KEY") -> str | None:
    """按 .env → 进程环境 → Windows 环境变量解析，不输出密钥。"""
    global _key_cache
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", env_name):
        raise ApiError("密钥变量名不合法")
    with _key_lock:
        if env_name in _key_cache:
            return _key_cache[env_name]
        key = (read_env_value(env_name) or os.environ.get(env_name) or "").strip()
        if not key and os.name == "nt":
            try:
                import winreg

                for hive, sub in (
                    (winreg.HKEY_CURRENT_USER, "Environment"),
                    (winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
                ):
                    try:
                        with winreg.OpenKey(hive, sub) as handle:
                            value, _ = winreg.QueryValueEx(handle, env_name)
                        if value:
                            key = str(value).strip()
                            break
                    except OSError:
                        continue
            except ImportError:
                pass
        if not key and os.name != "nt":
            exe = shutil.which("powershell.exe") or "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe"
            if Path(exe).exists():
                command = (
                    f"$v=[Environment]::GetEnvironmentVariable('{env_name}','User');"
                    f"if(-not $v){{$v=[Environment]::GetEnvironmentVariable('{env_name}','Machine')}};"
                    "if($v){$v}"
                )
                try:
                    proc = subprocess.run(
                        [exe, "-NoProfile", "-NonInteractive", "-Command", command],
                        capture_output=True, text=True, timeout=20,
                    )
                    for line in reversed(proc.stdout.splitlines()):
                        if line.strip():
                            key = line.strip()
                            break
                except (OSError, subprocess.SubprocessError):
                    pass
        if key:
            _key_cache[env_name] = key
            return key
        return None


def default_provider() -> dict:
    return {
        "id": DEFAULT_PROVIDER_ID,
        "name": "Seedream 主账号",
        "type": "ark_images",
        "base_url": "https://ark.cn-beijing.volces.com/api/v3/images/generations",
        "model": MODEL_ID,
        "enabled": True,
        "tiers": ["1K", "1.5K", "2K"],
        "default_tier": "2K",
        "credential_ref": "VOLCENGINE_API_KEY",
    }


def read_providers() -> dict:
    providers = [default_provider()]
    default_id = DEFAULT_PROVIDER_ID
    if PROVIDERS_FILE.is_file():
        try:
            data = json.loads(PROVIDERS_FILE.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            raise ApiError("API 配置无法读取", 500)
        if not isinstance(data, dict) or not isinstance(data.get("providers"), list):
            raise ApiError("API 配置格式不正确", 500)
        providers = data["providers"]
        default_id = data.get("default_id") or DEFAULT_PROVIDER_ID
    if not any(provider.get("id") == DEFAULT_PROVIDER_ID for provider in providers):
        providers.insert(0, default_provider())
    if not any(provider.get("id") == default_id for provider in providers):
        default_id = DEFAULT_PROVIDER_ID
    return {"providers": providers, "default_id": default_id}


def write_providers(data: dict) -> None:
    PROVIDERS_FILE.parent.mkdir(parents=True, exist_ok=True)
    write_json_atomic(PROVIDERS_FILE, data)


def public_provider(provider: dict) -> dict:
    return {**provider, "has_key": bool(find_api_key(provider.get("credential_ref", "VOLCENGINE_API_KEY")))}


def validate_provider(data: dict, existing: dict | None = None) -> dict:
    provider_id = existing["id"] if existing else clean_text(data.get("id"), "配置编号", max_len=60)
    if not provider_id:
        provider_id = f"provider-{uuid.uuid4().hex[:8]}"
    if not re.fullmatch(r"[A-Za-z0-9_-]+", provider_id):
        raise ApiError("配置编号不合法")
    base = existing or {**default_provider(), "credential_ref": ""}
    provider = {**base}
    provider["id"] = provider_id
    provider["name"] = clean_text(data.get("name", base.get("name")), "配置名称", required=True, max_len=100)
    provider["type"] = clean_text(data.get("type", base.get("type")), "API 类型", required=True, max_len=40)
    if provider["type"] != "ark_images":
        raise ApiError("当前仅支持方舟图像 API")
    provider["base_url"] = clean_text(data.get("base_url", base.get("base_url")), "接口地址", required=True, max_len=500)
    parsed = urlparse(provider["base_url"])
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ApiError("接口地址必须是 HTTP 或 HTTPS 地址")
    if parsed.scheme == "http" and parsed.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise ApiError("非本机接口必须使用 HTTPS")
    provider["model"] = clean_text(data.get("model", base.get("model")), "模型 ID", required=True, max_len=200)
    tiers = clean_list(data.get("tiers", base.get("tiers")), "分辨率档位")
    if not tiers or any(tier not in ("1K", "1.5K", "2K") for tier in tiers):
        raise ApiError("分辨率档位仅支持 1K、1.5K、2K")
    provider["tiers"] = tiers
    provider["default_tier"] = clean_text(data.get("default_tier", base.get("default_tier", "2K")), "默认档位", max_len=8)
    if provider["default_tier"] not in tiers:
        raise ApiError("默认档位必须包含在可选档位中")
    provider["enabled"] = bool(data.get("enabled", base.get("enabled", True)))
    credential_ref = clean_text(data.get("credential_ref", base.get("credential_ref")), "密钥变量", max_len=80)
    if not credential_ref:
        credential_ref = "KEY_" + re.sub(r"[^A-Za-z0-9]+", "_", provider_id).upper()
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", credential_ref):
        raise ApiError("密钥变量名不合法")
    provider["credential_ref"] = credential_ref
    return provider


def get_provider(provider_id: str = "", enabled: bool = True) -> dict:
    data = read_providers()
    selected_id = provider_id or data["default_id"]
    provider = next((item for item in data["providers"] if item.get("id") == selected_id), None)
    if not provider:
        raise ApiError("API 配置不存在", 404)
    if enabled and not provider.get("enabled"):
        raise ApiError("API 配置已停用")
    return provider


def save_provider(data: dict, provider_id: str = "") -> dict:
    with _provider_lock:
        book = read_providers()
        existing = next((item for item in book["providers"] if item.get("id") == provider_id), None) if provider_id else None
        if provider_id and not existing:
            raise ApiError("API 配置不存在", 404)
        provider = validate_provider(data, existing)
        if not existing and any(item.get("id") == provider["id"] for item in book["providers"]):
            raise ApiError("配置编号已存在")
        api_key = data.get("api_key", "")
        if not isinstance(api_key, str):
            raise ApiError("密钥必须是文本")
        if api_key.strip():
            write_env_value(provider["credential_ref"], api_key.strip())
        if existing:
            book["providers"] = [provider if item.get("id") == provider_id else item for item in book["providers"]]
        else:
            book["providers"].append(provider)
        if data.get("make_default"):
            book["default_id"] = provider["id"]
        write_providers(book)
        if existing and existing.get("credential_ref") != provider["credential_ref"]:
            old_ref = existing.get("credential_ref", "")
            if old_ref and not any(item.get("credential_ref") == old_ref for item in book["providers"]):
                write_env_value(old_ref, "")
        return public_provider(provider)


def delete_provider(provider_id: str) -> dict:
    with _provider_lock:
        book = read_providers()
        if provider_id == DEFAULT_PROVIDER_ID:
            raise ApiError("默认 Seedream 配置不能删除，可修改或停用")
        if not any(item.get("id") == provider_id for item in book["providers"]):
            raise ApiError("API 配置不存在", 404)
        provider = get_provider(provider_id, enabled=False)
        book["providers"] = [item for item in book["providers"] if item.get("id") != provider_id]
        if book["default_id"] == provider_id:
            book["default_id"] = DEFAULT_PROVIDER_ID
        write_providers(book)
        if not any(item.get("credential_ref") == provider["credential_ref"] for item in book["providers"]):
            write_env_value(provider["credential_ref"], "")
        return {"ok": True, "default_id": book["default_id"]}


# ---------------------------------------------------------------- 校验


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def clean_text(value, label: str, required: bool = False, max_len: int = 0) -> str:
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ApiError(f"{label} 必须是文本")
    text = value.strip()
    if required and not text:
        raise ApiError(f"{label}不能为空")
    if max_len and len(text) > max_len:
        raise ApiError(f"{label}不能超过 {max_len} 字")
    return text


def clean_list(value, label: str) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        parts = re.split(r"[,，、;；\n]+", value)
    elif isinstance(value, list):
        parts = value
    else:
        raise ApiError(f"{label}格式不正确")
    result: list[str] = []
    for item in parts:
        if not isinstance(item, str):
            raise ApiError(f"{label}格式不正确")
        text = item.strip()
        if text and text not in result:
            result.append(text)
    return result


def normalize_new_tags(value) -> list[dict]:
    if value is None:
        return []
    if isinstance(value, dict):
        value = [{"group": g, "name": n} for g, names in value.items() for n in (names or [])]
    if not isinstance(value, list):
        raise ApiError("新增标签格式不正确")
    result = []
    for item in value:
        if isinstance(item, str):
            raise ApiError("新增标签需要指定分组")
        if not isinstance(item, dict):
            raise ApiError("新增标签格式不正确")
        group = str(item.get("group", "")).strip()
        name = str(item.get("name", "")).strip()
        if not group or not name:
            raise ApiError("新增标签需要同时填写分组和名称")
        if len(name) > 20:
            raise ApiError(f"新增标签「{name}」超过 20 字")
        if any(existing["group"] == group and existing["name"] == name for existing in result):
            continue
        result.append({"group": group, "name": name})
    return result


def hair_color_lookup(book: dict) -> tuple[list[dict], str]:
    colors = book.get("hair_colors", [])
    default = book.get("default_color", "")
    if not any(color.get("id") == default for color in colors):
        default = colors[0]["id"] if colors else ""
    return colors, default


def leading_color_error(book: dict, prompt_zh: str, prompt_en: str) -> str | None:
    zh_terms = {"黑发", "黑长直", "金色", "银灰", "白色", "灰色", "亚麻", "奶茶", "巧克力", "咖啡", "焦糖",
                "樱花粉", "玫瑰粉", "雾霾蓝", "薄荷绿", "薰衣草紫", "鲜红", "宝蓝", "湖青", "墨绿", "深紫", "橘橙"}
    en_terms = {"black", "brown", "blonde", "red", "silver", "gray", "grey", "white", "pink", "blue", "green",
                "purple", "orange", "auburn", "chestnut", "chocolate", "coffee", "caramel", "ash", "burgundy",
                "copper", "ginger", "honey", "platinum", "lavender", "teal", "mint", "pastel"}
    for color in book.get("hair_colors", []):
        for field in ("prompt_zh", "prompt_en"):
            value = str(color.get(field, "")).strip()
            if not value:
                continue
            if field == "prompt_zh":
                zh_terms.add(value)
                if value.endswith("色"):
                    zh_terms.add(value[:-1])
            else:
                en_terms.add(value.lower())
    for term in sorted(zh_terms, key=len, reverse=True):
        if term and prompt_zh.startswith(term):
            return f"中文描述开头不要包含发色「{term}」，发色由头发颜色轴单独选择，请只描述发型形状"
    lower = re.sub(r"^(?:a|an|the)\s+", "", prompt_en.strip().lower())
    for term in sorted(en_terms, key=len, reverse=True):
        if term and lower.startswith(term):
            return f"英文描述开头不要包含发色「{term}」，发色由头发颜色轴单独选择，请只描述发型形状"
    return None


def validate_form(data: dict, *, for_publish: bool = False) -> dict:
    if not isinstance(data, dict):
        raise ApiError("请求格式不正确")
    name_zh = clean_text(data.get("name_zh"), "中文名称", required=True, max_len=60)
    name_en = clean_text(data.get("name_en"), "英文名称", required=for_publish, max_len=120)
    prompt_zh = clean_text(data.get("prompt_zh"), "中文描述", required=True)
    prompt_en = clean_text(data.get("prompt_en"), "英文描述", required=for_publish)
    if len(prompt_zh) > MAX_PROMPT_ZH:
        raise ApiError(f"中文描述不能超过 {MAX_PROMPT_ZH} 字（当前 {len(prompt_zh)} 字）")
    if len(prompt_en.split()) > MAX_PROMPT_EN_WORDS:
        raise ApiError(f"英文描述不能超过 {MAX_PROMPT_EN_WORDS} 词（当前 {len(prompt_en.split())} 词）")
    color_issue = leading_color_error(read_data(), prompt_zh, prompt_en)
    if color_issue:
        raise ApiError(color_issue)
    gender = clean_text(data.get("gender"), "适用性别", required=True)
    if gender not in GENDERS:
        raise ApiError("适用性别只能是 female / male / any")
    length = clean_text(data.get("length"), "发长", required=True)

    book = read_data()
    lengths = book.get("lengths", [])
    groups = book.get("groups", [])
    group_map = {g["id"]: g for g in groups}
    if length not in lengths:
        raise ApiError(f"发长必须是：{' / '.join(lengths)}")

    new_tags = normalize_new_tags(data.get("new_tags"))
    existing_tags = {tag for group in groups for tag in group.get("tags", [])}
    unfiltered = set(book.get("unfiltered_tags", []))
    seen_new = set()
    for item in new_tags:
        if item["group"] not in group_map:
            raise ApiError(f"新增标签「{item['name']}」的分组不存在：{item['group']}")
        tag = item["name"]
        if tag in existing_tags or tag in unfiltered or tag in lengths or tag in seen_new:
            raise ApiError(f"标签「{tag}」已存在，无需新增")
        if tag in group_map[item["group"]]["tags"]:
            raise ApiError(f"标签「{tag}」已存在于该分组")
        seen_new.add(tag)

    raw_tags = data.get("tags") or {}
    if not isinstance(raw_tags, dict):
        raise ApiError("分类标签格式不正确")
    tag_groups: dict[str, list[str]] = {g["id"]: [] for g in groups}
    for gid, raw in raw_tags.items():
        if gid not in group_map:
            raise ApiError(f"未知标签组：{gid}")
        tags = clean_list(raw, f"标签组 {gid}")
        allowed = set(group_map[gid].get("tags", [])) | {n["name"] for n in new_tags if n["group"] == gid}
        for tag in tags:
            if tag not in allowed:
                raise ApiError(f"标签「{tag}」不属于分组「{group_map[gid]['name_zh']}」")
        tag_groups[gid] = tags

    aliases = clean_list(data.get("aliases"), "别名")
    for alias in aliases:
        if len(alias) > 30:
            raise ApiError(f"别名「{alias}」超过 30 字")
        if alias == name_zh:
            raise ApiError("别名不能与正式名称相同")

    return {
        "name_zh": name_zh,
        "name_en": name_en,
        "prompt_zh": prompt_zh,
        "prompt_en": prompt_en,
        "gender": gender,
        "length": length,
        "tags": tag_groups,
        "new_tags": new_tags,
        "aliases": aliases,
    }


def flatten_tags(length: str, tag_groups: dict, groups: list[dict]) -> list[str]:
    tags = [length]
    for group in groups:
        for tag in tag_groups.get(group["id"], []):
            if tag not in tags:
                tags.append(tag)
    return tags


# ---------------------------------------------------------------- 草稿


def draft_dir(draft_id: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", draft_id or ""):
        raise ApiError("草稿编号不合法")
    return DRAFTS_DIR / draft_id


def load_draft(draft_id: str) -> dict:
    directory = draft_dir(draft_id)
    path = directory / "draft.json"
    if not path.is_file():
        raise ApiError("草稿不存在", 404)
    return json.loads(path.read_text(encoding="utf-8"))


def save_draft(draft: dict) -> None:
    directory = draft_dir(draft["draft_id"])
    directory.mkdir(parents=True, exist_ok=True)
    draft["updated_at"] = datetime.now().isoformat(timespec="seconds")
    write_json_atomic(directory / "draft.json", draft)


def image_size(path: Path) -> tuple[int, int] | None:
    data = path.read_bytes()[:65536]
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24:
        return struct.unpack(">II", data[16:24])
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and data[12:16] == b"VP8X":
        w = int.from_bytes(data[24:27], "little") + 1
        h = int.from_bytes(data[27:30], "little") + 1
        return w, h
    return None


def make_thumb(original: Path, thumb: Path) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        proc = subprocess.run(
            [ffmpeg, "-y", "-loglevel", "error", "-i", str(original),
             "-vf", "scale=480:-2", "-c:v", "libwebp", "-quality", "82", str(thumb)],
            capture_output=True, text=True, timeout=90,
        )
        if proc.returncode == 0 and thumb.is_file():
            return
        raise ApiError(f"缩略图生成失败：{(proc.stderr or '').strip()[:300]}", 500)
    cwebp = shutil.which("cwebp")
    if cwebp:
        proc = subprocess.run(
            [cwebp, "-quiet", "-q", "82", "-resize", "480", "0", str(original), "-o", str(thumb)],
            capture_output=True, text=True, timeout=90,
        )
        if proc.returncode == 0 and thumb.is_file():
            return
        raise ApiError(f"缩略图生成失败：{(proc.stderr or '').strip()[:300]}", 500)
    raise ApiError("未找到 ffmpeg 或 cwebp，无法生成缩略图", 500)


def generate_image(prompt_zh: str, target: Path, color: dict) -> dict:
    if not TEMPLATE_FILE.is_file():
        raise ApiError("缺少三视图模板图 images/hair/modern/templates/mannequin_3view.png", 500)
    if not GEN_SCRIPT.is_file():
        raise ApiError("缺少出图脚本 tools/seedream-draw/scripts/generate_image.py", 500)
    key = find_api_key()
    if not key:
        raise ApiError(
            "未找到 VOLCENGINE_API_KEY。请先在系统环境变量中设置方舟 API Key，然后重新启动服务。",
            500,
        )
    env = os.environ.copy()
    env["VOLCENGINE_API_KEY"] = key
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    prompt = GENERATION_TEMPLATE.format(desc=f"{color.get('prompt_zh', '')}{prompt_zh.strip()}")
    command = [
        sys.executable, str(GEN_SCRIPT),
        "--prompt", prompt,
        "--ratio", RATIO,
        "--tier", TIER,
        "--model", MODEL_ID,
        "--ref", str(TEMPLATE_FILE),
        "--out", str(target),
        "--out-dir", str(target.parent),
        "--format", "png",
    ]
    try:
        proc = subprocess.run(command, capture_output=True, encoding="utf-8", errors="replace", timeout=360, cwd=str(ROOT), env=env)
    except subprocess.TimeoutExpired:
        raise ApiError("出图超时（360 秒），请稍后重试", 504)
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise ApiError(f"出图失败：{detail[-600:]}", 502)
    try:
        summary = json.loads(proc.stdout)
    except json.JSONDecodeError:
        raise ApiError("出图脚本返回无法解析的结果", 502)
    if not target.is_file():
        raise ApiError("出图完成但未找到图片文件", 502)
    return summary


def contains_tag(text: str, tag: str) -> bool:
    """匹配标签时跳过紧跟在否定词后的出现（如「不露额」不匹配「露额」）。"""
    start = 0
    while True:
        index = text.find(tag, start)
        if index < 0:
            return False
        if index == 0 or text[index - 1] not in "不无没非":
            return True
        start = index + 1


def analyze_text(raw: str) -> dict:
    text = (raw or "").strip()
    if not text:
        raise ApiError("请先填写发型名称或中文描述")
    book = read_data()
    groups = book.get("groups", [])
    matched: dict[str, list[str]] = {g["id"]: [] for g in groups}
    for group in groups:
        for tag in group.get("tags", []):
            if contains_tag(text, tag) and tag not in matched[group["id"]]:
                matched[group["id"]].append(tag)
    for word, tag in TAG_SYNONYMS.items():
        if word not in text:
            continue
        for group in groups:
            if tag in group.get("tags", []) and tag not in matched[group["id"]]:
                matched[group["id"]].append(tag)
                break
    for word, alias in ALIAS_HINTS:
        if any(w in text for w in word) and alias != text:
            if alias not in matched.get("_aliases", []):
                matched.setdefault("_aliases", []).append(alias)
    aliases = matched.pop("_aliases", [])

    gender = ""
    if any(w in text for w in ("中性", "男女", "无性别")):
        gender = "any"
    elif any(w in text for w in ("男士", "男性", "男生", "男式", "男")):
        gender = "male"
    elif any(w in text for w in ("女士", "女性", "女生", "女式", "女")):
        gender = "female"

    length = ""
    candidate = text.replace("中长发", "").replace("中长", "") if "中长发" in text or "中长" in text else text
    for label, words in LENGTH_HINTS:
        if label == "中长发":
            if any(w in text for w in words):
                length = label
                break
        elif label == "长发":
            if any(w in candidate for w in words):
                length = label
                break
        else:
            if any(w in candidate for w in words):
                length = label
                break
    return {"gender": gender, "length": length, "tags": matched, "aliases": aliases}


# ---------------------------------------------------------------- 发布入库


def publish_draft(draft_id: str) -> dict:
    with _publish_lock:
        draft = load_draft(draft_id)
        directory = draft_dir(draft_id)
        original = directory / "original.png"
        thumb = directory / "thumb.webp"
        if not original.is_file() or not thumb.is_file():
            raise ApiError("草稿尚未生成预览图，请先生成预览", 400)
        form = validate_form(draft, for_publish=True)
        book = read_data()
        styles = book.get("styles", [])
        if any(s.get("name_zh") == form["name_zh"] for s in styles):
            raise ApiError(f"发型「{form['name_zh']}」已存在，请修改中文名称", 409)
        new_id = max((int(s["id"]) for s in styles), default=0) + 1

        backups: dict[Path, bytes | None] = {}
        for path in (DATA_FILE, ROOT / "web" / "data" / "core.js", ROOT / "build" / "core-validation.json"):
            backups[path] = path.read_bytes() if path.exists() else None
        new_original = ORIGINALS_DIR / f"{new_id}.png"
        new_thumb = THUMBS_DIR / f"{new_id}.webp"
        created_files: list[Path] = []

        try:
            for item in form["new_tags"]:
                for group in book["groups"]:
                    if group["id"] == item["group"]:
                        group["tags"].append(item["name"])
                        break
            tags = flatten_tags(form["length"], form["tags"], book["groups"])
            style = {
                "id": new_id,
                "name_zh": form["name_zh"],
                "name_en": form["name_en"],
                "gender": form["gender"],
                "length": form["length"],
                "tags": tags,
                "tag_groups": {g["id"]: form["tags"].get(g["id"], []) for g in book["groups"]},
            }
            if form["aliases"]:
                style["aliases"] = form["aliases"]
            style.update({
                "prompt_zh": form["prompt_zh"],
                "prompt_en": form["prompt_en"],
                "preview": f"images/hair/modern/thumbs/{new_id}.webp",
                "original": f"images/hair/modern/originals/{new_id}.png",
            })
            ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
            THUMBS_DIR.mkdir(parents=True, exist_ok=True)
            shutil.copy2(original, new_original)
            created_files.append(new_original)
            shutil.copy2(thumb, new_thumb)
            created_files.append(new_thumb)
            book["styles"].append(style)
            write_json_atomic(DATA_FILE, book)

            child_env = os.environ.copy()
            child_env["PYTHONIOENCODING"] = "utf-8"
            child_env["PYTHONUTF8"] = "1"
            build = subprocess.run(
                [sys.executable, str(BUILD_SCRIPT)],
                capture_output=True, encoding="utf-8", errors="replace", timeout=120, cwd=str(ROOT), env=child_env,
            )
            if build.returncode != 0:
                detail = (build.stderr or build.stdout or "").strip()
                raise RuntimeError(f"构建校验失败：{detail[-1200:]}")
            test_note = ""
            node = shutil.which("node")
            if node and TEST_SCRIPT.is_file():
                test = subprocess.run(
                    [node, str(TEST_SCRIPT)],
                    capture_output=True, encoding="utf-8", errors="replace", timeout=240, cwd=str(ROOT),
                )
                if test.returncode != 0:
                    detail = (test.stderr or test.stdout or "").strip()
                    raise RuntimeError(f"自动测试失败：{detail[-1200:]}")
            else:
                test_note = "未找到 node，已跳过自动测试"
        except Exception as exc:
            for path, content in backups.items():
                if content is not None:
                    path.write_bytes(content)
            for path in created_files:
                try:
                    path.unlink()
                except OSError:
                    pass
            if isinstance(exc, ApiError):
                raise
            raise ApiError(f"入库失败，已回滚：{exc}", 500)

        shutil.rmtree(directory, ignore_errors=True)
        summary = {
            "ok": True,
            "style": style,
            "count": len(book["styles"]),
            "tests_ran": not test_note,
        }
        if test_note:
            summary["note"] = test_note
        log(f"publish id={new_id} name={style['name_zh']} count={len(book['styles'])}")
        return summary


# ---------------------------------------------------------------- 角色卡生成


def clean_panels(value) -> list[dict]:
    if not isinstance(value, list) or len(value) > 12:
        raise ApiError("角色卡面板信息不正确")
    result = []
    for item in value:
        if not isinstance(item, dict):
            raise ApiError("角色卡面板信息不正确")
        view_id = clean_text(item.get("view_id"), "面板视角", required=True, max_len=80)
        if not re.fullmatch(r"[A-Za-z0-9_]+", view_id):
            raise ApiError("面板视角编号不合法")
        try:
            region = {key: float(item[key]) for key in ("x", "y", "w", "h")}
        except (KeyError, TypeError, ValueError):
            raise ApiError("面板裁切区域不正确")
        if any(region[key] < 0 or region[key] > 1 for key in ("x", "y", "w", "h")) or region["w"] <= 0 or region["h"] <= 0:
            raise ApiError("面板裁切区域超出范围")
        if region["x"] + region["w"] > 1.001 or region["y"] + region["h"] > 1.001:
            raise ApiError("面板裁切区域超出画布")
        result.append({"view_id": view_id, "reference_role": clean_text(item.get("reference_role"), "参考用途", max_len=80), **region})
    return result


def safe_group_name(value) -> str:
    text = clean_text(value, "人物目录", max_len=120)
    text = re.sub(r"[\\/:*?\"<>|\x00-\x1f]+", "_", text)
    text = re.sub(r"\s+", "_", text)
    text = re.sub(r"_+", "_", text).strip(" ._")
    return (text[:80].rstrip(" ._") or "未命名角色")


def allocate_card_path(group_name: str) -> tuple[Path, Path, int]:
    with _card_path_lock:
        directory = CARDS_DIR / group_name
        directory.mkdir(parents=True, exist_ok=True)
        numbers = [int(match.group(1)) for path in directory.iterdir() if (match := re.fullmatch(r"(\d+)\.(?:png|json)", path.name))]
        number = max(numbers, default=0) + 1
        target = directory / f"{number:03d}.png"
        while True:
            try:
                target.touch(exist_ok=False)
                return directory, target, number
            except FileExistsError:
                number += 1
                target = directory / f"{number:03d}.png"


def generate_card_image(data: dict) -> dict:
    prompt = clean_text(data.get("prompt"), "最终提示词", required=True, max_len=MAX_CARD_PROMPT)
    ratio = clean_text(data.get("aspect_ratio"), "画幅", required=True, max_len=12)
    if not re.fullmatch(r"\d{1,2}:\d{1,2}", ratio):
        raise ApiError("画幅格式不正确")
    layout_id = clean_text(data.get("layout_id"), "布局", required=True, max_len=60)
    if not re.fullmatch(r"[A-Za-z0-9_]+", layout_id):
        raise ApiError("布局编号不合法")
    layout_name = clean_text(data.get("layout_name"), "布局名称", max_len=100)
    panels = clean_panels(data.get("panels") or [])
    character_state = data.get("character_state")
    if character_state is not None:
        if not isinstance(character_state, dict):
            raise ApiError("角色设置快照格式不正确")
        if len(json.dumps(character_state, ensure_ascii=False)) > 200000:
            raise ApiError("角色设置快照过大", 413)
    provider_id = clean_text(data.get("provider_id"), "API 配置编号", max_len=60)
    provider = get_provider(provider_id)
    tier = clean_text(data.get("tier"), "分辨率档位", max_len=8) or provider["default_tier"]
    if tier not in provider["tiers"]:
        raise ApiError("当前 API 配置不支持该分辨率档位")
    key = find_api_key(provider["credential_ref"])
    if not key:
        raise ApiError(f"未找到 {provider['credential_ref']}。请在 API 管理中配置密钥。", 500)
    if not GEN_SCRIPT.is_file():
        raise ApiError("缺少出图脚本 tools/seedream-draw/scripts/generate_image.py", 500)

    card_id = f"c{time.strftime('%Y%m%d%H%M%S')}{uuid.uuid4().hex[:6]}"
    group_name = safe_group_name(data.get("character_group"))
    directory, target, number = allocate_card_path(group_name)
    background_path = None
    try:
        data_url = data.get("background_image")
        if data_url:
            if not isinstance(data_url, str):
                raise ApiError("背景图格式不正确")
            match = re.fullmatch(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=\r\n]+)", data_url)
            if not match:
                raise ApiError("背景图必须是 JPEG、PNG 或 WebP")
            try:
                content = base64.b64decode(match.group(2), validate=True)
            except (binascii.Error, ValueError):
                raise ApiError("背景图编码无法解析")
            if len(content) > MAX_BACKGROUND_BYTES:
                raise ApiError("背景图不能超过 15 MB", 413)
            suffix = {"png": ".png", "jpeg": ".jpg", "webp": ".webp"}[match.group(1)]
            background_path = directory / f"background-{number:03d}{suffix}"
            background_path.write_bytes(content)

        env = os.environ.copy()
        env["VOLCENGINE_API_KEY"] = key
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONUTF8"] = "1"
        command = [sys.executable, str(GEN_SCRIPT), "--prompt", prompt, "--ratio", ratio, "--tier", tier,
                   "--model", provider["model"], "--endpoint", provider["base_url"],
                   "--out", str(target), "--out-dir", str(directory), "--format", "png"]
        if background_path:
            command.extend(["--ref", str(background_path)])
        started = time.time()
        try:
            proc = subprocess.run(command, capture_output=True, encoding="utf-8", errors="replace", timeout=360, cwd=str(ROOT), env=env)
        except subprocess.TimeoutExpired:
            raise ApiError("角色卡生成超时（360 秒），请稍后重试", 504)
        if proc.returncode != 0:
            detail = (proc.stderr or proc.stdout or "").strip()
            raise ApiError(f"角色卡生成失败：{detail[-600:]}", 502)
        try:
            summary = json.loads(proc.stdout)
        except json.JSONDecodeError:
            raise ApiError("出图脚本返回无法解析的结果", 502)
        if not target.is_file() or target.stat().st_size == 0:
            raise ApiError("生成完成但未找到角色卡图片", 502)
        size = image_size(target)
        metadata = {
            "card_id": card_id,
            "provider_id": provider["id"],
            "provider_name": provider["name"],
            "group_name": group_name,
            "number": number,
            "relative_path": f"images/character-cards/{group_name}/{target.name}",
            "created_at": datetime.now().isoformat(timespec="seconds"),
            "layout_id": layout_id,
            "layout_name": layout_name,
            "aspect_ratio": ratio,
            "prompt": prompt,
            "panels": panels,
            "character_state": character_state,
            "background_file": background_path.name if background_path else None,
            "image": {
                "width": size[0] if size else None,
                "height": size[1] if size else None,
                "bytes": target.stat().st_size,
                "model": summary.get("model", provider["model"]),
                "tier": tier,
                "size": summary.get("actual_size"),
                "elapsed_s": round(time.time() - started, 2),
            },
        }
        write_json_atomic(directory / f"{number:03d}.json", metadata)
        stamp = int(time.time())
        return {"ok": True, **metadata, "original_url": f"/images/character-cards/{quote(group_name)}/{quote(target.name)}?t={stamp}"}
    except Exception:
        target.unlink(missing_ok=True)
        if background_path:
            background_path.unlink(missing_ok=True)
        (directory / f"{number:03d}.json").unlink(missing_ok=True)
        raise


def card_record(metadata: dict, directory: Path, metadata_path: Path) -> dict | None:
    image = directory / ("original.png" if metadata_path.name == "card.json" else metadata_path.with_suffix(".png").name)
    root = CARDS_DIR.resolve()
    resolved = image.resolve()
    if root not in resolved.parents or not resolved.is_file():
        return None
    relative_path = resolved.relative_to(ROOT).as_posix()
    original_url = "/" + "/".join(quote(part) for part in relative_path.split("/"))
    group_name = metadata.get("group_name") or (directory.name if directory != root else "未分组")
    return {**metadata, "group_name": group_name, "relative_path": relative_path, "original_url": original_url}


def list_character_cards() -> dict:
    records = []
    if not CARDS_DIR.is_dir():
        return {"ok": True, "records": []}
    for path in CARDS_DIR.rglob("*.json"):
        if path.name != "card.json" and not re.fullmatch(r"\d+\.json", path.name):
            continue
        try:
            metadata = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if isinstance(metadata, dict) and metadata.get("card_id"):
            record = card_record(metadata, path.parent, path)
            if record:
                record.pop("prompt", None)
                record.pop("character_state", None)
                records.append(record)
    records.sort(key=lambda item: item.get("created_at", ""), reverse=True)
    return {"ok": True, "records": records[:100]}


def get_character_card(card_id: str) -> dict:
    card_id = clean_text(card_id, "角色卡编号", required=True, max_len=80)
    if not re.fullmatch(r"[A-Za-z0-9_-]+", card_id):
        raise ApiError("角色卡编号不合法")
    if CARDS_DIR.is_dir():
        for path in CARDS_DIR.rglob("*.json"):
            if path.name != "card.json" and not re.fullmatch(r"\d+\.json", path.name):
                continue
            try:
                metadata = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if isinstance(metadata, dict) and metadata.get("card_id") == card_id:
                record = card_record(metadata, path.parent, path)
                if record:
                    return {"ok": True, "record": record}
    raise ApiError("生成记录不存在", 404)


def delete_character_card(data: dict) -> dict:
    relative_path = clean_text(data.get("relative_path"), "角色卡路径", max_len=500)
    card_id = clean_text(data.get("card_id"), "角色卡编号", required=not relative_path, max_len=80)
    root = CARDS_DIR.resolve()
    if relative_path:
        target = (ROOT / relative_path).resolve()
        if root not in target.parents or target.suffix.lower() != ".png":
            raise ApiError("角色卡路径不合法", 403)
        if not target.is_file():
            raise ApiError("角色卡图片不存在", 404)
        target.unlink()
        metadata = target.with_suffix(".json")
        if metadata.is_file():
            metadata.unlink()
        for background in target.parent.glob(f"background-{target.stem}.*"):
            background.unlink()
        if target.parent.is_dir() and not any(target.parent.iterdir()) and target.parent != root:
            target.parent.rmdir()
    else:
        if not re.fullmatch(r"[A-Za-z0-9_-]+", card_id):
            raise ApiError("角色卡编号不合法")
        directory = (root / card_id).resolve()
        if root not in directory.parents or not directory.is_dir():
            raise ApiError("角色卡目录不存在", 404)
        shutil.rmtree(directory)
    return {"ok": True, "card_id": card_id}


def open_card_directory(data: dict) -> dict:
    card_id = clean_text(data.get("card_id"), "角色卡编号", max_len=80)
    relative_path = clean_text(data.get("relative_path"), "角色卡路径", max_len=500)
    if card_id and not re.fullmatch(r"[A-Za-z0-9_-]+", card_id):
        raise ApiError("角色卡编号不合法")
    CARDS_DIR.mkdir(parents=True, exist_ok=True)
    root = CARDS_DIR.resolve()
    if relative_path:
        target = (ROOT / relative_path).resolve()
        if target != root and root not in target.parents:
            raise ApiError("角色卡目录不合法", 403)
        directory = target if target.is_dir() else target.parent
    else:
        directory = (root / card_id).resolve() if card_id else root
    if directory != root and root not in directory.parents:
        raise ApiError("角色卡目录不合法", 403)
    if not directory.is_dir():
        raise ApiError("角色卡目录不存在", 404)
    if os.name == "nt":
        os.startfile(str(directory))
    elif os.environ.get("WSL_DISTRO_NAME"):
        if not shutil.which("explorer.exe") or not shutil.which("wslpath"):
            raise ApiError("未找到 Windows 资源管理器打开工具", 500)
        result = subprocess.run(["wslpath", "-w", str(directory)], capture_output=True, text=True, check=True)
        subprocess.Popen(["explorer.exe", result.stdout.strip()], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    elif shutil.which("open"):
        subprocess.Popen(["open", str(directory)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    elif shutil.which("xdg-open"):
        subprocess.Popen(["xdg-open", str(directory)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        raise ApiError("未找到系统目录打开工具", 500)
    return {"ok": True, "path": directory.relative_to(ROOT).as_posix()}


# ---------------------------------------------------------------- HTTP


class Handler(SimpleHTTPRequestHandler):
    server_version = "CharacterForgeServer/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".webp": "image/webp",
        ".json": "application/json; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
    }

    def log_message(self, fmt, *args):  # 精简日志，避免刷屏
        if "/api/" in (self.path or ""):
            log(fmt % args)

    def send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_body(self) -> dict:
        length_raw = self.headers.get("Content-Length", "0")
        try:
            length = int(length_raw)
        except ValueError:
            raise ApiError("请求长度不正确")
        if length <= 0:
            return {}
        if length > MAX_BODY:
            raise ApiError("请求体过大", 413)
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError("请求体不是合法 JSON")
        if not isinstance(data, dict):
            raise ApiError("请求体必须是 JSON 对象")
        return data

    def handle_api(self, method: str) -> bool:
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            return False
        try:
            if path == "/api/generation/providers" and method == "GET":
                book = read_providers()
                self.send_json({"ok": True, "default_id": book["default_id"], "providers": [public_provider(provider) for provider in book["providers"]]})
                return True
            if path == "/api/generation/providers" and method == "POST":
                self.send_json({"ok": True, "provider": save_provider(self.read_body())})
                return True
            if path.startswith("/api/generation/providers/"):
                provider_id = unquote(path[len("/api/generation/providers/"):])
                if provider_id.endswith("/test") and method == "POST":
                    selected_id = provider_id[:-5]
                    provider = public_provider(get_provider(selected_id, enabled=False))
                    self.send_json({"ok": True, "provider": provider, "message": "配置读取正常" if provider["has_key"] else "配置存在，但密钥未配置"})
                    return True
                if method == "PUT":
                    self.send_json({"ok": True, "provider": save_provider(self.read_body(), provider_id)})
                    return True
                if method == "DELETE":
                    self.send_json(delete_provider(provider_id))
                    return True
            if method == "GET" and path == "/api/character-card/detail":
                card_id = parse_qs(parsed.query).get("card_id", [""])[0]
                self.send_json(get_character_card(card_id))
                return True
            if method == "GET" and path == "/api/character-card/list":
                self.send_json(list_character_cards())
                return True
            if method == "DELETE" and path == "/api/character-card/delete":
                self.send_json(delete_character_card(self.read_body()))
                return True
            if method == "POST" and path == "/api/character-card/open":
                self.send_json(open_card_directory(self.read_body()))
                return True
            if method == "GET" and path == "/api/character-card/status":
                provider_id = clean_text(parse_qs(parsed.query).get("provider_id", [""])[0], "API 配置编号", max_len=60)
                provider = get_provider(provider_id, enabled=False)
                self.send_json({"ok": True, "provider": "seedream", "provider_id": provider["id"], "provider_name": provider["name"], "model": provider["model"], "tiers": provider["tiers"], "default_tier": provider["default_tier"], "credential_ref": provider["credential_ref"], "api_key_available": bool(find_api_key(provider["credential_ref"]))})
                return True
            if method == "POST" and path == "/api/character-card/generate":
                self.send_json(generate_card_image(self.read_body()))
                return True

            if method == "GET" and path == "/api/hair/taxonomy":
                book = read_data()
                styles = book.get("styles", [])
                self.send_json({
                    "ok": True,
                    "groups": book.get("groups", []),
                    "lengths": book.get("lengths", []),
                    "genders": [
                        {"id": "female", "label": "女"},
                        {"id": "male", "label": "男"},
                        {"id": "any", "label": "中性"},
                    ],
                    "tag_aliases": book.get("tag_aliases", {}),
                    "unfiltered_tags": book.get("unfiltered_tags", []),
                    "hair_colors": book.get("hair_colors", []),
                    "color_groups": book.get("color_groups", []),
                    "default_color": hair_color_lookup(book)[1],
                    "next_id": max((int(s["id"]) for s in styles), default=0) + 1,
                    "count": len(styles),
                    "template": {
                        "url": "/images/hair/modern/templates/mannequin_3view.png",
                        "exists": TEMPLATE_FILE.is_file(),
                    },
                    "model": MODEL_ID,
                    "ratio": RATIO,
                    "tier": TIER,
                    "limits": {
                        "prompt_zh": MAX_PROMPT_ZH,
                        "prompt_en_words": MAX_PROMPT_EN_WORDS,
                    },
                    "api_key_available": bool(find_api_key()),
                })
                return True

            if method == "POST" and path == "/api/hair/analyze":
                data = self.read_body()
                text = clean_text(data.get("text"), "描述", required=True)
                self.send_json({"ok": True, **analyze_text(text)})
                return True

            if method == "POST" and path in ("/api/hair/generate", "/api/hair/regenerate"):
                data = self.read_body()
                form = validate_form(data)
                book = read_data()
                colors, default_color = hair_color_lookup(book)
                color_id = clean_text(data.get("color_id"), "发色") or default_color
                color = next((item for item in colors if item.get("id") == color_id), None)
                if not color:
                    raise ApiError("发色选项不存在，请刷新页面后重新选择")
                draft_id = clean_text(data.get("draft_id"), "草稿编号") or f"d{time.strftime('%Y%m%d%H%M%S')}{uuid.uuid4().hex[:6]}"
                directory = draft_dir(draft_id)
                directory.mkdir(parents=True, exist_ok=True)
                created_at = None
                old_path = directory / "draft.json"
                if old_path.is_file():
                    try:
                        created_at = json.loads(old_path.read_text(encoding="utf-8")).get("created_at")
                    except (OSError, json.JSONDecodeError):
                        created_at = None
                draft = {"draft_id": draft_id, **form}
                draft["created_at"] = created_at or datetime.now().isoformat(timespec="seconds")
                save_draft(draft)

                original = directory / "original.png"
                thumb = directory / "thumb.webp"
                if original.exists():
                    original.unlink()
                if thumb.exists():
                    thumb.unlink()
                summary = generate_image(form["prompt_zh"], original, color)
                make_thumb(original, thumb)
                size = image_size(original)
                draft["generated_at"] = datetime.now().isoformat(timespec="seconds")
                draft["image"] = {
                    "original": "original.png",
                    "thumb": "thumb.webp",
                    "width": size[0] if size else summary.get("actual_size"),
                    "height": size[1] if size else None,
                    "bytes": original.stat().st_size,
                    "model": summary.get("model", MODEL_ID),
                    "size": summary.get("actual_size"),
                    "elapsed_s": summary.get("elapsed_s"),
                    "color_id": color.get("id"),
                    "color_name_zh": color.get("name_zh"),
                }
                save_draft(draft)
                stamp = int(time.time())
                self.send_json({
                    "ok": True,
                    "draft_id": draft_id,
                    "draft": draft,
                    "preview_url": f"/images/hair/modern/drafts/{draft_id}/thumb.webp?t={stamp}",
                    "original_url": f"/images/hair/modern/drafts/{draft_id}/original.png?t={stamp}",
                    "image": draft["image"],
                })
                return True

            if method == "DELETE" and path.startswith("/api/hair/draft/"):
                draft_id = unquote(path[len("/api/hair/draft/"):])
                directory = draft_dir(draft_id)
                if not directory.is_dir():
                    raise ApiError("草稿不存在", 404)
                shutil.rmtree(directory, ignore_errors=True)
                self.send_json({"ok": True})
                return True

            if method == "POST" and path == "/api/hair/publish":
                data = self.read_body()
                draft_id = clean_text(data.get("draft_id"), "草稿编号", required=True)
                self.send_json(publish_draft(draft_id))
                return True

            raise ApiError("接口不存在", 404)
        except ApiError as exc:
            self.send_json({"ok": False, "error": exc.message}, exc.status)
        except Exception as exc:  # 兜底，避免线程崩溃
            log(f"API error {method} {path}: {type(exc).__name__}: {exc}")
            self.send_json({"ok": False, "error": f"服务器内部错误：{type(exc).__name__}: {exc}"}, 500)
        return True

    def private_static_request(self) -> bool:
        parts = unquote(urlparse(self.path).path).split("/")
        if ".env" in parts or ".git" in parts or "providers.local.json" in parts:
            self.send_error(404)
            return True
        return False

    def do_GET(self):
        if self.private_static_request():
            return
        parsed = urlparse(self.path)
        if parsed.path == "/":
            self.send_response(302)
            self.send_header("Location", "/web/index.html")
            self.end_headers()
            return
        if self.handle_api("GET"):
            return
        super().do_GET()

    def do_POST(self):
        if self.handle_api("POST"):
            return
        self.send_error(405)

    def do_PUT(self):
        if self.handle_api("PUT"):
            return
        self.send_error(405)

    def do_DELETE(self):
        if self.handle_api("DELETE"):
            return
        self.send_error(405)

    def do_HEAD(self):
        if self.private_static_request():
            return
        super().do_HEAD()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> int:
    parser = argparse.ArgumentParser(description="CharacterForge 本地服务（含发型制作工作台）")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8899)
    args = parser.parse_args()
    httpd = Server((args.host, args.port), Handler)
    url = f"http://localhost:{args.port}/web/index.html"
    log(f"serving {ROOT} at http://{args.host}:{args.port}")
    log(f"open: {url}")
    log(f"hair studio: http://localhost:{args.port}/web/hair-studio.html")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        log("stopped")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
