#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用火山方舟 Seedream 生成图片。

默认规则（由技能固定，调用方不要放宽）：

* watermark 恒为 False，无法通过参数打开；
* 分辨率档位默认 2K；
* 按目标宽高比直接向接口要尺寸（size="宽x高"），生成后不裁剪、不缩放；
* 图片一律保存到项目的 images/ 目录（--out 只给文件名时也归到 images/）；
* API Key 只从环境变量 VOLCENGINE_API_KEY 读取（进程环境缺失时回退读取 Windows 系统/用户环境变量）。

仅使用 Python 标准库，无需安装任何依赖。
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import mimetypes
import os
import re
import struct
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ENDPOINT = "https://ark.cn-beijing.volces.com/api/v3/images/generations"
ENV_NAME = "VOLCENGINE_API_KEY"
DEFAULT_MODEL = "doubao-seedream-5-0-pro-260628"
DEFAULT_TIER = "2K"

# 5.0 pro / flash 文档给出的常见比例映射（其余比例按面积推算，并对齐到 16 的倍数）
TIER_TABLES = {
    "1K": {
        "1:1": (1024, 1024),
        "4:3": (1152, 864),
        "3:4": (864, 1152),
        "16:9": (1424, 800),
        "9:16": (800, 1424),
        "3:2": (1248, 832),
        "2:3": (832, 1248),
        "21:9": (1568, 672),
    },
    "1.5K": {
        "1:1": (1536, 1536),
        "4:3": (1792, 1344),
        "3:4": (1344, 1792),
        "16:9": (2048, 1152),
        "9:16": (1152, 2048),
        "3:2": (1872, 1248),
        "2:3": (1248, 1872),
        "21:9": (2352, 1008),
    },
    "2K": {
        "1:1": (2048, 2048),
        "4:3": (2368, 1776),
        "3:4": (1776, 2368),
        "16:9": (2816, 1584),
        "9:16": (1584, 2816),
        "3:2": (2496, 1664),
        "2:3": (1664, 2496),
        "21:9": (3136, 1344),
    },
}

TIER_SIDE = {"1K": 1024, "1.5K": 1536, "2K": 2048, "3K": 3072, "4K": 4096}

# 各模型族的可选档位与总像素范围，见官方 API 文档
FAMILIES = {
    "50": {"tiers": ("1K", "1.5K", "2K"), "px": (921600, 4624220)},
    "lite": {"tiers": ("2K", "3K", "4K"), "px": (3686400, 16777216)},
    "45": {"tiers": ("2K", "4K"), "px": (3686400, 16777216)},
    "40": {"tiers": ("1K", "2K", "4K"), "px": (921600, 16777216)},
}

MIN_RATIO, MAX_RATIO = 1 / 16, 16


# ---------------------------------------------------------------- 环境与密钥


def _registry_env(name: str) -> str | None:
    """进程环境里没有时，回退读取 Windows 系统/用户环境变量（同一份变量）。"""
    if os.name != "nt":
        return None
    try:
        import winreg
    except ImportError:  # pragma: no cover
        return None
    locations = (
        ("HKLM", winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
        ("HKCU", winreg.HKEY_CURRENT_USER, "Environment"),
    )
    for _, hive, sub in locations:
        try:
            with winreg.OpenKey(hive, sub) as key:
                value, _ = winreg.QueryValueEx(key, name)
        except OSError:
            continue
        if value:
            return str(value).strip()
    return None


def resolve_api_key() -> str:
    key = (os.environ.get(ENV_NAME) or "").strip()
    source = "process env"
    if not key:
        key = _registry_env(ENV_NAME) or ""
        source = "system env"
    if not key:
        sys.exit(
            f"[seedream] 未找到环境变量 {ENV_NAME}。\n"
            f"请先设置系统环境变量 {ENV_NAME}（值为方舟 API Key），"
            "并重启 DSH 让其继承该变量。"
        )
    if key.startswith("sk-") is False and len(key) < 8:
        sys.exit(f"[seedream] {ENV_NAME} 的值看起来不完整（来自 {source}），请检查。")
    return key


# ---------------------------------------------------------------- 尺寸换算


def parse_ratio(text: str) -> tuple[float, str]:
    raw = text.strip()
    norm = raw.lower().replace("：", ":").replace("×", ":").replace("x", ":").replace("/", ":")
    try:
        if ":" in norm:
            left, right = norm.split(":", 1)
            ratio = float(left) / float(right)
        else:
            ratio = float(norm)
    except (ValueError, ZeroDivisionError):
        sys.exit(f"[seedream] 无法解析比例 {text!r}，示例：16:9、4:3、9:16、2.39:1、1.778")
    if not MIN_RATIO <= ratio <= MAX_RATIO:
        sys.exit(f"[seedream] 比例 {raw} 超出接口允许范围 1/16 ~ 16。")
    label = raw.replace("x", ":").replace("×", ":").replace("/", ":")
    return ratio, label


def parse_size(text: str) -> tuple[int, int]:
    m = re.fullmatch(r"\s*(\d+)\s*[x×*]\s*(\d+)\s*", text)
    if not m:
        sys.exit(f"[seedream] 无法解析尺寸 {text!r}，示例：2368x1776")
    return int(m.group(1)), int(m.group(2))


def model_family(model: str) -> str:
    m = model.lower()
    if "lite" in m:
        return "lite"
    if "seedream-4-5" in m:
        return "45"
    if "seedream-4-0" in m:
        return "40"
    return "50"


def _snap(value: float, step: int = 16) -> int:
    return max(step, int(round(value / step)) * step)


def size_from_area(area: float, ratio: float, px_range: tuple[int, int]) -> tuple[int, int]:
    """按目标比例与总面积推算像素，保持比例不变，只对齐到 16 的倍数。"""
    lo, hi = px_range
    w = _snap(math.sqrt(area * ratio))
    h = _snap(w / ratio)
    for _ in range(60):
        total = w * h
        if lo <= total <= hi:
            break
        factor = math.sqrt(lo / total) * 1.01 if total < lo else math.sqrt(hi / total) * 0.99
        w = _snap(w * factor)
        h = _snap(h * factor)
    return w, h


def resolve_size(ratio: float, tier: str, family: str, explicit: tuple[int, int] | None) -> tuple[int, int, str]:
    """返回 (宽, 高, 说明)。优先用调用方给的像素，其次用档位表，最后按面积推算。"""
    lo, hi = FAMILIES[family]["px"]
    if explicit is not None:
        w, h = explicit
        total = w * h
        if not lo <= total <= hi:
            sys.exit(
                f"[seedream] {w}x{h} 共 {total} 像素，超出该模型允许的 {lo} ~ {hi}。"
                "换个档位或让它自动推算。"
            )
        if not MIN_RATIO <= w / h <= MAX_RATIO:
            sys.exit(f"[seedream] {w}x{h} 的宽高比 {w / h:.4f} 超出 1/16 ~ 16。")
        return w, h, "调用方指定的像素尺寸"

    if tier in TIER_TABLES:
        best_key, best_gap = None, 1.0
        for key, (tw, th) in TIER_TABLES[tier].items():
            gap = abs((tw / th) - ratio) / ratio
            if gap < best_gap:
                best_key, best_gap = key, gap
        if best_key is not None and best_gap <= 0.01:
            w, h = TIER_TABLES[tier][best_key]
            if lo <= w * h <= hi:
                return w, h, f"{tier} 档位标准比例 {best_key}"

    base = TIER_SIDE[tier]
    w, h = size_from_area(base * base, ratio, (lo, hi))
    return w, h, f"{tier} 档位按比例推算（面积≈{base}²，对齐 16 像素）"


# ---------------------------------------------------------------- 图片尺寸读取


def image_pixel_size(path: Path) -> tuple[int, int] | None:
    data = path.read_bytes()
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24:
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            seg_len = struct.unpack(">H", data[i + 2 : i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                return w, h
            i += 2 + seg_len
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        if data[12:16] == b"VP8X":
            w = int.from_bytes(data[24:27], "little") + 1
            h = int.from_bytes(data[27:30], "little") + 1
            return w, h
    return None


# ---------------------------------------------------------------- 网络请求


def _post(endpoint: str, payload: dict, key: str, retries: int = 2, timeout: int = 180) -> dict:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {key}",
    }
    last_error = ""
    for attempt in range(retries + 1):
        request = urllib.request.Request(endpoint, data=body, method="POST", headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")[:1500]
            if exc.code < 500 and exc.code != 429:
                sys.exit(f"[seedream] 接口返回 {exc.code}：{detail}")
            last_error = f"HTTP {exc.code}：{detail}"
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = f"{type(exc).__name__}: {exc}"
        if attempt < retries:
            time.sleep(2 * (attempt + 1))
    sys.exit(f"[seedream] 请求失败（重试 {retries} 次后）：{last_error}")


def _download(url: str, target: Path, retries: int = 2, timeout: int = 180) -> None:
    last_error = ""
    for attempt in range(retries + 1):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "dsh-seedream-draw/1.0"})
            with urllib.request.urlopen(request, timeout=timeout) as response:
                target.write_bytes(response.read())
            return
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = f"{type(exc).__name__}: {exc}"
        if attempt < retries:
            time.sleep(2 * (attempt + 1))
    sys.exit(f"[seedream] 下载生成结果失败：{last_error}")


# ---------------------------------------------------------------- 主流程

# 项目根标记：从工作目录向上找最近的含其中任一项的目录
PROJECT_MARKERS = (".git", ".dsh", "AGENTS.md")
# images/ 也算：第一次出图后它就在项目根，之后从子目录调用也能认回来
PROJECT_DIR_MARKERS = ("images",)


def find_project_root(start: Path) -> tuple[Path, bool]:
    """从工作目录向上找最近的「项目根」，返回 (根目录, 是否真的识别到)。

    这样无论在项目根还是在子文件夹里调用，图片都落到同一个 images/ 下。
    用户主目录（以及 DSH 自己的 ~/.dsh）不算项目根——否则在任意位置调用都会
    把图丢进主目录，正好违反「不要写到用户主目录」的规则。
    """
    home = Path.home()
    raw = os.environ.get("DSH_HOME", "").strip()
    dsh_home = Path(raw).expanduser().resolve() if raw else home / ".dsh"

    cur = start.resolve()
    for candidate in (cur, *cur.parents):
        if candidate == home:
            continue
        for marker in PROJECT_MARKERS:
            probe = candidate / marker
            if not probe.exists():
                continue
            if marker == ".dsh" and probe.resolve() == dsh_home:
                continue
            return candidate, True
        for marker in PROJECT_DIR_MARKERS:
            probe = candidate / marker
            if probe.is_dir():
                return candidate, True
    return cur, False


def default_out_dir(project_root: Path) -> Path:
    """输出目录：SEEDREAM_OUT_DIR > <项目根>/images。"""
    raw = os.environ.get("SEEDREAM_OUT_DIR", "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return project_root / "images"


def ensure_writable_dir(path: Path) -> bool:
    """建目录并试写一个探针文件，确认真的能写。"""
    try:
        path.mkdir(parents=True, exist_ok=True)
        probe = path / f".dsh-write-test-{os.getpid()}"
        probe.write_bytes(b"")
        probe.unlink()
        return True
    except OSError:
        return False


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Seedream 出图（watermark 固定关闭，默认 2K，按比例直出、不裁剪）",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p.add_argument("--prompt", required=True, help="提示词；中文建议不超过 300 字")
    p.add_argument("--ratio", default=None, help="目标宽高比，如 16:9 / 4:3 / 9:16 / 3:2 / 21:9 / 2.39:1；默认 1:1")
    p.add_argument("--size", default=None, help="直接指定像素，如 2368x1776；与 --ratio 二选一")
    p.add_argument("--tier", default=DEFAULT_TIER, help="分辨率档位，默认 2K（5.0 pro/flash 支持 1K/1.5K/2K）")
    p.add_argument("--out", default=None, help="保存路径；只给文件名时归入输出目录（默认 <项目根>/images）")
    p.add_argument("--out-dir", default=None, help="输出目录；默认 <项目根>/images，也可用环境变量 SEEDREAM_OUT_DIR 指定")
    p.add_argument("--ref", action="append", default=None, help="参考图，可重复；本地路径或 URL 均可")
    p.add_argument("--model", default=DEFAULT_MODEL, help=f"模型 ID，默认 {DEFAULT_MODEL}")
    p.add_argument("--endpoint", default=ENDPOINT, help="方舟图像 API 地址")
    p.add_argument("--format", default="png", choices=("png", "jpeg"), help="输出格式，默认 png")
    p.add_argument("--dry-run", action="store_true", help="只打印将要发送的尺寸与请求体，不调用接口")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if args.ratio and args.size:
        sys.exit("[seedream] --ratio 与 --size 只能给一个：给了比例就不需要再指定像素。")

    family = model_family(args.model)
    supported = FAMILIES[family]["tiers"]
    if args.tier not in supported:
        sys.exit(f"[seedream] 模型 {args.model} 支持的档位是 {'/'.join(supported)}，收到 {args.tier}。")

    if args.size:
        ratio, ratio_label = None, None
        explicit = parse_size(args.size)
        ratio = explicit[0] / explicit[1]
        ratio_label = f"{explicit[0]}:{explicit[1]}"
    else:
        ratio, ratio_label = parse_ratio(args.ratio or "1:1")
        explicit = None

    width, height, how = resolve_size(ratio, args.tier, family, explicit)

    if args.prompt and len(re.findall(r"[\u4e00-\u9fff]", args.prompt)) > 300:
        print("[seedream] 提示：中文提示词超过 300 字，模型可能忽略部分细节。", file=sys.stderr)

    ext = "png" if args.format == "png" else "jpg"
    project_root, detected = find_project_root(Path.cwd())
    if not detected:
        print(
            f"[seedream] 提示：未检测到项目根（.git / .dsh / AGENTS.md），"
            f"图片将写到 {project_root / 'images'}；要改目录用 --out-dir。",
            file=sys.stderr,
        )
    out_dir = (Path(args.out_dir).expanduser().resolve()
               if args.out_dir else default_out_dir(project_root))
    if not args.dry_run and not ensure_writable_dir(out_dir):
        fallback = Path.home() / "Pictures" / "seedream"
        if not ensure_writable_dir(fallback):
            sys.exit(
                f"[seedream] 输出目录不可写：{out_dir}；备用目录也不可写：{fallback}。\n"
                "请用 --out-dir 指定一个可写目录。"
            )
        print(f"[seedream] 警告：{out_dir} 不可写，已改写到 {fallback}", file=sys.stderr)
        out_dir = fallback

    if args.out:
        target = Path(args.out).expanduser()
        if target.is_absolute():
            pass
        elif target.parent == Path("."):
            # 只给文件名：归入输出目录
            target = out_dir / target
        else:
            # 相对路径带目录：按项目根解析，保证子目录里调用也落在同一处
            target = project_root / target
    else:
        stamp = time.strftime("%Y%m%d-%H%M%S")
        safe_ratio = ratio_label.replace(":", "-").replace(".", "p")
        target = out_dir / f"seedream-{stamp}-{safe_ratio}.{ext}"
    if target.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
        target = target.with_suffix("." + ext)

    payload: dict = {
        "model": args.model,
        "prompt": args.prompt,
        "size": f"{width}x{height}",
        "response_format": "url",
        "output_format": args.format,
        "watermark": False,  # 技能规则：始终关闭水印，不提供开关
    }

    if args.ref:
        ref_limit = 10 if family == "50" else 14
        if len(args.ref) > ref_limit:
            sys.exit(f"[seedream] 该模型最多接收 {ref_limit} 张参考图，收到 {len(args.ref)} 张。")
        refs: list[str] = []
        for item in args.ref:
            if re.match(r"^https?://", item, re.I):
                refs.append(item)
                continue
            path = Path(item).expanduser()
            if not path.is_file():
                sys.exit(f"[seedream] 找不到参考图：{item}")
            if path.stat().st_size > 30 * 1024 * 1024:
                sys.exit(f"[seedream] 参考图超过 30MB：{item}")
            mime = mimetypes.guess_type(path.name)[0] or "image/png"
            if not mime.startswith("image/"):
                sys.exit(f"[seedream] 参考图不是图片格式：{item}（{mime}）")
            refs.append(f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}")
        # 1 张走单图生图（字符串），2 张以上走多图生图（数组），接口自己区分
        payload["image"] = refs[0] if len(refs) == 1 else refs

    if args.dry_run:
        preview = dict(payload)
        preview["prompt"] = (args.prompt[:60] + "…") if len(args.prompt) > 60 else args.prompt
        if "image" in preview:
            preview["image"] = f"<{len(payload['image']) if isinstance(payload['image'], list) else 1} 张参考图>"
        print(json.dumps(
            {
                "dry_run": True,
                "model": args.model,
                "tier": args.tier,
                "ratio": ratio_label,
                "size": f"{width}x{height}",
                "pixels": width * height,
                "how": how,
                "project_root": str(project_root),
                "out_dir": str(out_dir),
                "out": str(target),
                "payload": preview,
            },
            ensure_ascii=False,
            indent=2,
        ))
        return 0

    key = resolve_api_key()
    started = time.time()
    result = _post(args.endpoint, payload, key)
    elapsed = time.time() - started

    items = result.get("data") or []
    if not items:
        sys.exit(f"[seedream] 接口没有返回图片：{json.dumps(result, ensure_ascii=False)[:800]}")

    item = items[0]
    if item.get("error"):
        err = item["error"]
        sys.exit(f"[seedream] 该张图生成失败：{err.get('code')} {err.get('message')}")

    target.parent.mkdir(parents=True, exist_ok=True)
    if item.get("b64_json"):
        target.write_bytes(base64.b64decode(item["b64_json"]))
    elif item.get("url"):
        _download(item["url"], target)
    else:
        sys.exit(f"[seedream] 返回里既没有 url 也没有 b64_json：{json.dumps(item, ensure_ascii=False)[:500]}")

    actual = image_pixel_size(target)
    actual_ratio = (actual[0] / actual[1]) if actual else None
    summary = {
        "ok": True,
        "project_root": str(project_root),
        "out_dir": str(out_dir),
        "path": str(target),
        "bytes": target.stat().st_size,
        "requested_size": f"{width}x{height}",
        "actual_size": f"{actual[0]}x{actual[1]}" if actual else None,
        "requested_ratio": ratio_label,
        "actual_ratio": round(actual_ratio, 4) if actual_ratio else None,
        "ratio_error_pct": round(abs(actual_ratio - ratio) / ratio * 100, 3) if actual_ratio else None,
        "model": result.get("model", args.model),
        "tier": args.tier,
        "how": how,
        "elapsed_s": round(elapsed, 1),
        "usage": result.get("usage"),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))

    if actual and actual_ratio:
        drift = abs(actual_ratio - ratio) / ratio
        if drift > 0.02:
            print(
                f"[seedream] 警告：实际比例 {actual[0]}:{actual[1]} 与要求的 {ratio_label} 偏差 {drift * 100:.1f}%。"
                "请勿裁剪，改用 --size 指定精确像素重出。",
                file=sys.stderr,
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
