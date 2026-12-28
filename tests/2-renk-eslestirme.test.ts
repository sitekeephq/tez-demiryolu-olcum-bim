/**
 * Tez Bölüm 2: ölçüm değerlerinin ray ve travers yüzeylerine renk olarak aktarılması.
 * EN 13848-5 sınır renkleri, %10 pay ile normalizasyon, 4 bölgeli ısı haritası, travers ve 360 ray segmenti.
 */
import * as THREE from "three";
import {
  applyTrackHeatmap,
  colorFromMeasurement,
  heatmapRange,
  valueToHeatColor,
} from "../src/04-renk-esleme/trackHeatmap.js";
import { statusFromLimits } from "../src/types.js";
import { railMesh, rgb, sensor, sleeperMesh } from "./helpers.js";

/** Tezdeki örnek: hizalama (alignment) sınırları, mm. */
const LIMITS = { AL: { min: -8, max: 8 }, IL: { min: -11, max: 11 }, IAL: { min: -17, max: 17 } };

describe("RGB(u): maviden kırmızıya 4 bölgeli parçalı doğrusal ısı haritası", () => {
  it.each([
    [0, [0, 0, 1]], // mavi
    [0.125, [0, 0.5, 1]],
    [0.25, [0, 1, 1]], // camgöbeği
    [0.375, [0, 1, 0.5]],
    [0.5, [0, 1, 0]], // yeşil
    [0.625, [0.5, 1, 0]],
    [0.75, [1, 1, 0]], // sarı
    [0.875, [1, 0.5, 0]],
    [1, [1, 0, 0]], // kırmızı
  ])("u = %s → %j", (u, expected) => {
    expect(rgb(valueToHeatColor(u))).toEqual(expected);
  });

  it("u, [0, 1] aralığına kırpılır (clamp)", () => {
    expect(rgb(valueToHeatColor(-0.4))).toEqual([0, 0, 1]);
    expect(rgb(valueToHeatColor(1.7))).toEqual([1, 0, 0]);
  });
});

describe("EN 13848-5 sınır aşımında sabit uyarı renkleri", () => {
  const color = (v: number) => colorFromMeasurement(v, LIMITS, -20, 20).getHex();

  it("IAL dışı → kırmızı #FF0000", () => {
    expect(color(17.5)).toBe(0xff0000);
    expect(color(-18)).toBe(0xff0000);
  });
  it("IL dışı → turuncu #FF8000", () => {
    expect(color(12)).toBe(0xff8000);
    expect(color(-11.5)).toBe(0xff8000);
  });
  it("AL dışı → sarı #FFEB3B", () => {
    expect(color(9)).toBe(0xffeb3b);
    expect(color(-8.5)).toBe(0xffeb3b);
  });
  it("sınırlar içinde → ısı haritası, u = (v − vmin) / (vmax − vmin)", () => {
    expect(rgb(colorFromMeasurement(0, LIMITS, -20, 20))).toEqual(rgb(valueToHeatColor(0.5)));
    expect(rgb(colorFromMeasurement(-5, LIMITS, -20, 20))).toEqual(rgb(valueToHeatColor(0.375)));
    expect(rgb(colorFromMeasurement(7, LIMITS, -20, 20))).toEqual(rgb(valueToHeatColor(0.675)));
  });
  it("aynı sınırlarla durum sınıflandırması: AL → uyarı, IL / IAL → alarm", () => {
    expect(statusFromLimits(5, LIMITS)).toBe("ok");
    expect(statusFromLimits(9, LIMITS)).toBe("warn");
    expect(statusFromLimits(12, LIMITS)).toBe("alarm");
    expect(statusFromLimits(18, LIMITS)).toBe("alarm");
  });
});

describe("[vmin, vmax]: veri kümesinin min / max değerleri %10 kenar payıyla genişletilir", () => {
  it("min 2, max 12 → [1, 13]", () => {
    const range = heatmapRange([sensor(2), sensor(7), sensor(12), sensor(null)]);
    expect(range.min).toBeCloseTo(1, 10);
    expect(range.max).toBeCloseTo(13, 10);
  });
});

describe("renklerin travers ve ray köşe noktası tamponuna (color özniteliği) yazılması", () => {
  const N = 12;
  const SHUFFLED = [7, 0, 11, 3, 9, 1, 5, 10, 2, 8, 4, 6];
  /** Hat boyunca artan ölçüm değerleri (sınır içi). */
  const rising = Array.from({ length: 41 }, (_, i) => sensor(-6 + (12 * i) / 40, LIMITS));

  function model() {
    const root = new THREE.Group();
    root.add(sleeperMesh(N, SHUFFLED), railMesh(N));
    root.userData.ifcMeta = { counts: { sleepers: N } };
    applyTrackHeatmap(root, rising, "all", true);
    const sleepers = root.getObjectByName("guzergah-sleepers") as THREE.Mesh;
    const rails = root.getObjectByName("guzergah-rails") as THREE.Mesh;
    return { sleepers, rails };
  }
  const colorAt = (mesh: THREE.Mesh, vertex: number) => {
    const attr = mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    return [attr.getX(vertex), attr.getY(vertex), attr.getZ(vertex)];
  };
  /** Mavi ağırlıklı mı (düşük değer), kırmızı ağırlıklı mı (yüksek değer). */
  const blueish = (c: number[]) => c[2]! > c[0]!;
  const reddish = (c: number[]) => c[0]! > c[2]!;

  it("her travers, tk = k/(Ns−1) konumundaki ölçüm değerinin rengini alır; hattın iki ucu zıt renkte", () => {
    const { sleepers } = model();
    expect(sleepers.geometry.getAttribute("color")).toBeInstanceOf(THREE.BufferAttribute);
    const firstEnd = colorAt(sleepers, SHUFFLED.indexOf(0) * 4);
    const lastEnd = colorAt(sleepers, SHUFFLED.indexOf(N - 1) * 4);
    // Zincirleme hangi uçtan başlarsa başlasın uçlardan biri düşük (mavi), diğeri yüksek (kırmızı) değeri taşır.
    expect((blueish(firstEnd) && reddish(lastEnd)) || (reddish(firstEnd) && blueish(lastEnd))).toBe(true);
    // Bir traversin 4 köşesi aynı rengi alır.
    const s = SHUFFLED.indexOf(5) * 4;
    expect(colorAt(sleepers, s + 3)).toEqual(colorAt(sleepers, s));
  });

  it("raylar 3 parça × 360 segmente ayrılır; segment rengi en yakın hat ekseni noktasından gelir", () => {
    const { sleepers, rails } = model();
    expect(rails.userData.heatmapRailBins).toHaveLength(3 * 360);
    const perRail = 1440;
    for (let r = 0; r < 3; r++) {
      const start = colorAt(rails, r * perRail); // x = 0 ucu
      const end = colorAt(rails, r * perRail + perRail - 1); // x = N−1 ucu
      // Ray uçları, aynı uçtaki traversle aynı renk ailesindedir.
      const sleeperAtStart = colorAt(sleepers, SHUFFLED.indexOf(0) * 4);
      expect(blueish(start)).toBe(blueish(sleeperAtStart));
      expect(blueish(end)).toBe(!blueish(sleeperAtStart));
    }
  });

  it("sınır aşımı (IAL) bütün yüzeyde kırmızı olarak görünür", () => {
    const root = new THREE.Group();
    root.add(sleeperMesh(N, SHUFFLED), railMesh(N));
    root.userData.ifcMeta = { counts: { sleepers: N } };
    applyTrackHeatmap(root, Array.from({ length: 5 }, () => sensor(20, LIMITS)), "all", true);
    for (const name of ["guzergah-sleepers", "guzergah-rails"]) {
      expect(colorAt(root.getObjectByName(name) as THREE.Mesh, 0)).toEqual([1, 0, 0]);
    }
  });
});
