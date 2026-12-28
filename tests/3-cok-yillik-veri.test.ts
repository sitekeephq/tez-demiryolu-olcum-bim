/**
 * Tez Bölüm 3: farklı ölçüm dönemlerinin aynı konumsal referans üzerinden karşılaştırılması.
 * Konumsal anahtar, veri[konumId][parametreId][yılİndisi] matrisi, eksik yıllara null.
 */
import { formatKmMetre, IoTDataView } from "../src/03-olcum-eslestirme/dataView.js";

const CHANNELS = ["alignment_r", "alignment_l", "gauge", "long_level_r", "long_level_l", "cant", "twist"];

function channelDefs() {
  return Object.fromEntries(CHANNELS.map((c) => [c, { name: c, unit: "mm", min: -30, max: 30 }]));
}
function yearRows(positions: Array<[number, number]>, base: number) {
  return {
    km: positions.map(([km]) => km),
    metre: positions.map(([, m]) => m),
    values: Object.fromEntries(CHANNELS.map((c, ci) => [c, positions.map((_, i) => base + ci + i / 10)])),
  };
}

/** 3 ölçüm yılı; km 281+066,50 noktası 2022'de ölçülmemiş. */
const profile = {
  channels: channelDefs(),
  years: {
    "2023": yearRows([[281, 66.25], [281, 66.5]], 300),
    "2021": yearRows([[281, 66.25], [281, 66.5]], 100),
    "2022": yearRows([[281, 66.25]], 200),
  },
};

function load() {
  const view = new IoTDataView();
  (view as unknown as { _applyProfile(p: typeof profile): void })._applyProfile(profile);
  return view;
}

describe("konumsal anahtar", () => {
  it("km ve metreden deterministik ve tekil: km-281-m-066.25", () => {
    const view = load();
    expect([...view.sensors.keys()].sort()).toEqual(["km-281-m-066.25", "km-281-m-066.50"]);
    expect(view.sensors.get("km-281-m-066.25")).toMatchObject({ km: 281, metre: 66.25, name: formatKmMetre(281, 66.25) });
  });

  it("her konum, kaç yılda ölçülmüş olursa olsun bir kez tanımlanır", () => {
    expect(load().sensors.size).toBe(2);
  });
});

describe("veri[konumId][parametreId][yılİndisi] matrisi", () => {
  it("yıllar sıralıdır: Y = [2021, 2022, 2023]", () => {
    expect(load().samples!.timestamps.map((t) => t.getUTCFullYear())).toEqual([2021, 2022, 2023]);
  });

  it("bir konumun bir parametresi, yıllara göre değişim vektörünü verir", () => {
    const data = load().samples!.data;
    expect(data["km-281-m-066.25"]!.cant).toEqual([105, 205, 305]);
    expect(data["km-281-m-066.25"]!.gauge).toEqual([102, 202, 302]);
  });

  it("ölçülmeyen yıl null kalır (zaman serisi dizini korunur)", () => {
    const data = load().samples!.data;
    expect(data["km-281-m-066.50"]!.cant).toEqual([105.1, null, 305.1]);
  });

  it("yedi parametrenin hepsi bulunduğunda değerler olduğu gibi kalır (yedek doldurma devreye girmez)", () => {
    const data = load().samples!.data;
    for (const [ci, c] of CHANNELS.entries()) expect(data["km-281-m-066.25"]![c]).toEqual([100 + ci, 200 + ci, 300 + ci]);
  });

  it("yıl ve parametre seçimi doğrudan dizinden okunur (getSample)", () => {
    const view = load();
    expect(view.getSample("km-281-m-066.50", "twist", 2023)).toBeCloseTo(306.1, 10);
    expect(view.getSample("km-281-m-066.50", "twist", 2022)).toBeNull();
  });
});
