#!/usr/bin/env python3
import base64
import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import server


class CharacterCardServerTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=server.ROOT / "images")
        self.root = Path(self.temp.name)
        server.CARDS_DIR = self.root / "cards"
        server.ENV_FILE = self.root / ".env"
        server.PROVIDERS_FILE = self.root / "config" / "providers.local.json"

    def tearDown(self):
        self.temp.cleanup()

    def test_clean_panels(self):
        panels = server.clean_panels([
            {"view_id": "head_front", "reference_role": "face_identity", "x": 0, "y": 0, "w": 0.3, "h": 0.5},
            {"view_id": "full_back", "x": 0.7, "y": 0, "w": 0.3, "h": 1},
        ])
        self.assertEqual(len(panels), 2)
        self.assertEqual(panels[0]["reference_role"], "face_identity")
        with self.assertRaises(server.ApiError):
            server.clean_panels([{"view_id": "bad", "x": 0.8, "y": 0, "w": 0.4, "h": 1}])
        with self.assertRaises(server.ApiError):
            server.clean_panels([{"view_id": "bad id", "x": 0, "y": 0, "w": 1, "h": 1}])

    def payload(self, **overrides):
        background = "data:image/png;base64," + base64.b64encode(b"small-background").decode("ascii")
        data = {
            "prompt": "one character card",
            "aspect_ratio": "16:9",
            "layout_id": "five_panel",
            "layout_name": "AI剧五视图角色卡",
            "panels": [{"view_id": "head_front", "x": 0, "y": 0, "w": 0.3, "h": 0.5}],
            "background_image": background,
            "character_group": "20岁_年轻女性_惊艳_狐系",
            "character_state": {"age": 20, "layout": "five_panel", "selected": {"eye_shape": "almond"}},
            "tier": "1.5K",
        }
        data.update(overrides)
        return data

    def test_generation_uses_group_number_endpoint_and_metadata(self):
        calls = []

        def fake_run(command, **kwargs):
            calls.append(command)
            target = Path(command[command.index("--out") + 1])
            target.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 24)
            return type("Result", (), {"returncode": 0, "stdout": json.dumps({"model": server.MODEL_ID, "actual_size": "16x16"}), "stderr": ""})()

        with patch.object(server, "find_api_key", return_value="test-key"), \
             patch.object(server.subprocess, "run", side_effect=fake_run), \
             patch.object(server, "image_size", return_value=(16, 16)):
            first = server.generate_card_image(self.payload())
            second = server.generate_card_image(self.payload(background_image="", tier="2K"))

        self.assertEqual(len(calls), 2)
        self.assertIn("16:9", calls[0])
        self.assertIn("--ref", calls[0])
        self.assertIn("1.5K", calls[0])
        self.assertIn("--endpoint", calls[0])
        self.assertEqual(calls[0][calls[0].index("--endpoint") + 1], server.default_provider()["base_url"])
        self.assertEqual(first["number"], 1)
        self.assertEqual(second["number"], 2)
        self.assertEqual(first["background_file"], "background-001.png")
        self.assertIsNone(second["background_file"])
        group = server.CARDS_DIR / "20岁_年轻女性_惊艳_狐系"
        self.assertTrue((group / "001.png").is_file())
        self.assertTrue((group / "001.json").is_file())
        self.assertTrue((group / "002.png").is_file())
        self.assertFalse((group / first["card_id"]).exists())
        self.assertNotIn("--ref", calls[1])
        metadata = json.loads((group / "001.json").read_text(encoding="utf-8"))
        self.assertEqual(metadata["panels"][0]["view_id"], "head_front")
        self.assertEqual(metadata["aspect_ratio"], "16:9")
        self.assertEqual(metadata["image"]["tier"], "1.5K")
        self.assertEqual(metadata["character_state"]["selected"]["eye_shape"], "almond")
        self.assertEqual(metadata["relative_path"].replace("\\", "/").split("/")[-2:], ["20岁_年轻女性_惊艳_狐系", "001.png"])
        with self.assertRaises(server.ApiError):
            server.generate_card_image(self.payload(tier="3K"))
        with self.assertRaises(server.ApiError):
            server.generate_card_image(self.payload(character_state="not-an-object"))

    def test_failed_generation_cleans_reserved_files(self):
        failed = type("Result", (), {"returncode": 1, "stdout": "", "stderr": "failed"})()
        with patch.object(server, "find_api_key", return_value="test-key"), \
             patch.object(server.subprocess, "run", return_value=failed):
            with self.assertRaises(server.ApiError):
                server.generate_card_image(self.payload())
        group = server.CARDS_DIR / "20岁_年轻女性_惊艳_狐系"
        self.assertEqual(list(group.iterdir()), [])

    def test_card_number_reservation_is_concurrent(self):
        with ThreadPoolExecutor(max_workers=6) as pool:
            allocated = list(pool.map(lambda _: server.allocate_card_path("并发角色"), range(12)))
        names = [target.name for _, target, _ in allocated]
        self.assertEqual(sorted(names), [f"{number:03d}.png" for number in range(1, 13)])
        for _, target, _ in allocated:
            target.unlink()

    def test_safe_group_name(self):
        self.assertEqual(server.safe_group_name(" 20岁 / 狐系：惊艳 "), "20岁_狐系：惊艳")
        self.assertEqual(server.safe_group_name("../.."), "未命名角色")
        self.assertLessEqual(len(server.safe_group_name("角" * 120)), 80)
        with self.assertRaises(server.ApiError):
            server.safe_group_name("角" * 121)

    def test_env_atomic_write(self):
        server.ENV_FILE.write_text("# local settings\nVOLCENGINE_API_KEY=main-secret\n", encoding="utf-8")
        server.write_env_value("SECONDARY_API_KEY", "secondary-secret")
        self.assertEqual(server.read_env_value("SECONDARY_API_KEY"), "secondary-secret")
        server.write_env_value("SECONDARY_API_KEY", "updated-secret")
        self.assertEqual(server.read_env_value("SECONDARY_API_KEY"), "updated-secret")
        self.assertIn("# local settings", server.ENV_FILE.read_text(encoding="utf-8"))
        server.write_env_value("SECONDARY_API_KEY", "")
        self.assertEqual(server.read_env_value("SECONDARY_API_KEY"), "")
        self.assertEqual(server.read_env_value("VOLCENGINE_API_KEY"), "main-secret")
        self.assertFalse(list(self.root.glob(".env.tmp.*")))
        with self.assertRaises(server.ApiError):
            server.write_env_value("bad-name", "value")
        with self.assertRaises(server.ApiError):
            server.write_env_value("VALID_NAME", "line1\nline2")

    def test_provider_crud_default_and_secret_handling(self):
        server.write_env_value("VOLCENGINE_API_KEY", "main-secret")
        created = server.save_provider({
            "name": "备用账号", "model": server.MODEL_ID, "base_url": "https://example.com/v1/images",
            "tiers": "1K,2K", "default_tier": "1K", "api_key": "secondary-secret", "make_default": True,
        })
        provider_id = created["id"]
        self.assertNotEqual(created["credential_ref"], "VOLCENGINE_API_KEY")
        self.assertEqual(server.read_env_value(created["credential_ref"]), "secondary-secret")
        self.assertEqual(server.read_env_value("VOLCENGINE_API_KEY"), "main-secret")
        self.assertNotIn("secondary-secret", json.dumps(created))
        self.assertNotIn("api_key", created)
        self.assertEqual(server.read_providers()["default_id"], provider_id)

        updated = server.save_provider({"name": "备用账号二", "api_key": ""}, provider_id)
        self.assertEqual(updated["name"], "备用账号二")
        self.assertEqual(server.read_env_value(created["credential_ref"]), "secondary-secret")
        self.assertEqual(server.ENV_FILE.stat().st_mode & 0o777, 0o600)
        self.assertFalse(list(self.root.glob(".env.tmp.*")))

        deleted = server.delete_provider(provider_id)
        self.assertEqual(deleted["default_id"], server.DEFAULT_PROVIDER_ID)
        self.assertEqual(server.read_env_value(created["credential_ref"]), "")
        self.assertEqual(server.read_env_value("VOLCENGINE_API_KEY"), "main-secret")
        self.assertEqual(len(server.read_providers()["providers"]), 1)
        with self.assertRaises(server.ApiError):
            server.delete_provider(server.DEFAULT_PROVIDER_ID)

    def test_provider_validation(self):
        with self.assertRaises(server.ApiError):
            server.save_provider({"name": "不安全", "base_url": "https://example.com", "model": "m", "tiers": "1K", "default_tier": "1K", "credential_ref": "bad-name"})
        with self.assertRaises(server.ApiError):
            server.save_provider({"name": "不安全", "base_url": "http://example.com", "model": "m", "tiers": "1K", "default_tier": "1K"})
        with self.assertRaises(server.ApiError):
            server.save_provider({"name": "不支持", "base_url": "https://example.com", "model": "m", "tiers": "3K", "default_tier": "3K"})

    def test_new_and_legacy_record_listing_and_delete(self):
        legacy = server.CARDS_DIR / "clegacy"
        legacy.mkdir(parents=True)
        (legacy / "original.png").write_bytes(b"legacy")
        (legacy / "card.json").write_text(json.dumps({"card_id": "clegacy", "created_at": "2026-01-01", "prompt": "private prompt"}), encoding="utf-8")
        current = server.CARDS_DIR / "20岁_狐系"
        current.mkdir(parents=True)
        (current / "001.png").write_bytes(b"current")
        (current / "001.json").write_text(json.dumps({"card_id": "cnew", "created_at": "2026-01-02", "number": 1, "panels": [], "character_state": {"age": 20, "hairStyle": "19"}}), encoding="utf-8")
        (current / "002.json").write_text(json.dumps({"card_id": "missing"}), encoding="utf-8")

        records = server.list_character_cards()["records"]
        self.assertEqual([item["card_id"] for item in records], ["cnew", "clegacy"])
        self.assertTrue(records[0]["relative_path"].endswith("/20岁_狐系/001.png"))
        self.assertTrue(records[1]["relative_path"].endswith("/clegacy/original.png"))
        self.assertTrue(all("prompt" not in item and "character_state" not in item for item in records))
        detail = server.get_character_card("cnew")["record"]
        self.assertEqual(detail["character_state"]["hairStyle"], "19")
        self.assertEqual(server.get_character_card("clegacy")["record"]["prompt"], "private prompt")
        with self.assertRaises(server.ApiError):
            server.get_character_card("missing")

        (current / "002.json").unlink()
        server.delete_character_card({"relative_path": records[0]["relative_path"]})
        self.assertFalse(current.exists())
        server.delete_character_card({"card_id": "clegacy"})
        self.assertFalse(legacy.exists())
        with self.assertRaises(server.ApiError):
            server.delete_character_card({"relative_path": "images/outside.png"})

    def test_http_provider_routes_and_private_files(self):
        httpd = server.Server(("127.0.0.1", 0), server.Handler)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{httpd.server_address[1]}"

        def request(method, route, payload=None):
            body = json.dumps(payload).encode("utf-8") if payload is not None else None
            req = urllib.request.Request(base + route, data=body, method=method, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=5) as response:
                return response.status, json.loads(response.read().decode("utf-8"))

        try:
            with patch.object(server, "find_api_key", side_effect=lambda name="VOLCENGINE_API_KEY": server.read_env_value(name) or None):
                status, created = request("POST", "/api/generation/providers", {"name": "HTTP 配置", "api_key": "route-secret"})
                self.assertEqual(status, 200)
                provider_id = created["provider"]["id"]
                self.assertNotIn("route-secret", json.dumps(created))
                _, updated = request("PUT", f"/api/generation/providers/{provider_id}", {"name": "HTTP 已修改", "make_default": True})
                self.assertEqual(updated["provider"]["name"], "HTTP 已修改")
                _, listed = request("GET", "/api/generation/providers")
                self.assertEqual(listed["default_id"], provider_id)
                self.assertNotIn("route-secret", json.dumps(listed))
                _, deleted = request("DELETE", f"/api/generation/providers/{provider_id}")
                self.assertTrue(deleted["ok"])
            for route in ("/.env", "/config/providers.local.json"):
                with self.assertRaises(urllib.error.HTTPError) as caught:
                    urllib.request.urlopen(base + route, timeout=5)
                self.assertEqual(caught.exception.code, 404)
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join(timeout=5)

    def test_open_card_directory(self):
        (server.CARDS_DIR / "card1").mkdir(parents=True)
        opened = []
        with patch.dict(os.environ, {"WSL_DISTRO_NAME": "Ubuntu"}), \
             patch.object(server.shutil, "which", side_effect=lambda name: f"/usr/bin/{name}"), \
             patch.object(server.subprocess, "run", return_value=type("Result", (), {"stdout": "D:\\cards\\card1\n"})()), \
             patch.object(server.subprocess, "Popen", side_effect=lambda command, **kwargs: opened.append(command)):
            result = server.open_card_directory({"card_id": "card1"})
            root_result = server.open_card_directory({})
        self.assertTrue(result["ok"])
        self.assertTrue(result["path"].endswith("/cards/card1"))
        self.assertTrue(root_result["path"].endswith("/cards"))
        self.assertEqual(opened, [["explorer.exe", "D:\\cards\\card1"], ["explorer.exe", "D:\\cards\\card1"]])
        with self.assertRaises(server.ApiError):
            server.open_card_directory({"card_id": "../outside"})


if __name__ == "__main__":
    unittest.main()
