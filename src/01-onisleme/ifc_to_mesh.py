#!/usr/bin/env python3
"""Güzergah IFC -> travers / ray mesh (ifcopenshell)."""

from __future__ import annotations

import json
import multiprocessing
from pathlib import Path

import ifcopenshell
import ifcopenshell.geom
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "scans" / "guzergah_2.ifc"
OUT = ROOT / "public" / "scans"
ORIGIN = np.array([595085.28, 4419201.12, 45.94], dtype=np.float64)


def to_local(xyz: np.ndarray) -> np.ndarray:
    local = np.empty_like(xyz, dtype=np.float32)
    local[:, 0] = (xyz[:, 0] - ORIGIN[0]).astype(np.float32)
    local[:, 1] = (xyz[:, 2] - ORIGIN[2]).astype(np.float32)
    local[:, 2] = (-(xyz[:, 1] - ORIGIN[1])).astype(np.float32)
    return local


def pack(local: np.ndarray) -> np.ndarray:
    v0, v1, v2 = local[0::3], local[1::3], local[2::3]
    normals = np.cross(v1 - v0, v2 - v0)
    inv = np.linalg.norm(normals, axis=1, keepdims=True)
    inv[inv < 1e-8] = 1
    nrm = np.repeat((normals / inv).astype(np.float32), 3, axis=0)
    packed = np.empty(len(local) * 6, dtype=np.float32)
    packed[0::6] = local[:, 0]
    packed[1::6] = local[:, 1]
    packed[2::6] = local[:, 2]
    packed[3::6] = nrm[:, 0]
    packed[4::6] = nrm[:, 1]
    packed[5::6] = nrm[:, 2]
    return packed


def write_part(name: str, chunks: list[np.ndarray]) -> dict | None:
    if not chunks:
        return None
    xyz = np.concatenate(chunks, axis=0)
    local = to_local(xyz)
    packed = pack(local)
    path = OUT / f"guzergah-{name}.bin"
    packed.tofile(path)
    return {
        "file": path.name,
        "triangles": int(len(local) / 3),
        "vertices": int(len(local)),
        "bbox": {"min": local.min(axis=0).tolist(), "max": local.max(axis=0).tolist()},
        "bytes": path.stat().st_size,
    }


def kind_of(name: str) -> str:
    text = name.lower()
    if "baluster" in text or "track_tile" in text or "travers" in text:
        return "sleepers"
    return "rails"


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"IFC yok: {SRC}")
    print(f"Açılıyor {SRC}")
    ifc = ifcopenshell.open(str(SRC))
    settings = ifcopenshell.geom.settings()
    try:
        settings.set("use-world-coords", True)
    except Exception:
        settings.set(settings.USE_WORLD_COORDS, True)

    names = {p.GlobalId: (p.Name or "") + " " + (p.ObjectType or "") for p in ifc.by_type("IfcProduct")}
    iterator = ifcopenshell.geom.iterator(settings, ifc, max(1, multiprocessing.cpu_count() - 1))
    buckets: dict[str, list[np.ndarray]] = {"sleepers": [], "rails": []}
    counts = {"sleepers": 0, "rails": 0}
    if not iterator.initialize():
        raise SystemExit("geometri yok")

    while True:
        shape = iterator.get()
        geom = shape.geometry
        verts = np.asarray(geom.verts, dtype=np.float64).reshape(-1, 3)
        faces = np.asarray(geom.faces, dtype=np.int64).reshape(-1, 3)
        guid = getattr(shape, "guid", "") or ""
        name = names.get(guid, "") or getattr(shape, "name", "") or ""
        kind = kind_of(name)
        if len(verts) and len(faces):
            buckets[kind].append(verts[faces].reshape(-1, 3))
            counts[kind] += 1
        if sum(counts.values()) % 200 == 0:
            print(f"  {counts}", flush=True)
        if not iterator.next():
            break

    parts = {key: write_part(key, chunks) for key, chunks in buckets.items()}
    meta = {
        "source": SRC.name,
        "origin": ORIGIN.tolist(),
        "yUp": True,
        "stride": 6,
        "counts": counts,
        "parts": {k: v for k, v in parts.items() if v},
    }
    (OUT / "guzergah-mesh.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("Yazıldı", json.dumps(meta["parts"], indent=2))


if __name__ == "__main__":
    main()
