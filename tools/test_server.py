#!/usr/bin/env python3
import base64
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import hair_studio_server as server


class CharacterCardServerTest(unittest.TestCase):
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

    def test_single_generation_call_with_background(self):
        with tempfile.TemporaryDirectory() as temp:
            server.CARDS_DIR = Path(temp)
            calls = []

            def fake_run(command, **kwargs):
                calls.append(command)
                target = Path(command[command.index("--out") + 1])
                target.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 24)
                return type("Result", (), {"returncode": 0, "stdout": json.dumps({"model": server.MODEL_ID, "actual_size": "16x16"}), "stderr": ""})()

            background = "data:image/png;base64," + base64.b64encode(b"small-background").decode("ascii")
            payload = {
                "prompt": "one character card",
                "aspect_ratio": "16:9",
                "layout_id": "five_panel",
                "layout_name": "AI剧五视图角色卡",
                "panels": [{"view_id": "head_front", "x": 0, "y": 0, "w": 0.3, "h": 0.5}],
                "background_image": background,
            }
            with patch.object(server, "find_api_key", return_value="test-key"), \
                 patch.object(server.subprocess, "run", side_effect=fake_run), \
                 patch.object(server, "image_size", return_value=(16, 16)):
                result = server.generate_card_image(payload)
            self.assertEqual(len(calls), 1)
            self.assertIn("16:9", calls[0])
            self.assertIn("--ref", calls[0])
            self.assertTrue(result["ok"])
            self.assertEqual(result["layout_id"], "five_panel")
            self.assertEqual(result["image"]["width"], 16)
            self.assertEqual(result["background_file"], "background.png")
            metadata = json.loads((Path(temp) / result["card_id"] / "card.json").read_text(encoding="utf-8"))
            self.assertEqual(metadata["panels"][0]["view_id"], "head_front")
            self.assertEqual(metadata["aspect_ratio"], "16:9")


if __name__ == "__main__":
    unittest.main()
