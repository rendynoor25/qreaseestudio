# Rencana migrasi bertahap

Tujuan: **pertahankan UI Qreasee Studio**, tetapi pindahkan inti teknologi dari
`D:\Qreasee\qreasee` secara bertahap. Tidak ada big-bang rewrite.

## Prinsip

- UI, komentar, Supabase, layout, dan alur Rust tetap di `D:\Qreasee Studio`.
- Setiap paket yang dipindahkan masuk **di belakang adapter + feature flag**.
- Engine lama tetap menjadi fallback sampai tes parity lulus.
- Satu paket per fase; jangan mencampur geometry, document, dan renderer dalam
  satu perubahan besar.
- Setiap fase harus punya tes unit/parity dan satu E2E browser.

## Fase

### 0. Stabilkan UI sekarang

- Pisahkan label **Putar objek** (Rotate) dan **Putar kamera** (Orbit).
- Alt+drag dan middle-drag memutar kamera dari tool mana pun.
- Three.js menjadi renderer default, Canvas tetap fallback.
- Perbaiki bug rotasi objek yang membuat bentuk terdistorsi (tes: rectangle,
  circle, polygon, group).

### 1. Geometry

Sumber: `D:\Qreasee\qreasee\packages\geometry\src`
Tujuan: `web/studio/geometry/`

- `vec2.ts`, `polygon.ts`, `triangulate.ts`, `extrude.ts`, `snap.ts`,
  `clipper.ts` → modul TypeScript di `web/studio/geometry/`.
- Adapter `web/studio/geometry/adapter.ts` yang mengekspos fungsi yang dipakai
  `web/line-geometry.ts` (intersections, rectangle split, circle/arc, snap).
- Parity test: fixture JSON yang menjalankan engine lama dan baru, membandingkan
  jumlah face, area, dan titik hasil.
- Feature flag `qreasee-geometry=next` untuk memilih engine baru.
- Hapus engine lama hanya setelah parity 100%.

### 2. Document

Sumber: `D:\Qreasee\qreasee\packages\document\src`
Tujuan: `web/studio/document/`

- `store.ts` dan `operations.ts` diadaptasi ke skema `Document` Rust
  (`objects`, `meshes`, `plans`).
- Jangan mengganti Rust/Supabase dulu. Tambahkan adapter dua arah:
  `QreaseeDocument ↔ DocState`.
- Dual-read: klien dapat membaca format baru, tetapi tetap menulis format lama.
- Feature flag `qreasee-document=next`.
- Tes parity operasi: add, move, rotate, delete, group, comment, section.

### 3. Viewport controller

Sumber: `D:\Qreasee\qreasee\apps\web\src\scene\controller.ts`
Tujuan: `web/studio/renderer-three.js` (lanjutan)

- Pindahkan kamera 3D, OrbitControls, raycasting, dan draft geometry.
- UI tetap milik `bootstrap.js`/`layout.js`; controller hanya menerima snapshot.
- Ganti `scene()` screen-space hits secara bertahap:
  - Tahap 3a: kamera + render mesh 3D, hit-testing tetap memakai `scene()`.
  - Tahap 3b: raycasting 3D untuk selection/snap.
- Canvas fallback tetap ada sampai Three mencapai parity visual.

### 4. Schematic, export, indicators

Sumber: `packages/schematic`, `packages/export`, `packages/indicators`.

- Port setelah geometry/document stabil.
- `schematic` untuk denah/tampak/potong otomatis.
- `export` untuk DXF/IFC/Collada; pertahankan DWG/SKP yang sudah ada.
- `indicators` untuk luas, biaya, regulasi, dan sun.

## Peta file

| Sekarang | Sumber monorepo | Catatan |
| --- | --- | --- |
| `web/line-geometry.ts` | `packages/geometry/src` | parity test wajib |
| `src/model.rs` (`Document`) | `packages/document/src` | adapter, bukan ganti schema |
| `web/studio/viewport.js` (`scene`) | `apps/web/src/scene/controller.ts` | kamera + raycast |
| `web/studio/renderer-three.js` | `apps/web/src/scene/controller.ts` | sudah mulai |
| `web/studio/layout.js` | `packages/schematic/src` | nanti |
| `web/cad-export.ts` | `packages/export/src` | nanti |

## Rollback

- Setiap fase berada di balik flag; mematikan flag mengembalikan engine lama.
- Jangan menghapus engine lama atau tesnya dalam fase yang sama.
- Jangan mengubah schema Rust/Supabase sebelum adapter document lulus parity.

## Langkah berikutnya

1. Selesaikan Fase 0: perbaiki rotasi objek + tes E2E rotasi.
2. Mulai Fase 1: salin `packages/geometry` ke `web/studio/geometry/` dan buat
   adapter + parity fixture.
3. Setelah geometry parity, lanjut document.
