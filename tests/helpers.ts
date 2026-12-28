import * as THREE from "three";
import type { IotSensor } from "../src/types.js";

/** Hat ekseni: x boyunca 0..(n-1) m, hafif yatay kurp (z) ve düşey eğim (y). */
export function trackPoint(k: number) {
  return new THREE.Vector3(k, 0.02 * k, 0.05 * k * k);
}

/**
 * n traversli sentetik üstyapı: her travers, ağırlık merkezi trackPoint(k) olan 4 köşeli bir dikdörtgen.
 * Traversler geometriye `storageOrder` sırasıyla yazılır (IFC dizilimi hat yönüyle örtüşmeyebilir).
 */
export function sleeperMesh(n: number, storageOrder: number[]) {
  const positions: number[] = [];
  for (const k of storageOrder) {
    const c = trackPoint(k);
    for (const [dx, dz] of [
      [-0.1, -1.3],
      [0.1, -1.3],
      [0.1, 1.3],
      [-0.1, 1.3],
    ] as const) {
      positions.push(c.x + dx, c.y, c.z + dz);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial());
  mesh.name = "guzergah-sleepers";
  return mesh;
}

/** 3 ray parçası, her biri hat boyunca `perRail` köşe noktası (x: 0..n-1). */
export function railMesh(n: number, perRail = 1440) {
  const positions: number[] = [];
  for (const offset of [-0.75, 0.75, 0]) {
    for (let i = 0; i < perRail; i++) {
      const k = (i / (perRail - 1)) * (n - 1);
      const c = trackPoint(k);
      positions.push(c.x, c.y + 0.2, c.z + offset);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial());
  mesh.name = "guzergah-rails";
  return mesh;
}

export function sensor(value: number | null, limits?: IotSensor["limits"]): IotSensor {
  return {
    id: "s",
    name: "s",
    groupName: "281",
    channel: "cant",
    channelLabel: "Cant",
    unit: "mm",
    value,
    status: "ok",
    position: [0, 0, 0],
    timestamps: [],
    series: [value],
    limits,
  };
}

export function rgb(color: THREE.Color) {
  return [color.r, color.g, color.b].map((v) => Math.round(v * 1000) / 1000);
}
