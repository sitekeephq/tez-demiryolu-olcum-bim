# Demiryolu geometrik ölçüm verilerinin BIM modeli üzerinde görselleştirilmesi: yazılım kodları

Bu depo, tezin "Yazılımsal Kısma Ait Ek Metinler" bölümünde anlatılan algoritmaların kaynak kodlarını içerir:

1. Ölçüm verilerinin BIM modeliyle konumsal eşleştirilmesi
2. Ölçüm değerlerinin ray ve travers yüzeylerine renk olarak aktarılması
3. Farklı ölçüm dönemlerinin (2021–2024) aynı konumsal referans üzerinden karşılaştırılması

Kodlar, 7Dimensions tarafından geliştirilen SiteKeep BIM görüntüleyicisinden (`@sitekeephq/bim-viewer`, sürüm **v0.14.0**) ve uygulamanın veri hazırlama betiklerinden (IFC modeli, nokta bulutu, ölçüm tablosu) alınmıştır. Algoritma kodları özgün haliyle korunmuştur. Yalnızca şu küçük değişiklikler yapılmıştır: bu depodaki klasör yapısına uysun diye `import` yolları güncellenmiş, ortak tip dosyası `src/types.ts` olarak taşınmış, `las_to_preview.py`'deki proje dosya adı genel bir adla (`nokta_bulutu.las`) değiştirilmiş ve `build-iot-profile.mjs`'e çıktı yolu argümanı eklenmiştir. Bu depo uygulamanın tamamı değildir, yalnızca tezde anlatılan algoritma çekirdeğini içerir. Ölçüm verisi, nokta bulutu ve IFC modeli proje verisi olduğu için depoda yer almaz.

## Genel mimari

```
 IFC modeli (TM27)           Nokta bulutu (LAS, TM27)        Ham ölçüm tablosu (xlsx; 2021–2024, 25 cm)
        │                           │                                   │
        ▼                           ▼                                   ▼
 [1] Ön işleme (Python)      [1] Ön işleme (Python)           [1] Ön işleme (Node.js)
     ifc_to_mesh.py              las_to_preview.py                build-iot-profile.mjs
     • ortak başlangıç O'ya      • seyreltme (~1,2 M nokta)       • yıl başına bir sayfa
       öteleme                   • aynı öteleme ve                • 7 parametre, EN 13848-5
     • Z-yukarı → Y-yukarı         Z-yukarı → Y-yukarı              sınırları (AL / IL / IAL)
     • travers / ray mesh        • xyz + rgb ikili dosya          • çok yıllı veri dosyası
        │                           │                                   │
        ▼                           ▼                                   ▼
 [2] Hat ekseni              [6] Nokta bulutu sahnede         [3] Çok yıllı veri yapısı
     ifcMesh.ts                  pointCloud.ts                    dataView.ts
     • travers ağırlık           • Three.js Points,               • konumsal anahtar:
       merkezleri (Ck)             çizim bütçesi                    km-281-m-066.25
     • en uzak iki uç +                                           • veri[konumId][parametreId][yılİndisi]
       en yakın komşu zinciri                                     • eksik yıllar: null
     • parçalı doğrusal hat ekseni P                                    │
        │                                                               │
        └───────────────────────────────┬───────────────────────────────┘
                                        ▼
                          [3] Ölçüm noktalarının hatta yerleştirilmesi
                              dataView.ts
                              • yay uzunluğu parametrizasyonu (Lk)
                              • ti = i / (M − 1), di = ti · Ltoplam
                              • segment içi LERP + Δy = 0,45 m
                                        │
                                        ▼
                          [4] Renk eşleştirme
                              trackHeatmap.ts, ../types.ts
                              • travers: tk = k / (Ns − 1)
                              • ray: 360 segment, en yakın eksen noktası
                              • EN 13848-5 sınırları (AL / IL / IAL)
                              • %10 payla normalizasyon, 4 bölgeli ısı haritası
                              • BufferGeometry color özniteliği (GPU)
                                        │
                                        ▼
                          [5] Kilometre profili grafiği
                              KmProfileChart.tsx
```

Kullanıcı ölçüm yılını ya da parametreyi değiştirdiğinde [1] ve [2] yeniden çalışmaz. Yalnızca [3]'teki veri matrisinden ilgili yıl ve parametre okunur, [4] ve [5] güncellenir.

## Tez bölümü ↔ kod eşlemesi

| Tez bölümü | Dosya | İlgili fonksiyonlar |
|---|---|---|
| 1. Öteleme ve eksen dönüşümü, (x', y', z') = (x − Ox, z − Oz, −(y − Oy)) | `src/01-onisleme/ifc_to_mesh.py` | `ORIGIN`, `to_local` |
| 1. Nokta bulutunun aynı başlangıç noktasına ötelenmesi, Z-yukarı → Y-yukarı ve seyreltme | `src/01-onisleme/las_to_preview.py` | `main` |
| 1. Nokta bulutunun sahneye yüklenmesi | `src/06-nokta-bulutu/pointCloud.ts` | `loadLasPreview`, `LAS_RENDER_POINT_BUDGET` |
| 1. Travers ağırlık merkezleri Ck | `src/02-hat-ekseni/ifcMesh.ts` | `sleeperCentroids` |
| 1. En uzak iki uç travers ve en yakın komşu zincirleme | `src/02-hat-ekseni/ifcMesh.ts` | `chainAlongTrackIndices`, `chainAlongTrack`, `extractTrackPath` |
| 1. Yay uzunluğu parametrizasyonu Lk | `src/03-olcum-eslestirme/dataView.ts` | `pathLengths` |
| 1. Q(ti) = pk−1 + ui · (pk − pk−1) + (0, Δy, 0) | `src/03-olcum-eslestirme/dataView.ts` | `pointAtPathT`, `placeSensorsOnPath` |
| 2. Travers ve ray segmentlerinin ölçüm dizisiyle eşleştirilmesi | `src/04-renk-esleme/trackHeatmap.ts` | `sampleAtT`, `paintSleepers`, `nearestPathT`, `paintRails` |
| 2. EN 13848-5 sınır renkleri | `src/04-renk-esleme/trackHeatmap.ts`, `src/types.ts` | `colorFromMeasurement`, `statusFromLimits` |
| 2. %10 pay ile normalizasyon ve ısı haritası RGB(u) | `src/04-renk-esleme/trackHeatmap.ts` | `heatmapRange`, `valueToHeatColor` |
| 2. Renklerin GPU tamponuna yazılması | `src/04-renk-esleme/trackHeatmap.ts` | `ensureVertexColors`, `applyTrackHeatmap` |
| 3. Ham ölçüm tablolarının işlenmesi, EN 13848-5 sınırları | `src/01-onisleme/build-iot-profile.mjs` | `COLUMNS`, `CHANNELS`, `num` |
| 3. Konumsal anahtar ve çok yıllı veri matrisi | `src/03-olcum-eslestirme/dataView.ts` | `IoTDataView._applyProfile`, `getSample` |
| 3. Kilometre profili grafikleri | `src/05-grafik/KmProfileChart.tsx` | `KmProfileChart` |

## Derleme ve testler

Gerekenler: Node.js 20 veya üzeri; Python testi için ayrıca Python 3 ve NumPy.

```bash
npm install
npm run typecheck     # TypeScript derleme denetimi
npm test              # algoritma testleri (37 test)
npm run test:python   # IFC ve nokta bulutu koordinat dönüşümü testleri (8 test, NumPy gerekir)
```

Testler gerçek proje verisi kullanmaz. Küçük bir sentetik hat (12 travers, kurplu eksen, 3 ray), birkaç TM27 noktası ve küçük bir örnek ölçüm tablosu üzerinde tezdeki formüllerin kodda beklenen sonucu verdiğini doğrular:

| Test dosyası | Tez bölümü | Doğrulanan |
|---|---|---|
| `tests/test_ifc_to_mesh.py` | 1 | O noktasının sahne merkezine gitmesi, (x − Ox, z − Oz, −(y − Oy)) eksen dönüşümü, float32 duyarlılığının korunması |
| `tests/test_las_to_preview.py` | 1 | Nokta bulutunun başlangıcının bulutun en küçük köşesi olması, aynı (x − Ox, z − Oz, −(y − Oy)) dönüşümü, 16 bit renklerin [0, 1] aralığına çevrilmesi, hedef nokta sayısına seyreltme |
| `tests/5-nokta-bulutu.test.ts` | 1 | Ötelenmiş bulutun konum ve renklerinin sahneye aktarılması; çizim bütçesi kadar noktanın bulut boyunca eşit aralıkla seçilmesi |
| `tests/1-konumsal-eslestirme.test.ts` | 1 | Ck ağırlık merkezleri; karışık dizilimdeki traverslerin en uzak iki uç + en yakın komşu zinciriyle hat boyunca sıralanması; yay uzunluğu üzerinde Q(t) interpolasyonu; ölçüm noktalarının km/metre sırasıyla ti = i/(M−1) konumuna ve 0,45 m yukarıya yerleşmesi |
| `tests/2-renk-eslestirme.test.ts` | 2 | RGB(u) ısı haritasının 4 bölgesi ve kırpma; IAL / IL / AL aşımında kırmızı / turuncu / sarı; %10 kenar payı; travers ve 3 × 360 ray segmenti renklerinin color tamponuna yazılması |
| `tests/4-olcum-tablosu.test.ts` | 3 | Yalnız yıl adlı sayfaların okunması; "Km" başlık satırının bulunması; yedi parametrenin eşlenmesi; virgüllü ondalık, yuvarlama ve boş hücre → null; EN 13848-5 sınırları |
| `tests/3-cok-yillik-veri.test.ts` | 3 | `km-281-m-066.25` anahtarı; her konumun bir kez tanımlanması; yılların sıralanması; veri[konum][parametre][yıl] vektörleri; ölçülmeyen yıla null; yıl / parametre seçiminin doğrudan dizinden okunması |

## Notlar

- Kullanılan kütüphaneler: [Three.js](https://threejs.org) (3B sahne ve BufferGeometry), [React](https://react.dev) ve [Chart.js](https://www.chartjs.org) (arayüz ve grafik), [IfcOpenShell](https://ifcopenshell.org), [laspy](https://laspy.readthedocs.io) ve NumPy (IFC ve nokta bulutu ön işleme), [SheetJS](https://sheetjs.com) (ölçüm tablosu okuma).
- `ifc_to_mesh.py` gerçek IFC modelini işlemek için IfcOpenShell, `las_to_preview.py` gerçek nokta bulutu için laspy gerektirir. Testleri bu kütüphaneler olmadan, küçük sentetik girdilerle çalışır.
- `pointCloud.ts` içindeki `createSamplePointCloud`, gerçek tarama yokken kullanılan örnek bir bulut üreticisidir; tezde kullanılan bulut `loadLasPreview` ile yüklenir.
- `dataView.ts` içindeki `_ensureAutodeskChannels` yalnızca bazı parametreleri içermeyen örnek (demo) veri için yedek bir doldurma yapar. Tezde kullanılan ölçüm verisinde yedi parametrenin tamamı her yıl için bulunduğundan bu bölüm devreye girmez (`tests/3-cok-yillik-veri.test.ts` bunu da doğrular).

## Lisans

GNU Affero General Public License v3.0 (AGPL-3.0); ayrıntılar `LICENSE` dosyasındadır. © 7Dimensions.
