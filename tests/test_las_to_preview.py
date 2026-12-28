"""Tez Bölüm 1: TM27 nokta bulutunun (LAS) seyreltilmesi, yerel başlangıç noktasına ötelenmesi ve
Z-yukarı -> Y-yukarı dönüşümü: (x', y', z') = (x - Ox, z - Oz, -(y - Oy)).

Gerekli: numpy. laspy bu test için gerekmez (yerine küçük sentetik bir okuyucu konur).
Çalıştırma: npm run test:python
"""

import importlib.util
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path

try:
    import numpy as np
except ImportError:  # pragma: no cover
    np = None

SCRIPT = Path(__file__).resolve().parents[1] / "src" / "01-onisleme" / "las_to_preview.py"


class FakeChunk:
    def __init__(self, x, y, z, rgb):
        self.x, self.y, self.z = x, y, z
        self.red, self.green, self.blue = rgb

    def __len__(self):
        return len(self.x)


class FakeReader:
    """laspy.open(...) yerine: TM27 değerlerinde, 16 bit renkli noktalar, 2 parça halinde."""

    def __init__(self, points):
        self.points = points
        dims = ["X", "Y", "Z", "red", "green", "blue"]
        self.header = types.SimpleNamespace(
            point_count=len(points), point_format=types.SimpleNamespace(dimension_names=dims)
        )

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def chunk_iterator(self, size):
        half = len(self.points) // 2
        for part in (self.points[:half], self.points[half:]):
            p = np.asarray(part, dtype=np.float64)
            rgb = (p[:, 3], p[:, 4], p[:, 5])
            yield FakeChunk(p[:, 0], p[:, 1], p[:, 2], rgb)


def load_script(points):
    stub = types.ModuleType("laspy")
    stub.open = lambda path: FakeReader(points)
    sys.modules["laspy"] = stub
    spec = importlib.util.spec_from_file_location("las_to_preview", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@unittest.skipIf(np is None, "numpy gerekli")
class LasPreviewTest(unittest.TestCase):
    POINTS = [
        # x (doğu), y (kuzey), z (kot), r, g, b (16 bit)
        [595085.28, 4419201.12, 45.94, 65535, 0, 0],
        [595095.28, 4419221.12, 48.94, 0, 65535, 0],
        [595105.28, 4419211.12, 46.94, 0, 0, 65535],
        [595090.28, 4419206.12, 47.44, 32768, 32768, 32768],
    ]

    def run_script(self, target=None):
        m = load_script(self.POINTS)
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            m.SRC = tmp / "nokta_bulutu.las"
            m.SRC.write_bytes(b"")
            m.OUT_DIR = tmp
            if target:
                m.TARGET = target
            m.main()
            meta = json.loads((tmp / "preview.json").read_text(encoding="utf-8"))
            packed = np.fromfile(tmp / "preview.bin", dtype=np.float32).reshape(-1, 6)
        return meta, packed

    def test_origin_is_cloud_minimum(self):
        meta, _ = self.run_script()
        np.testing.assert_allclose(meta["origin"], [595085.28, 4419201.12, 45.94])
        self.assertTrue(meta["yUp"])
        self.assertEqual(meta["stride"], 6)

    def test_z_up_to_y_up(self):
        _, packed = self.run_script()
        xyz = packed[:, :3]
        np.testing.assert_allclose(xyz[0], [0.0, 0.0, 0.0], atol=1e-3)
        # Doğuya 10 m, kuzeye 20 m, 3 m yukarı -> (10, 3, -20)
        np.testing.assert_allclose(xyz[1], [10.0, 3.0, -20.0], atol=1e-3)
        np.testing.assert_allclose(xyz[2], [20.0, 1.0, -10.0], atol=1e-3)

    def test_colors_normalized_to_unit_range(self):
        _, packed = self.run_script()
        np.testing.assert_allclose(packed[0, 3:], [1.0, 0.0, 0.0], atol=1e-6)
        np.testing.assert_allclose(packed[3, 3:], [0.5, 0.5, 0.5], atol=1e-4)

    def test_thinning_to_target(self):
        meta, packed = self.run_script(target=2)
        self.assertEqual(meta["count"], 2)
        self.assertEqual(len(packed), 2)


if __name__ == "__main__":
    unittest.main()
