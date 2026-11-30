# Peta kode Qreasee

## Alur data

1. `src/main.rs` menerima operasi dan mengirim revisi ruang. `src/model.rs` memvalidasi dokumen, memigrasikan format lama, dan membangun mesh. `src/topology.rs` membagi garis yang berpotongan dan membentuk bidang.
2. `web/studio/state.js` adalah satu-satunya pemilik `state`, `camera`, `editorContext`, `layoutRuntime`, dan pembuat `identity`. `bootstrap.js` membuat/menggunakan context tersebut dengan kontrak TypeScript di `web/studio/editor-context.ts`. `comments.js` berisi komentar dan bidang potong, `modeling.js` berisi seleksi serta operasi model, `viewport.js` menangani kamera, gambar kanvas, dan input alat, sedangkan `layout.js` menangani lembar. `state.js`, `units.js`, `i18n.js`, dan `comments.js` adalah ES module yang dibundel esbuild melalui entry masing-masing; bundle mengekspos API publik ke `window` agar berkas legacy lain tetap berjalan. Urutan build: bundle state → units → i18n → bootstrap → comments → modeling → viewport → layout. Jangan menambah global mutable baru di luar state/context.
3. `web/line-geometry.ts` berisi geometri garis dan bidang di browser. `web/cad-export.ts` dan `web/skp-import.ts` menangani batas format CAD. Ketiganya adalah sumber; berkas `.js` senama adalah hasil build yang disimpan agar server Rust dan demo statis bisa memuatnya langsung.
4. `web/qreasee-generated.d.ts` adalah hasil generate tipe dokumen dari `src/model.rs`. Jangan menyuntingnya; ubah struct Rust lalu jalankan `npm run build:types`. `web/qreasee-types.d.ts` hanya menyimpan tipe khusus browser.
5. `demo/cloud.js` dan `demo/auth-entry.js` menghubungkan editor statis ke Supabase. `demo/demo.js` menyediakan mode contoh lokal. `scripts/build-demo.cjs` menyusun berkas distribusi dari sumber web dan demo.

## Kontrak perubahan

- Ubah tipe dokumen di `src/model.rs`, lalu jalankan `npm run build:types` untuk memperbarui `web/qreasee-generated.d.ts`. `npm run check:contract` membandingkan nama field Rust dengan hasil generate; `npm run check:types` gagal bila hasil generate tertinggal.
- Format dokumen memiliki `schema_version`. Versi saat ini ada di `CURRENT_SCHEMA_VERSION` (`src/model.rs`). Dokumen lama tanpa field ini dibaca sebagai versi 1, dimigrasikan saat room pertama dimuat, revisi dinaikkan, dan hasilnya disimpan. Tambahkan migrasi baru dengan guard versi sumber; jangan mengubah arti field lama secara diam-diam.
- Ubah `web/line-geometry.ts`, `web/cad-export.ts`, atau `web/skp-import.ts`, lalu jalankan `npm run build:line` atau `npm run build:cad` dan commit hasil `.js` yang berubah. `npm run check:generated` membandingkan hasil build tanpa menulis berkas.
- Ubah editor pada salah satu berkas `web/studio/*.js`, jalankan `npm run build:studio`, dan commit `web/studio.js` yang dihasilkan. Jangan sunting `web/studio.js` langsung. Modul baru harus memakai `import`/`export` dan entry yang mengekspos API ke `window` selama editor legacy masih ada.
- Jalankan `npm run verify` sebelum push. Perintah ini memeriksa tipe browser, kesesuaian hasil build, kontrak dokumen, kasus geometri, adapter delta cloud, dan tes Rust. GitHub Actions menjalankan pemeriksaan yang sama pada push dan pull request.
- Tes Supabase di `scripts/test-cloud.cjs` membuat data sungguhan di proyek yang dikonfigurasi. Jalankan terpisah saat mengubah protokol kolaborasi; jangan masukkan ke pemeriksaan lokal atau CI biasa.

## Sinkronisasi perubahan

Server Rust mengirim dua bentuk `changes`:

- **Snapshot penuh** `{ document, meshes, plans }` untuk muat pertama, klien yang tertinggal lebih dari satu revisi, atau setelah konflik.
- **Delta** `{ delta: true, revision, meta, objects: {put,remove}, meshes: {put,remove}, plans: {put,remove} }` bila klien berada dalam beberapa revisi terakhir yang masih disimpan server. Server menyimpan empat dokumen revisi sebelumnya per room; respons edit dan polling yang tidak terlalu tertinggal memakai jalur ini sehingga klien tidak menerima ulang seluruh model.
- Klien `applyChanges()` menggabungkan delta berdasarkan id, mempertahankan urutan objek, menghapus id yang hilang, menambahkan objek baru, dan menjaga array `meshes`/`plans` tetap sejajar dengan `objects`.
- Mode Supabase memakai jalur yang sama melalui `qreasee_exchange_delta`; tabel `qreasee_room_revisions` menyimpan riwayat terbatas dan trigger menangkap dokumen sebelum setiap edit. Jika migrasi 009 belum diterapkan, klien otomatis memakai `qreasee_exchange` dengan snapshot penuh.
- `schema_version` pada dokumen dimigrasikan saat room Rust dimuat dan oleh trigger `qreasee_ensure_schema_version` di cloud.

## Status modularisasi

- Sudah ES module: `state.js`, `units.js`, `i18n.js`, dan `comments.js`, masing-masing dengan entry yang mengekspos API ke `window`.
- Masih legacy scope: `bootstrap.js`, `modeling.js`, `viewport.js`, `layout.js`.
- `scripts/build-studio.cjs` membundel modul lalu menyambung berkas legacy. Modul berikutnya harus memakai pola entry yang sama sampai seluruh editor bisa menjadi graph module tanpa fallback `window`.
- Kandidat berikutnya: modeling (operasi murni), lalu viewport, lalu layout. `state` sudah memiliki satu pemilik; jangan membuat salinan state baru di modul lain.

## Menelusuri bug

| Gejala | Mulai dari |
| --- | --- |
| Bentuk, snap, atau bidang salah | `web/line-geometry.ts`, lalu `src/topology.rs` dan `src/model.rs` |
| Orbit, seleksi, atau alat UI salah | `web/studio/viewport.js`, `web/studio/modeling.js`, dan `web/qreasee-types.d.ts` |
| Isi lembar atau skala viewport salah | `web/studio/layout.js`, validasi `SheetLayout` di `src/model.rs` |
| Dua pengguna melihat revisi berbeda | `demo/cloud.js`, RPC Supabase, lalu operasi revisi di `src/main.rs` |
| SKP/DWG gagal | `web/skp-import.ts` atau `web/cad-export.ts`, lalu build dan pemeriksaan hasil `.js` |

Langkah berikutnya adalah memindahkan fungsi lintas fitur ke ekspor dan impor modul TypeScript yang eksplisit. Pertahankan satu pemilik state dokumen dan satu jalur operasi edit saat melakukannya.
