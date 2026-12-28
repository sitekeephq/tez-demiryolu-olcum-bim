"""Tez Bölüm 1: TM27 koordinatlarının yerel başlangıç noktasına ötelenmesi ve Z-yukarı -> Y-yukarı dönüşümü.

(x', y', z') = (x - Ox, z - Oz, -(y - Oy)),  O = (595085,28; 4419201,12; 45,94)

Gerekli: numpy. IfcOpenShell bu test için gerekmez (yerine boş modül konur).
Çalıştırma: npm run test:python  (ya da: python3 -m unittest discover -s tests -p 'test_*.py')
"""

import importlib.util
import sys
import types
import unittest
from pathlib import Path

try:
    import numpy as np
except ImportError:  # pragma: no cover
    np = None

SCRIPT = Path(__file__).resolve().parents[1] / "src" / "01-onisleme" / "ifc_to_mesh.py"


def load_script():
    stub = types.ModuleType("ifcopenshell")
    stub.geom = types.ModuleType("ifcopenshell.geom")
    sys.modules.setdefault("ifcopenshell", stub)
    sys.modules.setdefault("ifcopenshell.geom", stub.geom)
    spec = importlib.util.spec_from_file_location("ifc_to_mesh", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@unittest.skipIf(np is None, "numpy gerekli")
class ToLocalTest(unittest.TestCase):
    def setUp(self):
        self.m = load_script()

    def test_origin(self):
        np.testing.assert_allclose(self.m.ORIGIN, [595085.28, 4419201.12, 45.94])

    def test_origin_maps_to_scene_zero(self):
        local = self.m.to_local(np.array([[595085.28, 4419201.12, 45.94]], dtype=np.float64))
        np.testing.assert_allclose(local, [[0.0, 0.0, 0.0]], atol=1e-3)

    def test_axes(self):
        # Doğuya 10 m, kuzeye 20 m, 3 m yukarı.
        local = self.m.to_local(np.array([[595095.28, 4419221.12, 48.94]], dtype=np.float64))
        # x' = x - Ox,  y' = z - Oz (yukarı),  z' = -(y - Oy)
        np.testing.assert_allclose(local, [[10.0, 3.0, -20.0]], atol=1e-3)

    def test_float32_precision_kept_near_origin(self):
        # Büyük TM27 değerleri doğrudan float32'ye çevrilseydi santimetre altı ayrıntı kaybolurdu;
        # önce ötelendiği için 1 mm fark korunur.
        a = self.m.to_local(np.array([[595100.000, 4419200.0, 46.0]], dtype=np.float64))
        b = self.m.to_local(np.array([[595100.001, 4419200.0, 46.0]], dtype=np.float64))
        self.assertAlmostEqual(float(b[0, 0] - a[0, 0]), 0.001, places=5)


if __name__ == "__main__":
    unittest.main()
