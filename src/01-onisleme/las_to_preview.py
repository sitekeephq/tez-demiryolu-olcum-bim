#!/usr/bin/env python3
"""1.4GB LAS -> seyreltilmiş xyzrgb bin (tarayıcı için)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import laspy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "scans" / "nokta_bulutu.las"
OUT_DIR = ROOT / "public" / "scans"
TARGET = 1_200_000


def main() -> None:
    if not SRC.exists():
        sys.exit(f"LAS yok: {SRC}")

    print(f"Okunuyor: {SRC} ({SRC.stat().st_size / 1e9:.2f} GB)")
    xs: list[np.ndarray] = []
    ys: list[np.ndarray] = []
    zs: list[np.ndarray] = []
    rs: list[np.ndarray] = []
    gs: list[np.ndarray] = []
    bs: list[np.ndarray] = []
    total = 0
    kept = 0

    with laspy.open(SRC) as reader:
        count = int(reader.header.point_count)
        step = max(1, count // TARGET)
        print(f"Nokta: {count:,}  adım: {step}")
        dims = set(reader.header.point_format.dimension_names)
        has_color = {"red", "green", "blue"} <= dims

        for chunk in reader.chunk_iterator(500_000):
            n = len(chunk)
            idx = np.arange(0, n, step)
            xs.append(np.asarray(chunk.x[idx], dtype=np.float64))
            ys.append(np.asarray(chunk.y[idx], dtype=np.float64))
            zs.append(np.asarray(chunk.z[idx], dtype=np.float64))
            if has_color:
                rs.append(np.asarray(chunk.red[idx], dtype=np.float32))
                gs.append(np.asarray(chunk.green[idx], dtype=np.float32))
                bs.append(np.asarray(chunk.blue[idx], dtype=np.float32))
            total += n
            kept += len(idx)
            print(f"  {total:,} / {count:,}  tutuldu {kept:,}", flush=True)

    x = np.concatenate(xs)
    y = np.concatenate(ys)
    z = np.concatenate(zs)
    if kept > TARGET:
        pick = np.linspace(0, kept - 1, TARGET, dtype=np.int64)
        x, y, z = x[pick], y[pick], z[pick]
        if rs:
            r = np.concatenate(rs)[pick]
            g = np.concatenate(gs)[pick]
            b = np.concatenate(bs)[pick]
        else:
            r = g = b = None
    elif rs:
        r = np.concatenate(rs)
        g = np.concatenate(gs)
        b = np.concatenate(bs)
    else:
        r = g = b = None

    origin = [float(x.min()), float(y.min()), float(z.min())]
    # Z-up (LAS) -> Y-up (Three.js): (x, z, -y)
    px = (x - origin[0]).astype(np.float32)
    py = (z - origin[2]).astype(np.float32)
    pz = (-(y - origin[1])).astype(np.float32)

    if r is None:
        t = (py - py.min()) / max(float(py.max() - py.min()), 1e-6)
        cr = (0.23 + 0.73 * t).astype(np.float32)
        cg = (0.51 * (1 - t) + 0.37 * t).astype(np.float32)
        cb = (0.95 * (1 - t) + 0.05 * t).astype(np.float32)
    else:
        scale = 1.0 / 65535.0 if float(r.max()) > 255 else 1.0 / 255.0
        cr = (r * scale).astype(np.float32)
        cg = (g * scale).astype(np.float32)
        cb = (b * scale).astype(np.float32)

    n = len(px)
    packed = np.empty(n * 6, dtype=np.float32)
    packed[0::6] = px
    packed[1::6] = py
    packed[2::6] = pz
    packed[3::6] = cr
    packed[4::6] = cg
    packed[5::6] = cb

    bin_path = OUT_DIR / "preview.bin"
    meta_path = OUT_DIR / "preview.json"
    packed.tofile(bin_path)

    meta = {
        "source": SRC.name,
        "count": n,
        "origin": origin,
        "bbox": {
            "min": [float(px.min()), float(py.min()), float(pz.min())],
            "max": [float(px.max()), float(py.max()), float(pz.max())],
        },
        "lasBbox": {
            "min": [float(x.min()), float(y.min()), float(z.min())],
            "max": [float(x.max()), float(y.max()), float(z.max())],
        },
        "yUp": True,
        "stride": 6,
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Yazıldı {bin_path} ({bin_path.stat().st_size / 1e6:.1f} MB)  {n:,} nokta")
    print("LAS bbox", meta["lasBbox"])


if __name__ == "__main__":
    main()
