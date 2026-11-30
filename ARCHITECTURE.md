# Peta kode Qreasee

Target produk: editor web untuk rumah sakit, stadion, dan high-rise yang bisa
dibuka lewat tautan dan dikolaborasikan. Layout sedang ditahan; fokus saat ini
renderer, skala data, dan keandalan server web.

## Alur data

1. `src/main.rs` menerima operasi dan mengirim revisi ruang. `src/model.rs`
   memvalidasi dokumen, memigrasikan format lama, dan membangun mesh.
   `src/topology.rs` membagi garis yang berpotongan dan membentuk bidang.
2. `web/studio/state.js` adalah satu-satunya pemilik `state`, `camera`,
   `editorContext`, `layoutRuntime`, dan pembuat `identity`. `bootstrap.js`
   adalah root module yang menyediakan `$`, canvas, tools, `commit/batch`, UI
   orchestration, dan layanan bersama. `comments.js`, `modeling.js`,
   `viewport.js`, dan `layout.js` adalah modul fitur. Semua modul dibundel
   esbuild. `bootstrap-entry.js` memasang accessor `window` untuk 95 nama
   bootstrap; 15 binding mutable memakai getter+setter agar reassignment dari
   modul lain mengubah binding yang sama. `*-globals.d.ts` mempertahankan
   signature persis di scope legacy.
3. `web/studio/renderer.js` adalah kontrak renderer v1:
   `render(hits, viewport, options)`, registry backend, feature flag, statistik,
   probe WebGL2, dan fallback Canvas. `web/studio/renderer-webgl.js` adalah
   backend WebGL2 dengan z-buffer, face pass, edge quad, selection/hover,
   glass blending, section-clipped polygons, dan pola material prosedural.
   `web/studio/benchmark.js` membangun scene 2.000/10.000/20.000 face.
4. `web/line-geometry.ts`, `web/cad-export.ts`, dan `web/skp-import.ts` adalah
   sumber TypeScript untuk geometri/format. Bundel `.js`-nya dihasilkan oleh
   `npm run build:web` dan tidak lagi di-commit.
5. `web/qreasee-generated.d.ts` dan `supabase/010_generated_validation.sql`
   dihasilkan dari `src/model.rs`. Jangan disunting; ubah struct Rust lalu
   jalankan `npm run build:types`.
6. `demo/cloud.js` dan `demo/auth-entry.js` menghubungkan editor statis ke
   Supabase. `demo/demo.js` menyediakan mode contoh lokal. `scripts/build-demo.cjs`
   menyusun distribusi dengan nama bundle ber-hash konten.

## Renderer WebGL2

- Kontrak: `render(hits, viewport, options)` menerima `QreaseeHit[]` yang sudah
  diproyeksikan dan dipotong oleh `scene()`. Karena itu WebGL2 memakai z-buffer
  tanpa menduplikasi kamera, near clipping, atau section clipping.
- Backend Canvas tetap default produksi. Aktifkan WebGL2 dengan
  `?renderer=webgl2` atau `localStorage.setItem('qreasee-renderer','webgl2')`.
  `auto` mencoba WebGL2 lalu Canvas.
- `#viewport-gl` adalah layer WebGL di bawah `#viewport`. Saat WebGL2 aktif,
  canvas 2D dibersihkan dan hanya dipakai untuk overlay (measurement, kursor,
  selection box, section plane, model grid, komentar).
- Backend yang melempar error dinonaktifkan dan frame diputar ulang di Canvas;
  viewport tidak pernah kosong.
- Material prosedural (bata, hebel, kayu, seng, genteng, keramik, aspal, logam,
  pasir, rumput) memakai shader dengan anti-aliasing `fwidth`. Material gambar
  unggahan masih memakai placeholder kotak sampai atlas UV masuk (5A.4 lanjutan).

Benchmark headless (`npm run benchmark:renderer`, Chrome headless, AMD Radeon
integrated, 1280x720, 30 frame, grid/guides dimatikan):

| Face | Canvas median | Canvas fps | WebGL2 median | WebGL2 fps |
| ---: | ---: | ---: | ---: | ---: |
| 2.000 | 10,5 ms | 92 | 1,4 ms | 224 |
| 10.000 | 58,2 ms | 17 | 10,9 ms | 99 |
| 20.000 | 79,9 ms | 12 | 16,5 ms | 56 |

Angka adalah waktu submit frame, bukan vsync. Metrik GPU time via
`EXT_disjoint_timer_query_webgl2` menjadi pekerjaan 5A lanjutan.

## Kontrak perubahan

- Bundel hasil generate (`web/studio.js`, `web/benchmark.js`,
  `web/line-geometry.js`, `web/cad-export.js`, `web/skp-import.js`) tidak
  di-commit. `build.rs` menjalankan `npm run build:web` sebelum Rust
  meng-embed-nya dengan `include_str!`/`include_bytes!`.
- Ubah dokumen di `src/model.rs`, lalu `npm run build:types` untuk memperbarui
  tipe TypeScript dan validasi SQL. `npm run check:types` gagal bila tertinggal.
- Ubah editor di `web/studio/*.js`, lalu `npm run build:studio`. Jangan sunting
  `web/studio.js` langsung.
- `npm run build:demo` menghasilkan `dist/index.html` yang menunjuk ke
  `studio.<hash>.js` dan `studio.<hash>.css`; berkas lama tanpa hash dihapus
  dari `dist`.
- Jalankan `npm run verify` sebelum push. Perintah ini memeriksa tipe, kontrak,
  generated types/SQL, geometri, delta cloud, dan 20 tes Rust.
- `npm run test:e2e` menjalankan server Rust nyata di port sementara, membuka
  Chrome headless, menggambar rectangle dan circle lewat input numerik + Enter,
  berganti Canvas/WebGL2, menguji undo/redo, dan memeriksa `/metrics`.
- Tes Supabase di `scripts/test-cloud.cjs` membuat data sungguhan di proyek yang
  dikonfigurasi. Jalankan terpisah; jangan masukkan ke CI biasa.

## Sinkronisasi dan operasi

- Server mengirim snapshot penuh untuk muat pertama/klien tertinggal, dan delta
  per objek `{delta, revision, etag, meta, objects{put,remove}, meshes{...},
  plans{...}}` untuk polling dekat.
- Server menyimpan empat revisi sebelumnya per room dan menghapus berkas revisi
  lama. `010_generated_validation.sql` menyediakan validasi JSONB dari schema.
- Respons API edit membawa header `ETag: "r<revision>"`; payload juga memuat
  `etag`. Ini menjadi dasar conditional sync berikutnya; SSE/WebSocket belum
  aktif.
- `/metrics` mengembalikan jumlah room, request, error, uptime, batas koneksi,
  dan panjang histori revisi.
- Log terstruktur satu baris (`{"ts":...,"event":"request",...}`) untuk request
  API dan eviksi room.
- Room dibatasi `MAX_ROOMS = 128`; room paling lama yang tidak terkunci
  dievakuasi saat batas terlampaui. Peer kedaluwarsa setelah 8 detik.

## Status roadmap 1-6

| Item | Status | Catatan |
| --- | --- | --- |
| 1. Satu kontrak data | Sebagian | Schema version, migrasi, tipe TS, validasi SQL generated selesai. Topologi masih ganda (`topology.rs` dan `line-geometry.ts`); perlu parity fixture dan satu engine authoritative. |
| 2. Sinkronisasi incremental | Sebagian | Delta per objek, histori 4 revisi, revision + ETag selesai. Masih polling REST; SSE/WebSocket dan checkpoint version history belum. |
| 3. Klien modular + bundel ber-hash | Selesai untuk struktur | Semua subsistem ES module, bundel tidak di-commit, `build.rs` + content hash di `dist`. Jembatan `window` masih ada dan perlu dibersihkan bertahap. |
| 4. Satu backend produk | Selesai arah | Supabase/Postgres + Auth menjadi backend produksi; Rust lokal untuk offline/preview. Parity test cloud/Rust masih perlu diperluas. |
| 5. Renderer jangka panjang | Sebagian besar | WebGL2 z-buffer, edge, selection, glass, section, pola prosedural, benchmark selesai. Batas objek dinaikkan ke 2.000 sebagai stopgap; atlas material gambar, GPU timer query, dan penyimpanan per objek/paginasi belum. |
| 6. Migrasi dan observability | Sebagian | Schema version, pruning, eviction, log, metrics, E2E selesai. Visual regression dan alerting belum. |

## Menelusuri bug

| Gejala | Mulai dari |
| --- | --- |
| Bentuk, snap, atau bidang salah | `web/line-geometry.ts`, lalu `src/topology.rs` dan `src/model.rs` |
| Orbit, seleksi, atau alat UI salah | `web/studio/viewport.js`, `web/studio/modeling.js`, dan `web/qreasee-types.d.ts` |
| Objek hilang atau salah occlusion | `web/studio/renderer.js`, `web/studio/renderer-webgl.js`, lalu `scene()` di `viewport.js` |
| Renderer baru kosong | `window.qreaseeRenderer.probeWebGL2()`, console, lalu fallback Canvas |
| Isi lembar atau skala viewport salah | `web/studio/layout.js`, validasi `SheetLayout` di `src/model.rs` |
| Dua pengguna melihat revisi berbeda | `demo/cloud.js`, RPC Supabase, lalu operasi revisi di `src/main.rs` |
| SKP/DWG gagal | `web/skp-import.ts` atau `web/cad-export.ts`, lalu `npm run build:web` |
