// @ts-check
'use strict';

const LANGUAGE_KEY='qreasee-lang';
const I18N_ATTRS=['title','aria-label','placeholder'];
const I18N_SKIP=[
  '#project-title','#home-account-name','#home-account-email','#account-name',
  '#selection-title','#container-title','#share-people .share-person-info strong',
  '#objects .tree-row','.comment-text','.comment-author','.comment-meta strong',
  '.comment-target','.home-project-info strong','[data-i18n-ignore]'
].join(',');
const I18N_SKIP_ATTR='#home-projects .home-project-card,[data-i18n-ignore]';

/** @type {Record<string,string>} */
const UI_EN={
  // Dashboard
  'Ruang kerja kolaboratif':'Collaborative workspace',
  'Ganti tema':'Change theme',
  'Tampilan':'Appearance',
  'Ganti bahasa':'Change language',
  'Bahasa':'Language',
  'Menu akun':'Account menu',
  'Masuk sebagai':'Signed in as',
  'Keluar dari akun':'Sign out',
  'Keluar':'Sign out',
  'Dashboard admin':'Admin dashboard',
  'KOLABORASI & KOMENTAR DI DALAM FILE':'COLLABORATION & COMMENTS INSIDE THE FILE',
  'Rancang bersama.':'Design together.',
  'Komentari di file.':'Comment inside the file.',
  'Model 3D, komentar per objek, dan revisi dalam satu ruang kerja — bukan terpisah di chat. Bagikan satu tautan; tim bisa mengedit, berkomentar, atau melihat langsung dari browser.':
    '3D models, per-object comments, and revisions in one workspace — not scattered across chat. Share one link; your team can edit, comment, or view right in the browser.',
  'Keunggulan Qreasee':'Why Qreasee',
  'Komentar per objek':'Per-object comments',
  'Kolaborasi real-time':'Real-time collaboration',
  'Akses edit / komentar / lihat':'Edit / comment / view access',
  'Proyek baru':'New project',
  'Mulai dari kanvas kosong':'Start from a blank canvas',
  'Buka contoh':'Open example',
  'Jelajahi model awal Qreasee':'Explore a starter Qreasee model',
  'PROYEK ANDA':'YOUR PROJECTS',
  'Terakhir dibuka':'Recently opened',
  'Tersimpan di browser ini':'Saved in this browser',
  'Tersimpan pada akun Google Anda':'Saved to your Google account',
  'Qreasee · Rancang bersama, komentari di file.':'Qreasee · Design together, comment inside the file.',
  'Komentar per objek · Kolaborasi real-time':'Per-object comments · Real-time collaboration',
  'Belum ada proyek terbaru':'No recent projects yet',
  'Buat proyek baru untuk mulai menggambar bersama.':'Create a new project to start drawing together.',
  'Proyek tanpa judul':'Untitled project',
  'Belum dibuka di perangkat ini':'Not opened on this device yet',
  'Masuk ke Qreasee':'Sign in to Qreasee',
  'Gunakan akun Google untuk membuka dan mengedit proyek bersama.':'Use your Google account to open and edit shared projects.',
  'Masuk dengan Google':'Sign in with Google',
  'Memeriksa sesi…':'Checking session…',
  'Gunakan akun Google untuk membuka proyek.':'Use a Google account to open the project.',

  // Project header and file menu
  'Ruang kerja':'Workspace',
  'Ganti nama proyek':'Rename project',
  'Menu proyek':'Project menu',
  'Semua proyek':'All projects',
  'Proyek kosong':'Blank project',
  'Buka contoh baru':'Open new example',
  'Impor SketchUp (.skp)':'Import SketchUp (.skp)',
  'Unduh model OBJ':'Download OBJ model',
  'Unduh model DWG':'Download DWG model',
  'Unduh Layout DWG':'Download Layout DWG',
  'Unduh data proyek':'Download project data',
  'Urungkan (Ctrl+Z)':'Undo (Ctrl+Z)',
  'Urungkan':'Undo',
  'Ulangi (Ctrl+Shift+Z)':'Redo (Ctrl+Shift+Z)',
  'Ulangi':'Redo',
  'Impor SketchUp':'Import SketchUp',
  'Ekspor file':'Export file',
  'Model DWG':'DWG model',
  'Layout DWG':'Layout DWG',
  'Data proyek (.json)':'Project data (.json)',
  'Model':'Model',
  'Layout':'Layout',
  'Cari objek':'Search objects',
  'Menghubungkan':'Connecting',
  'Terputus':'Disconnected',
  'Lokal':'Local',
  'Editor aktif':'Active editors',
  'Tampilkan komentar':'Show comments',
  'Tampilkan properti':'Show properties',
  'Bagikan':'Share',

  // Tool rail, stage and tools
  'Alat model':'Model tools',
  'Struktur model':'Model structure',
  'Bidang potong':'Section plane',
  'Bidang baru':'New section plane',
  '＋ Bidang baru':'＋ New section plane',
  'Geometri tersembunyi (Shift+H)':'Hidden geometry (Shift+H)',
  'Tampilkan geometri tersembunyi':'Show hidden geometry',
  'Paskan model ke layar (Shift+F)':'Fit model to screen (Shift+F)',
  'Paskan model':'Fit model',
  'Cetak / PDF':'Print / PDF',
  'Ubah lebar bilah alat':'Resize tool rail',
  'Tarik untuk mengubah lebar bilah alat':'Drag to resize the tool rail',
  'Ubah lebar properti':'Resize properties panel',
  'Tarik untuk mengubah lebar properti':'Drag to resize the properties panel',
  'Tutup struktur model':'Close model structure',
  'Objek model':'Model objects',
  'Grid datum':'Datum grids',
  'Lembar arsitektur':'Architectural sheet',
  'Tampilan tertaut':'Linked views',
  'Denah':'Plan',
  'Tampak depan':'Front elevation',
  'Tampak kanan':'Right elevation',
  'Aksonometri':'Axonometric',
  'Kanvas model':'Model canvas',
  'Kanvas model 3D':'3D model canvas',
  'Material':'Material',
  'Cat dasar':'Base paint',
  'Skala pola':'Pattern scale',
  'Tulis komentar':'Write comment',
  'Tambah komentar':'Add comment',
  'Tutup komentar':'Close comments',
  'Tulis komentar… gunakan @ untuk menyebut orang':'Write a comment… use @ to mention someone',
  'Isi komentar':'Comment text',
  'Kirim':'Send',
  'Tampilan kamera':'Camera view',
  'Perspektif':'Perspective',
  'Arah sumbu':'Axis orientation',
  'Membuka proyek…':'Opening project…',
  'Panjang':'Length',
  'Ukuran gambar':'Drawing size',
  'Satuan':'Units',
  'Satuan panjang':'Length units',
  'Perkecil':'Zoom out',
  'Perbesar':'Zoom in',
  'Perkecil lembar':'Zoom out sheet',
  'Perbesar lembar':'Zoom in sheet',
  'Zoom lembar':'Sheet zoom',
  'Pilih':'Select',
  'Garis':'Line',
  'Busur':'Arc',
  'Offset':'Offset',
  'Persegi panjang':'Rectangle',
  'Lingkaran':'Circle',
  'Push/Pull':'Push/Pull',
  'Pindah':'Move',
  'Rotate':'Rotate',
  'Skala':'Scale',
  'Penghapus':'Eraser',
  'Ukur':'Measure',
  'Orbit':'Orbit',
  'Geser kamera':'Pan camera',
  'Pilih objek, klik titik awal, lalu klik titik tujuan; snap 3D dan sumbu Z dengan panah Atas/Bawah':
    'Select objects, click the start point, then click the destination; snap 3D and the Z axis with the Up/Down arrows',
  'Tarik kiri ke kanan untuk memuat seluruh objek; kanan ke kiri untuk yang tersentuh. Klik tiga kali untuk objek terhubung':
    'Drag left to right to select fully covered objects; right to left for touched objects. Triple-click to select connected objects',
  'Klik awal, ketik panjang, lalu klik arah titik akhir':'Click the start, type a length, then click the end direction',
  'Klik pusat, ketik radius atau radius, sudut, lalu klik arah; tanpa angka gunakan tiga klik':
    'Click the center, type a radius or radius and angle, then click a direction; without numbers use three clicks',
  'Klik perimeter bidang, lalu tentukan jarak; ketik jarak setelah klik pertama':
    'Click a face perimeter, then set the distance; type a distance after the first click',
  'Klik awal, ketik X × Y, lalu klik arah pada bidang horizontal atau vertikal':
    'Click the start, type X × Y, then click a direction on a horizontal or vertical plane',
  'Klik pusat, ketik radius, lalu klik arah':'Click the center, type a radius, then click a direction',
  'Klik bidang, ketik jarak, lalu klik arah atas atau bawah':'Click a face, type a distance, then click up or down',
  'Klik pusat rotasi, lalu tentukan sudut; ketik angka lalu Enter untuk presisi':
    'Click the rotation center, then set an angle; type a number and press Enter for precision',
  'Tarik pegangan kotak skala; Ctrl = tentang pusat, Shift = seragam; ketik faktor lalu Enter':
    'Drag a scale box grip; Ctrl = about center, Shift = uniform; type a factor and press Enter',
  'Pilih objek atau Group, lalu tarik pegangan skala.':'Select an object or Group, then drag a scale grip.',
  'Pilih objek atau Group terlebih dahulu.':'Select an object or Group first.',
  'Untuk Component, gunakan Edit isi sebelum skala.':'For a Component, use Edit contents before scaling.',
  'Tarik pegangan kotak skala. Ctrl = tentang pusat, Shift = seragam.':
    'Drag a scale box grip. Ctrl = about center, Shift = uniform.',
  'Tarik pegangan kotak skala terlebih dahulu.':'Drag a scale box grip first.',
  'Skala tidak berubah.':'Scale did not change.',
  'Tunggu penyimpanan selesai.':'Wait for saving to finish.',
  'Skala · tentang titik lawan · Ctrl = pusat · Shift = seragam':
    'Scale · about opposite point · Ctrl = center · Shift = uniform',
  'Klik objek untuk menghapus; Ctrl+Z untuk mengurungkan':'Click an object to delete it; Ctrl+Z to undo',
  'Klik titik awal, lalu gerakkan kursor untuk membaca jarak sampai titik akhir':
    'Click the start point, then move the cursor to read the distance to the end point',
  'Klik bidang untuk menempatkan potongan; geser sepanjang normal lalu klik lagi':
    'Click a face to place a section; drag along the normal then click again',
  'Pilih material pada palet, lalu klik objek atau Group untuk menerapkannya':
    'Choose a material from the palette, then click an object or Group to apply it',
  'Tarik untuk memutar kamera':'Drag to orbit the camera',
  'Tarik untuk menggeser kamera':'Drag to pan the camera',

  // Layout
  'Editor lembar gambar':'Drawing sheet editor',
  'Alat Layout':'Layout tools',
  'Double click view untuk mengedit isinya':'Double-click a view to edit its contents',
  'Selesai edit view':'Finish editing view',
  'Lembar arsitektur A3':'A3 architectural sheet',
  'Lembar dan View Browser':'Sheet and View Browser',
  'Lembar gambar':'Drawing sheet',
  'Pratinjau lembar saat ini':'Current sheet preview',
  'A3 · Gulir untuk menavigasi lembar':'A3 · Scroll to navigate the sheet',
  'View Browser':'View Browser',
  'Tarik view ke lembar atau klik untuk menambahkan.':'Drag a view onto the sheet or click to add.',
  'Alat dalam view':'In-view tools',
  'Grid: klik kepala, lalu ekor. Dimensi: klik dua batang grid.':'Grid: click the head, then the tail. Dimension: click two grid lines.',
  'Grid':'Grid',
  'Teks':'Text',
  'Item terpilih':'Selected item',
  'Judul view':'View title',
  'Skala view':'View scale',
  'Nama grid':'Grid name',
  'Sembunyikan grid':'Hide grid',
  'Tampilkan grid':'Show grid',
  'Hapus dari lembar':'Remove from sheet',
  'Title block':'Title block',

  // Inspector
  'Properti objek':'Object properties',
  'Tutup properti':'Close properties',
  'Pilih objek di kanvas atau dari daftar untuk mengedit propertinya.':
    'Select an object on the canvas or from the list to edit its properties.',
  'Klik untuk memilih objek. Gunakan Shift + klik untuk menambah pilihan.':
    'Click to select an object. Use Shift + click to add to the selection.',
  'Edit teks pada lembar':'Edit text on sheet',
  'Ada tampilan yang terpotong. Gunakan penyebut skala yang lebih besar.':
    'A view is clipped. Use a larger scale denominator.',
  'Untuk menjaga skala, cetak A3 pada ukuran aktual (100%).':
    'To keep the scale, print A3 at actual size (100%).',
  'Tamu':'Guest',
  '(Anda)':'(you)',
  'DENAH':'PLAN',
  'AKSONOMETRI':'AXONOMETRIC',
  'TAMPAK DEPAN':'FRONT ELEVATION',
  'TAMPAK KANAN':'RIGHT ELEVATION',
  'Dimensi model dalam meter.':'Model dimensions in metres.',
  'Elevasi potong denah (':'Plan cut elevation (',
  'PROYEK':'PROJECT',
  'FORMAT / SKALA':'FORMAT / SCALE',
  'NO. GAMBAR':'DRAWING NO.',
  'DIGAMBAR':'DRAWN',
  'DIPERIKSA':'CHECKED',
  'TANPA SKALA':'NO SCALE',
  'POTONG':'CUT',
  'BERAGAM':'VARIOUS',
  'Edit isi':'Edit contents',
  'Duplikat':'Duplicate',
  'Urai':'Explode',
  'Hapus':'Delete',
  'Keluar dari edit isi':'Exit editing contents',
  'Nama objek':'Object name',
  'Dimensi':'Dimensions',
  'Lebar':'Width',
  'Tinggi':'Height',
  'Posisi':'Position',
  'Rotasi °':'Rotation °',
  'Terapkan perubahan':'Apply changes',
  'Judul proyek':'Project title',
  'Judul ruang':'Room title',
  'Contoh: Ruang keluarga':'Example: Living room',
  'Nomor gambar':'Drawing number',
  'Digambar oleh':'Drawn by',
  'Diperiksa oleh':'Checked by',
  'Tanggal gambar':'Drawing date',
  'Skala awal view':'Initial view scale',
  'Elevasi potong denah':'Plan cut elevation',
  'Catatan':'Notes',
  'Simpan lembar':'Save sheet',

  // Comments and sections
  'Komentar':'Comments',
  'Belum ada komentar. Klik kanan objek, Group, atau Component lalu pilih Komentar.':
    'No comments yet. Right-click an object, Group, or Component and choose Comments.',
  'Komentar terikat pada objek. Menghapus objek juga menghapus komentarnya.':
    'Comments are attached to objects. Deleting an object also deletes its comments.',
  'Balasan':'Reply',
  'Selesai':'Resolved',
  'Balas':'Reply',
  'Selesaikan':'Resolve',
  'Buka lagi':'Reopen',
  'Balas komentar':'Reply to comment',
  'Tulis komentar terlebih dahulu.':'Write a comment first.',
  'Objek target sudah tidak ada.':'The target object no longer exists.',
  'Mengirim…':'Sending…',
  'Komentar gagal dikirim.':'Comment failed to send.',
  'Komentar ditambahkan.':'Comment added.',
  'Komentar dihapus.':'Comment deleted.',
  'Komentar ditandai selesai.':'Comment marked resolved.',
  'Komentar dibuka lagi.':'Comment reopened.',
  'Potongan hanya berlaku di viewport Model; view Layout tidak terpotong. Klik tepi bidang untuk menggeser, atau klik kanan untuk menggeser/menghapus.':
    'Sections only apply to the Model viewport; Layout views are not cut. Drag a plane edge to move it, or right-click to move/delete it.',
  'Geser bidang':'Move plane',
  'Balik arah':'Flip direction',
  'Sembunyikan bidang':'Hide plane',
  'Tampilkan bidang':'Show plane',
  'Hapus bidang':'Delete plane',
  'Sembunyikan objek':'Hide object',
  'Tampilkan objek':'Show object',

  // Dialogs
  'Nama proyek':'Project name',
  'Nama ini tampil pada proyek bersama dan menjadi nama file saat diunduh.':
    'This name appears on the shared project and becomes the file name when downloaded.',
  'Batal':'Cancel',
  'Simpan nama':'Save name',
  'Bagikan proyek':'Share project',
  'Tutup':'Close',
  'Orang dengan akses':'People with access',
  'Akses tautan':'Link access',
  'Dapat mengedit':'Can edit',
  'Dapat berkomentar':'Can comment',
  'Hanya melihat':'View only',
  'Nama tampilan':'Display name',
  'Tautan ruang':'Room link',
  'Salin tautan':'Copy link',
  'Nama':'Name',
  'Buat':'Create',
  'Pemilik':'Owner',
  'Akses penuh':'Full access',
  'Peserta aktif':'Active participant',
  'Pemilik proyek tetap dapat mengedit. Pilih akses untuk siapa pun yang membuka tautan.':
    'The project owner can always edit. Choose access for anyone who opens the link.',

  // Dynamic labels and common statuses
  'Revisi':'Revision',
  'objek':'objects',
  'Grup':'Group',
  'Bidang atas':'Top face',
  'Bidang bawah':'Bottom face',
  'Bidang tepi':'Edge face',
  'Bidang 3D':'3D plane',
  'Bidang vertikal':'Vertical plane',
  'Bentuk 3D':'3D shape',
  'Bidang':'Plane',
  'Campuran':'Mixed',
  'Kustom':'Custom',
  'Tanpa material':'No material',
  'Material kustom':'Custom material',
  'Unggah material dari PC':'Upload material from PC',
  'Unggah material':'Upload material',
  'Bata merah':'Red brick',
  'Hebel / AAC':'AAC block',
  'Kayu':'Timber',
  'Seng':'Zinc',
  'Genteng tanah liat':'Clay roof tile',
  'Genteng beton':'Concrete roof tile',
  'Kaca':'Glass',
  'Rumput':'Grass',
  'Pasir':'Sand',
  'Aspal':'Asphalt',
  'Logam':'Metal',
  'Keramik putih 40x40':'White ceramic 40x40',
  'Keramik beige 60x60':'Beige ceramic 60x60',
  'Keramik hitam 60x60':'Black ceramic 60x60',
  'Akses ini tidak dapat mengubah model.':'This access cannot modify the model.',
  'Akses ini hanya dapat melihat proyek.':'This access can only view the project.',
  'Akses ini hanya dapat menambah atau menghapus komentar.':'This access can only add or delete comments.',
  'Ruang model siap.':'Model space ready.',
  'Perubahan tersimpan.':'Changes saved.',
  'Menyimpan perubahan.':'Saving changes.',
  'Perubahan gagal disimpan.':'Changes failed to save.',
  'Sinkronisasi gagal.':'Sync failed.',
  'Server tidak dapat dihubungi. Muat ulang halaman untuk mencoba lagi.':
    'Cannot reach the server. Reload the page to try again.',
  'Sambungan terputus saat menyimpan. Revisi akan diperiksa ulang.':
    'Connection lost while saving. The revision will be checked again.',
  'Penyimpanan masih berjalan. Coba impor lagi sesaat lagi.':
    'A save is still running. Try importing again in a moment.',
  'Klik permukaan objek untuk menerapkan material.':'Click an object face to apply the material.',
  'Tidak ada permukaan untuk dicat.':'There are no surfaces to paint.',
  'Material dihapus.':'Material removed.',
  'Pilih berkas gambar untuk material.':'Choose an image file for the material.',
  'Ukuran gambar maksimal 8 MB.':'The maximum image size is 8 MB.',
  'Gambar material gagal dibaca.':'The material image could not be read.',
  'Maksimal 12 material kustom.':'You can have at most 12 custom materials.',
  'Bidang potong diperbarui.':'Section plane updated.',
  'Bidang potong dihapus.':'Section plane deleted.',
  'Objek dihapus.':'Object deleted.',
  'Objek ditampilkan kembali.':'Object shown again.',
  'Objek disembunyikan.':'Object hidden.',
  'Model DWG berhasil diunduh.':'DWG model downloaded.',
  'Lembar Layout DWG berhasil diunduh.':'Layout DWG sheet downloaded.',
  'Bukaan menembus balok dibuat.':'Opening cut through the block.',
  'Hanya pemilik proyek yang dapat mengganti nama proyek.':'Only the project owner can rename the project.',
  'Tanggal gunakan format YYYY-MM-DD.':'Use the date format YYYY-MM-DD.',
  'Nama grid sudah digunakan.':'That grid name is already used.',
  'Proyek tidak dapat dibuka. Periksa koneksi atau tautannya.':'The project could not be opened. Check the connection or link.',
  'Proyek tidak dapat dibuka.':'The project could not be opened.',
  'Gagal keluar.':'Failed to sign out.',
  'Ruang tidak ditemukan.':'Room not found.',
  'Perintah tidak valid.':'Invalid command.',
  'Double click view yang ingin diedit terlebih dahulu.':'Double-click the view you want to edit first.',
  'Grid tersedia pada denah dan tampak ortografis.':'Grids are available in plan and orthographic elevations.',
  'Kepala grid ditetapkan. Klik titik ekornya.':'Grid head set. Click its tail point.',
  'Grid tidak dapat dibuat pada view ini.':'A grid cannot be created in this view.',
  'Dimensi tersedia pada denah dan tampak ortografis.':'Dimensions are available in plan and orthographic elevations.',
  'Klik batang grid pertama, lalu batang grid sebelahnya.':'Click the first grid line, then the adjacent one.',
  'Dimensi antar-grid memerlukan dua garis sejajar.':'Grid dimensions need two parallel lines.',
  'Dimensi antar-grid dibuat. Pilih pasangan berikutnya.':'Grid dimension created. Choose the next pair.',
  'Double click view lain untuk beralih.':'Double-click another view to switch.',
  'Sudut rotasi masih 0°. Gerakkan kursor atau ketik sudut.':'Rotation is still 0°. Move the cursor or type an angle.',
  'Tentukan pusat rotasi terlebih dahulu.':'Set the rotation center first.',
  'Tentukan jarak offset ke dalam atau ke luar.':'Set an inward or outward offset distance.',
  'Klik perimeter bidang terlebih dahulu.':'Click a face perimeter first.',
  'Sisi balok ini belum dapat ditarik karena memiliki bukaan.':'This block side cannot be pulled because it has an opening.',
  'Bukaan belum dapat dipotong pada tutup solid ini.':'The opening cannot be cut on this solid cap yet.',
  'Arah pandang sejajar bidang vertikal. Putar kamera sedikit.':'The view is parallel to a vertical plane. Orbit the camera slightly.',
  'Titik akhir harus berbeda dari titik awal.':'The end point must differ from the start point.',
  'Klik arah menjauh dari titik awal.':'Click a direction away from the start point.',
  'Ketik panjang, lalu klik arah titik akhir.':'Type a length, then click the end direction.',
  'Masukkan sudut, misalnya 30 atau -45.':'Enter an angle, such as 30 or -45.',
  'Pilih objek atau Group yang akan disembunyikan.':'Select the object or Group to hide.',
  'Pilih objek atau Group. Untuk Component, gunakan Edit isi.':
    'Select an object or Group. For a Component, use Edit contents.',
  'Gunakan denah atau tampilan 3D untuk menggambar.':'Use plan or a 3D view to draw.',
  'Gunakan denah atau tampilan 3D untuk mengukur.':'Use plan or a 3D view to measure.',
  'Gunakan denah atau tampilan 3D untuk Offset.':'Use plan or a 3D view for Offset.',
  'Gunakan denah atau tampilan 3D untuk memasang busur.':'Use plan or a 3D view to place an arc.',
  'Gunakan denah atau aksonometri untuk menggambar.':'Use plan or axonometric view to draw.',
  'Gunakan tampilan 3D dan buka Edit isi untuk mengubah permukaan Group atau Component.':
    'Use a 3D view and open Edit contents to change a Group or Component surface.',
  'Pilih bidang yang akan ditarik.':'Choose the face to pull.',
  'Pilih objek terlebih dahulu, lalu tentukan titik awal.':'Select objects first, then set the start point.',
  'Pilih objek terlebih dahulu, lalu klik pusat rotasi.':'Select objects first, then click the rotation center.',
  'Tentukan titik awal pada bidang yang terlihat.':'Set the start point on a visible face.',
  'Tentukan pusat rotasi pada bidang yang terlihat.':'Set the rotation center on a visible face.',
  'Titik tujuan masih sama dengan titik awal.':'The destination is still the same as the start point.',
  'Alt + klik memerlukan bidang horizontal yang terlihat.':'Alt + click needs a visible horizontal face.',
  'Klik bidang di dalam Group/Component, atau keluar dari Edit isi.':
    'Click a face inside the Group/Component, or exit Edit contents.',
  'Arahkan klik tujuan pada bidang yang terlihat.':'Point the destination click at a visible face.',
  'Sumbu Z tidak terlihat pada arah kamera ini. Putar tampilan atau tekan panah lagi.':
    'The Z axis is not visible from this camera direction. Orbit the view or press the arrow again.',
  'Pengukuran dibatalkan. Klik titik awal baru atau Esc untuk keluar.':
    'Measurement cancelled. Click a new start point or press Esc to exit.',
  'Bidang potong dibatalkan.':'Section plane cancelled.',
  'Klik sebuah bidang pada model untuk menempatkan bidang potong.':'Click a model face to place a section plane.',
  'Klik permukaan bidang untuk menempatkan bidang potong.':'Click a face to place a section plane.',
  'Bidang potong siap. Geser sepanjang normal, lalu klik kedua.':'Section plane ready. Drag along the normal, then click again.',
  'Geser sepanjang normal bidang, lalu klik kedua untuk menetapkan.':'Drag along the face normal, then click again to set it.',
  'Klik untuk menetapkan lengkung busur. Esc untuk membatalkan.':'Click to set the arc curve. Press Esc to cancel.',
  'Gerakkan kursor menjauh dari garis untuk menentukan lengkung busur.':'Move the cursor away from the line to set the arc curve.',
  'Arahkan kursor ke bidang untuk melanjutkan garis.':'Point the cursor at a face to continue the line.',
  'Arahkan kursor pada bidang untuk menentukan sudut.':'Point the cursor at a face to set the angle.',
  'Gerakkan ke dalam atau ke luar bidang; klik kedua atau ketik jarak lalu Enter.':
    'Move inward or outward; click again or type a distance and press Enter.',
  'Klik perimeter bidang datar yang akan di-offset.':'Click the perimeter of the flat face to offset.',
  'Perimeter bidang tidak valid untuk Offset.':'The face perimeter is not valid for Offset.',
  'Mulai tarik di luar pusat objek.':'Start the pull outside the object center.',
  'Klik pada arah tarik yang jelas.':'Click in a clear pull direction.',
  'Arahkan klik kedua pada bidang gambar.':'Point the second click at the drawing plane.',
  'Klik ketiga untuk menentukan lengkung busur.':'Click a third time to set the arc curve.',
  'Klik menjauh dari titik pusat untuk menentukan arah busur.':'Click away from the center to set the arc direction.'
};

/** @type {Array<[RegExp, (match: RegExpExecArray) => string]>} */
const UI_PATTERNS=[
  [/^Komentar \((\d+) belum selesai\)$/,match=>`Comments (${match[1]} open)`],
  [/^Terakhir dibuka (.+)$/,match=>`Last opened ${match[1]}`],
  [/^Revisi (\d+)$/,match=>`Revision ${match[1]}`],
  [/^(\d+) objek$/,match=>`${match[1]} objects`],
  [/^(\d+) komentar$/,match=>`${match[1]} comments`],
  [/^(\d+) balasan$/,match=>`${match[1]} replies`],
  [/^(\d+) objek dipilih \((bersinggungan|di dalam kotak)\)\.$/,match=>
    `${match[1]} objects selected (${match[2]==='bersinggungan'?'crossing':'inside the box'}).`],
  [/^(\d+) objek terhubung dipilih\.$/,match=>`${match[1]} connected objects selected.`],
  [/^(\d+) objek dihapus\.$/,match=>`${match[1]} objects deleted.`],
  [/^(\d+) garis dihapus\.$/,match=>`${match[1]} lines deleted.`],
  [/^(\d+) bagian SketchUp berhasil diimpor\.$/,match=>`${match[1]} SketchUp parts imported.`],
  [/^(\d+) bidang baru terbentuk dari garis\.$/,match=>`${match[1]} new faces formed from lines.`],
  [/^(\d+) pilihan\. Tekan G untuk Group atau Q untuk Component\.$/,match=>
    `${match[1]} selected. Press G to Group or Q to Component.`],
  [/^Pilih (.+)$/,match=>`Select ${match[1]}`],
  [/^(Objek|Grup|Group|Component) · (.+)$/,match=>
    `${({Objek:'Object',Grup:'Group',Group:'Group',Component:'Component'})[match[1]]||match[1]} · ${match[2]}`],
  [/^Bidang potong (.+)$/,match=>`Section plane ${match[1]}`],
  [/^(DENAH|AKSONOMETRI|TAMPAK DEPAN|TAMPAK KANAN)(\s*\/\s*.+)$/,match=>
    `${({DENAH:'PLAN',AKSONOMETRI:'AXONOMETRIC','TAMPAK DEPAN':'FRONT ELEVATION','TAMPAK KANAN':'RIGHT ELEVATION'})[match[1]]}${match[2]}`],
  [/^Mengedit view: (.+)$/,match=>`Editing view: ${match[1]}`],
  [/^Akses tautan: (.+)\.$/,match=>`Link access: ${match[1]}.`],
  [/^Skala ([\d.,]+) · tentang titik lawan · seragam$/,match=>`Scale ${match[1]} · about opposite point · uniform`],
  [/^Skala ([\d.,]+) · tentang pusat · seragam$/,match=>`Scale ${match[1]} · about center · uniform`],
  [/^Skala ([\d.,]+) · tentang titik lawan$/,match=>`Scale ${match[1]} · about opposite point`],
  [/^Skala ([\d.,]+) · tentang pusat$/,match=>`Scale ${match[1]} · about center`],
  [/^Skala ([\d.,]+) diterapkan\.$/,match=>`Scale ${match[1]} applied.`],
  [/^Skala ([\d.,]+) · tekan Enter untuk menerapkan$/,match=>`Scale ${match[1]} · press Enter to apply`],
  [/^Skala ((?:X|Y|Z)(?: · (?:X|Y|Z))*)(.*)$/,match=>
    `Scale ${match[1]}${match[2].replace('Ctrl = tentang pusat','Ctrl = about center').replace('Shift = seragam','Shift = uniform')}`],
  [/^Akses Anda (.+); alat gambar dinonaktifkan\.$/,match=>`Your access is ${match[1]}; drawing tools are disabled.`],
  [/^Material "(.+)" diunggah\. Klik objek untuk menerapkannya\.$/,match=>
    `Material "${match[1]}" uploaded. Click an object to apply it.`],
  [/^(.+) dipilih\. Klik objek atau Group untuk menerapkannya\.$/,match=>
    `${match[1]} selected. Click an object or Group to apply it.`],
  [/^Skala pola (\d+) cm\.$/,match=>`Pattern scale ${match[1]} cm.`],
  [/^Skala kuas (\d+) cm\.$/,match=>`Brush scale ${match[1]} cm.`],
  [/^Garis (.+)\. Klik titik berikutnya atau Esc untuk selesai\.$/,match=>
    `Line ${match[1]}. Click the next point or press Esc to finish.`],
  [/^Tinggi (.+)$/,match=>`Height ${match[1]}`],
  [/^Jarak (.+)$/,match=>`Distance ${match[1]}`],
  [/^Offset (.+)$/,match=>`Offset ${match[1]}`],
  [/^Rotasi (.+)$/,match=>`Rotation ${match[1]}`],
  [/^Skala (.+)$/,match=>`Scale ${match[1]}`],
  [/^Sudut (.+)$/,match=>`Angle ${match[1]}`],
  [/^(.+) \(Anda\)$/,match=>`${match[1]} (you)`],
  [/^Hanya pemilik proyek yang dapat mengubah akses\. Anda: (.+)\.$/,match=>
    `Only the project owner can change access. You: ${match[1]}.`],
  [/^DIGAMBAR\s+(.+)$/,match=>`DRAWN ${match[1]}`],
  [/^DIPERIKSA\s+(.+)$/,match=>`CHECKED ${match[1]}`],
  [/^A3\s+\/\s+(.+)$/,match=>`A3 / ${match[1]==='BERAGAM'?'VARIOUS':match[1]}`],
  [/^Impor SKP gagal: (.+)$/,match=>`SKP import failed: ${match[1]}`],
  [/^Ekspor DWG gagal: (.+)$/,match=>`DWG export failed: ${match[1]}`],
  [/^Ekspor Layout DWG gagal: (.+)$/,match=>`Layout DWG export failed: ${match[1]}`]
];

let uiLanguage='id';
try {
  const saved=localStorage.getItem(LANGUAGE_KEY);
  if (saved==='id'||saved==='en') uiLanguage=saved;
} catch { /* Storage may be disabled. */ }

const originalText=new WeakMap();
const lastText=new WeakMap();
const originalAttributes=new WeakMap();
const lastAttributes=new WeakMap();
let translationScheduled=false;
let i18nStarted=false;

function uiLocale() {
  return uiLanguage==='en'?'en-GB':'id-ID';
}
/** @param {string} value */
function translateUiText(value) {
  if (uiLanguage!=='en'||!value) return value;
  const source=value.trim();
  if (!source) return value;
  const direct=UI_EN[source];
  if (direct) return value.replace(source,()=>direct);
  for (const [pattern,replacement] of UI_PATTERNS) {
    const match=pattern.exec(source);
    if (match) return value.replace(source,()=>replacement(match));
  }
  const suffix=/^(.*?)( \([^)]*\))$/.exec(source);
  if (suffix&&UI_EN[suffix[1]]) return value.replace(source,()=>UI_EN[suffix[1]]+suffix[2]);
  return value;
}
/** @param {string} value */
function t(value) {
  return translateUiText(value);
}
/** @param {Node} node @returns {boolean} */
function translatableText(node) {
  const parent=node.parentElement;
  if (!parent||['SCRIPT','STYLE','TEXTAREA'].includes(parent.tagName)) return false;
  return !parent.closest(I18N_SKIP);
}
function translateDom() {
  if (!document.body) return;
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{
    acceptNode:node=>node.nodeValue?.trim()&&translatableText(node)?
      NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT
  });
  const nodes=[];
  while (walker.nextNode()) nodes.push(/** @type {Text} */ (walker.currentNode));
  for (const node of nodes) {
    const current=node.nodeValue||'';
    const previous=lastText.get(node);
    let source=originalText.get(node);
    if (source===undefined||current!==previous) source=current;
    originalText.set(node,source);
    const output=uiLanguage==='en'?translateUiText(source):source;
    lastText.set(node,output);
    if (current!==output) node.nodeValue=output;
  }
  for (const element of document.body.querySelectorAll('[title],[aria-label],[placeholder]')) {
    if (element.closest(I18N_SKIP_ATTR)) continue;
    let origins=originalAttributes.get(element);
    if (!origins) {origins=new Map();originalAttributes.set(element,origins);}
    let last=lastAttributes.get(element);
    if (!last) {last=new Map();lastAttributes.set(element,last);}
    for (const attribute of I18N_ATTRS) {
      if (!element.hasAttribute(attribute)) continue;
      const current=element.getAttribute(attribute)||'';
      const previous=last.get(attribute);
      let source=origins.get(attribute);
      if (source===undefined||current!==previous) source=current;
      origins.set(attribute,source);
      const output=uiLanguage==='en'?translateUiText(source):source;
      last.set(attribute,output);
      if (current!==output) element.setAttribute(attribute,output);
    }
  }
}
function scheduleTranslation() {
  if (translationScheduled) return;
  translationScheduled=true;
  requestAnimationFrame(()=>{
    translationScheduled=false;
    translateDom();
  });
}
function syncLanguageControls() {
  for (const label of document.querySelectorAll('[data-lang-label]'))
    label.textContent=uiLanguage.toUpperCase();
  for (const id of ['home-language','studio-language']) {
    const button=/** @type {HTMLElement|null} */ (document.getElementById(id));
    if (!button) continue;
    const title=uiLanguage==='en'
      ? 'Language: English — click for Indonesian'
      : 'Bahasa: Indonesia — klik untuk English';
    button.title=title;
    button.setAttribute('aria-label',title);
  }
}
function syncToolLanguage() {
  if (typeof tools==='undefined'||typeof state==='undefined') return;
  for (const [id,[label,key]] of Object.entries(tools)) {
    const button=/** @type {HTMLElement|null} */ (
      document.querySelector('#tool-buttons [data-tool="'+id+'"]'));
    if (!button) continue;
    const shortcut=id==='select'?'Space / V':key;
    const title=t(label)+(shortcut?' ('+shortcut+')':'');
    button.title=title;
    button.setAttribute('aria-label',t(label));
  }
  const hint=document.getElementById('tool-hint');
  if (hint&&tools[state.tool]) hint.textContent=t(tools[state.tool][2]);
}
function setLanguage(language) {
  uiLanguage=language==='en'?'en':'id';
  try { localStorage.setItem(LANGUAGE_KEY,uiLanguage); } catch { /* Storage may be disabled. */ }
  document.documentElement.lang=uiLanguage;
  translateDom();
  syncLanguageControls();
  syncToolLanguage();
  if (typeof state!=='undefined'&&state?.room&&state.doc) {
    if (typeof refresh==='function') refresh(true);
    const commentsPanel=/** @type {HTMLElement|null} */ (document.querySelector('#comments-panel'));
    if (typeof renderComments==='function'&&commentsPanel&&!commentsPanel.hidden)
      renderComments();
    const sectionsPanel=/** @type {HTMLElement|null} */ (document.querySelector('#sections-panel'));
    if (typeof renderSections==='function'&&sectionsPanel&&!sectionsPanel.hidden)
      renderSections();
    if (typeof renderMaterials==='function') renderMaterials();
    const shareDialog=/** @type {HTMLDialogElement|null} */ (document.querySelector('#share-dialog'));
    if (shareDialog?.open&&typeof renderShareDialog==='function') renderShareDialog();
    if (state.layout&&typeof drawSheet==='function') drawSheet();
    if (typeof redraw==='function') redraw();
  } else if (typeof renderProjectHome==='function') {
    renderProjectHome();
  }
  translateDom();
  syncToolLanguage();
}
function initI18n() {
  if (i18nStarted) return;
  i18nStarted=true;
  for (const id of ['home-language','studio-language']) {
    const button=document.getElementById(id);
    if (button) button.addEventListener('click',()=>setLanguage(uiLanguage==='en'?'id':'en'));
  }
  document.documentElement.lang=uiLanguage;
  translateDom();
  syncLanguageControls();
  syncToolLanguage();
  new MutationObserver(records=>{
    for (const record of records) {
      if (record.type==='characterData') {
        const node=/** @type {Text} */ (record.target);
        if (node.nodeValue!==lastText.get(node)) {
          originalText.delete(node);
          lastText.delete(node);
        }
      } else if (record.type==='attributes') {
        const element=/** @type {Element} */ (record.target);
        const attribute=record.attributeName;
        if (!attribute) continue;
        if (element.getAttribute(attribute)!==lastAttributes.get(element)?.get(attribute)) {
          originalAttributes.get(element)?.delete(attribute);
          lastAttributes.get(element)?.delete(attribute);
        }
      }
    }
    scheduleTranslation();
  }).observe(document.body,{
    subtree:true,childList:true,characterData:true,
    attributes:true,attributeFilter:I18N_ATTRS
  });
}
(/** @type {any} */ (window)).qreaseeI18n={get language(){return uiLanguage;},setLanguage,t};

export { t, uiLocale, initI18n, setLanguage };
