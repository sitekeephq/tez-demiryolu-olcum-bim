// Builds public/iot-profile.json (the km range chart's 25 cm survey) from the geometry survey workbook.
//
//   node src/01-onisleme/build-iot-profile.mjs [ölçüm.xlsx] [çıktı.json]
//
// One sheet per survey year, named by the year ("2021" … "2024"). The header row is the row that
// starts with "Km"; rows above it (formula notes) are skipped. Column names and limits follow the
// survey workbook and EN 13848-5.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.resolve(root, process.argv[2] ?? "data/iot/geometrik-olcum.xlsx");
const target = path.resolve(process.argv[3] ?? path.join(root, "public/iot-profile.json"));

const COLUMNS = {
  "Alignment_R (mm)": "alignment_r",
  "Alignment_R(mm)": "alignment_r",
  "Alignment_L(mm)": "alignment_l",
  "Alignment_L (mm)": "alignment_l",
  Gauge: "gauge",
  "Longitudinal Level_R(mm)": "long_level_r",
  "Longitudinal Level_R (mm)": "long_level_r",
  "Longitudinal Level_L (mm)": "long_level_l",
  "Longitudinal Level_L(mm)": "long_level_l",
  "Cant (mm)": "cant",
  "Twist (mm/m)": "twist",
  "Twist (mm)": "twist",
};
// AL = aksiyon (sarı), IL = işletme (turuncu), IAL = ivedi aksiyon (kırmızı) limiti; 80 < V < 120.
const band = (al, il, ial) => ({ AL: { min: -al, max: al }, IL: { min: -il, max: il }, IAL: { min: -ial, max: ial } });
const CHANNELS = {
  alignment_r: { name: "Alignment (Sağ)", unit: "mm", limits: band(8, 11, 17) },
  alignment_l: { name: "Alignment (Sol)", unit: "mm", limits: band(8, 11, 17) },
  gauge: { name: "Ekartman", unit: "mm", limits: { AL: { min: -7, max: 25 }, IL: { min: -9, max: 30 }, IAL: { min: -11, max: 35 } } },
  long_level_r: { name: "Long. Level (Sağ)", unit: "mm", limits: band(10, 13, 26) },
  long_level_l: { name: "Long. Level (Sol)", unit: "mm", limits: band(10, 13, 26) },
  cant: { name: "Cant (Dever)", unit: "mm", limits: band(8, 11, 17) },
  twist: { name: "Twist", unit: "mm/m", limits: band(4, 5, 7) },
};

const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

const wb = XLSX.read(readFileSync(source));
const years = {};
const used = new Set();
for (const name of wb.SheetNames) {
  if (!/^\d{4}$/.test(name.trim())) continue;
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true });
  const h = rows.findIndex((r) => String(r?.[0] ?? "").trim() === "Km");
  if (h < 0) throw new Error(`${name}: no header row starting with "Km"`);
  const header = rows[h].map((c) => String(c ?? "").trim());
  const kmCol = header.indexOf("Km");
  const mCol = header.indexOf("Metre");
  const cols = header.flatMap((c, i) => (COLUMNS[c] ? [[COLUMNS[c], i]] : []));
  const year = { km: [], metre: [], values: Object.fromEntries(cols.map(([id]) => [id, []])) };
  for (const row of rows.slice(h + 1)) {
    const km = num(row[kmCol]);
    const metre = num(row[mCol]);
    if (km === null || metre === null) continue;
    year.km.push(km);
    year.metre.push(metre);
    for (const [id, i] of cols) year.values[id].push(num(row[i]));
  }
  cols.forEach(([id]) => used.add(id));
  years[name.trim()] = year;
  console.log(`${name}: ${year.km.length} rows, ${year.km[0]}+${year.metre[0]} → ${year.km.at(-1)}+${year.metre.at(-1)}, ${cols.map(([id]) => id).join(", ")}`);
}
if (!Object.keys(years).length) throw new Error(`${source}: no year sheets ("2021" … )`);
const channels = Object.fromEntries(Object.entries(CHANNELS).filter(([id]) => used.has(id)));
writeFileSync(target, JSON.stringify({ channels, years }));
console.log(`→ ${path.relative(root, target)}`);
