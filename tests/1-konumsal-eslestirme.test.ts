/**
 * Tez Bölüm 1: BIM modeli ile ölçüm verilerinin konumsal eşleştirilmesi.
 * Ck ağırlık merkezleri, en uzak iki uç + en yakın komşu zincirleme, yay uzunluğu ve LERP + Δy = 0,45 m.
 */
import * as THREE from "three";
import { extractTrackPath, pointOnTrackPath, sleeperMeshLayout } from "../src/02-hat-ekseni/ifcMesh.js";
import { placeSensorsOnPath } from "../src/03-olcum-eslestirme/dataView.js";
import { sleeperMesh, trackPoint } from "./helpers.js";

const N = 12;
/** IFC'deki karışık eleman dizilimi. */
const SHUFFLED = [7, 0, 11, 3, 9, 1, 5, 10, 2, 8, 4, 6];

describe("Ck = (1/m) · Σ vk,j : travers ağırlık merkezleri", () => {
  it("her traversin köşe noktalarının aritmetik ortalaması", () => {
    const layout = sleeperMeshLayout(sleeperMesh(N, SHUFFLED), N);
    expect(layout.count).toBe(N);
    expect(layout.vertsPer).toBe(4);
    SHUFFLED.forEach((k, stored) => {
      const c = layout.centroids[stored]!;
      const expected = trackPoint(k);
      expect(c.x).toBeCloseTo(expected.x, 5);
      expect(c.y).toBeCloseTo(expected.y, 5);
      expect(c.z).toBeCloseTo(expected.z, 5);
    });
  });
});

describe("en uzak iki uç travers + en yakın komşu zincirleme", () => {
  it("karışık dizilimdeki traversleri hat boyunca sıralar", () => {
    const layout = sleeperMeshLayout(sleeperMesh(N, SHUFFLED), N);
    const alongTrack = layout.order.map((stored) => SHUFFLED[stored]);
    const ascending = [...Array(N).keys()];
    // Başlangıç ucu, en uzak çiftin hangi ucunun önce geldiğine bağlıdır; sıra iki yönden biri olmalı.
    expect([ascending, [...ascending].reverse()]).toContainEqual(alongTrack);
  });

  it("hat ekseni P, model kökünden de aynı sırayla çıkarılır", () => {
    const root = new THREE.Group();
    root.add(sleeperMesh(N, SHUFFLED));
    root.userData.ifcMeta = { counts: { sleepers: N } };
    const path = extractTrackPath(root);
    expect(path).toHaveLength(N);
    const xs = path.map((p) => Math.round(p.x));
    expect([[...Array(N).keys()], [...Array(N).keys()].reverse()]).toContainEqual(xs);
  });
});

describe("yay uzunluğu parametrizasyonu ve doğrusal interpolasyon", () => {
  const path = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 0, 0), new THREE.Vector3(10, 0, 10)];

  it("Q(t) = pk−1 + u · (pk − pk−1): Ltoplam = 20 m üzerinde", () => {
    expect(pointOnTrackPath(path, 0).toArray()).toEqual([0, 0, 0]);
    expect(pointOnTrackPath(path, 0.25).toArray()).toEqual([5, 0, 0]);
    expect(pointOnTrackPath(path, 0.5).toArray()).toEqual([10, 0, 0]);
    expect(pointOnTrackPath(path, 0.75).toArray()).toEqual([10, 0, 5]);
    expect(pointOnTrackPath(path, 1).toArray()).toEqual([10, 0, 10]);
  });

  it("ölçüm noktaları si = 1000 · km + metre sırasıyla, ti = i/(M−1) ve Δy = 0,45 m ile yerleşir", () => {
    const at = (km: number, metre: number) => ({ name: "", groupName: String(km), km, metre, location: { x: 0, y: 0, z: 0 } });
    // Kayıtlar karışık sırada gelir; yerleşim hat konumuna (km, metre) göre yapılır.
    const sensors = new Map([
      ["c", at(281, 50.5)],
      ["a", at(281, 50)],
      ["e", at(281, 51.5)],
      ["b", at(281, 50.25)],
      ["d", at(281, 51)],
    ]);
    const placed = placeSensorsOnPath(sensors, path);
    const loc = (id: string) => {
      const p = placed.get(id)!.location;
      return [p.x, Number(p.y.toFixed(2)), p.z];
    };
    expect(loc("a")).toEqual([0, 0.45, 0]); // t = 0
    expect(loc("b")).toEqual([5, 0.45, 0]); // t = 0,25 → d = 5 m
    expect(loc("c")).toEqual([10, 0.45, 0]); // t = 0,5 → d = 10 m
    expect(loc("d")).toEqual([10, 0.45, 5]); // t = 0,75 → d = 15 m (ikinci segment, u = 0,5)
    expect(loc("e")).toEqual([10, 0.45, 10]); // t = 1
  });
});
