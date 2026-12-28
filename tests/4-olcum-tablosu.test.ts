/**
 * Tez Bölüm 3: ham ölçüm tablolarının işlenmesi. Yıl başına bir sayfa ("2021" … "2024"), "Km" ile başlayan
 * başlık satırı, yedi hat geometrisi parametresi ve EN 13848-5 sınırları → çok yıllı veri dosyası.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as XLSX from "xlsx";

const SCRIPT = path.resolve(__dirname, "../src/01-onisleme/build-iot-profile.mjs");
const HEADER = [
  "Km",
  "Metre",
  "Alignment_R (mm)",
  "Alignment_L(mm)",
  "Gauge",
  "Longitudinal Level_R(mm)",
  "Longitudinal Level_L (mm)",
  "Cant (mm)",
  "Twist (mm/m)",
];

function sheet(rows: unknown[][]) {
  // Başlıktan önce formül notu satırları olur; betik bunları atlar.
  return XLSX.utils.aoa_to_sheet([["Formül: Twist = Δ cant / 3 m"], [], HEADER, ...rows]);
}

function build() {
  const dir = mkdtempSync(path.join(tmpdir(), "olcum-"));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    sheet([
      [281, 66.25, 1.234, -2, 3, 4, 5, "6,5", 0.7],
      [281, 66.5, 1, -2, 3, 4, 5, 6, ""],
    ]),
    "2021"
  );
  XLSX.utils.book_append_sheet(workbook, sheet([[281, 66.25, 2, -3, 4, 5, 6, 7, 0.8]]), "2022");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["not"]]), "Açıklamalar");
  const xlsx = path.join(dir, "olcum.xlsx");
  const out = path.join(dir, "profil.json");
  XLSX.writeFile(workbook, xlsx);
  execFileSync(process.execPath, [SCRIPT, xlsx, out], { stdio: "pipe" });
  const profile = JSON.parse(readFileSync(out, "utf8"));
  rmSync(dir, { recursive: true, force: true });
  return profile;
}

describe("ham ölçüm tablosu → çok yıllı veri dosyası", () => {
  const profile = build();

  it("yalnız yıl adlı sayfalar okunur", () => {
    expect(Object.keys(profile.years)).toEqual(["2021", "2022"]);
  });

  it("yedi parametre tanınır ve kimliklerine eşlenir", () => {
    expect(Object.keys(profile.channels).sort()).toEqual(
      ["alignment_l", "alignment_r", "cant", "gauge", "long_level_l", "long_level_r", "twist"]
    );
  });

  it("satırlar km / metre ve parametre değerleri olarak, aynı sırada saklanır", () => {
    const y2021 = profile.years["2021"];
    expect(y2021.km).toEqual([281, 281]);
    expect(y2021.metre).toEqual([66.25, 66.5]);
    expect(y2021.values.alignment_r).toEqual([1.23, 1]); // 2 ondalığa yuvarlanır
    expect(y2021.values.cant).toEqual([6.5, 6]); // virgüllü ondalık okunur
    expect(y2021.values.twist).toEqual([0.7, null]); // boş hücre → null
  });

  it("EN 13848-5 sınırları (80 < V < 120 km/s): AL / IL / IAL", () => {
    expect(profile.channels.alignment_r.limits).toEqual({
      AL: { min: -8, max: 8 },
      IL: { min: -11, max: 11 },
      IAL: { min: -17, max: 17 },
    });
    expect(profile.channels.twist.limits.IAL).toEqual({ min: -7, max: 7 });
    expect(profile.channels.gauge.limits.AL).toEqual({ min: -7, max: 25 });
  });
});
