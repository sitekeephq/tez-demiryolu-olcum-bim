/**
 * Tez Bölüm 1: ötelenmiş ve seyreltilmiş nokta bulutunun (las_to_preview.py çıktısı) üç boyutlu sahneye yüklenmesi.
 */
import * as THREE from "three";
import { LAS_RENDER_POINT_BUDGET, loadLasPreview } from "../src/06-nokta-bulutu/pointCloud.js";

/** preview.bin: nokta başına [x, y, z, r, g, b] (float32), preview.json: kaynak, sayı, başlangıç, sınır kutusu. */
function serve(points: number[][]) {
  const bin = new Float32Array(points.flat());
  const meta = {
    source: "nokta_bulutu.las",
    count: points.length,
    origin: [595085.28, 4419201.12, 45.94],
    bbox: { min: [0, 0, -20], max: [20, 3, 0] },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith(".json")
        ? { ok: true, json: async () => meta }
        : { ok: true, arrayBuffer: async () => bin.buffer }
    )
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("nokta bulutunun sahneye yüklenmesi", () => {
  it("konum ve renkler olduğu gibi BufferGeometry özniteliklerine yazılır (yerel, Y-yukarı koordinatlar)", async () => {
    serve([
      [0, 0, 0, 1, 0, 0],
      [10, 3, -20, 0, 1, 0],
      [20, 1, -10, 0, 0, 1],
    ]);
    vi.spyOn(console, "log").mockImplementation(() => {});
    const points = (await loadLasPreview())!;
    expect(points).toBeInstanceOf(THREE.Points);
    const pos = points.geometry.getAttribute("position");
    const col = points.geometry.getAttribute("color");
    expect(pos.count).toBe(3);
    expect([pos.getX(1), pos.getY(1), pos.getZ(1)]).toEqual([10, 3, -20]);
    expect([col.getX(2), col.getY(2), col.getZ(2)]).toEqual([0, 0, 1]);
    expect(points.userData.lasMeta.origin).toEqual([595085.28, 4419201.12, 45.94]);
  });

  it("çizim bütçesi: en fazla LAS_RENDER_POINT_BUDGET nokta, bulut boyunca eşit aralıkla seçilir", async () => {
    const n = LAS_RENDER_POINT_BUDGET + 100_000;
    serve(Array.from({ length: n }, (_, i) => [i, 0, 0, 1, 1, 1]));
    vi.spyOn(console, "log").mockImplementation(() => {});
    const points = (await loadLasPreview())!;
    const pos = points.geometry.getAttribute("position");
    expect(pos.count).toBe(LAS_RENDER_POINT_BUDGET);
    expect(pos.getX(0)).toBe(0);
    expect(pos.getX(pos.count - 1)).toBeGreaterThan(n - 3);
    expect(points.userData.lasMeta.sourceCount).toBe(n);
  });
});
