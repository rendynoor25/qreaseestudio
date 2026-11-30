(() => {
  // web/studio/state.js
  var identity = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bits = crypto.getRandomValues(new Uint8Array(16));
    bits[6] = bits[6] & 15 | 64;
    bits[8] = bits[8] & 63 | 128;
    const hex = [...bits].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  };
  var storedName = (localStorage.getItem("qreasee-name") || "Tamu").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 32) || "Tamu";
  var state = {
    room: "",
    client: identity(),
    name: storedName,
    doc: null,
    meshes: [],
    plans: [],
    selected: /* @__PURE__ */ new Set(),
    inside: null,
    tool: "select",
    layout: false,
    busy: false,
    snapping: true,
    inference: null,
    undo: [],
    redo: [],
    drag: null,
    arcPending: null,
    linePending: null,
    linePress: null,
    drawPending: null,
    movePending: null,
    rotatePending: null,
    offsetPending: null,
    offsetHover: null,
    measurePending: null,
    sectionPending: null,
    sectionHover: null,
    hits: [],
    hoverKey: null,
    epoch: 0,
    polling: false,
    syncFailures: 0,
    peers: [],
    cursor: null,
    canManageShare: !window.qreaseeCloudPost,
    shareRole: "edit",
    showHidden: false
  };
  var camera = {
    yaw: 0.62,
    pitch: 0.48,
    axes: null,
    scale: 40,
    base: 40,
    baseDistance: 22,
    x: 0,
    y: 0,
    center: [0, 0, 0],
    distance: 22,
    perspective: true
  };
  var editorContext = {
    state,
    camera,
    layout: {
      tool: "select",
      selected: null,
      drag: null,
      dimensionStart: null,
      activeViewId: null,
      gridPending: null,
      gridHover: null,
      selectedGridId: null,
      hoverGridId: null,
      zoom: 1
    }
  };
  var layoutRuntime = editorContext.layout;

  // web/studio/state-entry.js
  Object.assign(window, { state, camera, identity, editorContext, layoutRuntime });
  if (typeof /** @type {any} */
  window.redraw !== "function")
    /** @type {any} */
    window.redraw = () => {
    };
})();
(() => {
  // web/studio/units.js
  var unitFactors = { m: 1, cm: 100, mm: 1e3 };
  var displayUnit = "m";
  try {
    const saved = localStorage.getItem("qreasee-unit");
    if (saved && unitFactors[saved]) displayUnit = saved;
  } catch {
  }
  function getDisplayUnit() {
    return displayUnit;
  }
  function setDisplayUnit(next) {
    if (!unitFactors[next]) return displayUnit;
    displayUnit = next;
    /** @type {any} */
    window.displayUnit = next;
    try {
      localStorage.setItem("qreasee-unit", next);
    } catch {
    }
    return displayUnit;
  }
  var displayLength = (value) => Number((value * unitFactors[displayUnit]).toFixed(displayUnit === "m" ? 3 : displayUnit === "cm" ? 2 : 1));
  var lengthLabel = (value) => displayLength(value) + " " + displayUnit;
  function measurement(tool = state.tool) {
    const input = (
      /** @type {HTMLInputElement|null} */
      document.getElementById("line-length")
    );
    const raw = input ? input.value.trim() : "";
    if (!raw) return null;
    if (tool === "rotate") {
      const angle = Number(raw.replace(",", "."));
      return Number.isFinite(angle) ? { primary: angle } : { invalid: true };
    }
    if (tool === "scale") {
      const factor = Number(raw.replace(",", "."));
      return Number.isFinite(factor) && factor > 0 ? { primary: factor } : { invalid: true };
    }
    const pair = tool === "rectangle" || tool === "arc";
    const parts = pair ? raw.split(/\s*[xX,;]\s*|\s+/).filter(Boolean) : [raw.replace(",", ".")];
    const first = Number(parts[0]), second = Number(parts[1]);
    if (!Number.isFinite(first) || first <= 0 || tool === "rectangle" && (parts.length !== 2 || !Number.isFinite(second) || second <= 0) || tool === "arc" && (parts.length > 2 || parts.length === 2 && (!Number.isFinite(second) || second === 0 || Math.abs(second) > 360)) || !pair && parts.length !== 1) return { invalid: true };
    return {
      primary: first / unitFactors[displayUnit],
      secondary: tool === "rectangle" ? second / unitFactors[displayUnit] : tool === "arc" ? parts.length === 2 ? second : 90 : void 0
    };
  }
  function measurementError() {
    showStatus(state.tool === "rotate" ? "Masukkan sudut, misalnya 30 atau -45." : state.tool === "rectangle" ? "Masukkan X \xD7 Y, misalnya 2 x 3." : state.tool === "arc" ? "Masukkan radius atau radius, sudut (misalnya 2, 90)." : "Masukkan ukuran positif.");
  }
  function updateLineLength() {
    const pending = state.linePending;
    if (!pending) return;
    const distance = pending.b ? Math.hypot(
      pending.b[0] - pending.a[0],
      pending.b[1] - pending.a[1],
      pending.b[2] - pending.a[2]
    ) : 0;
    const preview = document.getElementById("measure-preview");
    if (preview) preview.textContent = distance >= 1e-3 ? "~ " + lengthLabel(distance) : "";
  }

  // web/studio/units-entry.js
  Object.assign(window, {
    unitFactors,
    setDisplayUnit,
    displayLength,
    lengthLabel,
    measurement,
    measurementError,
    updateLineLength,
    displayUnit: getDisplayUnit()
  });
})();
(() => {
  // web/studio/i18n.js
  var LANGUAGE_KEY = "qreasee-lang";
  var I18N_ATTRS = ["title", "aria-label", "placeholder"];
  var I18N_SKIP = [
    "#project-title",
    "#home-account-name",
    "#home-account-email",
    "#account-name",
    "#selection-title",
    "#container-title",
    "#share-people .share-person-info strong",
    "#objects .tree-row",
    ".comment-text",
    ".comment-author",
    ".comment-meta strong",
    ".comment-target",
    ".home-project-info strong",
    "[data-i18n-ignore]"
  ].join(",");
  var I18N_SKIP_ATTR = "#home-projects .home-project-card,[data-i18n-ignore]";
  var UI_EN = {
    // Dashboard
    "Ruang kerja kolaboratif": "Collaborative workspace",
    "Ganti tema": "Change theme",
    "Tampilan": "Appearance",
    "Ganti bahasa": "Change language",
    "Bahasa": "Language",
    "Menu akun": "Account menu",
    "Masuk sebagai": "Signed in as",
    "Keluar dari akun": "Sign out",
    "Keluar": "Sign out",
    "Dashboard admin": "Admin dashboard",
    "KOLABORASI & KOMENTAR DI DALAM FILE": "COLLABORATION & COMMENTS INSIDE THE FILE",
    "Rancang bersama.": "Design together.",
    "Komentari di file.": "Comment inside the file.",
    "Model 3D, komentar per objek, dan revisi dalam satu ruang kerja \u2014 bukan terpisah di chat. Bagikan satu tautan; tim bisa mengedit, berkomentar, atau melihat langsung dari browser.": "3D models, per-object comments, and revisions in one workspace \u2014 not scattered across chat. Share one link; your team can edit, comment, or view right in the browser.",
    "Keunggulan Qreasee": "Why Qreasee",
    "Komentar per objek": "Per-object comments",
    "Kolaborasi real-time": "Real-time collaboration",
    "Akses edit / komentar / lihat": "Edit / comment / view access",
    "Proyek baru": "New project",
    "Mulai dari kanvas kosong": "Start from a blank canvas",
    "Buka contoh": "Open example",
    "Jelajahi model awal Qreasee": "Explore a starter Qreasee model",
    "PROYEK ANDA": "YOUR PROJECTS",
    "Terakhir dibuka": "Recently opened",
    "Tersimpan di browser ini": "Saved in this browser",
    "Tersimpan pada akun Google Anda": "Saved to your Google account",
    "Qreasee \xB7 Rancang bersama, komentari di file.": "Qreasee \xB7 Design together, comment inside the file.",
    "Komentar per objek \xB7 Kolaborasi real-time": "Per-object comments \xB7 Real-time collaboration",
    "Belum ada proyek terbaru": "No recent projects yet",
    "Buat proyek baru untuk mulai menggambar bersama.": "Create a new project to start drawing together.",
    "Proyek tanpa judul": "Untitled project",
    "Belum dibuka di perangkat ini": "Not opened on this device yet",
    "Masuk ke Qreasee": "Sign in to Qreasee",
    "Gunakan akun Google untuk membuka dan mengedit proyek bersama.": "Use your Google account to open and edit shared projects.",
    "Masuk dengan Google": "Sign in with Google",
    "Memeriksa sesi\u2026": "Checking session\u2026",
    "Gunakan akun Google untuk membuka proyek.": "Use a Google account to open the project.",
    // Project header and file menu
    "Ruang kerja": "Workspace",
    "Ganti nama proyek": "Rename project",
    "Menu proyek": "Project menu",
    "Semua proyek": "All projects",
    "Proyek kosong": "Blank project",
    "Buka contoh baru": "Open new example",
    "Impor SketchUp (.skp)": "Import SketchUp (.skp)",
    "Unduh model OBJ": "Download OBJ model",
    "Unduh model DWG": "Download DWG model",
    "Unduh Layout DWG": "Download Layout DWG",
    "Unduh data proyek": "Download project data",
    "Urungkan (Ctrl+Z)": "Undo (Ctrl+Z)",
    "Urungkan": "Undo",
    "Ulangi (Ctrl+Shift+Z)": "Redo (Ctrl+Shift+Z)",
    "Ulangi": "Redo",
    "Impor SketchUp": "Import SketchUp",
    "Ekspor file": "Export file",
    "Model DWG": "DWG model",
    "Layout DWG": "Layout DWG",
    "Data proyek (.json)": "Project data (.json)",
    "Model": "Model",
    "Layout": "Layout",
    "Cari objek": "Search objects",
    "Menghubungkan": "Connecting",
    "Terputus": "Disconnected",
    "Lokal": "Local",
    "Editor aktif": "Active editors",
    "Tampilkan komentar": "Show comments",
    "Tampilkan properti": "Show properties",
    "Bagikan": "Share",
    // Tool rail, stage and tools
    "Alat model": "Model tools",
    "Struktur model": "Model structure",
    "Bidang potong": "Section plane",
    "Bidang baru": "New section plane",
    "\uFF0B Bidang baru": "\uFF0B New section plane",
    "Geometri tersembunyi (Shift+H)": "Hidden geometry (Shift+H)",
    "Tampilkan geometri tersembunyi": "Show hidden geometry",
    "Paskan model ke layar (Shift+F)": "Fit model to screen (Shift+F)",
    "Paskan model": "Fit model",
    "Cetak / PDF": "Print / PDF",
    "Ubah lebar bilah alat": "Resize tool rail",
    "Tarik untuk mengubah lebar bilah alat": "Drag to resize the tool rail",
    "Ubah lebar properti": "Resize properties panel",
    "Tarik untuk mengubah lebar properti": "Drag to resize the properties panel",
    "Tutup struktur model": "Close model structure",
    "Objek model": "Model objects",
    "Grid datum": "Datum grids",
    "Lembar arsitektur": "Architectural sheet",
    "Tampilan tertaut": "Linked views",
    "Denah": "Plan",
    "Tampak depan": "Front elevation",
    "Tampak kanan": "Right elevation",
    "Aksonometri": "Axonometric",
    "Kanvas model": "Model canvas",
    "Kanvas model 3D": "3D model canvas",
    "Material": "Material",
    "Cat dasar": "Base paint",
    "Skala pola": "Pattern scale",
    "Tulis komentar": "Write comment",
    "Tambah komentar": "Add comment",
    "Tutup komentar": "Close comments",
    "Tulis komentar\u2026 gunakan @ untuk menyebut orang": "Write a comment\u2026 use @ to mention someone",
    "Isi komentar": "Comment text",
    "Kirim": "Send",
    "Tampilan kamera": "Camera view",
    "Perspektif": "Perspective",
    "Arah sumbu": "Axis orientation",
    "Membuka proyek\u2026": "Opening project\u2026",
    "Panjang": "Length",
    "Ukuran gambar": "Drawing size",
    "Satuan": "Units",
    "Satuan panjang": "Length units",
    "Perkecil": "Zoom out",
    "Perbesar": "Zoom in",
    "Perkecil lembar": "Zoom out sheet",
    "Perbesar lembar": "Zoom in sheet",
    "Zoom lembar": "Sheet zoom",
    "Pilih": "Select",
    "Garis": "Line",
    "Busur": "Arc",
    "Offset": "Offset",
    "Persegi panjang": "Rectangle",
    "Lingkaran": "Circle",
    "Push/Pull": "Push/Pull",
    "Pindah": "Move",
    "Rotate": "Rotate",
    "Skala": "Scale",
    "Penghapus": "Eraser",
    "Ukur": "Measure",
    "Orbit": "Orbit",
    "Geser kamera": "Pan camera",
    "Pilih objek, klik titik awal, lalu klik titik tujuan; snap 3D dan sumbu Z dengan panah Atas/Bawah": "Select objects, click the start point, then click the destination; snap 3D and the Z axis with the Up/Down arrows",
    "Tarik kiri ke kanan untuk memuat seluruh objek; kanan ke kiri untuk yang tersentuh. Klik tiga kali untuk objek terhubung": "Drag left to right to select fully covered objects; right to left for touched objects. Triple-click to select connected objects",
    "Klik awal, ketik panjang, lalu klik arah titik akhir": "Click the start, type a length, then click the end direction",
    "Klik pusat, ketik radius atau radius, sudut, lalu klik arah; tanpa angka gunakan tiga klik": "Click the center, type a radius or radius and angle, then click a direction; without numbers use three clicks",
    "Klik perimeter bidang, lalu tentukan jarak; ketik jarak setelah klik pertama": "Click a face perimeter, then set the distance; type a distance after the first click",
    "Klik awal, ketik X \xD7 Y, lalu klik arah pada bidang horizontal atau vertikal": "Click the start, type X \xD7 Y, then click a direction on a horizontal or vertical plane",
    "Klik pusat, ketik radius, lalu klik arah": "Click the center, type a radius, then click a direction",
    "Klik bidang, ketik jarak, lalu klik arah atas atau bawah": "Click a face, type a distance, then click up or down",
    "Klik pusat rotasi, lalu tentukan sudut; ketik angka lalu Enter untuk presisi": "Click the rotation center, then set an angle; type a number and press Enter for precision",
    "Tarik pegangan kotak skala; Ctrl = tentang pusat, Shift = seragam; ketik faktor lalu Enter": "Drag a scale box grip; Ctrl = about center, Shift = uniform; type a factor and press Enter",
    "Pilih objek atau Group, lalu tarik pegangan skala.": "Select an object or Group, then drag a scale grip.",
    "Pilih objek atau Group terlebih dahulu.": "Select an object or Group first.",
    "Untuk Component, gunakan Edit isi sebelum skala.": "For a Component, use Edit contents before scaling.",
    "Tarik pegangan kotak skala. Ctrl = tentang pusat, Shift = seragam.": "Drag a scale box grip. Ctrl = about center, Shift = uniform.",
    "Tarik pegangan kotak skala terlebih dahulu.": "Drag a scale box grip first.",
    "Skala tidak berubah.": "Scale did not change.",
    "Tunggu penyimpanan selesai.": "Wait for saving to finish.",
    "Skala \xB7 tentang titik lawan \xB7 Ctrl = pusat \xB7 Shift = seragam": "Scale \xB7 about opposite point \xB7 Ctrl = center \xB7 Shift = uniform",
    "Klik objek untuk menghapus; Ctrl+Z untuk mengurungkan": "Click an object to delete it; Ctrl+Z to undo",
    "Klik titik awal, lalu gerakkan kursor untuk membaca jarak sampai titik akhir": "Click the start point, then move the cursor to read the distance to the end point",
    "Klik bidang untuk menempatkan potongan; geser sepanjang normal lalu klik lagi": "Click a face to place a section; drag along the normal then click again",
    "Pilih material pada palet, lalu klik objek atau Group untuk menerapkannya": "Choose a material from the palette, then click an object or Group to apply it",
    "Tarik untuk memutar kamera": "Drag to orbit the camera",
    "Tarik untuk menggeser kamera": "Drag to pan the camera",
    // Layout
    "Editor lembar gambar": "Drawing sheet editor",
    "Alat Layout": "Layout tools",
    "Double click view untuk mengedit isinya": "Double-click a view to edit its contents",
    "Selesai edit view": "Finish editing view",
    "Lembar arsitektur A3": "A3 architectural sheet",
    "Lembar dan View Browser": "Sheet and View Browser",
    "Lembar gambar": "Drawing sheet",
    "Pratinjau lembar saat ini": "Current sheet preview",
    "A3 \xB7 Gulir untuk menavigasi lembar": "A3 \xB7 Scroll to navigate the sheet",
    "View Browser": "View Browser",
    "Tarik view ke lembar atau klik untuk menambahkan.": "Drag a view onto the sheet or click to add.",
    "Alat dalam view": "In-view tools",
    "Grid: klik kepala, lalu ekor. Dimensi: klik dua batang grid.": "Grid: click the head, then the tail. Dimension: click two grid lines.",
    "Grid": "Grid",
    "Teks": "Text",
    "Item terpilih": "Selected item",
    "Judul view": "View title",
    "Skala view": "View scale",
    "Nama grid": "Grid name",
    "Sembunyikan grid": "Hide grid",
    "Tampilkan grid": "Show grid",
    "Hapus dari lembar": "Remove from sheet",
    "Title block": "Title block",
    // Inspector
    "Properti objek": "Object properties",
    "Tutup properti": "Close properties",
    "Pilih objek di kanvas atau dari daftar untuk mengedit propertinya.": "Select an object on the canvas or from the list to edit its properties.",
    "Klik untuk memilih objek. Gunakan Shift + klik untuk menambah pilihan.": "Click to select an object. Use Shift + click to add to the selection.",
    "Edit teks pada lembar": "Edit text on sheet",
    "Ada tampilan yang terpotong. Gunakan penyebut skala yang lebih besar.": "A view is clipped. Use a larger scale denominator.",
    "Untuk menjaga skala, cetak A3 pada ukuran aktual (100%).": "To keep the scale, print A3 at actual size (100%).",
    "Tamu": "Guest",
    "(Anda)": "(you)",
    "DENAH": "PLAN",
    "AKSONOMETRI": "AXONOMETRIC",
    "TAMPAK DEPAN": "FRONT ELEVATION",
    "TAMPAK KANAN": "RIGHT ELEVATION",
    "Dimensi model dalam meter.": "Model dimensions in metres.",
    "Elevasi potong denah (": "Plan cut elevation (",
    "PROYEK": "PROJECT",
    "FORMAT / SKALA": "FORMAT / SCALE",
    "NO. GAMBAR": "DRAWING NO.",
    "DIGAMBAR": "DRAWN",
    "DIPERIKSA": "CHECKED",
    "TANPA SKALA": "NO SCALE",
    "POTONG": "CUT",
    "BERAGAM": "VARIOUS",
    "Edit isi": "Edit contents",
    "Duplikat": "Duplicate",
    "Urai": "Explode",
    "Hapus": "Delete",
    "Keluar dari edit isi": "Exit editing contents",
    "Nama objek": "Object name",
    "Dimensi": "Dimensions",
    "Lebar": "Width",
    "Tinggi": "Height",
    "Posisi": "Position",
    "Rotasi \xB0": "Rotation \xB0",
    "Terapkan perubahan": "Apply changes",
    "Judul proyek": "Project title",
    "Judul ruang": "Room title",
    "Contoh: Ruang keluarga": "Example: Living room",
    "Nomor gambar": "Drawing number",
    "Digambar oleh": "Drawn by",
    "Diperiksa oleh": "Checked by",
    "Tanggal gambar": "Drawing date",
    "Skala awal view": "Initial view scale",
    "Elevasi potong denah": "Plan cut elevation",
    "Catatan": "Notes",
    "Simpan lembar": "Save sheet",
    // Comments and sections
    "Komentar": "Comments",
    "Belum ada komentar. Klik kanan objek, Group, atau Component lalu pilih Komentar.": "No comments yet. Right-click an object, Group, or Component and choose Comments.",
    "Komentar terikat pada objek. Menghapus objek juga menghapus komentarnya.": "Comments are attached to objects. Deleting an object also deletes its comments.",
    "Balasan": "Reply",
    "Selesai": "Resolved",
    "Balas": "Reply",
    "Selesaikan": "Resolve",
    "Buka lagi": "Reopen",
    "Balas komentar": "Reply to comment",
    "Tulis komentar terlebih dahulu.": "Write a comment first.",
    "Objek target sudah tidak ada.": "The target object no longer exists.",
    "Mengirim\u2026": "Sending\u2026",
    "Komentar gagal dikirim.": "Comment failed to send.",
    "Komentar ditambahkan.": "Comment added.",
    "Komentar dihapus.": "Comment deleted.",
    "Komentar ditandai selesai.": "Comment marked resolved.",
    "Komentar dibuka lagi.": "Comment reopened.",
    "Potongan hanya berlaku di viewport Model; view Layout tidak terpotong. Klik tepi bidang untuk menggeser, atau klik kanan untuk menggeser/menghapus.": "Sections only apply to the Model viewport; Layout views are not cut. Drag a plane edge to move it, or right-click to move/delete it.",
    "Geser bidang": "Move plane",
    "Balik arah": "Flip direction",
    "Sembunyikan bidang": "Hide plane",
    "Tampilkan bidang": "Show plane",
    "Hapus bidang": "Delete plane",
    "Sembunyikan objek": "Hide object",
    "Tampilkan objek": "Show object",
    // Dialogs
    "Nama proyek": "Project name",
    "Nama ini tampil pada proyek bersama dan menjadi nama file saat diunduh.": "This name appears on the shared project and becomes the file name when downloaded.",
    "Batal": "Cancel",
    "Simpan nama": "Save name",
    "Bagikan proyek": "Share project",
    "Tutup": "Close",
    "Orang dengan akses": "People with access",
    "Akses tautan": "Link access",
    "Dapat mengedit": "Can edit",
    "Dapat berkomentar": "Can comment",
    "Hanya melihat": "View only",
    "Nama tampilan": "Display name",
    "Tautan ruang": "Room link",
    "Salin tautan": "Copy link",
    "Nama": "Name",
    "Buat": "Create",
    "Pemilik": "Owner",
    "Akses penuh": "Full access",
    "Peserta aktif": "Active participant",
    "Pemilik proyek tetap dapat mengedit. Pilih akses untuk siapa pun yang membuka tautan.": "The project owner can always edit. Choose access for anyone who opens the link.",
    // Dynamic labels and common statuses
    "Revisi": "Revision",
    "objek": "objects",
    "Grup": "Group",
    "Bidang atas": "Top face",
    "Bidang bawah": "Bottom face",
    "Bidang tepi": "Edge face",
    "Bidang 3D": "3D plane",
    "Bidang vertikal": "Vertical plane",
    "Bentuk 3D": "3D shape",
    "Bidang": "Plane",
    "Campuran": "Mixed",
    "Kustom": "Custom",
    "Tanpa material": "No material",
    "Material kustom": "Custom material",
    "Unggah material dari PC": "Upload material from PC",
    "Unggah material": "Upload material",
    "Bata merah": "Red brick",
    "Hebel / AAC": "AAC block",
    "Kayu": "Timber",
    "Seng": "Zinc",
    "Genteng tanah liat": "Clay roof tile",
    "Genteng beton": "Concrete roof tile",
    "Kaca": "Glass",
    "Rumput": "Grass",
    "Pasir": "Sand",
    "Aspal": "Asphalt",
    "Logam": "Metal",
    "Keramik putih 40x40": "White ceramic 40x40",
    "Keramik beige 60x60": "Beige ceramic 60x60",
    "Keramik hitam 60x60": "Black ceramic 60x60",
    "Akses ini tidak dapat mengubah model.": "This access cannot modify the model.",
    "Akses ini hanya dapat melihat proyek.": "This access can only view the project.",
    "Akses ini hanya dapat menambah atau menghapus komentar.": "This access can only add or delete comments.",
    "Ruang model siap.": "Model space ready.",
    "Perubahan tersimpan.": "Changes saved.",
    "Menyimpan perubahan.": "Saving changes.",
    "Perubahan gagal disimpan.": "Changes failed to save.",
    "Sinkronisasi gagal.": "Sync failed.",
    "Server tidak dapat dihubungi. Muat ulang halaman untuk mencoba lagi.": "Cannot reach the server. Reload the page to try again.",
    "Sambungan terputus saat menyimpan. Revisi akan diperiksa ulang.": "Connection lost while saving. The revision will be checked again.",
    "Penyimpanan masih berjalan. Coba impor lagi sesaat lagi.": "A save is still running. Try importing again in a moment.",
    "Klik permukaan objek untuk menerapkan material.": "Click an object face to apply the material.",
    "Tidak ada permukaan untuk dicat.": "There are no surfaces to paint.",
    "Material dihapus.": "Material removed.",
    "Pilih berkas gambar untuk material.": "Choose an image file for the material.",
    "Ukuran gambar maksimal 8 MB.": "The maximum image size is 8 MB.",
    "Gambar material gagal dibaca.": "The material image could not be read.",
    "Maksimal 12 material kustom.": "You can have at most 12 custom materials.",
    "Bidang potong diperbarui.": "Section plane updated.",
    "Bidang potong dihapus.": "Section plane deleted.",
    "Objek dihapus.": "Object deleted.",
    "Objek ditampilkan kembali.": "Object shown again.",
    "Objek disembunyikan.": "Object hidden.",
    "Model DWG berhasil diunduh.": "DWG model downloaded.",
    "Lembar Layout DWG berhasil diunduh.": "Layout DWG sheet downloaded.",
    "Bukaan menembus balok dibuat.": "Opening cut through the block.",
    "Hanya pemilik proyek yang dapat mengganti nama proyek.": "Only the project owner can rename the project.",
    "Tanggal gunakan format YYYY-MM-DD.": "Use the date format YYYY-MM-DD.",
    "Nama grid sudah digunakan.": "That grid name is already used.",
    "Proyek tidak dapat dibuka. Periksa koneksi atau tautannya.": "The project could not be opened. Check the connection or link.",
    "Proyek tidak dapat dibuka.": "The project could not be opened.",
    "Gagal keluar.": "Failed to sign out.",
    "Ruang tidak ditemukan.": "Room not found.",
    "Perintah tidak valid.": "Invalid command.",
    "Double click view yang ingin diedit terlebih dahulu.": "Double-click the view you want to edit first.",
    "Grid tersedia pada denah dan tampak ortografis.": "Grids are available in plan and orthographic elevations.",
    "Kepala grid ditetapkan. Klik titik ekornya.": "Grid head set. Click its tail point.",
    "Grid tidak dapat dibuat pada view ini.": "A grid cannot be created in this view.",
    "Dimensi tersedia pada denah dan tampak ortografis.": "Dimensions are available in plan and orthographic elevations.",
    "Klik batang grid pertama, lalu batang grid sebelahnya.": "Click the first grid line, then the adjacent one.",
    "Dimensi antar-grid memerlukan dua garis sejajar.": "Grid dimensions need two parallel lines.",
    "Dimensi antar-grid dibuat. Pilih pasangan berikutnya.": "Grid dimension created. Choose the next pair.",
    "Double click view lain untuk beralih.": "Double-click another view to switch.",
    "Sudut rotasi masih 0\xB0. Gerakkan kursor atau ketik sudut.": "Rotation is still 0\xB0. Move the cursor or type an angle.",
    "Tentukan pusat rotasi terlebih dahulu.": "Set the rotation center first.",
    "Tentukan jarak offset ke dalam atau ke luar.": "Set an inward or outward offset distance.",
    "Klik perimeter bidang terlebih dahulu.": "Click a face perimeter first.",
    "Sisi balok ini belum dapat ditarik karena memiliki bukaan.": "This block side cannot be pulled because it has an opening.",
    "Bukaan belum dapat dipotong pada tutup solid ini.": "The opening cannot be cut on this solid cap yet.",
    "Arah pandang sejajar bidang vertikal. Putar kamera sedikit.": "The view is parallel to a vertical plane. Orbit the camera slightly.",
    "Titik akhir harus berbeda dari titik awal.": "The end point must differ from the start point.",
    "Klik arah menjauh dari titik awal.": "Click a direction away from the start point.",
    "Ketik panjang, lalu klik arah titik akhir.": "Type a length, then click the end direction.",
    "Masukkan sudut, misalnya 30 atau -45.": "Enter an angle, such as 30 or -45.",
    "Pilih objek atau Group yang akan disembunyikan.": "Select the object or Group to hide.",
    "Pilih objek atau Group. Untuk Component, gunakan Edit isi.": "Select an object or Group. For a Component, use Edit contents.",
    "Gunakan denah atau tampilan 3D untuk menggambar.": "Use plan or a 3D view to draw.",
    "Gunakan denah atau tampilan 3D untuk mengukur.": "Use plan or a 3D view to measure.",
    "Gunakan denah atau tampilan 3D untuk Offset.": "Use plan or a 3D view for Offset.",
    "Gunakan denah atau tampilan 3D untuk memasang busur.": "Use plan or a 3D view to place an arc.",
    "Gunakan denah atau aksonometri untuk menggambar.": "Use plan or axonometric view to draw.",
    "Gunakan tampilan 3D dan buka Edit isi untuk mengubah permukaan Group atau Component.": "Use a 3D view and open Edit contents to change a Group or Component surface.",
    "Pilih bidang yang akan ditarik.": "Choose the face to pull.",
    "Pilih objek terlebih dahulu, lalu tentukan titik awal.": "Select objects first, then set the start point.",
    "Pilih objek terlebih dahulu, lalu klik pusat rotasi.": "Select objects first, then click the rotation center.",
    "Tentukan titik awal pada bidang yang terlihat.": "Set the start point on a visible face.",
    "Tentukan pusat rotasi pada bidang yang terlihat.": "Set the rotation center on a visible face.",
    "Titik tujuan masih sama dengan titik awal.": "The destination is still the same as the start point.",
    "Alt + klik memerlukan bidang horizontal yang terlihat.": "Alt + click needs a visible horizontal face.",
    "Klik bidang di dalam Group/Component, atau keluar dari Edit isi.": "Click a face inside the Group/Component, or exit Edit contents.",
    "Arahkan klik tujuan pada bidang yang terlihat.": "Point the destination click at a visible face.",
    "Sumbu Z tidak terlihat pada arah kamera ini. Putar tampilan atau tekan panah lagi.": "The Z axis is not visible from this camera direction. Orbit the view or press the arrow again.",
    "Pengukuran dibatalkan. Klik titik awal baru atau Esc untuk keluar.": "Measurement cancelled. Click a new start point or press Esc to exit.",
    "Bidang potong dibatalkan.": "Section plane cancelled.",
    "Klik sebuah bidang pada model untuk menempatkan bidang potong.": "Click a model face to place a section plane.",
    "Klik permukaan bidang untuk menempatkan bidang potong.": "Click a face to place a section plane.",
    "Bidang potong siap. Geser sepanjang normal, lalu klik kedua.": "Section plane ready. Drag along the normal, then click again.",
    "Geser sepanjang normal bidang, lalu klik kedua untuk menetapkan.": "Drag along the face normal, then click again to set it.",
    "Klik untuk menetapkan lengkung busur. Esc untuk membatalkan.": "Click to set the arc curve. Press Esc to cancel.",
    "Gerakkan kursor menjauh dari garis untuk menentukan lengkung busur.": "Move the cursor away from the line to set the arc curve.",
    "Arahkan kursor ke bidang untuk melanjutkan garis.": "Point the cursor at a face to continue the line.",
    "Arahkan kursor pada bidang untuk menentukan sudut.": "Point the cursor at a face to set the angle.",
    "Gerakkan ke dalam atau ke luar bidang; klik kedua atau ketik jarak lalu Enter.": "Move inward or outward; click again or type a distance and press Enter.",
    "Klik perimeter bidang datar yang akan di-offset.": "Click the perimeter of the flat face to offset.",
    "Perimeter bidang tidak valid untuk Offset.": "The face perimeter is not valid for Offset.",
    "Mulai tarik di luar pusat objek.": "Start the pull outside the object center.",
    "Klik pada arah tarik yang jelas.": "Click in a clear pull direction.",
    "Arahkan klik kedua pada bidang gambar.": "Point the second click at the drawing plane.",
    "Klik ketiga untuk menentukan lengkung busur.": "Click a third time to set the arc curve.",
    "Klik menjauh dari titik pusat untuk menentukan arah busur.": "Click away from the center to set the arc direction."
  };
  var UI_PATTERNS = [
    [/^Komentar \((\d+) belum selesai\)$/, (match) => `Comments (${match[1]} open)`],
    [/^Terakhir dibuka (.+)$/, (match) => `Last opened ${match[1]}`],
    [/^Revisi (\d+)$/, (match) => `Revision ${match[1]}`],
    [/^(\d+) objek$/, (match) => `${match[1]} objects`],
    [/^(\d+) komentar$/, (match) => `${match[1]} comments`],
    [/^(\d+) balasan$/, (match) => `${match[1]} replies`],
    [/^(\d+) objek dipilih \((bersinggungan|di dalam kotak)\)\.$/, (match) => `${match[1]} objects selected (${match[2] === "bersinggungan" ? "crossing" : "inside the box"}).`],
    [/^(\d+) objek terhubung dipilih\.$/, (match) => `${match[1]} connected objects selected.`],
    [/^(\d+) objek dihapus\.$/, (match) => `${match[1]} objects deleted.`],
    [/^(\d+) garis dihapus\.$/, (match) => `${match[1]} lines deleted.`],
    [/^(\d+) bagian SketchUp berhasil diimpor\.$/, (match) => `${match[1]} SketchUp parts imported.`],
    [/^(\d+) bidang baru terbentuk dari garis\.$/, (match) => `${match[1]} new faces formed from lines.`],
    [/^(\d+) pilihan\. Tekan G untuk Group atau Q untuk Component\.$/, (match) => `${match[1]} selected. Press G to Group or Q to Component.`],
    [/^Pilih (.+)$/, (match) => `Select ${match[1]}`],
    [/^(Objek|Grup|Group|Component) · (.+)$/, (match) => `${{ Objek: "Object", Grup: "Group", Group: "Group", Component: "Component" }[match[1]] || match[1]} \xB7 ${match[2]}`],
    [/^Bidang potong (.+)$/, (match) => `Section plane ${match[1]}`],
    [/^(DENAH|AKSONOMETRI|TAMPAK DEPAN|TAMPAK KANAN)(\s*\/\s*.+)$/, (match) => `${{ DENAH: "PLAN", AKSONOMETRI: "AXONOMETRIC", "TAMPAK DEPAN": "FRONT ELEVATION", "TAMPAK KANAN": "RIGHT ELEVATION" }[match[1]]}${match[2]}`],
    [/^Mengedit view: (.+)$/, (match) => `Editing view: ${match[1]}`],
    [/^Akses tautan: (.+)\.$/, (match) => `Link access: ${match[1]}.`],
    [/^Skala ([\d.,]+) · tentang titik lawan · seragam$/, (match) => `Scale ${match[1]} \xB7 about opposite point \xB7 uniform`],
    [/^Skala ([\d.,]+) · tentang pusat · seragam$/, (match) => `Scale ${match[1]} \xB7 about center \xB7 uniform`],
    [/^Skala ([\d.,]+) · tentang titik lawan$/, (match) => `Scale ${match[1]} \xB7 about opposite point`],
    [/^Skala ([\d.,]+) · tentang pusat$/, (match) => `Scale ${match[1]} \xB7 about center`],
    [/^Skala ([\d.,]+) diterapkan\.$/, (match) => `Scale ${match[1]} applied.`],
    [/^Skala ([\d.,]+) · tekan Enter untuk menerapkan$/, (match) => `Scale ${match[1]} \xB7 press Enter to apply`],
    [/^Skala ((?:X|Y|Z)(?: · (?:X|Y|Z))*)(.*)$/, (match) => `Scale ${match[1]}${match[2].replace("Ctrl = tentang pusat", "Ctrl = about center").replace("Shift = seragam", "Shift = uniform")}`],
    [/^Akses Anda (.+); alat gambar dinonaktifkan\.$/, (match) => `Your access is ${match[1]}; drawing tools are disabled.`],
    [/^Material "(.+)" diunggah\. Klik objek untuk menerapkannya\.$/, (match) => `Material "${match[1]}" uploaded. Click an object to apply it.`],
    [/^(.+) dipilih\. Klik objek atau Group untuk menerapkannya\.$/, (match) => `${match[1]} selected. Click an object or Group to apply it.`],
    [/^Skala pola (\d+) cm\.$/, (match) => `Pattern scale ${match[1]} cm.`],
    [/^Skala kuas (\d+) cm\.$/, (match) => `Brush scale ${match[1]} cm.`],
    [/^Garis (.+)\. Klik titik berikutnya atau Esc untuk selesai\.$/, (match) => `Line ${match[1]}. Click the next point or press Esc to finish.`],
    [/^Tinggi (.+)$/, (match) => `Height ${match[1]}`],
    [/^Jarak (.+)$/, (match) => `Distance ${match[1]}`],
    [/^Offset (.+)$/, (match) => `Offset ${match[1]}`],
    [/^Rotasi (.+)$/, (match) => `Rotation ${match[1]}`],
    [/^Skala (.+)$/, (match) => `Scale ${match[1]}`],
    [/^Sudut (.+)$/, (match) => `Angle ${match[1]}`],
    [/^(.+) \(Anda\)$/, (match) => `${match[1]} (you)`],
    [/^Hanya pemilik proyek yang dapat mengubah akses\. Anda: (.+)\.$/, (match) => `Only the project owner can change access. You: ${match[1]}.`],
    [/^DIGAMBAR\s+(.+)$/, (match) => `DRAWN ${match[1]}`],
    [/^DIPERIKSA\s+(.+)$/, (match) => `CHECKED ${match[1]}`],
    [/^A3\s+\/\s+(.+)$/, (match) => `A3 / ${match[1] === "BERAGAM" ? "VARIOUS" : match[1]}`],
    [/^Impor SKP gagal: (.+)$/, (match) => `SKP import failed: ${match[1]}`],
    [/^Ekspor DWG gagal: (.+)$/, (match) => `DWG export failed: ${match[1]}`],
    [/^Ekspor Layout DWG gagal: (.+)$/, (match) => `Layout DWG export failed: ${match[1]}`]
  ];
  var uiLanguage = "id";
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved === "id" || saved === "en") uiLanguage = saved;
  } catch {
  }
  var originalText = /* @__PURE__ */ new WeakMap();
  var lastText = /* @__PURE__ */ new WeakMap();
  var originalAttributes = /* @__PURE__ */ new WeakMap();
  var lastAttributes = /* @__PURE__ */ new WeakMap();
  var translationScheduled = false;
  var i18nStarted = false;
  function uiLocale() {
    return uiLanguage === "en" ? "en-GB" : "id-ID";
  }
  function translateUiText(value) {
    if (uiLanguage !== "en" || !value) return value;
    const source = value.trim();
    if (!source) return value;
    const direct = UI_EN[source];
    if (direct) return value.replace(source, () => direct);
    for (const [pattern, replacement] of UI_PATTERNS) {
      const match = pattern.exec(source);
      if (match) return value.replace(source, () => replacement(match));
    }
    const suffix = /^(.*?)( \([^)]*\))$/.exec(source);
    if (suffix && UI_EN[suffix[1]]) return value.replace(source, () => UI_EN[suffix[1]] + suffix[2]);
    return value;
  }
  function t(value) {
    return translateUiText(value);
  }
  function translatableText(node) {
    const parent = node.parentElement;
    if (!parent || ["SCRIPT", "STYLE", "TEXTAREA"].includes(parent.tagName)) return false;
    return !parent.closest(I18N_SKIP);
  }
  function translateDom() {
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => node.nodeValue?.trim() && translatableText(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(
      /** @type {Text} */
      walker.currentNode
    );
    for (const node of nodes) {
      const current = node.nodeValue || "";
      const previous = lastText.get(node);
      let source = originalText.get(node);
      if (source === void 0 || current !== previous) source = current;
      originalText.set(node, source);
      const output = uiLanguage === "en" ? translateUiText(source) : source;
      lastText.set(node, output);
      if (current !== output) node.nodeValue = output;
    }
    for (const element of document.body.querySelectorAll("[title],[aria-label],[placeholder]")) {
      if (element.closest(I18N_SKIP_ATTR)) continue;
      let origins = originalAttributes.get(element);
      if (!origins) {
        origins = /* @__PURE__ */ new Map();
        originalAttributes.set(element, origins);
      }
      let last = lastAttributes.get(element);
      if (!last) {
        last = /* @__PURE__ */ new Map();
        lastAttributes.set(element, last);
      }
      for (const attribute of I18N_ATTRS) {
        if (!element.hasAttribute(attribute)) continue;
        const current = element.getAttribute(attribute) || "";
        const previous = last.get(attribute);
        let source = origins.get(attribute);
        if (source === void 0 || current !== previous) source = current;
        origins.set(attribute, source);
        const output = uiLanguage === "en" ? translateUiText(source) : source;
        last.set(attribute, output);
        if (current !== output) element.setAttribute(attribute, output);
      }
    }
  }
  function scheduleTranslation() {
    if (translationScheduled) return;
    translationScheduled = true;
    requestAnimationFrame(() => {
      translationScheduled = false;
      translateDom();
    });
  }
  function syncLanguageControls() {
    for (const label of document.querySelectorAll("[data-lang-label]"))
      label.textContent = uiLanguage.toUpperCase();
    for (const id of ["home-language", "studio-language"]) {
      const button = (
        /** @type {HTMLElement|null} */
        document.getElementById(id)
      );
      if (!button) continue;
      const title = uiLanguage === "en" ? "Language: English \u2014 click for Indonesian" : "Bahasa: Indonesia \u2014 klik untuk English";
      button.title = title;
      button.setAttribute("aria-label", title);
    }
  }
  function syncToolLanguage() {
    if (typeof tools === "undefined" || typeof state === "undefined") return;
    for (const [id, [label, key]] of Object.entries(tools)) {
      const button = (
        /** @type {HTMLElement|null} */
        document.querySelector('#tool-buttons [data-tool="' + id + '"]')
      );
      if (!button) continue;
      const shortcut = id === "select" ? "Space / V" : key;
      const title = t(label) + (shortcut ? " (" + shortcut + ")" : "");
      button.title = title;
      button.setAttribute("aria-label", t(label));
    }
    const hint = document.getElementById("tool-hint");
    if (hint && tools[state.tool]) hint.textContent = t(tools[state.tool][2]);
  }
  function setLanguage(language) {
    uiLanguage = language === "en" ? "en" : "id";
    try {
      localStorage.setItem(LANGUAGE_KEY, uiLanguage);
    } catch {
    }
    document.documentElement.lang = uiLanguage;
    translateDom();
    syncLanguageControls();
    syncToolLanguage();
    if (typeof state !== "undefined" && state?.room && state.doc) {
      if (typeof refresh === "function") refresh(true);
      const commentsPanel = (
        /** @type {HTMLElement|null} */
        document.querySelector("#comments-panel")
      );
      if (typeof renderComments === "function" && commentsPanel && !commentsPanel.hidden)
        renderComments();
      const sectionsPanel = (
        /** @type {HTMLElement|null} */
        document.querySelector("#sections-panel")
      );
      if (typeof renderSections === "function" && sectionsPanel && !sectionsPanel.hidden)
        renderSections();
      if (typeof renderMaterials === "function") renderMaterials();
      const shareDialog = (
        /** @type {HTMLDialogElement|null} */
        document.querySelector("#share-dialog")
      );
      if (shareDialog?.open && typeof renderShareDialog === "function") renderShareDialog();
      if (state.layout && typeof drawSheet === "function") drawSheet();
      if (typeof redraw === "function") redraw();
    } else if (typeof renderProjectHome === "function") {
      renderProjectHome();
    }
    translateDom();
    syncToolLanguage();
  }
  function initI18n() {
    if (i18nStarted) return;
    i18nStarted = true;
    for (const id of ["home-language", "studio-language"]) {
      const button = document.getElementById(id);
      if (button) button.addEventListener("click", () => setLanguage(uiLanguage === "en" ? "id" : "en"));
    }
    document.documentElement.lang = uiLanguage;
    translateDom();
    syncLanguageControls();
    syncToolLanguage();
    new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          const node = (
            /** @type {Text} */
            record.target
          );
          if (node.nodeValue !== lastText.get(node)) {
            originalText.delete(node);
            lastText.delete(node);
          }
        } else if (record.type === "attributes") {
          const element = (
            /** @type {Element} */
            record.target
          );
          const attribute = record.attributeName;
          if (!attribute) continue;
          if (element.getAttribute(attribute) !== lastAttributes.get(element)?.get(attribute)) {
            originalAttributes.get(element)?.delete(attribute);
            lastAttributes.get(element)?.delete(attribute);
          }
        }
      }
      scheduleTranslation();
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: I18N_ATTRS
    });
  }
  /** @type {any} */
  window.qreaseeI18n = { get language() {
    return uiLanguage;
  }, setLanguage, t };

  // web/studio/i18n-entry.js
  window.t = t;
  window.uiLocale = uiLocale;
  window.initI18n = initI18n;
  window.setLanguage = setLanguage;
})();
(() => {
  // web/studio/bootstrap.js
  var $ = (selector) => document.querySelector(selector);
  var icons = {
    snap: '<path d="M5 4v9a7 7 0 0 0 14 0V4h-4v9a3 3 0 0 1-6 0V4zM5 8h4m6 0h4"/>',
    group: '<path d="M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    logo: '<path d="M12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5m-9 5v8m4-5 5 5"/>',
    folder: '<path d="M3 6h7l2 2h9v11H3z"/>',
    chevron: '<path d="m8 10 4 4 4-4"/>',
    vchevron: '<path d="m7 10 5 5 5-5"/>',
    cube: '<path d="M12 3 3.5 7.6v8.8L12 21l8.5-4.6V7.6zM3.5 7.6l8.5 4.7 8.5-4.7m-8.5 4.7V21"/>',
    page: '<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h8"/>',
    users: '<path d="M3 20v-3a3 3 0 0 1 3-3h5a3 3 0 0 1 3 3v3m2-6a4 4 0 0 1 4 4v2M16 5a3 3 0 0 1 0 6"/><circle cx="8.5" cy="8" r="3"/>',
    undo: '<path d="M9 6 4 11l5 5m-5-5h10a5 5 0 0 1 5 5v2"/>',
    redo: '<path d="m15 6 5 5-5 5m5-5H10a5 5 0 0 0-5 5v2"/>',
    fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5zm9 9-9 5-9-5m18 4-9 5-9-5"/>',
    search: '<circle cx="10" cy="10" r="5.5"/><path d="m14 14 5 5"/>',
    ruler: '<path d="m3 15 12-12 6 6L9 21zm7-7 2 2m1-5 2 2m-8 4 2 2m-5 1 2 2"/>',
    sliders: '<path d="M4 7h5m4 0h7M4 17h9m4 0h3"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
    copy: '<path d="M8 16H4V4h12v4"/><rect x="8" y="8" width="12" height="12" rx="2"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    moon: '<path fill="currentColor" stroke="none" d="M12 3a6.4 6.4 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    select: '<path d="m5 3 14 10-7 1-3 6z"/>',
    line: '<path d="m5 19 14-14"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>',
    arc: '<path d="M3 19A16 16 0 0 1 21 19"/><circle cx="3" cy="19" r="1.4"/><circle cx="21" cy="19" r="1.4"/>',
    offset: '<rect x="3" y="3" width="18" height="18"/><rect x="8" y="8" width="8" height="8"/>',
    rectangle: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    polygon: '<path d="M3 19 5 6l10-3 6 7-5 10z"/>',
    circle: '<circle cx="12" cy="12" r="8"/>',
    pull: '<path d="m3 15 9 5 9-5-4-2m-14 2 4-2m5 3V4m-4 4 4-4 4 4"/>',
    move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
    rotate: '<path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/><circle cx="12" cy="12" r="1"/>',
    scale: '<path d="M4 20 20 4M4 14v6h6M14 4h6v6"/><rect x="2" y="18" width="4" height="4"/><rect x="18" y="2" width="4" height="4"/>',
    erase: '<path d="m3 15 9-10a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-7 7H8zM9 21h12"/>',
    measure: '<path d="M3 17 17 3l4 4L7 21zM9 11l2 2m1-5 2 2m1-5 2 2"/>',
    comment: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8m-8 4h5"/>',
    section: '<path d="M3 5h18v14H3z"/><path d="m4 17 16-10" stroke-dasharray="3 2"/>',
    bucket: '<path d="m5 13 7-7 6 6-7 7a2 2 0 0 1-3 0l-3-3a2 2 0 0 1 0-3z"/><path d="m9 9 6 6"/><path d="M19 15.5c1.2 1.5 1.2 2.7 0 3.5-1.2-.8-1.2-2 0-3.5z"/>',
    hidden: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/><path d="m4 4 16 16"/>',
    bulb: '<path d="M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0c-1 .8-1.5 2-1.5 3h-5c0-1-.5-2.2-1.5-3z"/>',
    reverse: '<path d="M4 7h13m0 0-3-3m3 3-3 3M20 17H7m0 0 3-3m-3 3 3 3"/>',
    orbit: '<ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-28 12 12)"/><path d="M8 4a8 8 0 0 1 12 5m-2-4 2 4 2-4M10 20a8 8 0 0 1-6-5"/>',
    pan: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 4-2 6-6 6h-2a5 5 0 0 1-4-2l-4-5a1.6 1.6 0 0 1 2.5-2z"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    upload: '<path d="M12 17V5m-5 5 5-5 5 5M4 17v4h16v-4"/>',
    pencil: '<path d="m4 20 4.5-1 11-11a2 2 0 0 0-3-3l-11 11L4 20zM14 7l3 3"/>',
    link: '<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1.1 1.1"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4 0l-2.6 2.6a4.5 4.5 0 0 0 6.4 6.4l1.1-1.1"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>'
  };
  function icon(element, name) {
    if (!Object.prototype.hasOwnProperty.call(icons, name)) return;
    element.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + "</svg>";
  }
  document.querySelectorAll("[data-icon]").forEach(
    /** @param {HTMLElement} element */
    (element) => icon(element, element.dataset.icon)
  );
  var tools = {
    select: ["Pilih", "V", "Tarik kiri ke kanan untuk memuat seluruh objek; kanan ke kiri untuk yang tersentuh. Klik tiga kali untuk objek terhubung"],
    line: ["Garis", "L", "Klik awal, ketik panjang, lalu klik arah titik akhir"],
    arc: ["Busur", "A", "Klik pusat, ketik radius atau radius, sudut, lalu klik arah; tanpa angka gunakan tiga klik"],
    offset: ["Offset", "F", "Klik perimeter bidang, lalu tentukan jarak; ketik jarak setelah klik pertama"],
    rectangle: ["Persegi panjang", "R", "Klik awal, ketik X \xD7 Y, lalu klik arah pada bidang horizontal atau vertikal"],
    circle: ["Lingkaran", "C", "Klik pusat, ketik radius, lalu klik arah"],
    pull: ["Push/Pull", "P", "Klik bidang, ketik jarak, lalu klik arah atas atau bawah"],
    move: ["Pindah", "M", "Pilih objek, klik titik awal, lalu klik titik tujuan; snap 3D dan sumbu Z dengan panah Atas/Bawah"],
    rotate: ["Rotate", "", "Klik pusat rotasi, lalu tentukan sudut; ketik angka lalu Enter untuk presisi"],
    scale: ["Skala", "S", "Tarik pegangan kotak skala; Ctrl = tentang pusat, Shift = seragam; ketik faktor lalu Enter"],
    erase: ["Penghapus", "E", "Klik objek untuk menghapus; Ctrl+Z untuk mengurungkan"],
    measure: ["Ukur", "T", "Klik titik awal, lalu gerakkan kursor untuk membaca jarak sampai titik akhir"],
    section: ["Bidang potong", "X", "Klik bidang untuk menempatkan potongan; geser sepanjang normal lalu klik lagi"],
    bucket: ["Material", "B", "Pilih material pada palet, lalu klik objek atau Group untuk menerapkannya"],
    orbit: ["Orbit", "O", "Tarik untuk memutar kamera"],
    pan: ["Geser kamera", "", "Tarik untuk menggeser kamera"]
  };
  var canvas = $("#viewport");
  var ctx = canvas.getContext("2d");
  function createSurfacePattern(size, paint) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = size;
    const surface = tile.getContext("2d");
    if (surface) paint(surface);
    return ctx.createPattern(tile, "repeat") || "transparent";
  }
  var selectionPattern = createSurfacePattern(7, (surface) => {
    surface.fillStyle = "#b86622cc";
    surface.beginPath();
    surface.arc(3.5, 3.5, 0.75, 0, Math.PI * 2);
    surface.fill();
  });
  var hoverPattern = createSurfacePattern(9, (surface) => {
    surface.strokeStyle = "#c8793688";
    surface.lineWidth = 0.7;
    surface.beginPath();
    surface.moveTo(3, 3);
    surface.lineTo(6, 6);
    surface.moveTo(6, 3);
    surface.lineTo(3, 6);
    surface.stroke();
  });
  var perspectiveFov = 35 * Math.PI / 180;
  var nearPlane = 0.01;
  var materialPresets = [
    { id: "brick", name: "Bata merah", color: "#a9553f", pattern: "brick", tileCm: 20 },
    { id: "hebel", name: "Hebel / AAC", color: "#d8d4c7", pattern: "block", tileCm: 60 },
    { id: "timber", name: "Kayu", color: "#a77643", pattern: "timber", tileCm: 30 },
    { id: "zinc", name: "Seng", color: "#9aa3a7", pattern: "zinc", tileCm: 90 },
    { id: "clay_tile", name: "Genteng tanah liat", color: "#b5502f", pattern: "tile", tileCm: 30 },
    { id: "concrete_tile", name: "Genteng beton", color: "#777b7e", pattern: "tile", tileCm: 30 },
    { id: "glass", name: "Kaca", color: "#b7d7e2", pattern: "glass", tileCm: 60 },
    { id: "grass", name: "Rumput", color: "#6e8e4b", pattern: "grass", tileCm: 20 },
    { id: "sand", name: "Pasir", color: "#d7c28e", pattern: "sand", tileCm: 20 },
    { id: "asphalt", name: "Aspal", color: "#4d5154", pattern: "asphalt", tileCm: 20 },
    { id: "metal", name: "Logam", color: "#959da3", pattern: "metal", tileCm: 60 },
    { id: "paint", name: "Cat dasar", color: "#d7d9db", pattern: "paint", tileCm: 30 },
    { id: "ceramic_white_40", name: "Keramik putih 40x40", color: "#ecebe6", pattern: "ceramic", tileCm: 40 },
    { id: "ceramic_beige_60", name: "Keramik beige 60x60", color: "#d8c6a8", pattern: "ceramic", tileCm: 60 },
    { id: "ceramic_black_60", name: "Keramik hitam 60x60", color: "#3a3c3f", pattern: "ceramic", tileCm: 60 }
  ];
  var materialById = new Map(materialPresets.map((material) => [material.id, material]));
  var CUSTOM_MATERIALS_KEY = "qreasee-custom-materials-v1";
  var customMaterials = [];
  var materialImages = /* @__PURE__ */ new Map();
  var allMaterials = () => [...materialPresets, ...customMaterials];
  var safeScale = (value) => Math.max(1, Math.min(1e3, Number(value) || 30));
  function storeCustomMaterials() {
    try {
      localStorage.setItem(CUSTOM_MATERIALS_KEY, JSON.stringify(customMaterials));
    } catch {
    }
  }
  function registerCustomMaterial(material, persist = false) {
    if (!material || typeof material.id !== "string" || !material.id.startsWith("custom:") || typeof material.image !== "string" || !material.image.startsWith("data:image/")) return;
    const safe = {
      id: material.id,
      name: String(material.name || "Material kustom").slice(0, 32),
      color: /^#[0-9a-f]{6}$/i.test(material.color || "") ? material.color : "#b9b9b9",
      pattern: "image",
      tileCm: safeScale(material.tileCm),
      image: material.image,
      custom: true
    };
    materialById.set(safe.id, safe);
    if (!customMaterials.some((item) => item.id === safe.id)) customMaterials.push(safe);
    const image = new Image();
    image.onload = () => redraw();
    image.src = safe.image;
    materialImages.set(safe.id, image);
    if (persist) storeCustomMaterials();
  }
  function loadCustomMaterials() {
    try {
      const stored = JSON.parse(localStorage.getItem(CUSTOM_MATERIALS_KEY) || "[]");
      if (Array.isArray(stored)) {
        for (const material of stored.slice(0, 12)) registerCustomMaterial(material);
      }
    } catch {
    }
  }
  loadCustomMaterials();
  var bucketMaterial = materialById.has(
    /** @type {QreaseeMaterial} */
    localStorage.getItem("qreasee-bucket-material")
  ) ? (
    /** @type {QreaseeMaterial} */
    localStorage.getItem("qreasee-bucket-material")
  ) : "paint";
  var bucketScale = safeScale(localStorage.getItem("qreasee-bucket-scale"));
  var views = { perspective: [0.62, 0.48], iso: [0.62, 0.54], plan: [0, Math.PI / 2], front: [0, 0], right: [Math.PI / 2, 0] };
  var clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  var round = (value) => Math.round(value * 1e3) / 1e3;
  var roundPoint = (point) => [round(point[0]), round(point[1]), round(point[2])];
  var snap = (value, step = 0.25) => Math.round(value / step) * step;
  var snapRadius = 14;
  var svgNS = "http://www.w3.org/2000/svg";
  var statusTimer;
  var showStatus = (message) => {
    const label = $("#status");
    label.textContent = message;
    label.hidden = message === "Ruang model siap.";
    clearTimeout(statusTimer);
    if (!label.hidden) statusTimer = setTimeout(() => {
      label.hidden = true;
    }, 5e3);
  };
  var objects = () => state.doc?.objects || [];
  var members = (id) => objects().filter((object) => object.container?.id === id);
  var onlySelected = () => state.selected.size === 1 ? state.selected.values().next().value : null;
  var currentObject = () => objects().find((object) => object.id === onlySelected());
  var targetId = (object) => object?.container && object.container.id !== state.inside ? object.container.id : object?.id;
  var objectBaseline = null;
  var sheetBaseline = null;
  var frame = 0;
  var sceneCache = null;
  var treeCache = { doc: void 0, inside: void 0, match: void 0 };
  for (const [id, [label, key]] of Object.entries(tools)) {
    const button = document.createElement("button");
    button.className = "icon-button";
    const shortcut = id === "select" ? "Space / V" : key;
    button.title = label + (shortcut ? " (" + shortcut + ")" : "");
    button.setAttribute("aria-label", label);
    button.dataset.tool = id;
    icon(button, id);
    button.onclick = () => {
      setTool(id);
      canvas.focus({ preventScroll: true });
    };
    $("#tool-buttons").append(button);
  }
  function setTool(tool) {
    if (!canEditModel() && !["select", "orbit", "pan", "measure"].includes(tool)) {
      showStatus("Akses Anda " + shareRoleLabel(shareRole()).toLowerCase() + "; alat gambar dinonaktifkan.");
      return;
    }
    if (state.tool !== tool) {
      state.drag = null;
      state.arcPending = null;
      state.linePending = null;
      state.linePress = null;
      state.drawPending = null;
      state.movePending = null;
      state.rotatePending = null;
      state.offsetPending = null;
      state.offsetHover = null;
      state.measurePending = null;
      state.sectionPending = null;
      state.sectionHover = null;
      state.hoverKey = null;
      if (state.cursor) delete state.cursor.line;
      $("#line-length").value = "";
    }
    state.tool = tool;
    canvas.style.cursor = "";
    renderBucketPalette();
    if (tool === "erase") {
      state.selected.clear();
      state.hoverKey = null;
      state.inference = null;
    }
    const measured = ["line", "rectangle", "circle", "arc", "pull", "rotate", "offset", "scale"].includes(tool);
    $("#line-length-control").hidden = !measured;
    $("#measure-label").textContent = { line: "Panjang", rectangle: "X \xD7 Y", circle: "Radius", arc: "Radius, sudut", pull: "Jarak", rotate: "Sudut", offset: "Jarak", scale: "Skala" }[tool] || "Ukuran";
    $("#line-length").placeholder = { rectangle: "2 x 3", arc: "2, 90", rotate: "30", offset: "1", scale: "1.5" }[tool] || "0";
    $("#line-length").inputMode = tool === "rectangle" || tool === "arc" ? "text" : "decimal";
    $("#line-length").min = tool === "rotate" ? "-360" : tool === "scale" ? "0.01" : "0.001";
    $("#line-unit").textContent = tool === "rotate" ? "\xB0" : tool === "scale" ? "\xD7" : displayUnit;
    $("#measure-preview").textContent = "";
    $("#tool-hint").textContent = tools[tool][2];
    if (tool === "scale") {
      if (!state.selected.size) showStatus("Pilih objek atau Group, lalu tarik pegangan skala.");
      else if (scaleSources() === null) showStatus("Untuk Component, gunakan Edit isi sebelum skala.");
      else showStatus("Tarik pegangan kotak skala. Ctrl = tentang pusat, Shift = seragam.");
    }
    canvas.dataset.tool = tool;
    document.querySelectorAll("[data-tool].icon-button").forEach(
      /** @param {HTMLElement} button */
      (button) => {
        const active = button.dataset.tool === tool;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
    );
    redraw();
  }
  setTool("select");
  function updateRightDock() {
    const workspace = $("#workspace");
    const rightOpen = !$("#inspector").hidden || !$("#comments-panel").hidden || !$("#sections-panel").hidden;
    workspace.classList.toggle("right-open", rightOpen);
    workspace.classList.toggle("inspector-open", !$("#inspector").hidden);
  }
  function panel(name, open) {
    const element = $("#" + (name === "objects" ? "object-panel" : "inspector"));
    const button = $("#" + (name === "objects" ? "browser-toggle" : "inspector-toggle"));
    element.hidden = !open;
    if (name === "objects") $("#workspace").classList.toggle("objects-open", open);
    updateRightDock();
    button.setAttribute("aria-expanded", String(open));
    redraw();
  }
  $("#browser-toggle").onclick = () => panel("objects", $("#object-panel").hidden);
  $("#browser-close").onclick = () => panel("objects", false);
  $("#inspector-toggle").onclick = () => panel("inspector", $("#inspector").hidden);
  $("#inspector-close").onclick = () => panel("inspector", false);
  var railWidth = Number(localStorage.getItem("qreasee-rail-width")) || 52;
  var inspectorWidth = Number(localStorage.getItem("qreasee-inspector-width")) || 263;
  function resizePanel(kind, value) {
    const workspace = $("#workspace");
    const rail = kind === "rail";
    const minimum = rail ? 52 : 220;
    const maximum = rail ? 140 : 480;
    const rightOpen = !$("#inspector").hidden || !$("#comments-panel").hidden || !$("#sections-panel").hidden;
    const reserved = rail ? ($("#object-panel").hidden ? 0 : 225) + (rightOpen ? inspectorWidth : 0) : railWidth + ($("#object-panel").hidden ? 0 : 225);
    const available = workspace.clientWidth - reserved - 260;
    const limit = workspace.clientWidth > 0 ? Math.max(minimum, Math.min(maximum, available)) : maximum;
    const width = clamp(Math.round(value), minimum, limit);
    if (rail) railWidth = width;
    else inspectorWidth = width;
    workspace.style.setProperty(rail ? "--rail-width" : "--inspector-width", width + "px");
    workspace.classList.toggle("wide-tools", railWidth >= 94);
    $("#" + (rail ? "rail-resize" : "inspector-resize")).setAttribute("aria-valuenow", String(width));
    localStorage.setItem(rail ? "qreasee-rail-width" : "qreasee-inspector-width", String(width));
    redraw();
  }
  function installResize(kind) {
    const handle = $("#" + (kind === "rail" ? "rail-resize" : "inspector-resize"));
    let dragging = false;
    handle.onpointerdown = (event) => {
      if (event.button !== 0) return;
      dragging = true;
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    };
    handle.onpointermove = (event) => {
      if (!dragging) return;
      const box = $("#workspace").getBoundingClientRect();
      resizePanel(kind, kind === "rail" ? event.clientX - box.left : box.right - event.clientX);
    };
    handle.onpointerup = () => {
      dragging = false;
    };
    handle.onlostpointercapture = () => {
      dragging = false;
    };
    handle.onkeydown = (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      resizePanel(kind, (kind === "rail" ? railWidth : inspectorWidth) + (kind === "rail" ? direction : -direction) * 10);
    };
  }
  resizePanel("rail", railWidth);
  resizePanel("inspector", inspectorWidth);
  installResize("rail");
  installResize("inspector");
  function accountMenu(open) {
    $("#account-menu").hidden = !open;
    const own = $("#avatars .self-avatar");
    if (own) own.setAttribute("aria-expanded", String(open));
    if (open) {
      $("#account-name").textContent = window.qreaseeAuth?.displayName || state.name;
      $("#sign-out").hidden = !window.qreaseeAuth?.signOut;
    }
  }
  $("#sign-out").onclick = async () => {
    const button = $("#sign-out");
    button.disabled = true;
    try {
      await window.qreaseeAuth.signOut();
    } catch (error) {
      showStatus(error.message || "Gagal keluar.");
      button.disabled = false;
    }
  };
  document.addEventListener("pointerdown", (event) => {
    const target = (
      /** @type {Element} */
      event.target
    );
    if (!$("#account-menu").hidden && !target.closest(".avatar-area")) accountMenu(false);
  });
  $("#tree-toggle").onclick = () => {
    const open = $("#objects").hidden;
    $("#objects").hidden = !open;
    $("#tree-toggle").setAttribute("aria-expanded", String(open));
  };
  function theme(value) {
    document.body.dataset.theme = value;
    icon($("#theme-toggle"), value === "light" ? "moon" : "sun");
    $("#theme-toggle").title = value === "light" ? "Gunakan tema gelap" : "Gunakan tema terang";
    localStorage.setItem("qreasee-theme", value);
    redraw();
  }
  theme(localStorage.getItem("qreasee-theme") === "light" ? "light" : "dark");
  $("#theme-toggle").onclick = () => theme(document.body.dataset.theme === "light" ? "dark" : "light");
  var lengthFields = ["x", "y", "z", "width", "depth", "height"];
  function updateCoordinates() {
    $("#coordinates").textContent = state.cursor ? "X " + displayLength(state.cursor.x) + "  Y " + displayLength(state.cursor.y) : "X \u2014  Y \u2014";
  }
  function beginLine(world) {
    state.linePending = { a: [...world], b: null, preview: [world] };
    state.cursor = { mode: "model", x: round(world[0]), y: round(world[1]), z: round(world[2]) };
    $("#line-unit").textContent = displayUnit;
    $("#measure-preview").textContent = "";
    $("#line-length-control").hidden = false;
    showStatus("Ketik panjang, lalu klik arah titik akhir.");
    redraw();
  }
  function finishLine() {
    state.linePending = null;
    state.linePress = null;
    state.inference = null;
    $("#line-length").value = "";
    $("#measure-preview").textContent = "";
    if (state.cursor) delete state.cursor.line;
    redraw();
  }
  async function completeLinePoint(point) {
    const pending = state.linePending;
    if (!pending || state.busy) return false;
    const a = pending.a;
    const size = measurement("line");
    if (size?.invalid) {
      measurementError();
      return false;
    }
    if (size) {
      const exact = QreaseeLine.measuredEndpoint(a, point, size.primary);
      if (!exact) {
        showStatus("Klik arah menjauh dari titik awal.");
        return false;
      }
      point = exact;
    }
    const distance = Math.hypot(point[0] - a[0], point[1] - a[1], point[2] - a[2]);
    if (distance < 1e-3) {
      showStatus("Titik akhir harus berbeda dari titik awal.");
      return false;
    }
    const object = lineObject(a, point);
    if (!object) return false;
    $("#line-length").value = "";
    const loop = QreaseeLine.closedLoop(objects(), object);
    const face = loop && QreaseeLine.polygonFromLoop(loop);
    const polygon2 = face && {
      id: identity(),
      name: "Bidang dari garis",
      shape: "polygon",
      ...face,
      height: 0,
      rotation: 0,
      color: "#dfcbb8"
    };
    const explicit = polygon2 && (window.qreaseeDemoPost || polygon2.plane_u);
    const split = state.inside ? null : QreaseeLine.splitCrossingLines(objects(), object, identity);
    const saved = split && (split.before.length || split.after.length > 1 || explicit) ? await batch(split.before, [...split.after, ...explicit ? [polygon2] : []], []) : explicit ? await batch([], [object, polygon2], []) : await addObject(object);
    if (saved && state.tool === "line" && state.linePending?.a === a) {
      if (polygon2) {
        finishLine();
        showStatus("Loop tertutup menjadi bidang. Gunakan Push/Pull untuk memberi tinggi.");
        return true;
      }
      state.linePending = { a: [...point], b: null, preview: [[...point]] };
      if (state.cursor) delete state.cursor.line;
      $("#line-length").value = "";
      canvas.focus({ preventScroll: true });
      showStatus("Garis " + lengthLabel(distance) + ". Klik titik berikutnya atau Esc untuk selesai.");
    }
    return saved;
  }
  function applyLineLength() {
    if (state.linePending) {
      const pending = state.linePending;
      const direction = pending.raw || pending.b;
      if (!direction) {
        showStatus("Gerakkan kursor ke arah garis, lalu ketik panjang dan Enter.");
        return;
      }
      completeLinePoint(direction);
      return;
    }
    if (state.drawPending) {
      commitTypedDraw(state.drawPending);
      return;
    }
    if (state.drag?.tool === "pull") {
      const drag = state.drag;
      const update = drag.hover ? pullChange(drag, drag.hover) : null;
      if (!update) {
        showStatus("Gerakkan kursor ke arah tarik, lalu ketik jarak dan Enter.");
        return;
      }
      state.drag = null;
      state.inference = null;
      $("#line-length").value = "";
      commitPull(drag.object, update);
      canvas.focus({ preventScroll: true });
      redraw();
      return;
    }
    const size = measurement();
    if (size?.invalid) {
      measurementError();
      return;
    }
    canvas.focus({ preventScroll: true });
    showStatus("Ukuran siap. Klik arah di kanvas untuk membuat objek.");
  }
  function commitTypedDraw(pending) {
    const tool = pending.tool, size = measurement(tool);
    if (size?.invalid) {
      measurementError();
      return false;
    }
    if (tool === "pull") {
      const update = pending.hover ? pullChange(pending, pending.hover) : null;
      if (!update) {
        showStatus("Gerakkan kursor ke arah tarik, lalu ketik jarak dan Enter.");
        return false;
      }
      state.drawPending = null;
      state.inference = null;
      $("#line-length").value = "";
      commitPull(pending.object, update);
      canvas.focus({ preventScroll: true });
      redraw();
      return true;
    }
    if (tool === "circle") {
      const exact = size.primary, a = pending.initial;
      if (!(exact > 0)) {
        measurementError();
        return false;
      }
      const object2 = {
        id: pending.id,
        name: "Bidang lingkaran",
        shape: "circle",
        x: a[0],
        y: a[1],
        z: a[2],
        width: exact * 2,
        depth: exact * 2,
        height: 0,
        rotation: 0,
        ...pending.wall ? { wall_axis: pending.wall.axis } : {},
        color: "#dfcbb8"
      };
      state.drawPending = null;
      state.inference = null;
      $("#line-length").value = "";
      placePlanarFace(
        /** @type {QreaseeObject} */
        object2
      );
      canvas.focus({ preventScroll: true });
      redraw();
      return true;
    }
    if (!pending.hover) {
      showStatus("Arahkan kursor ke arah ukuran, lalu tekan Enter.");
      return false;
    }
    const candidate = drawingCandidate(pending, pending.hover);
    if (!candidate) {
      showStatus("Arahkan kursor pada bidang gambar.");
      return false;
    }
    if (tool === "arc") {
      const points = QreaseeLine.radiusArc(
        pending.initial,
        candidate.world,
        size.primary,
        size.secondary ?? 90
      );
      if (!points.length) {
        showStatus("Arahkan kursor menjauh dari titik pusat untuk menentukan arah busur.");
        return false;
      }
      state.drawPending = null;
      state.inference = null;
      $("#line-length").value = "";
      addArc(points);
      canvas.focus({ preventScroll: true });
      redraw();
      return true;
    }
    const object = shapePreview(pending, candidate.world);
    if (!object || object.width < 1e-3 || object.depth < 1e-3) {
      showStatus("Arahkan kursor ke arah yang membentuk ukuran bidang.");
      return false;
    }
    state.drawPending = null;
    state.inference = null;
    $("#line-length").value = "";
    if (tool === "rectangle") insertRectangle(object, pending.host);
    else placePlanarFace(
      /** @type {QreaseeObject} */
      object
    );
    canvas.focus({ preventScroll: true });
    redraw();
    return true;
  }
  $("#line-length").addEventListener("input", () => {
    if (state.drag?.tool === "scale") {
      const size = measurement("scale");
      if (size && !size.invalid) applyScaleTypedFactor(size.primary);
      redraw();
      return;
    }
    if (state.rotatePending) {
      const size = measurement("rotate");
      if (size && !size.invalid) updateRotatePreview(state.rotatePending, size.primary);
      redraw();
      return;
    }
    if (state.offsetPending) {
      const size = measurement("offset");
      if (size && !size.invalid)
        updateOffsetPreview(state.offsetPending, (state.offsetPending.sign || -1) * size.primary);
      redraw();
      return;
    }
    if (state.linePending?.raw) {
      const pending = state.linePending, size = measurement("line");
      pending.b = size && !size.invalid ? QreaseeLine.measuredEndpoint(pending.a, pending.raw, size.primary) : pending.raw;
      pending.preview = pending.b ? [pending.a, pending.b] : [pending.a];
      updateLineLength();
    }
    if (state.drawPending?.hover) {
      const pending = state.drawPending, candidate = drawingCandidate(pending, pending.hover);
      if (pending.tool === "pull") {
        const update = pullChange(pending, pending.hover);
        pending.updates = update ? [update] : null;
      } else if (pending.tool === "arc") {
        const size = measurement("arc");
        pending.previewArc = candidate && size && !size.invalid ? QreaseeLine.radiusArc(pending.initial, candidate.world, size.primary, size.secondary) : candidate ? [pending.initial, candidate.world] : [];
      } else pending.preview = candidate ? shapePreview(pending, candidate.world) : null;
    }
    redraw();
  });
  $("#line-length").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (state.drag?.tool === "scale") {
        const size = measurement("scale");
        if (!size || size.invalid) {
          measurementError();
          return;
        }
        state.drag.modifiers = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
        applyScaleTypedFactor(size.primary);
        const drag = state.drag;
        state.drag = null;
        commitScaleDrag(drag);
        canvas.focus({ preventScroll: true });
        return;
      }
      if (state.tool === "scale") {
        showStatus("Tarik pegangan kotak skala terlebih dahulu.");
        return;
      }
      if (state.rotatePending) applyRotateValue();
      else if (state.offsetPending) applyOffsetValue();
      else applyLineLength();
    } else if (event.key === "Escape") {
      event.preventDefault();
      $("#line-length").value = "";
      state.drawPending = null;
      state.rotatePending = null;
      state.offsetPending = null;
      if (state.linePending) finishLine();
      setTool("select");
      canvas.focus({ preventScroll: true });
    }
  });
  function convertFormUnits(form, fields, before, after) {
    for (const field of fields) {
      const input = form.elements.namedItem(field);
      if (input && input.value !== "") input.value = Number((Number(input.value) * after / before).toFixed(4));
    }
  }
  $("#unit-select").value = displayUnit;
  $("#unit-select").onchange = (event) => {
    const next = event.target.value;
    const before = unitFactors[displayUnit], after = unitFactors[next];
    convertFormUnits($("#object-form"), lengthFields, before, after);
    convertFormUnits($("#sheet-form"), ["cut_height"], before, after);
    const lineLength = $("#line-length");
    const measure = measurement();
    if (measure && !measure.invalid) lineLength.value = state.tool === "rectangle" ? (measure.primary * after).toFixed(3) + " x " + (measure.secondary * after).toFixed(3) : state.tool === "arc" ? (measure.primary * after).toFixed(3) + ", " + measure.secondary : (measure.primary * after).toFixed(3);
    setDisplayUnit(next);
    document.querySelectorAll(".unit-label").forEach((label) => label.textContent = next);
    $("#line-unit").textContent = next;
    updateCoordinates();
    updateLineLength();
    if (state.layout) drawSheet();
  };
  document.querySelectorAll(".unit-label").forEach((label) => label.textContent = displayUnit);
  $("#line-unit").textContent = displayUnit;
  function mode(layout) {
    if (!layout && typeof exitLayoutView === "function") exitLayoutView();
    state.layout = layout;
    state.cursor = null;
    state.hoverKey = null;
    state.arcPending = null;
    state.linePending = null;
    state.linePress = null;
    state.drawPending = null;
    state.movePending = null;
    state.rotatePending = null;
    state.offsetPending = null;
    $("#line-length-control").hidden = layout || !["line", "rectangle", "circle", "arc", "pull", "rotate", "offset", "scale"].includes(state.tool);
    $("#line-length").value = "";
    for (const id of ["stage", "tree", "inspector"]) {
      $("#model-" + id).hidden = layout;
      $("#layout-" + id).hidden = !layout;
    }
    $("#tool-buttons").hidden = layout;
    $("#model-tab").setAttribute("aria-pressed", String(!layout));
    $("#layout-tab").setAttribute("aria-pressed", String(layout));
    $("#left-title").textContent = layout ? "Lembar gambar" : "Struktur model";
    $("#inspector-title").textContent = layout ? "Pengaturan lembar" : "Properti objek";
    $("#print").hidden = !layout;
    $("#fit").hidden = layout;
    if (layout) {
      $("#layout-side-properties").append($("#sheet-form"));
      $("#inspector").hidden = true;
      updateRightDock();
      $("#inspector-toggle").setAttribute("aria-expanded", "false");
      drawSheet();
    } else {
      $("#layout-inspector").append($("#sheet-form"));
      redraw();
    }
  }
  $("#model-tab").onclick = () => mode(false);
  $("#layout-tab").onclick = () => mode(true);
  $("#print").onclick = () => {
    if (state.doc) window.print();
  };
  function connection(online, message) {
    const indicator = $("#connection");
    indicator.classList.toggle("online", online);
    indicator.lastElementChild.textContent = message;
  }
  async function post(url, data) {
    if (window.qreaseeDemoPost) return window.qreaseeDemoPost(url, data);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(5e3)
    });
    return { code: response.status, data: await response.json() };
  }
  function roomFromHash() {
    return /^#[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(location.hash) ? location.hash.slice(1) : "";
  }
  var thumbKey = () => "qreasee-thumbs:" + (window.qreaseeAuth?.userId || "local");
  function projectThumbnails() {
    try {
      const value = JSON.parse(localStorage.getItem(thumbKey()) || "{}");
      if (!value || typeof value !== "object" || Array.isArray(value)) return {};
      const safe = {};
      for (const [id, item] of Object.entries(value)) {
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) continue;
        const url = typeof item === "string" ? item : item?.url;
        if (typeof url !== "string" || !url.startsWith("data:image/")) continue;
        safe[id] = { url, at: Number(item?.at) || 0 };
      }
      return safe;
    } catch {
      return {};
    }
  }
  function saveProjectThumbnail(id, url) {
    if (!url) return;
    const store = projectThumbnails();
    store[id] = { url, at: Date.now() };
    let entries = Object.entries(store).sort((a, b) => b[1].at - a[1].at).slice(0, 36);
    for (let attempt = 0; attempt < 4 && entries.length; attempt++) {
      try {
        localStorage.setItem(thumbKey(), JSON.stringify(Object.fromEntries(entries)));
        return;
      } catch {
        entries = entries.slice(0, Math.max(1, Math.ceil(entries.length / 2)));
      }
    }
  }
  var thumbnailTimer = 0;
  function captureProjectThumbnail(room = state.room) {
    if (!room || !state.doc || state.room !== room || state.layout) return;
    if (state.drag || state.drawPending || state.movePending || state.rotatePending) return;
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const savedCamera = { ...camera };
    const selected = [...state.selected];
    const savedInside = state.inside, savedHover = state.hoverKey;
    state.selected.clear();
    state.inside = null;
    state.hoverKey = null;
    camera.yaw = 0.62;
    camera.pitch = 0.46;
    camera.axes = null;
    camera.perspective = true;
    fit();
    draw();
    const targetWidth = 640, targetHeight = 400;
    const sourceWidth = canvas.width, sourceHeight = canvas.height;
    const sourceRatio = sourceWidth / sourceHeight, targetRatio = targetWidth / targetHeight;
    let sx = 0, sy = 0, sw = sourceWidth, sh = sourceHeight;
    if (sourceRatio > targetRatio) {
      sw = sourceHeight * targetRatio;
      sx = (sourceWidth - sw) / 2;
    } else {
      sh = sourceWidth / targetRatio;
      sy = (sourceHeight - sh) / 2;
    }
    const tile = document.createElement("canvas");
    tile.width = targetWidth;
    tile.height = targetHeight;
    const surface = tile.getContext("2d");
    if (surface && sw > 0 && sh > 0) {
      surface.drawImage(canvas, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
      try {
        saveProjectThumbnail(room, tile.toDataURL("image/jpeg", 0.74));
      } catch {
      }
    }
    Object.assign(camera, savedCamera);
    selected.forEach((id) => state.selected.add(id));
    state.inside = savedInside;
    state.hoverKey = savedHover;
    redraw();
  }
  function scheduleThumbnailCapture(delay = 1500) {
    const room = state.room;
    if (!room) return;
    clearTimeout(thumbnailTimer);
    thumbnailTimer = setTimeout(() => captureProjectThumbnail(room), delay);
  }
  var PREVIEW_PEER_NAME = "__preview__";
  function previewClientId() {
    let value = localStorage.getItem("qreasee-preview-client") || "";
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
      value = identity();
      try {
        localStorage.setItem("qreasee-preview-client", value);
      } catch {
      }
    }
    return value;
  }
  function renderProjectPreview(doc, meshes, width = 640, height = 400) {
    const objects2 = Array.isArray(doc?.objects) ? doc.objects : [];
    const world = [];
    for (const mesh of meshes) for (const point of mesh.vertices)
      if (point.every(Number.isFinite)) world.push(point);
    if (!world.length) return "";
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const point of world) for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], point[axis]);
      max[axis] = Math.max(max[axis], point[axis]);
    }
    const center = min.map((value, axis) => (value + max[axis]) / 2);
    const rotate = basis(0.62, 0.46);
    const focal = height / (2 * Math.tan(perspectiveFov / 2));
    let distance = 1;
    for (const point of world) {
      const relative = point.map((value, axis) => value - center[axis]);
      const [u, v, d] = rotate(relative);
      distance = Math.max(
        distance,
        d + Math.abs(u) * focal / (width * 0.74 / 2),
        d + Math.abs(v) * focal / (height * 0.66 / 2)
      );
    }
    distance *= 1.06;
    const scale = focal / distance;
    const project = (point) => {
      const relative = point.map((value, axis) => value - center[axis]);
      const [u, v, d] = rotate(relative);
      const w = 1 - d / distance;
      if (!(w > 1e-3)) return null;
      return [width / 2 + u / w * scale, height / 2 + v / w * scale, d / w];
    };
    const tile = document.createElement("canvas");
    tile.width = width;
    tile.height = height;
    const surface = tile.getContext("2d");
    if (!surface) return "";
    const backdrop = surface.createLinearGradient(0, 0, 0, height);
    backdrop.addColorStop(0, "#343b3d");
    backdrop.addColorStop(1, "#20282a");
    surface.fillStyle = backdrop;
    surface.fillRect(0, 0, width, height);
    surface.save();
    surface.strokeStyle = "#ffffff12";
    surface.lineWidth = 1;
    for (let x = -width; x < width * 2; x += 42) {
      surface.beginPath();
      surface.moveTo(x, 0);
      surface.lineTo(x + height * 0.45, height);
      surface.stroke();
    }
    for (let y = 0; y < height; y += 42) {
      surface.beginPath();
      surface.moveTo(0, y);
      surface.lineTo(width, y);
      surface.stroke();
    }
    surface.restore();
    const light = [-0.35, -0.55, 0.76];
    const faces = [];
    meshes.forEach((mesh, index) => {
      const object = objects2[index];
      if (!object || object.hidden) return;
      const entries = mesh.faces.length ? mesh.faces : [[0, 1]];
      for (const face of entries) {
        const vertices = face.map((i) => mesh.vertices[i]);
        if (vertices.length < 2) continue;
        const points = vertices.map(project);
        if (points.some((point) => !point) || points.length < Math.min(2, face.length)) continue;
        const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length;
        faces.push({ object, face, vertices, points, depth });
      }
    });
    faces.sort((a, b) => a.depth - b.depth);
    for (const entry of faces) {
      const { object, face, vertices, points } = entry;
      const color = /^#[0-9a-f]{6}$/i.test(object.color || "") ? object.color : "#d8d4c7";
      if (face.length > 2) {
        const top = vertices.every((point) => Math.abs(point[2] - (object.z + object.height)) < 1e-4);
        const bottom = vertices.every((point) => Math.abs(point[2] - object.z) < 1e-4);
        let tone = 0.78;
        if (top) tone = 1.06;
        else if (bottom) tone = 0.58;
        else if (vertices.length >= 3) {
          const a = vertices[0], b = vertices[1], c = vertices[2];
          const ab = b.map((value, axis) => value - a[axis]);
          const ac = c.map((value, axis) => value - a[axis]);
          const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
          const length = Math.hypot(...normal) || 1;
          tone = 0.68 + Math.min(0.34, Math.abs(normal.reduce((sum, value, axis) => sum + value / length * light[axis], 0)) * 0.3);
        }
        surface.beginPath();
        points.forEach(([x, y], index) => index ? surface.lineTo(x, y) : surface.moveTo(x, y));
        surface.closePath();
        surface.globalAlpha = object.material === "glass" ? 0.32 : 1;
        surface.fillStyle = shade(color, tone);
        surface.fill();
        surface.globalAlpha = 1;
        surface.strokeStyle = "#aeb3b780";
        surface.lineWidth = 0.7;
        surface.stroke();
      } else {
        surface.beginPath();
        surface.moveTo(points[0][0], points[0][1]);
        surface.lineTo(points[1][0], points[1][1]);
        surface.strokeStyle = color;
        surface.lineWidth = 1.4;
        surface.stroke();
      }
    }
    try {
      return tile.toDataURL("image/jpeg", 0.78);
    } catch {
      return "";
    }
  }
  async function fetchProjectPreview(room) {
    const result = await post("/api/rooms/" + room, {
      client: previewClientId(),
      name: PREVIEW_PEER_NAME,
      revision: null,
      edit: null,
      cursor: null
    });
    if (result.code !== 200 || !result.data?.changes) return "";
    const { document: document2, meshes } = result.data.changes;
    if (!document2 || !Array.isArray(meshes)) return "";
    return renderProjectPreview(document2, meshes);
  }
  function updateProjectCardImage(id, url) {
    const card = document.querySelector('#home-projects .home-project-card[data-project-id="' + id + '"]');
    const art = card?.querySelector(".home-project-art");
    const image = art?.querySelector("img");
    if (!image) return;
    image.src = url;
    art.classList.remove("is-fallback");
  }
  var previewHydrating = false;
  var previewFailures = /* @__PURE__ */ new Set();
  function hydrateProjectPreviews(projects, thumbs) {
    if (previewHydrating || !document.body.classList.contains("landing")) return;
    const missing = projects.filter((project) => !thumbs[project.id] && !previewFailures.has(project.id)).slice(0, 18);
    if (!missing.length) return;
    previewHydrating = true;
    let next = 0;
    const worker = async () => {
      while (next < missing.length) {
        const project = missing[next++];
        if (!document.body.classList.contains("landing")) return;
        try {
          const url = await fetchProjectPreview(project.id);
          if (url) {
            saveProjectThumbnail(project.id, url);
            updateProjectCardImage(project.id, url);
          } else previewFailures.add(project.id);
        } catch {
          previewFailures.add(project.id);
        }
      }
    };
    Promise.all([worker(), worker()]).finally(() => {
      previewHydrating = false;
    });
  }
  function fallbackThumbnail(project) {
    const seed = [...String(project.id || "")].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
    const tint = seed % 3;
    const accent = tint === 0 ? "#e3a667" : tint === 1 ? "#d8b184" : "#b9c7c1";
    const shift = seed % 9 - 4;
    const cos = Math.cos(Math.PI / 6), sin = 0.5;
    const p = (x, y, z) => [320 + (x - y) * cos, 250 + (x + y) * sin - z];
    const box = (x, y, w, d, h, fill, line) => {
      const a = p(x, y, h), b = p(x + w, y, h), c = p(x + w, y + d, h), d2 = p(x, y + d, h);
      const e = p(x + w, y, 0), f = p(x + w, y + d, 0), g = p(x, y + d, 0), h2 = p(x, y, 0);
      const pt = (point) => point.map((value) => value.toFixed(1)).join(",");
      return `<g stroke="${line}" stroke-width="1.4" stroke-linejoin="round"><path d="M${pt(a)} L${pt(b)} L${pt(c)} L${pt(d2)} Z" fill="${fill}" fill-opacity=".92"/><path d="M${pt(d2)} L${pt(c)} L${pt(f)} L${pt(g)} Z" fill="${fill}" fill-opacity=".72"/><path d="M${pt(b)} L${pt(c)} L${pt(f)} L${pt(e)} Z" fill="${fill}" fill-opacity=".55"/><path d="M${pt(a)} L${pt(b)} L${pt(e)} L${pt(h2)} L${pt(g)} L${pt(d2)} Z" fill="none" opacity=".55"/></g>`;
    };
    const boxes = [
      box(18, 30, 116, 92, 70, "#33413f", "#8fa8a1"),
      box(122, 12, 92, 84, 126, "#3c3a34", accent),
      box(54, 112, 158, 54, 52, "#313c43", "#8ea7b2"),
      box(150, 104, 78, 64 - shift, 78, "#3a3f3a", "#9bb0a8")
    ];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#303b3c"/><stop offset=".55" stop-color="#202829"/><stop offset="1" stop-color="#141a1c"/></linearGradient><radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${accent}" stop-opacity=".22"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs><rect width="640" height="400" fill="url(#bg)"/><rect width="640" height="400" fill="url(#glow)"/><g stroke="#ffffff" stroke-opacity=".055" stroke-width="1">` + Array.from({ length: 11 }, (_, index) => `<path d="M0 ${index * 40}H640"/>`).join("") + Array.from({ length: 17 }, (_, index) => `<path d="M${index * 40} 0V400"/>`).join("") + `</g><ellipse cx="318" cy="330" rx="238" ry="42" fill="#000" opacity=".18"/><g transform="translate(${shift} 0)">${boxes.join("")}</g></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function closeHomeAccount() {
    const menu = $("#home-account-menu");
    if (!menu) return;
    menu.hidden = true;
    $("#home-account-button")?.setAttribute("aria-expanded", "false");
  }
  async function renderHomeAccount() {
    const holder = $("#home-account");
    if (!holder) return;
    const auth = window.qreaseeAuth;
    if (!auth?.ready) {
      holder.hidden = true;
      return;
    }
    try {
      await auth.ready;
    } catch {
      holder.hidden = true;
      return;
    }
    if (!auth.userId) {
      holder.hidden = true;
      return;
    }
    const name = String(auth.displayName || "Akun Google").trim();
    const email = String(auth.email || "").trim();
    const avatar = String(auth.avatarUrl || "").trim();
    const image = $("#home-account-avatar");
    const initials = $("#home-account-initials");
    const label = $("#home-account-name");
    if (!image || !initials || !label) return;
    label.textContent = name;
    initials.textContent = name.split(/\s+/).slice(0, 2).map((word) => [...word][0] || "").join("").toUpperCase() || "Q";
    image.hidden = true;
    initials.hidden = false;
    if (avatar) {
      image.onerror = () => {
        image.hidden = true;
        initials.hidden = false;
      };
      image.onload = () => {
        image.hidden = false;
        initials.hidden = true;
      };
      image.src = avatar;
      image.alt = "";
    }
    const accountEmail = $("#home-account-email");
    if (accountEmail) accountEmail.textContent = email || name;
    holder.hidden = false;
    closeHomeAccount();
  }
  $("#home-account-button")?.addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = $("#home-account-menu");
    if (!menu) return;
    menu.hidden = !menu.hidden;
    $("#home-account-button")?.setAttribute("aria-expanded", String(!menu.hidden));
  });
  $("#home-sign-out")?.addEventListener("click", async () => {
    const button = $("#home-sign-out");
    button.disabled = true;
    try {
      await window.qreaseeAuth.signOut();
    } catch (error) {
      button.disabled = false;
      showStatus(error.message || "Gagal keluar.");
    }
  });
  document.addEventListener("pointerdown", (event) => {
    const target = (
      /** @type {Node} */
      event.target
    );
    if (!$("#home-account")?.contains(target)) closeHomeAccount();
  });
  window.addEventListener("pagehide", () => {
    clearTimeout(thumbnailTimer);
    captureProjectThumbnail();
  });
  var recentKey = () => "qreasee-recent:" + (window.qreaseeAuth?.userId || "local");
  function recentProjects() {
    let local = [];
    try {
      local = JSON.parse(localStorage.getItem(recentKey()) || "[]");
    } catch {
    }
    if (!Array.isArray(local)) local = [];
    const remote = Array.isArray(window.qreaseeAuth?.recentProjects) ? window.qreaseeAuth.recentProjects : [];
    const merged = /* @__PURE__ */ new Map();
    for (const item of [...local, ...remote]) {
      if (!item || typeof item.id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item.id)) continue;
      const safe = {
        id: item.id,
        title: String(item.title || "Proyek tanpa judul").slice(0, 80),
        updatedAt: Number(item.updatedAt) || 0
      };
      if (!merged.has(safe.id) || safe.updatedAt > merged.get(safe.id).updatedAt) merged.set(safe.id, safe);
    }
    return [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 30);
  }
  function renderProjectHome() {
    const list = $("#home-projects");
    if (!list) return;
    list.replaceChildren();
    const note = $("#home-storage-note");
    if (note) note.textContent = window.qreaseeAuth?.userId ? "Tersimpan pada akun Google Anda" : "Tersimpan di browser ini";
    const projects = recentProjects();
    if (!projects.length) {
      const empty = document.createElement("div");
      empty.className = "home-empty";
      const title = document.createElement("strong");
      title.textContent = "Belum ada proyek terbaru";
      empty.append(title, document.createTextNode("Buat proyek baru untuk mulai menggambar bersama."));
      list.append(empty);
      return;
    }
    const thumbs = projectThumbnails();
    const dateFormat = (
      /** @type {Intl.DateTimeFormatOptions} */
      { day: "numeric", month: "short", year: "numeric" }
    );
    for (const project of projects) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "home-project-card";
      card.dataset.projectId = project.id;
      card.title = project.title || "Proyek tanpa judul";
      const art = document.createElement("span");
      art.className = "home-project-art";
      const image = document.createElement("img");
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.draggable = false;
      const snapshot = thumbs[project.id]?.url;
      image.src = snapshot || fallbackThumbnail(project);
      if (!snapshot) art.classList.add("is-fallback");
      art.append(image);
      const info = document.createElement("span");
      info.className = "home-project-info";
      const title = document.createElement("strong");
      title.textContent = project.title || "Proyek tanpa judul";
      const meta = document.createElement("small");
      meta.textContent = project.updatedAt ? t("Terakhir dibuka") + " " + new Date(project.updatedAt).toLocaleDateString(uiLocale(), dateFormat) : t("Belum dibuka di perangkat ini");
      info.append(title, meta);
      card.append(art, info);
      card.onclick = () => {
        history.replaceState(null, "", "#" + project.id);
        openRoom();
      };
      list.append(card);
    }
    hydrateProjectPreviews(projects, thumbs);
  }
  function showProjectHome() {
    captureProjectThumbnail();
    clearTimeout(thumbnailTimer);
    ++state.epoch;
    state.room = "";
    history.replaceState(null, "", location.pathname);
    document.body.classList.add("landing");
    renderProjectHome();
    renderHomeAccount();
    if (window.qreaseeAuth) window.qreaseeAuth.ready.then(() => {
      if (!state.room && document.body.classList.contains("landing")) renderProjectHome();
    }).catch(() => {
    });
  }
  var rememberTimer;
  function rememberProject() {
    if (!state.room || !state.doc) return;
    const project = { id: state.room, title: state.doc.sheet.title || "Proyek tanpa judul", updatedAt: Date.now() };
    const projects = [project, ...recentProjects().filter((item) => item.id !== project.id)].slice(0, 30);
    localStorage.setItem(recentKey(), JSON.stringify(projects));
    scheduleThumbnailCapture();
    clearTimeout(rememberTimer);
    if (window.qreaseeAuth?.rememberProject) {
      rememberTimer = setTimeout(() => window.qreaseeAuth.rememberProject(project).catch(() => {
      }), 1200);
    }
  }
  async function openRoom(createBlank) {
    captureProjectThumbnail();
    clearTimeout(thumbnailTimer);
    const epoch = ++state.epoch;
    layoutRuntime.selectedGridId = null;
    if (window.qreaseeAuth) {
      const session = await window.qreaseeAuth.ready;
      if (state.epoch !== epoch || !session) return;
      state.name = String(window.qreaseeAuth.displayName || "Tamu").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 32) || "Tamu";
    }
    state.busy = false;
    if (typeof exitLayoutView === "function") exitLayoutView();
    layoutRuntime.selected = null;
    $("#layout-selection").hidden = true;
    state.room = "";
    state.doc = null;
    state.meshes = [];
    state.plans = [];
    state.selected.clear();
    state.inside = null;
    state.inference = null;
    state.arcPending = null;
    state.linePending = null;
    state.linePress = null;
    state.drawPending = null;
    state.movePending = null;
    state.rotatePending = null;
    state.offsetPending = null;
    state.offsetHover = null;
    state.measurePending = null;
    state.sectionPending = null;
    state.sectionHover = null;
    activeCommentTarget = null;
    activeSectionId = null;
    closeCommentComposer();
    hideObjectMenu();
    toggleComments(false);
    toggleSections(false);
    $("#line-length-control").hidden = state.layout || !["line", "rectangle", "circle", "arc", "pull", "rotate", "offset", "scale"].includes(state.tool);
    $("#line-length").value = "";
    state.undo = [];
    state.redo = [];
    state.polling = false;
    state.syncFailures = 0;
    state.canManageShare = !window.qreaseeCloudPost;
    state.peers = [];
    state.cursor = null;
    state.hoverKey = null;
    objectBaseline = null;
    sheetBaseline = null;
    connection(false, "Menghubungkan");
    $("#project-title").textContent = "Qreasee";
    $("#revision").textContent = "";
    $("#avatars").replaceChildren();
    accountMenu(false);
    delete $("#avatars").dataset.signature;
    refresh(true);
    try {
      let id = createBlank === void 0 ? roomFromHash() : "";
      if (!id) {
        const result = await post("/api/rooms", { blank: createBlank === true });
        if (result.code !== 201) throw new Error(result.data.error);
        id = result.data.room;
      }
      if (state.epoch !== epoch) return;
      state.room = id;
      history.replaceState(null, "", "#" + id);
      await sync();
      if (!state.doc) throw new Error("Proyek tidak dapat dibuka. Periksa koneksi atau tautannya.");
      if (state.doc) {
        document.body.classList.remove("landing");
        requestAnimationFrame(() => {
          if (state.epoch === epoch) fit();
        });
      }
    } catch (error) {
      if (state.epoch === epoch) {
        connection(false, "Terputus");
        showStatus(error.message || "Server tidak dapat dihubungi. Muat ulang halaman untuk mencoba lagi.");
        $("#home-message").textContent = error.message || "Proyek tidak dapat dibuka.";
      }
    }
  }
  function applyChanges(update) {
    if (!update) return false;
    sceneCache = null;
    if (update.delta) {
      if (!state.doc || update.revision < state.doc.revision) return false;
      const remove = new Set(update.objects?.remove || []);
      const putObjects = new Map((update.objects?.put || []).map((object) => [object.id, object]));
      const putMeshes = new Map((update.meshes?.put || []).map((item) => [item.id, item.mesh]));
      const putPlans = new Map((update.plans?.put || []).map((item) => [item.id, item.plan]));
      const objects2 = [], meshes = [], plans = [];
      state.doc.objects.forEach((object, index) => {
        if (remove.has(object.id)) return;
        const changed = putObjects.has(object.id);
        const next = changed ? putObjects.get(object.id) || object : object;
        objects2.push(next);
        meshes.push(changed && putMeshes.get(object.id) || state.meshes[index] || previewMesh(next));
        plans.push(changed && putPlans.get(object.id) || state.plans[index] || previewMesh(next));
      });
      const existing = new Set(state.doc.objects.map((object) => object.id));
      for (const object of update.objects?.put || []) {
        if (existing.has(object.id)) continue;
        objects2.push(object);
        meshes.push(putMeshes.get(object.id) || previewMesh(object));
        plans.push(putPlans.get(object.id) || previewMesh(object));
      }
      state.doc = { ...state.doc, ...update.meta || {}, revision: update.revision, objects: objects2 };
      state.meshes = meshes;
      state.plans = plans;
      return true;
    }
    if (!update.document) return false;
    if (state.doc && update.document.revision < state.doc.revision) return false;
    state.doc = update.document;
    state.meshes = update.meshes || [];
    state.plans = update.plans || [];
    return true;
  }
  function accept(data) {
    if (typeof data.can_manage === "boolean") state.canManageShare = data.can_manage;
    if (typeof data.role === "string") state.shareRole = data.role;
    const update = data.changes;
    if (update) {
      const first = !state.doc;
      const oldTitle = state.doc?.sheet.title;
      if (applyChanges(update)) {
        if (typeof data.role !== "string") state.shareRole = state.doc.share?.role || "edit";
        if (first) {
          const initial = state.doc.objects.find((object) => object.name === "Atap utama");
          if (initial) state.selected.add(targetId(initial));
          fit();
          showStatus("Ruang model siap.");
        }
        try {
          refresh(first);
        } finally {
          if (typeof forceDraw === "function") forceDraw();
          else redraw();
        }
        if (first || oldTitle !== state.doc.sheet.title) rememberProject();
        scheduleThumbnailCapture(2100);
      }
    }
    const avatars = $("#avatars");
    const allPeers = [...data.peers || []].sort((a, b) => Number(b.id === state.client) - Number(a.id === state.client));
    const peers = allPeers.filter((peer) => String(peer.name || "") !== PREVIEW_PEER_NAME);
    const hiddenPeers = allPeers.length - peers.length;
    const onlineCount = Math.max(0, (data.online_count ?? allPeers.length) - hiddenPeers);
    const signature = onlineCount + "|" + peers.map(({ id, name }) => id + name).sort().join("|");
    if (avatars.dataset.signature !== signature) {
      avatars.dataset.signature = signature;
      avatars.replaceChildren();
      renderAvatars(avatars, peers, onlineCount);
    }
    const others = peers.filter((peer) => peer.id !== state.client).sort((a, b) => a.id.localeCompare(b.id));
    const cursorChanged = JSON.stringify(state.peers) !== JSON.stringify(others);
    state.peers = others;
    if ($("#share-dialog").open) renderShareDialog();
    connection(true, window.qreaseeCloudPost ? onlineCount + " online" : window.qreaseeDemoPost ? "Lokal" : onlineCount + " online");
    if (cursorChanged) {
      if (state.layout) drawLayoutCursors();
      else redraw();
    }
  }
  function renderAvatars(avatars, peers, onlineCount) {
    for (const peer of peers.slice(0, 4)) {
      const own = peer.id === state.client;
      const item = (
        /** @type {any} */
        document.createElement(own ? "button" : "span")
      );
      item.className = "avatar" + (own ? " self-avatar" : "");
      item.title = (own ? window.qreaseeAuth?.displayName : peer.name) || "Tamu";
      if (own) {
        item.type = "button";
        item.setAttribute("aria-label", "Akun saya");
        item.setAttribute("aria-expanded", "false");
        item.onclick = () => accountMenu($("#account-menu").hidden);
      }
      item.textContent = (peer.name || "Tamu").split(/\s+/).slice(0, 2).map((word) => [...word][0]).join("").toUpperCase();
      avatars.append(item);
    }
    if (onlineCount > 4) {
      const count = document.createElement("span");
      count.className = "avatar";
      count.textContent = "+" + (onlineCount - 4);
      avatars.append(count);
    }
  }
  function exchange(edit2) {
    return post("/api/rooms/" + state.room, {
      client: state.client,
      name: state.name,
      revision: state.doc?.revision ?? null,
      edit: edit2,
      cursor: state.cursor
    });
  }
  async function sync() {
    if (!state.room || state.busy || state.polling) return;
    const epoch = state.epoch;
    state.polling = true;
    try {
      const result = await exchange(null);
      if (state.epoch !== epoch || state.busy) return;
      if (result.code === 200) {
        state.syncFailures = 0;
        accept(result.data);
      } else {
        state.syncFailures = Math.min(4, state.syncFailures + 1);
        showStatus(result.data.error || "Sinkronisasi gagal.");
        connection(false, "Tidak tersedia");
        if (result.code === 404) state.room = "";
      }
    } catch {
      if (state.epoch === epoch) {
        state.syncFailures = Math.min(4, state.syncFailures + 1);
        connection(false, "Terputus");
      }
    } finally {
      if (state.epoch === epoch) state.polling = false;
    }
  }
  async function commit(edit2, success) {
    if (!state.doc || state.busy) return false;
    const epoch = state.epoch;
    state.busy = true;
    refreshButtons();
    const slowSave = setTimeout(() => {
      if (state.epoch === epoch && state.busy) showStatus("Menyimpan perubahan\u2026");
    }, 220);
    const rollback = previewRemoval(edit2);
    try {
      const beforeCount = state.doc?.objects.length ?? null;
      const result = await exchange(edit2);
      const asList = (value) => Array.isArray(value) ? value : value ? [value] : [];
      window.__lastEditSummary = {
        type: edit2.type,
        beforeCount,
        before: asList(edit2.before).map((object) => object?.id),
        after: asList(edit2.after).map((object) => object && {
          id: object.id,
          name: object.name,
          shape: object.shape,
          x: object.x,
          y: object.y,
          z: object.z,
          width: object.width,
          depth: object.depth,
          height: object.height
        }),
        code: result.code,
        delta: Boolean(result.data?.changes?.delta),
        put: result.data?.changes?.objects?.put?.length ?? null,
        remove: result.data?.changes?.objects?.remove?.length ?? null,
        revision: result.data?.changes?.revision ?? result.data?.changes?.document?.revision ?? null
      };
      if (state.epoch !== epoch) return false;
      if (result.code !== 200) rollback?.();
      if (result.code === 200) accept(result.data);
      if (result.code !== 200) {
        if (result.code === 409) refresh(true);
        showStatus(result.data.error || "Perubahan gagal disimpan.");
        return false;
      }
      if (success) success(result.data.topology);
      const newFaces = result.data.topology?.added.filter((object) => object.profile?.inferred).length || 0;
      showStatus(newFaces ? newFaces + " bidang baru terbentuk dari garis." : "Perubahan tersimpan.");
      try {
        refresh(true);
      } finally {
        if (typeof forceDraw === "function") forceDraw();
        else redraw();
      }
      const added = edit2.type === "object" ? edit2.after && !edit2.before ? [edit2.after] : [] : edit2.type === "batch" ? (edit2.after || []).filter((after) => !(edit2.before || []).some((before) => before.id === after.id)) : [];
      if (added.length && !state.layout && typeof revealObjects === "function" && revealObjects(added)) {
        showStatus("Objek baru berada di luar pandangan; tampilan di-fit.");
      }
      if (window.__lastEditSummary)
        window.__lastEditSummary.afterCount = state.doc?.objects.length ?? null;
      return true;
    } catch {
      if (state.epoch === epoch) {
        rollback?.();
        showStatus("Sambungan terputus saat menyimpan. Revisi akan diperiksa ulang.");
      }
      return false;
    } finally {
      clearTimeout(slowSave);
      if (state.epoch === epoch) {
        state.busy = false;
        refreshButtons();
        setTimeout(() => {
          if (state.epoch === epoch) sync();
        }, 0);
      }
    }
  }
  function previewRemoval(edit2) {
    const removed = edit2.type === "object" && edit2.before && !edit2.after ? [edit2.before] : edit2.type === "batch" && edit2.before?.length && !edit2.after?.length ? edit2.before : null;
    if (!removed || !state.doc) return null;
    const ids = new Set(removed.map((object) => object.id));
    const snapshot = {
      doc: state.doc,
      meshes: state.meshes,
      plans: state.plans,
      selected: new Set(state.selected),
      inside: state.inside
    };
    const keep = state.doc.objects.map((object) => !ids.has(object.id));
    state.doc = { ...state.doc, objects: state.doc.objects.filter((_, index) => keep[index]) };
    state.meshes = state.meshes.filter((_, index) => keep[index]);
    state.plans = state.plans.filter((_, index) => keep[index]);
    state.selected = new Set([...state.selected].filter((id) => !ids.has(id)));
    refresh(true);
    showStatus("Menghapus objek\u2026");
    return () => {
      state.doc = snapshot.doc;
      state.meshes = snapshot.meshes;
      state.plans = snapshot.plans;
      state.selected = snapshot.selected;
      state.inside = snapshot.inside;
      refresh(true);
    };
  }
  function edit(before, after, type = "object", select = true) {
    if (type === "sheet" && before?.title !== after?.title && !state.canManageShare) {
      showStatus("Hanya pemilik proyek yang dapat mengganti nama proyek.");
      return Promise.resolve(false);
    }
    if (type === "object" && before?.container?.definition) {
      const linked = linkedMembers(before);
      const updates = after ? linked.map((item) => ({
        ...after,
        id: item.id,
        container: item.container,
        x: item.x + (after.x - before.x),
        y: item.y + (after.y - before.y),
        z: item.z + (after.z - before.z)
      })) : [];
      return batch(linked.map((item) => item.id === before.id ? before : item), updates, after && select ? [after.id] : []);
    }
    const command = { type, before, after };
    return commit(command, (topology) => {
      state.undo.push(historyCommand(command, topology));
      state.redo.length = 0;
      if (type === "object") state.selected = new Set(select && after ? [targetId(after)] : []);
    });
  }
  function batch(before, after, selection) {
    const command = { type: "batch", before, after };
    return commit(command, (topology) => {
      state.undo.push(historyCommand(command, topology));
      state.redo.length = 0;
      state.selected = new Set(selection);
    });
  }
  function historyCommand(command, topology) {
    if (command.type === "sheet") return command;
    const collect = (items, extras) => [...new Map([...items, ...extras].map((object) => [object.id, object])).values()];
    const asList = (value) => Array.isArray(value) ? value : value ? [value] : [];
    return {
      type: "batch",
      replay: true,
      before: collect(asList(command.before), topology?.removed || []),
      after: collect(asList(command.after), topology?.added || [])
    };
  }
  function linkedMembers(object) {
    const { definition, slot } = object.container;
    return objects().filter((item) => item.container?.definition === definition && item.container.slot === slot);
  }
  function reverse(redo) {
    const source = redo ? state.redo : state.undo;
    const target = redo ? state.undo : state.redo;
    const command = source.at(-1);
    if (!command) return;
    const change = redo ? command : { ...command, before: command.after, after: command.before };
    commit(change, () => {
      source.pop();
      target.push(command);
      if (change.type === "object") state.selected = new Set(change.after ? [targetId(change.after)] : []);
      if (change.type === "batch") {
        state.selected = new Set(change.after.map(targetId));
      }
    });
  }
  function refreshButtons() {
    const editable = canEditModel(), comment = canComment();
    $("#undo").disabled = state.busy || !editable || !state.undo.length;
    $("#redo").disabled = state.busy || !editable || !state.redo.length;
    $("#import-skp-quick").disabled = state.busy || !editable;
    $("#import-skp").disabled = state.busy || !editable;
    $("#rename-project").disabled = state.busy || !editable || !state.canManageShare;
    $("#rename-project").title = state.canManageShare ? "Ganti nama proyek" : "Hanya pemilik yang dapat mengganti nama proyek";
    $('#sheet-form [name="title"]').disabled = !editable || !state.canManageShare;
    for (const id of ["copy-container", "explode-container", "remove-container", "duplicate", "delete"]) {
      $("#" + id).disabled = state.busy || !editable;
    }
    for (const button of document.querySelectorAll("#tool-buttons .icon-button")) {
      const tool = (
        /** @type {HTMLElement} */
        button.dataset.tool
      );
      button.disabled = !editable && !["select", "orbit", "pan", "measure"].includes(tool || "");
    }
    $("#comment-send").disabled = state.busy || !comment;
    $("#comment-text").disabled = !comment;
    $("#object-menu-comment").disabled = !comment;
    $("#section-add").disabled = state.busy || !editable;
  }
  function refresh(force = false) {
    const doc = state.doc;
    if (doc) {
      $("#project-title").textContent = doc.sheet.title;
      $("#sheet-code").textContent = doc.sheet.number;
      $("#revision").textContent = t("Revisi") + " " + doc.revision;
    }
    if (state.inside && !members(state.inside).length) state.inside = null;
    if (layoutRuntime.selectedGridId && typeof grids === "function" && !grids().some((grid) => grid.id === layoutRuntime.selectedGridId)) layoutRuntime.selectedGridId = null;
    const valid = new Set(objects().map(targetId));
    state.selected = new Set([...state.selected].filter((id) => valid.has(id)));
    refreshButtons();
    renderTree();
    const object = currentObject();
    const group = members(onlySelected());
    $("#container-panel").hidden = !group.length;
    $("#exit-container").hidden = !state.inside;
    if (group.length) {
      const header = group[0].container;
      $("#container-title").textContent = header.name;
      $("#container-kind").textContent = (header.definition ? "Component" : "Group") + " \xB7 " + group.length + " objek";
      icon($("#container-glyph"), header.definition ? "cube" : "group");
    }
    const form = $("#object-form");
    form.hidden = !object;
    $("#select-prompt").hidden = Boolean(object) || group.length > 0;
    $("#select-prompt").textContent = state.selected.size > 1 ? state.selected.size + " pilihan. Tekan G untuk Group atau Q untuk Component." : "Klik untuk memilih objek. Gunakan Shift + klik untuk menambah pilihan.";
    if (object) {
      $("#selection-title").textContent = object.name;
      const kind = object.shape === "line" ? "Garis" : object.plane_u ? "Bidang 3D" : object.wall_axis ? "Bidang vertikal" : object.height ? "Bentuk 3D" : "Bidang";
      $("#selection-kind").textContent = kind;
      $("#dimension-depth-label").textContent = object.plane_u ? "Ukuran V" : object.wall_axis ? "Tinggi bidang" : "Lebar";
      $("#dimension-height-label").textContent = object.plane_u || object.wall_axis ? "Tebal" : "Tinggi";
      icon($("#object-glyph"), object.shape === "line" ? "line" : object.height ? "cube" : object.shape);
      if (force || objectBaseline?.id !== object.id || form.dataset.dirty !== "yes") {
        Object.entries(object).forEach(([key, value]) => {
          const input = form.elements.namedItem(key);
          if (input) input.value = lengthFields.includes(key) ? displayLength(value) : value;
        });
        form.elements.height.readOnly = object.shape === "line";
        objectBaseline = object;
        form.dataset.dirty = "";
      }
      const editable2 = canEditModel();
      form.querySelectorAll("input,select,button").forEach(
        /** @param {HTMLInputElement|HTMLSelectElement|HTMLButtonElement} element */
        (element) => {
          element.disabled = !editable2;
        }
      );
    } else objectBaseline = null;
    renderMaterials();
    renderBucketPalette();
    const sheetForm = $("#sheet-form");
    if (doc && (force || sheetForm.dataset.dirty !== "yes")) {
      for (const key of ["room_title", "drawn_by", "checked_by", "issue_date"]) sheetForm.elements.namedItem(key).value = doc.sheet[key] || "";
      Object.entries(doc.sheet).forEach(([key, value]) => {
        const input = sheetForm.elements.namedItem(key);
        if (input) input.value = key === "cut_height" ? displayLength(value) : value;
      });
      sheetBaseline = doc.sheet;
      sheetForm.dataset.dirty = "";
    }
    const editable = canEditModel();
    sheetForm.querySelectorAll("input,select,textarea,button").forEach(
      /** @param {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|HTMLButtonElement} element */
      (element) => {
        element.disabled = !editable;
      }
    );
    sheetForm.elements.namedItem("title").disabled = !editable || !state.canManageShare;
    applyAccessUi();
    renderComments();
    renderSections();
    if (state.layout) drawSheet();
    else redraw();
  }
  function shareLinkRole() {
    const role = state.doc?.share?.role;
    return role === "comment" || role === "view" ? role : "edit";
  }
  function shareRole() {
    return state.shareRole || shareLinkRole();
  }
  function canEditModel() {
    return shareRole() === "edit";
  }
  function canComment() {
    return shareRole() !== "view";
  }
  function shareRoleLabel(role) {
    return role === "comment" ? "Dapat berkomentar" : role === "view" ? "Hanya melihat" : "Dapat mengedit";
  }
  function applyAccessUi() {
    const role = shareRole();
    const badge = $("#access-badge");
    badge.hidden = role === "edit";
    if (!badge.hidden) {
      badge.textContent = shareRoleLabel(role);
      badge.dataset.role = role;
    }
    if (!canEditModel() && !["select", "orbit", "pan", "measure"].includes(state.tool)) {
      state.drag = null;
      state.linePress = null;
      setTool("select");
      redraw();
    }
    if (!canComment() && !$("#comment-composer").hidden) closeCommentComposer();
    if ($("#share-dialog").open) renderShareDialog();
  }
  function renderShareDialog() {
    $("#display-name").value = state.name;
    $("#share-link").value = location.href;
    $("#share-role").value = shareLinkRole();
    $("#share-role").disabled = !state.canManageShare || state.busy;
    $("#share-role-hint").textContent = state.canManageShare ? "Pemilik proyek tetap dapat mengedit. Pilih akses untuk siapa pun yang membuka tautan." : "Hanya pemilik proyek yang dapat mengubah akses. Anda: " + shareRoleLabel(shareRole()) + ".";
    const people = $("#share-people");
    people.replaceChildren();
    const addPerson = (name, role, owner) => {
      const row = document.createElement("div");
      row.className = "share-person";
      const avatar = document.createElement("span");
      avatar.className = "comment-avatar";
      avatar.textContent = commentInitials(name);
      const info = document.createElement("div");
      info.className = "share-person-info";
      const label = document.createElement("strong");
      label.textContent = name;
      const kind = document.createElement("small");
      kind.textContent = owner ? "Akses penuh" : "Peserta aktif";
      info.append(label, kind);
      const badge = document.createElement("span");
      badge.className = "share-person-role";
      badge.textContent = owner ? "Pemilik" : shareRoleLabel(role);
      row.append(avatar, info, badge);
      people.append(row);
    };
    const ownName = window.qreaseeAuth?.displayName || (state.name === "Tamu" ? t("Tamu") : state.name);
    addPerson(ownName + " " + t("(Anda)"), shareRole(), state.canManageShare);
    for (const peer of state.peers) {
      addPerson(
        peer.name || "Tamu",
        state.canManageShare ? shareLinkRole() : shareRole(),
        false
      );
    }
  }
  async function changeShareRole(role) {
    if (!state.canManageShare) {
      renderShareDialog();
      return;
    }
    const before = state.doc?.share || { role: "edit" };
    if (before.role === role) return;
    const saved = await commit({ type: "share", before, after: { role } });
    if (saved) showStatus("Akses tautan: " + shareRoleLabel(role) + ".");
    else renderShareDialog();
  }
  function materialTargets() {
    const group = members(onlySelected());
    if (group.length) return group.filter((object2) => object2.shape !== "line");
    const object = currentObject();
    return object && object.shape !== "line" ? [object] : [];
  }
  function renderMaterials() {
    const panel2 = $("#material-panel");
    const targets = materialTargets();
    if (!targets.length) {
      panel2.hidden = true;
      return;
    }
    panel2.hidden = false;
    const materials = targets.map((object) => object.material || "");
    const current = materials.every((value) => value === materials[0]) ? materials[0] : "__mixed__";
    $("#material-current").textContent = current === "__mixed__" ? "Campuran" : current ? materialById.get(current)?.name || "Kustom" : "Tanpa material";
    const grid = $("#material-grid");
    grid.replaceChildren();
    const addOption = (id, name, color, pattern, image) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "material-option" + (id ? current === id ? " active" : "" : current === "" ? " active" : "") + (id ? "" : " none");
      option.disabled = !canEditModel();
      option.title = name;
      option.dataset.name = name;
      option.setAttribute("aria-label", name);
      const swatch = document.createElement("span");
      swatch.className = "material-swatch";
      if (color) swatch.style.setProperty("--swatch", color);
      if (pattern) swatch.dataset.pattern = pattern;
      if (image) {
        swatch.style.backgroundImage = 'url("' + image + '")';
        swatch.style.backgroundSize = "cover";
      }
      option.append(swatch);
      option.onclick = () => applyMaterial(id);
      grid.append(option);
    };
    addOption(null, "Tanpa material", null, "");
    for (const material of allMaterials())
      addOption(material.id, material.name, material.color, material.pattern, material.image);
    const upload = document.createElement("button");
    upload.type = "button";
    upload.className = "material-option upload";
    upload.textContent = "\uFF0B";
    upload.title = "Unggah material dari PC";
    upload.dataset.name = "Unggah material";
    upload.setAttribute("aria-label", "Unggah material dari PC");
    upload.disabled = !canEditModel();
    upload.onclick = () => openMaterialUpload("inspector");
    grid.append(upload);
    const scale = targets[0].material_scale || materialById.get(targets[0].material)?.tileCm || 30;
    const scaleInput = $("#material-scale");
    scaleInput.value = String(scale);
    scaleInput.disabled = !canEditModel();
  }
  function openMaterialUpload(source) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    const input = $("#material-upload");
    input.dataset.source = source;
    input.value = "";
    input.click();
  }
  async function importMaterialFile(file, source = "") {
    if (!file || !file.type.startsWith("image/")) {
      showStatus("Pilih berkas gambar untuk material.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showStatus("Ukuran gambar maksimal 8 MB.");
      return;
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = reject;
      element.src = dataUrl;
    });
    const max = 384;
    const ratio = Math.min(1, max / Math.max(image.width, image.height));
    const canvas2 = document.createElement("canvas");
    canvas2.width = Math.max(1, Math.round(image.width * ratio));
    canvas2.height = Math.max(1, Math.round(image.height * ratio));
    const surface = canvas2.getContext("2d", { willReadFrequently: true });
    surface.drawImage(image, 0, 0, canvas2.width, canvas2.height);
    const pixels = surface.getImageData(0, 0, canvas2.width, canvas2.height).data;
    let red = 0, green = 0, blue = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      red += pixels[i];
      green += pixels[i + 1];
      blue += pixels[i + 2];
    }
    const count = pixels.length / 4;
    const color = "#" + [red, green, blue].map((value) => Math.round(value / count).toString(16).padStart(2, "0")).join("");
    const name = file.name.replace(/\.[^.]+$/, "").slice(0, 32) || "Material kustom";
    if (customMaterials.length >= 12) {
      showStatus("Maksimal 12 material kustom.");
      return;
    }
    const material = {
      id: (
        /** @type {QreaseeMaterial} */
        "custom:" + identity()
      ),
      name,
      color,
      pattern: "image",
      tileCm: bucketScale,
      image: canvas2.toDataURL("image/jpeg", 0.82),
      custom: true
    };
    registerCustomMaterial(material, true);
    bucketMaterial = material.id;
    localStorage.setItem("qreasee-bucket-material", bucketMaterial);
    renderMaterials();
    renderBucketPalette();
    showStatus('Material "' + name + '" diunggah. Klik objek untuk menerapkannya.');
  }
  $("#material-upload").onchange = (event) => {
    const input = (
      /** @type {HTMLInputElement} */
      event.target
    );
    const file = input.files?.[0];
    const source = input.dataset.source || "";
    if (file) importMaterialFile(file, source).catch(() => showStatus("Gambar material gagal dibaca."));
  };
  $("#material-scale").onchange = async (event) => {
    if (!canEditModel()) return;
    const targets = materialTargets();
    if (!targets.length) return;
    const value = safeScale(
      /** @type {HTMLInputElement} */
      event.target.value
    );
    event.target.value = String(value);
    const after = targets.map((object) => ({ ...object, material_scale: value }));
    const saved = await batch(targets, after, [...state.selected]);
    if (saved) {
      bucketScale = value;
      localStorage.setItem("qreasee-bucket-scale", String(value));
      showStatus("Skala pola " + value + " cm.");
    }
  };
  $("#bucket-scale").onchange = (event) => {
    bucketScale = safeScale(
      /** @type {HTMLInputElement} */
      event.target.value
    );
    event.target.value = String(bucketScale);
    localStorage.setItem("qreasee-bucket-scale", String(bucketScale));
    showStatus("Skala kuas " + bucketScale + " cm.");
  };
  async function applyMaterial(id) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    const targets = materialTargets();
    if (!targets.length) return;
    const preset = id ? materialById.get(id) : null;
    if (id && !preset) return;
    const after = targets.map((object) => ({
      ...object,
      material: preset ? preset.id : null,
      material_scale: preset ? preset.tileCm : null,
      ...preset ? { color: preset.color } : {}
    }));
    const saved = await batch(targets, after, [...state.selected]);
    if (saved) {
      bucketMaterial = preset ? preset.id : null;
      if (preset) bucketScale = preset.tileCm;
      localStorage.setItem("qreasee-bucket-material", bucketMaterial || "");
      localStorage.setItem("qreasee-bucket-scale", String(bucketScale));
      renderBucketPalette();
      showStatus(preset ? "Material " + preset.name + " diterapkan." : "Material dihapus.");
    }
  }
  function renderBucketPalette() {
    const palette = $("#bucket-palette");
    const visible = state.tool === "bucket" && canEditModel() && !state.layout && Boolean(state.doc);
    palette.hidden = !visible;
    if (!visible) return;
    const current = materialById.get(bucketMaterial);
    $("#bucket-current").textContent = current?.name || "Tanpa material";
    const grid = $("#bucket-grid");
    grid.replaceChildren();
    const add = (id, name, color, pattern, image, tileCm) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "bucket-option" + ((id ? bucketMaterial === id : bucketMaterial === null) ? " active" : "") + (id ? "" : " none");
      option.title = name;
      option.dataset.name = name;
      option.setAttribute("aria-label", name);
      const swatch = document.createElement("span");
      swatch.className = "material-swatch";
      if (color) swatch.style.setProperty("--swatch", color);
      if (pattern) swatch.dataset.pattern = pattern;
      if (image) {
        swatch.style.backgroundImage = 'url("' + image + '")';
        swatch.style.backgroundSize = "cover";
      }
      option.append(swatch);
      option.onclick = () => {
        bucketMaterial = id;
        if (tileCm) bucketScale = tileCm;
        localStorage.setItem("qreasee-bucket-material", id || "");
        localStorage.setItem("qreasee-bucket-scale", String(bucketScale));
        renderBucketPalette();
        showStatus(name + " dipilih. Klik objek atau Group untuk menerapkannya.");
      };
      grid.append(option);
    };
    for (const material of allMaterials())
      add(material.id, material.name, material.color, material.pattern, material.image, material.tileCm);
    add(null, "Tanpa material", null, "");
    const upload = document.createElement("button");
    upload.type = "button";
    upload.className = "bucket-option upload";
    upload.textContent = "\uFF0B";
    upload.title = "Unggah material dari PC";
    upload.dataset.name = "Unggah material";
    upload.setAttribute("aria-label", "Unggah material dari PC");
    upload.onclick = () => openMaterialUpload("bucket");
    grid.append(upload);
    const scaleInput = $("#bucket-scale");
    scaleInput.value = String(bucketScale);
  }
  async function paintMaterial(target, id) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    const targets = commentTargetObjects(target).filter((object) => object.shape !== "line");
    if (!targets.length) {
      showStatus("Tidak ada permukaan untuk dicat.");
      return;
    }
    const preset = id ? materialById.get(id) : null;
    if (id && !preset) return;
    const after = targets.map((object) => ({
      ...object,
      material: preset ? preset.id : null,
      material_scale: preset ? bucketScale : null,
      ...preset ? { color: preset.color } : {}
    }));
    const saved = await batch(targets, after, [...state.selected]);
    if (saved) showStatus(preset ? "Material " + preset.name + " diterapkan ke " + commentTargetName(target) + "." : "Material dihapus dari " + commentTargetName(target) + ".");
  }
  var sectionPlanes = () => state.doc?.sections || [];
  var activeSections = () => {
    const sections = sectionPlanes().filter((section) => section.enabled !== false && !section.hidden);
    const preview = state.sectionPending;
    if (preview?.existing) {
      return sections.map((section) => section.id === preview.existing.id ? { ...section, origin: preview.origin } : section);
    }
    if (preview) {
      return [...sections, {
        id: "__preview__",
        name: "Pratinjau",
        symbol: "\xA7",
        origin: preview.origin,
        normal: preview.normal,
        enabled: true,
        hidden: false
      }];
    }
    if (sectionDragPreview) {
      return sections.map((section) => section.id === sectionDragPreview.section.id ? { ...section, origin: sectionDragPreview.origin } : section);
    }
    return sections;
  };
  function setHiddenMode(open) {
    state.showHidden = open;
    const button = $("#hidden-toggle");
    button.setAttribute("aria-pressed", String(open));
    button.classList.toggle("active", open);
    if (!open) {
      const visible = new Set(objects().filter((object) => !object.hidden).map(targetId));
      state.selected = new Set([...state.selected].filter((id) => visible.has(id)));
    }
    renderSections();
    showStatus(open ? "Mode geometri tersembunyi aktif. Objek tersembunyi disorot oranye." : "Mode geometri tersembunyi nonaktif.");
    redraw();
  }
  var activeSectionId = null;
  var sectionDragPreview = null;
  var sectionQuads = [];
  function normalizePoint(value) {
    const length = Math.hypot(value[0], value[1], value[2]);
    if (length < 1e-9) return [0, 0, 1];
    return [value[0] / length, value[1] / length, value[2] / length];
  }
  function faceNormal(world) {
    if (world.length < 3) return null;
    const origin = world[0];
    for (let i = 1; i < world.length - 1; i++) {
      const a = world[i].map((value, index) => value - origin[index]);
      const b = world[i + 1].map((value, index) => value - origin[index]);
      const normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      if (Math.hypot(...normal) > 1e-8) return normalizePoint(
        /** @type {QreaseePoint} */
        normal
      );
    }
    return null;
  }
  function sectionBasis(section) {
    const normal = normalizePoint(section.normal);
    const helper = Math.abs(normal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const u = normalizePoint(
      /** @type {QreaseePoint} */
      [
        normal[1] * helper[2] - normal[2] * helper[1],
        normal[2] * helper[0] - normal[0] * helper[2],
        normal[0] * helper[1] - normal[1] * helper[0]
      ]
    );
    const v = normalizePoint(
      /** @type {QreaseePoint} */
      [
        normal[1] * u[2] - normal[2] * u[1],
        normal[2] * u[0] - normal[0] * u[2],
        normal[0] * u[1] - normal[1] * u[0]
      ]
    );
    return { normal, u, v };
  }
  function sectionQuad(section) {
    const { normal, u, v } = sectionBasis(section);
    let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const mesh of state.meshes) for (const vertex of mesh.vertices) {
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], vertex[i]);
        max[i] = Math.max(max[i], vertex[i]);
      }
    }
    if (!Number.isFinite(min[0])) {
      min = [-3, -3, -3];
      max = [3, 3, 3];
    }
    const center = min.map((value, index) => (value + max[index]) / 2);
    const delta = center.map((value, index) => value - section.origin[index]);
    const along = delta[0] * normal[0] + delta[1] * normal[1] + delta[2] * normal[2];
    const planeCenter = center.map((value, index) => value - normal[index] * along);
    let halfU = 1, halfV = 1;
    for (const mesh of state.meshes) for (const vertex of mesh.vertices) {
      const dx = vertex[0] - planeCenter[0], dy = vertex[1] - planeCenter[1], dz = vertex[2] - planeCenter[2];
      halfU = Math.max(halfU, Math.abs(dx * u[0] + dy * u[1] + dz * u[2]));
      halfV = Math.max(halfV, Math.abs(dx * v[0] + dy * v[1] + dz * v[2]));
    }
    halfU = clamp(halfU + 1, 2, 80);
    halfV = clamp(halfV + 1, 2, 80);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => (
      /** @type {QreaseePoint} */
      [
        planeCenter[0] + u[0] * a * halfU + v[0] * b * halfV,
        planeCenter[1] + u[1] * a * halfU + v[1] * b * halfV,
        planeCenter[2] + u[2] * a * halfU + v[2] * b * halfV
      ]
    ));
  }
  function clipSectionPolygon(world, section) {
    const { normal } = sectionBasis(section);
    const origin = section.origin;
    const values = world.map((point) => normal[0] * (point[0] - origin[0]) + normal[1] * (point[1] - origin[1]) + normal[2] * (point[2] - origin[2]));
    const epsilon = 1e-6;
    if (values.every((value) => value <= epsilon)) return world;
    const output = [];
    const crossing = (a, b, da, db) => a.map((value, index) => value + (b[index] - value) * (0 - da) / (db - da));
    for (let i = 0; i < world.length; i++) {
      const previous = (i + world.length - 1) % world.length;
      const inside = values[i] <= epsilon, wasInside = values[previous] <= epsilon;
      if (inside !== wasInside) output.push(crossing(world[previous], world[i], values[previous], values[i]));
      if (inside) output.push(world[i]);
    }
    return output;
  }
  function sectionAxisDistance(point, origin, axis) {
    const base = stagePoint(origin);
    const tip = stagePoint([origin[0] + axis[0], origin[1] + axis[1], origin[2] + axis[2]]);
    const dx = tip[0] - base[0], dy = tip[1] - base[1], length2 = dx * dx + dy * dy;
    if (!Number.isFinite(base[0]) || length2 < 16) return null;
    const target = ((point[0] - base[0]) * dx + (point[1] - base[1]) * dy) / length2;
    const measure = (value) => {
      const projected = stagePoint([
        origin[0] + axis[0] * value,
        origin[1] + axis[1] * value,
        origin[2] + axis[2] * value
      ]);
      if (!Number.isFinite(projected[0])) return NaN;
      return ((projected[0] - base[0]) * dx + (projected[1] - base[1]) * dy) / length2;
    };
    let distance = target;
    for (let i = 0; i < 6; i++) {
      const current = measure(distance);
      const slope = (measure(distance + 0.01) - current) / 0.01;
      if (!Number.isFinite(current) || !Number.isFinite(slope) || Math.abs(slope) < 1e-6) break;
      const next = distance + (target - current) / slope;
      if (!Number.isFinite(next)) break;
      if (Math.abs(next - distance) < 1e-4) {
        distance = next;
        break;
      }
      distance = next;
    }
    return clamp(distance, -2e4, 2e4);
  }
  function renderSections() {
    const list = $("#section-list");
    if (!list) return;
    list.replaceChildren();
    const sections = sectionPlanes();
    $("#sections-toggle").title = sections.length ? "Bidang potong (" + sections.length + ")" : "Bidang potong";
    if (!sections.length) {
      const empty = document.createElement("div");
      empty.className = "section-empty";
      empty.textContent = "Belum ada bidang potong. Klik Bidang baru lalu klik sebuah bidang pada model.";
      list.append(empty);
      return;
    }
    const editable = canEditModel();
    for (const section of sections) {
      const enabled = section.enabled !== false;
      const hidden = Boolean(section.hidden);
      const row = document.createElement("div");
      row.className = "section-row" + (enabled ? " enabled" : "") + (hidden ? " hidden" : "") + (activeSectionId === section.id ? " active" : "");
      row.onclick = () => {
        activeSectionId = section.id;
        renderSections();
        redraw();
      };
      const head = document.createElement("div");
      head.className = "section-row-head";
      const symbol = document.createElement("span");
      symbol.className = "section-symbol";
      symbol.textContent = section.symbol || "\xA7";
      const name = document.createElement("div");
      name.className = "section-name";
      const title = document.createElement("strong");
      title.textContent = section.name;
      const detail = document.createElement("small");
      detail.textContent = "Normal " + section.normal.map((value) => round(value)).join(", ");
      name.append(title, detail);
      const state2 = document.createElement("span");
      state2.className = "section-state";
      state2.textContent = hidden ? "Tersembunyi" : enabled ? "Aktif" : "Nonaktif";
      head.append(symbol, name, state2);
      const actions = document.createElement("div");
      actions.className = "section-row-actions";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "section-icon-action" + (enabled ? " active" : "");
      toggle.title = enabled ? "Nonaktifkan bidang" : "Aktifkan bidang";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.disabled = !editable;
      icon(toggle, "bulb");
      toggle.onclick = (event) => {
        event.stopPropagation();
        updateSection(section, { enabled: !enabled });
      };
      const hide = document.createElement("button");
      hide.type = "button";
      hide.className = "section-icon-action" + (hidden ? " active" : "");
      hide.title = hidden ? "Tampilkan bidang" : "Sembunyikan bidang";
      hide.setAttribute("aria-label", hide.title);
      hide.disabled = !editable;
      icon(hide, "hidden");
      hide.onclick = (event) => {
        event.stopPropagation();
        updateSection(section, { hidden: !hidden });
      };
      const flip = document.createElement("button");
      flip.type = "button";
      flip.className = "section-icon-action";
      flip.title = "Balik arah potong";
      flip.setAttribute("aria-label", "Balik arah potong");
      flip.disabled = !editable;
      icon(flip, "reverse");
      flip.onclick = (event) => {
        event.stopPropagation();
        updateSection(
          section,
          { normal: [-section.normal[0], -section.normal[1], -section.normal[2]] }
        );
      };
      actions.append(toggle, hide, flip);
      row.append(head, actions);
      list.append(row);
    }
  }
  function toggleSections(force) {
    const panel2 = $("#sections-panel");
    const open = force === void 0 ? panel2.hidden : force;
    panel2.hidden = !open;
    $("#sections-toggle").setAttribute("aria-expanded", String(open));
    if (open) {
      $("#comments-panel").hidden = true;
      $("#comments-toggle").setAttribute("aria-expanded", "false");
      renderSections();
    }
    updateRightDock();
  }
  async function updateSection(section, changes) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return false;
    }
    const after = { ...section, ...changes };
    const saved = await commit({ type: "section", before: section, after });
    if (saved) {
      activeSectionId = after.id;
      showStatus("Bidang potong diperbarui.");
    }
    return saved;
  }
  async function removeSection(section) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    const saved = await commit({ type: "section", before: section, after: null });
    if (saved) {
      if (activeSectionId === section.id) activeSectionId = null;
      showStatus("Bidang potong dihapus.");
    }
  }
  function beginSectionMove(section) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    setTool("section");
    activeSectionId = section.id;
    const normal = normalizePoint(section.normal);
    state.sectionPending = { base: section.origin, origin: section.origin, normal, offset: 0, existing: section };
    state.inference = null;
    renderSections();
    showStatus("Geser sepanjang normal bidang, lalu klik kedua untuk menetapkan.");
    redraw();
  }
  function placeSectionAt(start) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    if (state.sectionPending) {
      const pending = state.sectionPending;
      const existing = pending.existing;
      const index = sectionPlanes().length + 1;
      const after = existing ? { ...existing, origin: roundPoint(pending.origin) } : {
        id: identity(),
        name: "Bidang potong " + index,
        symbol: String(index),
        origin: roundPoint(pending.origin),
        normal: roundPoint(pending.normal),
        enabled: true
      };
      const before = existing || null;
      state.sectionPending = null;
      state.inference = null;
      commit({ type: "section", before, after }).then((saved) => {
        if (!saved) return;
        activeSectionId = after.id;
        showStatus("Bidang potong " + after.symbol + " dibuat.");
        toggleSections(true);
        renderSections();
      });
      redraw();
      return;
    }
    const face = pickFace(start, false);
    const normal = face ? faceNormal(face.world) : null;
    if (!face || !normal || face.world.length < 3) {
      showStatus("Klik permukaan bidang untuk menempatkan bidang potong.");
      return;
    }
    const origin = face.world.reduce(
      (sum, point) => sum.map((value, i) => value + point[i] / face.world.length),
      [0, 0, 0]
    );
    state.sectionPending = { base: origin, origin, normal, offset: 0, existing: null };
    state.inference = null;
    activeSectionId = null;
    showStatus("Bidang potong siap. Geser sepanjang normal, lalu klik kedua.");
    renderSections();
    redraw();
  }
  function drawSectionNormalArrow(worldOrigin, normal, color, alpha, shaft = 30, offset = 6) {
    const unit = normalizePoint(normal);
    const base = stagePoint(worldOrigin);
    const tip = stagePoint([
      worldOrigin[0] - unit[0] * 0.8,
      worldOrigin[1] - unit[1] * 0.8,
      worldOrigin[2] - unit[2] * 0.8
    ]);
    if (!Number.isFinite(base[0]) || !Number.isFinite(tip[0])) return;
    const direction = [tip[0] - base[0], tip[1] - base[1]];
    const length = Math.hypot(...direction);
    if (length < 2.5) return;
    const dx = direction[0] / length, dy = direction[1] / length;
    const start = [base[0] + dx * offset, base[1] + dy * offset];
    const end = [start[0] + dx * shaft, start[1] + dy * shaft];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(start[0], start[1]);
    ctx.lineTo(end[0], end[1]);
    ctx.stroke();
    const side = [-dy, dx];
    ctx.beginPath();
    ctx.moveTo(end[0] + dx * 7, end[1] + dy * 7);
    ctx.lineTo(end[0] + side[0] * 4.5, end[1] + side[1] * 4.5);
    ctx.lineTo(end[0] - side[0] * 4.5, end[1] - side[1] * 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function drawSectionPlanes() {
    const hover = state.sectionHover && !state.sectionPending ? {
      id: "__hover__",
      name: "Pratinjau",
      symbol: "\xA7",
      origin: state.sectionHover.origin,
      normal: state.sectionHover.normal,
      enabled: true,
      hidden: false
    } : null;
    const list = [
      ...activeSections(),
      ...state.showHidden ? sectionPlanes().filter((section) => section.hidden) : [],
      ...hover ? [hover] : []
    ];
    sectionQuads = [];
    if (!list.length) return;
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 1.5;
    for (const section of list) {
      const ghost = section.id === "__hover__";
      if (ghost) {
        ctx.save();
        ctx.globalAlpha = 0.72;
      }
      const worldQuad = sectionQuad(section);
      const quad = worldQuad.map(stagePoint);
      if (quad.some((point) => !Number.isFinite(point[0]))) {
        if (ghost) ctx.restore();
        continue;
      }
      ctx.strokeStyle = section.id === "__preview__" || ghost ? "#e8a24d" : section.hidden ? "#e8932a" : activeSectionId === section.id ? "#e27f22" : "#c98a42";
      polygon(quad);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const point of quad) {
        ctx.beginPath();
        ctx.arc(point[0], point[1], ghost ? 4 : 5, 0, Math.PI * 2);
        ctx.fillStyle = "#fffaf2";
        ctx.fill();
        ctx.strokeStyle = "#d6842a";
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
      const centerWorld = (
        /** @type {QreaseePoint} */
        worldQuad.reduce((sum, corner) => sum.map((value, index) => value + corner[index] / worldQuad.length), [0, 0, 0])
      );
      const centerPoint = stagePoint(centerWorld);
      if (Number.isFinite(centerPoint[0])) {
        ctx.beginPath();
        ctx.arc(centerPoint[0], centerPoint[1], ghost ? 5 : 7, 0, Math.PI * 2);
        ctx.fillStyle = "#fffaf2";
        ctx.fill();
        ctx.strokeStyle = "#d6842a";
        ctx.lineWidth = 1.7;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(centerPoint[0], centerPoint[1], 2, 0, Math.PI * 2);
        ctx.fillStyle = "#d6842a";
        ctx.fill();
      }
      const alpha = ghost ? 0.95 : section.id === "__preview__" ? 0.9 : activeSectionId === section.id ? 1 : 0.62;
      for (const corner of worldQuad)
        drawSectionNormalArrow(corner, section.normal, "#e8932a", alpha, ghost ? 32 : 28, 6);
      if (section.id !== "__preview__" && !ghost)
        sectionQuads.push({ id: section.id, quad: quad.map((point) => [point[0], point[1]]), section });
      if (ghost) ctx.restore();
      ctx.setLineDash([7, 5]);
    }
    ctx.restore();
  }
  function sectionPlaneAt(point, interiorId = null) {
    for (const entry of sectionQuads) {
      const { quad } = entry;
      for (const corner of quad) {
        if (Math.hypot(point[0] - corner[0], point[1] - corner[1]) <= 38) return entry.section;
      }
      const center = quad.reduce((sum, corner) => [
        sum[0] + corner[0] / quad.length,
        sum[1] + corner[1] / quad.length
      ], [0, 0]);
      if (Math.hypot(point[0] - center[0], point[1] - center[1]) <= 18) return entry.section;
      if (pointToPolygonEdge(point, quad) <= 15) return entry.section;
      if (interiorId === entry.id && contains(point, quad)) return entry.section;
    }
    return null;
  }
  function chainSectionSegments(segments) {
    const key = (point) => point.map((value) => Math.round(value * 1e4)).join(",");
    const map = /* @__PURE__ */ new Map();
    segments.forEach((segment, index) => {
      for (const point of segment) {
        const id = key(point);
        if (!map.has(id)) map.set(id, []);
        map.get(id).push(index);
      }
    });
    const used = /* @__PURE__ */ new Set();
    const loops = [];
    for (let index = 0; index < segments.length; index++) {
      if (used.has(index)) continue;
      const start = segments[index][0];
      const loop = [start];
      used.add(index);
      let current = segments[index][1];
      for (let guard = 0; guard < segments.length + 2; guard++) {
        loop.push(current);
        if (key(current) === key(start)) break;
        const next = (map.get(key(current)) || []).find((candidate) => !used.has(candidate));
        if (next === void 0) break;
        used.add(next);
        const segment = segments[next];
        current = key(segment[0]) === key(current) ? segment[1] : segment[0];
      }
      if (loop.length > 3 && key(loop[0]) === key(loop[loop.length - 1])) {
        loop.pop();
        loops.push(loop);
      }
    }
    return loops;
  }
  function sectionCaps(meshes, objects2, projection, sections) {
    if (!sections.length) return [];
    const groups = /* @__PURE__ */ new Map();
    objects2.forEach((object, index) => {
      if (object.shape === "line" || object.hidden && !state.showHidden) return;
      const mesh = meshes[index];
      if (!mesh?.faces?.length) return;
      const id = object.solid_id || object.id;
      if (!groups.has(id)) groups.set(id, { object, meshes: [] });
      groups.get(id).meshes.push(mesh);
    });
    const faces = [];
    for (const [groupId, group] of groups) {
      for (const section of sections) {
        const segments = [];
        for (const mesh of group.meshes) {
          for (const face of mesh.faces) {
            const world = face.map((index) => mesh.vertices[index]);
            if (world.length < 3) continue;
            const normal = normalizePoint(section.normal);
            const values = world.map((point) => normal[0] * (point[0] - section.origin[0]) + normal[1] * (point[1] - section.origin[1]) + normal[2] * (point[2] - section.origin[2]));
            if (values.every((value) => Math.abs(value) < 1e-6)) continue;
            const points = [];
            for (let i = 0; i < world.length; i++) {
              const next = (i + 1) % world.length;
              const a = world[i], b = world[next], da = values[i], db = values[next];
              if (da > 1e-6 && db < -1e-6 || da < -1e-6 && db > 1e-6) {
                points.push(a.map((value, axis) => value + (b[axis] - value) * -da / (db - da)));
              } else {
                if (Math.abs(da) <= 1e-6) points.push(a);
                if (Math.abs(db) <= 1e-6) points.push(b);
              }
            }
            const unique = [];
            for (const point of points) {
              if (!unique.some((item) => Math.hypot(
                item[0] - point[0],
                item[1] - point[1],
                item[2] - point[2]
              ) < 1e-5)) unique.push(point);
            }
            if (unique.length >= 2) {
              segments.push([unique[0], unique[1]]);
            }
          }
        }
        for (const loop of chainSectionSegments(segments)) {
          let polygonWorld = loop;
          for (const other of sections) {
            if (other.id === section.id) continue;
            polygonWorld = clipSectionPolygon(polygonWorld, other);
            if (polygonWorld.length < 3) break;
          }
          if (polygonWorld.length < 3) continue;
          const points = polygonWorld.map(projection);
          if (points.some((point) => !Number.isFinite(point[0]))) continue;
          const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length + 0.05;
          faces.push({
            object: group.object,
            points,
            world: polygonWorld,
            top: false,
            tone: 0.9,
            cut: true,
            section: true,
            smooth: false,
            quiet: false,
            depth,
            key: "section:" + section.id + ":" + groupId
          });
        }
      }
    }
    return faces;
  }
  var comments = () => state.doc?.comments || [];
  var commentPins = [];
  var activeCommentTarget = null;
  var commentComposerTarget = null;
  var commentComposerPoint = null;
  var commentComposerReplyTo = null;
  var commentDraftMentions = /* @__PURE__ */ new Set();
  var objectMenuTarget = null;
  var objectMenuPoint = null;
  var objectMenuSection = null;
  var SECTION_MENU_IDS = [
    "object-menu-section-move",
    "object-menu-section-flip",
    "object-menu-section-hide",
    "object-menu-section-delete"
  ];
  var commentInitials = (name) => (name || "Tamu").split(/\s+/).slice(0, 2).map((word) => [...word][0] || "").join("").toUpperCase();
  var commentTime = (value) => new Date(value).toLocaleString(
    uiLocale(),
    { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
  );
  var qreaseeBindings = {
    $: { get: () => $ },
    icon: { get: () => icon },
    tools: { get: () => tools },
    canvas: { get: () => canvas },
    ctx: { get: () => ctx },
    selectionPattern: { get: () => selectionPattern },
    hoverPattern: { get: () => hoverPattern },
    perspectiveFov: { get: () => perspectiveFov },
    nearPlane: { get: () => nearPlane },
    materialById: { get: () => materialById },
    materialImages: { get: () => materialImages },
    safeScale: { get: () => safeScale },
    bucketMaterial: { get: () => bucketMaterial, set: (value) => {
      bucketMaterial = value;
    } },
    views: { get: () => views },
    clamp: { get: () => clamp },
    round: { get: () => round },
    roundPoint: { get: () => roundPoint },
    snap: { get: () => snap },
    snapRadius: { get: () => snapRadius },
    svgNS: { get: () => svgNS },
    showStatus: { get: () => showStatus },
    objects: { get: () => objects },
    members: { get: () => members },
    onlySelected: { get: () => onlySelected },
    currentObject: { get: () => currentObject },
    targetId: { get: () => targetId },
    objectBaseline: { get: () => objectBaseline, set: (value) => {
      objectBaseline = value;
    } },
    sheetBaseline: { get: () => sheetBaseline, set: (value) => {
      sheetBaseline = value;
    } },
    frame: { get: () => frame, set: (value) => {
      frame = value;
    } },
    sceneCache: { get: () => sceneCache, set: (value) => {
      sceneCache = value;
    } },
    treeCache: { get: () => treeCache },
    setTool: { get: () => setTool },
    updateRightDock: { get: () => updateRightDock },
    panel: { get: () => panel },
    accountMenu: { get: () => accountMenu },
    theme: { get: () => theme },
    lengthFields: { get: () => lengthFields },
    updateCoordinates: { get: () => updateCoordinates },
    beginLine: { get: () => beginLine },
    finishLine: { get: () => finishLine },
    completeLinePoint: { get: () => completeLinePoint },
    mode: { get: () => mode },
    connection: { get: () => connection },
    roomFromHash: { get: () => roomFromHash },
    scheduleThumbnailCapture: { get: () => scheduleThumbnailCapture },
    renderHomeAccount: { get: () => renderHomeAccount },
    renderProjectHome: { get: () => renderProjectHome },
    showProjectHome: { get: () => showProjectHome },
    openRoom: { get: () => openRoom },
    accept: { get: () => accept },
    sync: { get: () => sync },
    commit: { get: () => commit },
    edit: { get: () => edit },
    batch: { get: () => batch },
    linkedMembers: { get: () => linkedMembers },
    reverse: { get: () => reverse },
    refresh: { get: () => refresh },
    shareRole: { get: () => shareRole },
    canEditModel: { get: () => canEditModel },
    canComment: { get: () => canComment },
    shareRoleLabel: { get: () => shareRoleLabel },
    renderShareDialog: { get: () => renderShareDialog },
    changeShareRole: { get: () => changeShareRole },
    renderMaterials: { get: () => renderMaterials },
    paintMaterial: { get: () => paintMaterial },
    sectionPlanes: { get: () => sectionPlanes },
    activeSections: { get: () => activeSections },
    setHiddenMode: { get: () => setHiddenMode },
    activeSectionId: { get: () => activeSectionId, set: (value) => {
      activeSectionId = value;
    } },
    sectionDragPreview: { get: () => sectionDragPreview, set: (value) => {
      sectionDragPreview = value;
    } },
    normalizePoint: { get: () => normalizePoint },
    faceNormal: { get: () => faceNormal },
    clipSectionPolygon: { get: () => clipSectionPolygon },
    sectionAxisDistance: { get: () => sectionAxisDistance },
    renderSections: { get: () => renderSections },
    toggleSections: { get: () => toggleSections },
    updateSection: { get: () => updateSection },
    removeSection: { get: () => removeSection },
    beginSectionMove: { get: () => beginSectionMove },
    placeSectionAt: { get: () => placeSectionAt },
    drawSectionPlanes: { get: () => drawSectionPlanes },
    sectionPlaneAt: { get: () => sectionPlaneAt },
    sectionCaps: { get: () => sectionCaps },
    comments: { get: () => comments },
    commentPins: { get: () => commentPins, set: (value) => {
      commentPins = value;
    } },
    activeCommentTarget: { get: () => activeCommentTarget, set: (value) => {
      activeCommentTarget = value;
    } },
    commentComposerTarget: { get: () => commentComposerTarget, set: (value) => {
      commentComposerTarget = value;
    } },
    commentComposerPoint: { get: () => commentComposerPoint, set: (value) => {
      commentComposerPoint = value;
    } },
    commentComposerReplyTo: { get: () => commentComposerReplyTo, set: (value) => {
      commentComposerReplyTo = value;
    } },
    commentDraftMentions: { get: () => commentDraftMentions },
    objectMenuTarget: { get: () => objectMenuTarget, set: (value) => {
      objectMenuTarget = value;
    } },
    objectMenuPoint: { get: () => objectMenuPoint, set: (value) => {
      objectMenuPoint = value;
    } },
    objectMenuSection: { get: () => objectMenuSection, set: (value) => {
      objectMenuSection = value;
    } },
    SECTION_MENU_IDS: { get: () => SECTION_MENU_IDS },
    commentInitials: { get: () => commentInitials },
    commentTime: { get: () => commentTime }
  };

  // web/studio/bootstrap-entry.js
  for (const [name, binding] of Object.entries(qreaseeBindings)) {
    Object.defineProperty(window, name, {
      configurable: true,
      enumerable: true,
      get: binding.get,
      set: binding.set
    });
  }
  var errors = [];
  window.qreaseeErrors = errors;
  window.addEventListener("error", (event) => {
    errors.push(String(event.message || "unknown error"));
    if (errors.length > 20) errors.shift();
    console.error("[qreasee]", event.error || event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason?.message || event.reason || "unhandled rejection";
    errors.push("promise: " + String(reason));
    if (errors.length > 20) errors.shift();
    console.error("[qreasee]", event.reason);
  });
})();
(() => {
  // web/studio/comments.js
  function commentTargetObjects(id) {
    const group = members(id);
    return group.length ? group : objects().filter((object) => object.id === id);
  }
  function commentTargetName(id) {
    const group = members(id);
    if (group.length) return group[0].container?.name || "Grup";
    return objects().find((object) => object.id === id)?.name || "Objek";
  }
  function commentTargetExists(id) {
    return commentTargetObjects(id).length > 0;
  }
  function updateCommentBadge() {
    const button = $("#comments-toggle");
    const all = comments();
    const count = all.filter((comment) => !comment.parent && !comment.resolved).length;
    button.dataset.count = count ? String(count) : "";
    button.title = count ? "Komentar (" + count + " belum selesai)" : "Komentar";
  }
  function renderCommentText(element, comment) {
    element.replaceChildren();
    const text = comment.text || "";
    const names = (comment.mentions || []).filter(Boolean).sort((a, b) => b.length - a.length);
    let index = 0;
    while (index < text.length) {
      const at = text.indexOf("@", index);
      if (at < 0) {
        element.append(document.createTextNode(text.slice(index)));
        break;
      }
      if (at > index) element.append(document.createTextNode(text.slice(index, at)));
      let name = names.find((candidate) => text.startsWith(candidate, at + 1));
      if (!name) {
        const token = /^@([^\s@]{1,32})/.exec(text.slice(at));
        if (!token) {
          element.append(document.createTextNode("@"));
          index = at + 1;
          continue;
        }
        name = token[1];
      }
      const mention = document.createElement("span");
      mention.className = "comment-mention";
      mention.textContent = "@" + name;
      element.append(mention);
      index = at + 1 + name.length;
    }
    if (!text) element.textContent = "";
  }
  function scrollToCommentTarget(target) {
    const cards = (
      /** @type {HTMLElement[]} */
      [...document.querySelectorAll("#comment-list .comment-card")]
    );
    const card = cards.find((item) => item.dataset.target === target);
    card?.scrollIntoView({ block: "nearest" });
  }
  function renderComments() {
    updateCommentBadge();
    const list = $("#comment-list");
    if (!list) return;
    list.replaceChildren();
    const all = comments();
    const items = all.filter((comment) => !comment.parent || !all.some((item) => item.id === comment.parent)).sort((a, b) => Number(Boolean(a.resolved)) - Number(Boolean(b.resolved)) || b.created_at - a.created_at);
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "comment-empty";
      empty.textContent = "Belum ada komentar. Klik kanan objek, Group, atau Component lalu pilih Komentar.";
      list.append(empty);
      return;
    }
    const buildCard = (comment, parent) => {
      const card = document.createElement("article");
      card.className = "comment-card" + (parent ? " comment-reply" : "") + (comment.resolved ? " resolved" : "") + (!parent && activeCommentTarget === comment.target ? " active" : "");
      card.dataset.target = comment.target;
      const head = document.createElement("div");
      head.className = "comment-card-head";
      const avatar = document.createElement("span");
      avatar.className = "comment-avatar";
      avatar.textContent = commentInitials(comment.author);
      const meta = document.createElement("div");
      meta.className = "comment-meta";
      const author = document.createElement("strong");
      author.textContent = comment.author;
      const time = document.createElement("small");
      time.textContent = commentTime(comment.created_at);
      meta.append(author, time);
      head.append(avatar, meta);
      if (parent) {
        const tag = document.createElement("span");
        tag.className = "comment-reply-tag";
        tag.textContent = "Balasan";
        head.append(tag);
      } else {
        const target = document.createElement("button");
        target.type = "button";
        target.className = "comment-target";
        target.textContent = commentTargetName(comment.target);
        target.title = "Pilih " + commentTargetName(comment.target);
        target.onclick = (event) => {
          event.stopPropagation();
          focusCommentTarget(comment.target);
        };
        head.append(target);
      }
      const text = document.createElement("div");
      text.className = "comment-text";
      renderCommentText(text, comment);
      card.append(head, text);
      if (comment.resolved) {
        const done = document.createElement("span");
        done.className = "comment-resolved-tag";
        done.textContent = "Selesai";
        card.append(done);
      }
      const foot = document.createElement("div");
      foot.className = "comment-card-foot";
      if (!parent) {
        const reply = document.createElement("button");
        reply.type = "button";
        reply.className = "comment-action";
        reply.textContent = "Balas";
        reply.disabled = !canComment();
        reply.onclick = (event) => {
          event.stopPropagation();
          openCommentComposer(comment.target, event.clientX, event.clientY, comment);
        };
        const resolve = document.createElement("button");
        resolve.type = "button";
        resolve.className = "comment-action";
        resolve.textContent = comment.resolved ? "Buka lagi" : "Selesaikan";
        resolve.disabled = !canComment();
        resolve.onclick = (event) => {
          event.stopPropagation();
          toggleCommentResolved(comment);
        };
        foot.append(reply, resolve);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "comment-delete";
      remove.textContent = "Hapus";
      remove.disabled = !canComment();
      remove.onclick = (event) => {
        event.stopPropagation();
        deleteComment(comment);
      };
      foot.append(remove);
      card.append(foot);
      card.onclick = () => focusCommentTarget(comment.target);
      return card;
    };
    for (const comment of items) {
      const card = buildCard(comment, false);
      const replies = all.filter((item) => item.parent === comment.id).sort((a, b) => a.created_at - b.created_at);
      if (replies.length) {
        const thread = document.createElement("div");
        thread.className = "comment-replies";
        for (const reply of replies) thread.append(buildCard(reply, true));
        card.append(thread);
      }
      list.append(card);
    }
    if (activeCommentTarget) scrollToCommentTarget(activeCommentTarget);
  }
  function focusCommentTarget(target) {
    if (!commentTargetExists(target)) return;
    activeCommentTarget = target;
    renderComments();
    select(target);
    toggleComments(true);
    scrollToCommentTarget(target);
  }
  function toggleComments(force) {
    const panel = $("#comments-panel");
    const open = force === void 0 ? panel.hidden : force;
    panel.hidden = !open;
    $("#comments-toggle").setAttribute("aria-expanded", String(open));
    if (open) {
      $("#sections-panel").hidden = true;
      $("#sections-toggle").setAttribute("aria-expanded", "false");
      renderComments();
    }
    updateRightDock();
  }
  function positionCommentComposer(clientX, clientY) {
    const stage = $("#model-stage");
    const composer = $("#comment-composer");
    const stageBox = stage.getBoundingClientRect();
    const box = composer.getBoundingClientRect();
    let left = clientX - stageBox.left - box.width - 18;
    if (left < 12 || left + box.width > stageBox.width - 12)
      left = clientX - stageBox.left + 18;
    left = clamp(left, 8, Math.max(8, stageBox.width - box.width - 8));
    const top = clamp(clientY - stageBox.top - 18, 58, Math.max(58, stageBox.height - box.height - 12));
    composer.style.left = left + "px";
    composer.style.top = top + "px";
  }
  function openCommentComposer(target, clientX, clientY, replyTo) {
    if (!canComment()) {
      showStatus("Akses ini hanya dapat melihat proyek.");
      return;
    }
    if (!commentTargetExists(target)) {
      showStatus("Objek target sudah tidak ada.");
      return;
    }
    commentComposerTarget = target;
    commentComposerReplyTo = replyTo || null;
    commentComposerPoint = {
      x: clientX ?? canvas.getBoundingClientRect().left + 80,
      y: clientY ?? canvas.getBoundingClientRect().top + 120
    };
    activeCommentTarget = target;
    commentDraftMentions.clear();
    $("#comment-text").value = "";
    $("#comment-compose-status").textContent = "";
    $("#comment-composer-title").textContent = commentComposerReplyTo ? "Balas komentar" : "Tambah komentar";
    $("#comment-target-name").textContent = commentComposerReplyTo ? "Untuk " + commentTargetName(target) + " \xB7 balasan untuk " + commentComposerReplyTo.author : commentTargetName(target);
    $("#comment-mentions").hidden = true;
    $("#comment-mentions").replaceChildren();
    const composer = $("#comment-composer");
    composer.hidden = false;
    positionCommentComposer(commentComposerPoint.x, commentComposerPoint.y);
    select(target);
    toggleComments(true);
    renderComments();
    $("#comment-text").focus({ preventScroll: true });
  }
  function closeCommentComposer() {
    $("#comment-composer").hidden = true;
    $("#comment-mentions").hidden = true;
    $("#comment-text").value = "";
    $("#comment-compose-status").textContent = "";
    commentComposerTarget = null;
    commentComposerReplyTo = null;
    commentDraftMentions.clear();
  }
  function commentMentionMatch() {
    const input = $("#comment-text");
    const caret = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, caret);
    const match = /(?:^|\s)@([^\s@]*)$/.exec(before);
    if (!match) return null;
    return { start: caret - match[1].length - 1, query: match[1] };
  }
  function commentMentionPeople() {
    const names = [...state.peers.map((peer) => peer.name), ...comments().map((comment) => comment.author), state.name];
    return [...new Set(names.filter((name) => name && name !== state.name))].slice(0, 12);
  }
  function renderCommentMentions() {
    const box = $("#comment-mentions");
    const match = commentMentionMatch();
    if (!match) {
      box.hidden = true;
      box.replaceChildren();
      if (commentComposerPoint) positionCommentComposer(commentComposerPoint.x, commentComposerPoint.y);
      return;
    }
    const query = match.query.toLowerCase();
    const people = commentMentionPeople().filter((name) => name.toLowerCase().includes(query));
    if (!people.length) {
      box.hidden = true;
      box.replaceChildren();
      if (commentComposerPoint) positionCommentComposer(commentComposerPoint.x, commentComposerPoint.y);
      return;
    }
    box.replaceChildren();
    box.hidden = false;
    for (const name of people) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "comment-mention-option";
      const avatar = document.createElement("span");
      avatar.className = "comment-avatar";
      avatar.textContent = commentInitials(name);
      const label = document.createElement("span");
      label.textContent = name;
      option.append(avatar, label);
      option.onmousedown = (event) => event.preventDefault();
      option.onclick = () => insertCommentMention(name);
      box.append(option);
    }
    if (commentComposerPoint) positionCommentComposer(commentComposerPoint.x, commentComposerPoint.y);
  }
  function insertCommentMention(name) {
    const input = $("#comment-text");
    const caret = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, caret);
    const at = before.lastIndexOf("@");
    if (at < 0) return;
    const after = input.value.slice(caret);
    input.value = before.slice(0, at) + "@" + name + " " + after;
    const position = at + name.length + 2;
    input.setSelectionRange(position, position);
    commentDraftMentions.add(name);
    renderCommentMentions();
    input.focus({ preventScroll: true });
  }
  async function submitComment() {
    if (!canComment()) {
      showStatus("Akses ini hanya dapat melihat proyek.");
      return;
    }
    const input = $("#comment-text");
    const text = input.value.trim();
    if (!text) {
      $("#comment-compose-status").textContent = "Tulis komentar terlebih dahulu.";
      return;
    }
    if (!commentComposerTarget || !commentTargetExists(commentComposerTarget)) {
      $("#comment-compose-status").textContent = "Objek target sudah tidak ada.";
      return;
    }
    const known = commentMentionPeople();
    const mentions = [.../* @__PURE__ */ new Set([...commentDraftMentions, ...known])].filter((name) => text.includes("@" + name));
    const button = $("#comment-send");
    button.disabled = true;
    $("#comment-compose-status").textContent = "Mengirim\u2026";
    const saved = await commit({
      type: "comment",
      before: null,
      after: {
        id: identity(),
        target: commentComposerTarget,
        author: state.name,
        text: text.slice(0, 1e3),
        created_at: Date.now(),
        mentions,
        ...commentComposerReplyTo ? { parent: commentComposerReplyTo.id } : {}
      }
    });
    button.disabled = false;
    if (saved) {
      closeCommentComposer();
      showStatus("Komentar ditambahkan.");
    } else $("#comment-compose-status").textContent = "Komentar gagal dikirim.";
  }
  async function deleteComment(comment) {
    if (!canComment()) {
      showStatus("Akses ini hanya dapat melihat proyek.");
      return;
    }
    if (!window.confirm("Hapus komentar dari " + comment.author + "?")) return;
    const saved = await commit({ type: "comment", before: comment, after: null });
    if (saved) showStatus("Komentar dihapus.");
  }
  async function toggleCommentResolved(comment) {
    if (!canComment()) {
      showStatus("Akses ini hanya dapat melihat proyek.");
      return;
    }
    const resolved = !comment.resolved;
    const saved = await commit({
      type: "comment",
      before: comment,
      after: { ...comment, resolved }
    });
    if (saved) showStatus(resolved ? "Komentar ditandai selesai." : "Komentar dibuka lagi.");
  }
  function placeObjectMenu(clientX, clientY) {
    const menu = $("#object-menu");
    menu.hidden = false;
    const box = menu.getBoundingClientRect();
    menu.style.left = clamp(clientX, 8, window.innerWidth - box.width - 8) + "px";
    menu.style.top = clamp(clientY, 8, window.innerHeight - box.height - 8) + "px";
  }
  function showObjectMenu(target, clientX, clientY) {
    objectMenuTarget = target;
    objectMenuPoint = { x: clientX, y: clientY };
    objectMenuSection = null;
    const group = members(target);
    const kind = group.length ? group[0].container?.definition ? "Component" : "Group" : "Objek";
    $("#object-menu-title").textContent = kind + " \xB7 " + commentTargetName(target);
    const commentButton = $("#object-menu-comment");
    commentButton.hidden = false;
    commentButton.disabled = !canComment();
    commentButton.title = canComment() ? "Tambah komentar" : "Akses ini hanya dapat melihat proyek.";
    for (const id of SECTION_MENU_IDS) $("#" + id).hidden = true;
    const hideButton = $("#object-menu-hide");
    const allHidden = commentTargetObjects(target).filter((object) => object.shape !== "line").every((object) => object.hidden);
    hideButton.hidden = false;
    hideButton.textContent = allHidden ? "Tampilkan objek" : "Sembunyikan objek";
    hideButton.disabled = !canEditModel();
    placeObjectMenu(clientX, clientY);
  }
  function showSectionMenu(section, clientX, clientY) {
    objectMenuTarget = null;
    objectMenuPoint = null;
    objectMenuSection = section;
    activeSectionId = section.id;
    $("#object-menu-title").textContent = "Bidang potong " + (section.symbol || "");
    $("#object-menu-comment").hidden = true;
    $("#object-menu-hide").hidden = true;
    for (const id of SECTION_MENU_IDS) {
      const button = $("#" + id);
      button.hidden = false;
      button.disabled = !canEditModel();
    }
    $("#object-menu-section-hide").textContent = section.hidden ? "Tampilkan bidang" : "Sembunyikan bidang";
    renderSections();
    placeObjectMenu(clientX, clientY);
    redraw();
  }
  function hideObjectMenu() {
    $("#object-menu").hidden = true;
    $("#object-menu-comment").hidden = false;
    for (const id of SECTION_MENU_IDS) $("#" + id).hidden = true;
    $("#object-menu-hide").hidden = true;
    objectMenuTarget = null;
    objectMenuPoint = null;
    objectMenuSection = null;
  }
  function commentTargetBox(target) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const face of state.hits) {
      if (targetId(face.object) !== target) continue;
      for (const [x, y] of face.points) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    return Number.isFinite(left) ? { left, top, right, bottom } : null;
  }
  function drawCommentPins() {
    commentPins = [];
    const counts = /* @__PURE__ */ new Map();
    for (const comment of comments()) {
      if (comment.parent || comment.resolved) continue;
      counts.set(comment.target, (counts.get(comment.target) || 0) + 1);
    }
    if (!counts.size) return;
    ctx.save();
    ctx.font = "bold 10px Segoe UI, sans-serif";
    for (const [target, count] of counts) {
      const box = commentTargetBox(target);
      if (!box) continue;
      const label = String(count);
      const width = 30 + Math.max(0, label.length - 1) * 6, height = 21;
      const x = clamp(box.left - width - 8, 4, canvas.clientWidth - width - 4);
      const y = clamp((box.top + box.bottom) / 2 - height / 2, 4, canvas.clientHeight - height - 4);
      ctx.shadowColor = "#1b2b3a45";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, width, height, 10);
      else ctx.rect(x, y, width, height);
      ctx.fillStyle = "#fffdf8";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = activeCommentTarget === target ? "#d27a2b" : "#d9c7b1";
      ctx.lineWidth = activeCommentTarget === target ? 1.7 : 1;
      ctx.stroke();
      ctx.strokeStyle = "#b46a2b";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x + 6, y + 6, 10, 8, 2);
      else ctx.rect(x + 6, y + 6, 10, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 9, y + 14);
      ctx.lineTo(x + 8, y + 17);
      ctx.lineTo(x + 12, y + 14);
      ctx.stroke();
      ctx.fillStyle = "#7c4a1c";
      ctx.fillText(label, x + 20, y + 15);
      commentPins.push({ target, x, y, width, height, count });
    }
    ctx.restore();
  }
  function commentPinAt(point) {
    return commentPins.find((pin) => point[0] >= pin.x - 2 && point[0] <= pin.x + pin.width + 2 && point[1] >= pin.y - 2 && point[1] <= pin.y + pin.height + 2) || null;
  }
  $("#comments-toggle").onclick = () => toggleComments($("#comments-panel").hidden);
  $("#comments-close").onclick = () => toggleComments(false);
  $("#sections-toggle").onclick = () => toggleSections($("#sections-panel").hidden);
  $("#sections-close").onclick = () => toggleSections(false);
  $("#hidden-toggle").onclick = () => setHiddenMode(!state.showHidden);
  $("#section-add").onclick = () => {
    setTool("section");
    toggleSections(false);
    showStatus("Klik sebuah bidang pada model untuk menempatkan bidang potong.");
  };
  $("#comment-cancel").onclick = closeCommentComposer;
  $("#comment-send").onclick = submitComment;
  $("#comment-text").addEventListener("input", renderCommentMentions);
  $("#comment-text").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      submitComment();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeCommentComposer();
    }
  });
  $("#object-menu-comment").onclick = () => {
    const target = objectMenuTarget;
    const point = objectMenuPoint;
    hideObjectMenu();
    if (target) openCommentComposer(target, point?.x, point?.y);
  };
  $("#object-menu-section-move").onclick = () => {
    const section = objectMenuSection;
    hideObjectMenu();
    if (section) beginSectionMove(section);
  };
  $("#object-menu-section-flip").onclick = () => {
    const section = objectMenuSection;
    hideObjectMenu();
    if (section) updateSection(
      section,
      { normal: [-section.normal[0], -section.normal[1], -section.normal[2]] }
    );
  };
  $("#object-menu-section-hide").onclick = () => {
    const section = objectMenuSection;
    hideObjectMenu();
    if (section) updateSection(section, { hidden: !section.hidden });
  };
  $("#object-menu-hide").onclick = () => {
    const target = objectMenuTarget;
    hideObjectMenu();
    if (target) toggleHideTarget(target);
  };
  $("#object-menu-section-delete").onclick = () => {
    const section = objectMenuSection;
    hideObjectMenu();
    if (section) removeSection(section);
  };
  window.addEventListener("pointerdown", (event) => {
    if (!$("#object-menu").hidden && !$("#object-menu").contains(
      /** @type {Node} */
      event.target
    ))
      hideObjectMenu();
  });

  // web/studio/comments-entry.js
  Object.assign(window, {
    commentTargetObjects,
    commentTargetName,
    renderComments,
    focusCommentTarget,
    toggleComments,
    closeCommentComposer,
    showObjectMenu,
    showSectionMenu,
    hideObjectMenu,
    drawCommentPins,
    commentPinAt
  });
})();
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // web/studio/modeling.js
  function renderTree() {
    renderModelGridList();
    const match = $("#search").value.trim().toLowerCase();
    const objects2 = state.doc?.objects || [];
    const list = $("#objects");
    if (treeCache.doc === state.doc && treeCache.inside === state.inside && treeCache.match === match) {
      for (const button of list.querySelectorAll(".tree-row")) {
        const selected = state.selected.has(button.dataset.objectId);
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      }
      return;
    }
    treeCache.doc = state.doc;
    treeCache.inside = state.inside;
    treeCache.match = match;
    $("#object-count").textContent = objects2.length;
    const scroll = list.scrollTop;
    list.replaceChildren();
    const shown = /* @__PURE__ */ new Set();
    const matchingContainers = new Set(objects2.filter((item) => item.container && (item.name.toLowerCase().includes(match) || item.container.name.toLowerCase().includes(match))).map((item) => item.container.id));
    const row = (id, name, glyphName, child = false) => {
      const button = document.createElement("button");
      const glyph = document.createElement("span");
      const label = document.createElement("span");
      icon(glyph, glyphName);
      label.textContent = name;
      button.className = "tree-row" + (state.selected.has(id) ? " selected" : "") + (child ? " child-row" : "");
      button.dataset.objectId = id;
      button.setAttribute("aria-pressed", String(state.selected.has(id)));
      button.append(glyph, label);
      button.onclick = (event) => select(id, event.shiftKey);
      if (matchingContainers.has(id)) button.ondblclick = () => enterContainer(id);
      list.append(button);
    };
    const looseLines = objects2.filter((item) => item.shape === "line" && !item.container && item.name.toLowerCase().includes(match));
    if (looseLines.length) {
      const heading = document.createElement("div");
      heading.className = "tree-category";
      heading.textContent = "Line / Sketch (" + looseLines.length + ")";
      list.append(heading);
      for (const line of looseLines) row(line.id, line.name, "line");
    }
    for (const object of objects2) {
      if (object.shape === "line" && !object.container) continue;
      const container = object.container;
      if (container) {
        if (!matchingContainers.has(container.id) && state.inside !== container.id) continue;
        if (!shown.has(container.id)) {
          row(container.id, container.name, container.definition ? "cube" : "group");
          shown.add(container.id);
        }
        if (state.inside !== container.id) continue;
      } else if (!object.name.toLowerCase().includes(match)) continue;
      row(object.id, object.name, object.shape === "line" ? "line" : object.height ? "cube" : object.shape, Boolean(container));
    }
    list.scrollTop = scroll;
  }
  function renderModelGridList() {
    const list = $("#model-grids");
    const items = grids().filter((grid) => grid.name.toLowerCase().includes($("#search").value.trim().toLowerCase()));
    $("#model-grid-count").textContent = String(grids().length);
    list.replaceChildren();
    for (const grid of items) {
      const row = document.createElement("div");
      row.className = "model-grid-row" + (layoutRuntime.selectedGridId === grid.id ? " selected" : "") + (grid.hidden ? " hidden-grid" : "");
      const selectButton = document.createElement("button");
      selectButton.type = "button";
      selectButton.className = "grid-select";
      selectButton.textContent = "\u25A6  " + grid.name;
      selectButton.title = "Pilih grid " + grid.name;
      selectButton.onclick = () => selectModelGrid(grid.id);
      const action = (label, title, click) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "grid-action";
        button.textContent = label;
        button.title = title;
        button.setAttribute("aria-label", title + " " + grid.name);
        button.disabled = !canEditModel();
        button.onclick = click;
        return button;
      };
      row.append(
        selectButton,
        action(grid.hidden ? "\u25C9" : "\u25CC", grid.hidden ? "Tampilkan" : "Sembunyikan", () => updateGrid(grid.id, { hidden: !grid.hidden })),
        action("\u270E", "Ganti nama", () => {
          const name = prompt("Nama grid:", grid.name)?.trim();
          if (name) renameGrid(grid.id, name);
        }),
        action("\xD7", "Hapus", () => removeGrid(grid.id))
      );
      list.append(row);
    }
  }
  function selectModelGrid(id) {
    layoutRuntime.selectedGridId = id;
    state.selected.clear();
    renderTree();
    redraw();
    const grid = grids().find((item) => item.id === id);
    if (grid) showStatus(grid.hidden ? "Grid " + grid.name + " tersembunyi. Pilih Tampilkan untuk melihatnya." : "Grid " + grid.name + " dipilih. Bidang datumnya terlihat di model.");
  }
  function updateGrid(id, changes) {
    if (!canEditModel()) return;
    const layout = sheetLayout();
    saveSheetLayout({ ...layout, gridLines: grids().map((grid) => grid.id === id ? { ...grid, ...changes } : grid) });
  }
  function renameGrid(id, name) {
    const trimmed = name.trim().slice(0, 12);
    if (!trimmed) return;
    if (grids().some((grid) => grid.id !== id && grid.name.toUpperCase() === trimmed.toUpperCase())) {
      showStatus("Nama grid sudah digunakan.");
      return;
    }
    updateGrid(id, { name: trimmed });
  }
  function removeGrid(id) {
    if (!canEditModel()) return;
    const layout = sheetLayout();
    if (layoutRuntime.selectedGridId === id) layoutRuntime.selectedGridId = null;
    if (layoutRuntime.selected?.kind === "grid" && layoutRuntime.selected.id === id) {
      layoutRuntime.selected = null;
      $("#layout-selection").hidden = true;
    }
    saveSheetLayout({
      ...layout,
      gridLines: grids().filter((grid) => grid.id !== id),
      dimensions: layout.dimensions.filter((item) => item.gridA !== id && item.gridB !== id)
    });
  }
  function select(id, additive = false) {
    if (!additive) layoutRuntime.selectedGridId = null;
    activeSectionId = null;
    if (state.movePending) {
      state.movePending = null;
      state.inference = null;
    }
    if (state.rotatePending) {
      state.rotatePending = null;
      state.inference = null;
    }
    if (state.offsetPending) {
      state.offsetPending = null;
      state.inference = null;
    }
    if (!additive && state.selected.size === 1 && state.selected.has(id)) return;
    if (!additive) {
      state.selected.clear();
      if (id && members(id).length && state.inside !== id) state.inside = null;
    }
    if (id) {
      if (additive && state.selected.has(id)) state.selected.delete(id);
      else state.selected.add(id);
    }
    refresh();
  }
  function selectBox(start, end, additive = false) {
    const box = {
      left: Math.min(start[0], end[0]),
      top: Math.min(start[1], end[1]),
      right: Math.max(start[0], end[0]),
      bottom: Math.max(start[1], end[1])
    };
    const crossing = end[0] < start[0];
    const parts = /* @__PURE__ */ new Map();
    for (const face of state.hits) {
      const id = targetId(face.object);
      if (!id) continue;
      if (!parts.has(id)) parts.set(id, []);
      parts.get(id).push(face.points);
    }
    const selected = additive ? new Set(state.selected) : /* @__PURE__ */ new Set();
    for (const [id, faces] of parts) {
      if (crossing ? faces.some((points) => QreaseeLine.boxHitsGeometry(points, box, true)) : faces.every((points) => QreaseeLine.boxHitsGeometry(points, box, false))) selected.add(id);
    }
    state.selected = selected;
    refresh();
    showStatus(selected.size + " objek dipilih (" + (crossing ? "bersinggungan" : "di dalam kotak") + ").");
  }
  function selectConnected(object, additive = false) {
    if (targetId(object) !== object.id) {
      select(targetId(object), additive);
      return;
    }
    const eligible = objects().map((item, index) => ({ object: item, mesh: state.meshes[index] })).filter((entry) => entry.mesh && targetId(entry.object) === entry.object.id && (entry.object.container?.id ?? null) === (object.container?.id ?? null));
    const ids = QreaseeLine.connectedParts(object.id, eligible);
    state.selected = additive ? /* @__PURE__ */ new Set([...state.selected, ...ids]) : new Set(ids);
    refresh();
    showStatus(ids.length + " objek terhubung dipilih.");
  }
  function deletionTargets() {
    const targets = /* @__PURE__ */ new Map();
    for (const id of state.selected) {
      const group = members(id);
      const candidates = group.length ? group : objects().filter((object) => object.id === id);
      for (const object of candidates) {
        const linked = object.container?.definition && object.container.id === state.inside ? linkedMembers(object) : [object];
        for (const item of linked) targets.set(item.id, item);
      }
    }
    return [...targets.values()];
  }
  async function toggleHideTarget(target) {
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    const targets = commentTargetObjects(target).filter((object) => object.shape !== "line");
    if (!targets.length) return;
    const allHidden = targets.every((object) => object.hidden);
    const after = targets.map((object) => ({ ...object, hidden: !allHidden }));
    const selection = !allHidden && !state.showHidden ? [] : [...state.selected];
    const saved = await batch(targets, after, selection);
    if (saved) showStatus(allHidden ? "Objek ditampilkan kembali." : "Objek disembunyikan.");
  }
  function toggleHideSelection() {
    if (activeSectionId) {
      const section = sectionPlanes().find((item) => item.id === activeSectionId);
      if (section) {
        updateSection(section, { hidden: !section.hidden });
        return;
      }
    }
    if (!canEditModel()) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    const targets = moveSources().filter((object) => object.shape !== "line");
    if (!targets.length) {
      showStatus("Pilih objek atau Group yang akan disembunyikan.");
      return;
    }
    const allHidden = targets.every((object) => object.hidden);
    const after = targets.map((object) => ({ ...object, hidden: !allHidden }));
    const selection = !allHidden && !state.showHidden ? [] : [...state.selected];
    batch(targets, after, selection).then((saved) => {
      if (saved) showStatus(allHidden ? "Objek ditampilkan kembali." : "Objek disembunyikan.");
    });
  }
  function removeObject() {
    if (!canEditModel()) {
      showStatus("Akses ini hanya dapat " + shareRoleLabel(shareRole()).toLowerCase().replace("dapat ", "") + ".");
      return;
    }
    if (!state.doc || state.busy || !state.selected.size) return;
    const targets = deletionTargets();
    if (!targets.length) return;
    batch(targets, [], []).then((deleted) => {
      if (deleted) showStatus(targets.length === 1 ? "Objek dihapus." : targets.length + " objek dihapus.");
    });
  }
  function moveSources() {
    const targets = /* @__PURE__ */ new Map();
    for (const id of state.selected) {
      const group = members(id);
      const candidates = group.length ? group : objects().filter((object) => object.id === id);
      for (const object of candidates) {
        const linked = object.container?.definition && object.container.id === state.inside ? linkedMembers(object) : [object];
        for (const item of linked) targets.set(item.id, item);
      }
    }
    return [...targets.values()];
  }
  function movePreview(sources, start, destination, supportZ = null, baseZ = null) {
    if (!destination) return null;
    const dx = destination[0] - start[0], dy = destination[1] - start[1], dz = supportZ === null ? destination[2] - start[2] : supportZ - baseZ;
    return sources.map((object) => ({ ...object, x: object.x + dx, y: object.y + dy, z: object.z + dz }));
  }
  function moveBaseZ(sources) {
    return Math.min(...sources.flatMap((object) => previewMesh(object).vertices.map((point) => point[2])));
  }
  function moveSupportZ(point, pending) {
    if (pending.axis === "z") return null;
    const face = state.hits.findLast((candidate) => !pending.excluded.has(candidate.object.id) && candidate.world.length >= 3 && contains(point, candidate.points) && candidate.world.every((vertex) => Math.abs(vertex[2] - candidate.world[0][2]) < 1e-5));
    return face?.world[0][2] ?? null;
  }
  function verticalMoveDestination(point, pending) {
    const base = stagePoint(pending.start);
    const step = stagePoint([pending.start[0], pending.start[1], pending.start[2] + 1]);
    const dx = step[0] - base[0], dy = step[1] - base[1], length2 = dx * dx + dy * dy;
    if (!Number.isFinite(base[0]) || length2 < 16) return null;
    const target = ((point[0] - base[0]) * dx + (point[1] - base[1]) * dy) / length2;
    const measure = (value) => {
      const projected = stagePoint([pending.start[0], pending.start[1], pending.start[2] + value]);
      if (!Number.isFinite(projected[0])) return NaN;
      return ((projected[0] - base[0]) * dx + (projected[1] - base[1]) * dy) / length2;
    };
    let distance = target;
    for (let i = 0; i < 6; i++) {
      const current = measure(distance);
      const slope = (measure(distance + 0.01) - current) / 0.01;
      if (!Number.isFinite(current) || !Number.isFinite(slope) || Math.abs(slope) < 1e-6) break;
      const next = distance + (target - current) / slope;
      if (!Number.isFinite(next)) break;
      if (Math.abs(next - distance) < 1e-4) {
        distance = next;
        break;
      }
      distance = next;
    }
    distance = clamp(distance, -2e4, 2e4);
    distance = state.snapping ? snap(distance) : round(distance);
    return {
      world: (
        /** @type {QreaseePoint} */
        [pending.start[0], pending.start[1], pending.start[2] + distance]
      ),
      label: "Sumbu Z"
    };
  }
  function eraseLinesAt(point, seen) {
    for (const face of state.hits) {
      if (face.object.shape !== "line" || targetId(face.object) !== face.object.id) continue;
      if (contains(point, face.points)) seen.add(face.object.id);
    }
  }
  function eraseLinesAlong(start, end, seen) {
    const steps = Math.max(1, Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / 3));
    for (let i = 0; i <= steps; i++) {
      eraseLinesAt([start[0] + (end[0] - start[0]) * i / steps, start[1] + (end[1] - start[1]) * i / steps], seen);
    }
  }
  function eraseLineTargets(ids) {
    const targets = /* @__PURE__ */ new Map();
    for (const id of ids) {
      const object = objects().find((item) => item.id === id && item.shape === "line");
      if (!object) continue;
      const linked = object.container?.definition && object.container.id === state.inside ? linkedMembers(object) : [object];
      for (const item of linked) targets.set(item.id, item);
    }
    return [...targets.values()];
  }
  function moveDestination(point, pending) {
    if (pending.axis === "z") return verticalMoveDestination(point, pending);
    const snapped = infer(point, void 0, pending.excluded);
    if (snapped) return snapped;
    const face = pickFace(point, false);
    const elevation = face?.object && !pending.excluded.has(face.object.id) && face.world.length && face.world.every((vertex) => Math.abs(vertex[2] - face.world[0][2]) < 1e-5) ? face.world[0][2] : pending.z;
    return drawingPoint(point, elevation, pending.excluded);
  }
  var normalizeAngle = (value) => ((value + 180) % 360 + 360) % 360 - 180;
  function rotateObject(object, pivot, angle) {
    const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const dx = object.x - pivot[0], dy = object.y - pivot[1];
    return {
      ...object,
      x: pivot[0] + dx * cos - dy * sin,
      y: pivot[1] + dx * sin + dy * cos,
      rotation: normalizeAngle(object.rotation + angle)
    };
  }
  function updateRotatePreview(pending, angle) {
    pending.angle = angle;
    pending.updates = pending.sources.map((object) => rotateObject(object, pending.pivot, angle));
    if (document.activeElement !== $("#line-length"))
      $("#line-length").value = Number(angle.toFixed(2));
  }
  function commitRotate(pending) {
    if (!pending || !Number.isFinite(pending.angle) || Math.abs(pending.angle) < 1e-3) {
      showStatus("Sudut rotasi masih 0\xB0. Gerakkan kursor atau ketik sudut.");
      return;
    }
    const updates = pending.updates || pending.sources.map((object) => rotateObject(object, pending.pivot, pending.angle));
    const selection = [...state.selected];
    const angle = pending.angle;
    state.rotatePending = null;
    state.inference = null;
    $("#line-length").value = "";
    batch(pending.sources, updates, selection).then((rotated) => {
      if (rotated) showStatus("Rotasi " + angle.toFixed(1) + "\xB0 diterapkan.");
    });
    redraw();
  }
  function applyRotateValue() {
    const pending = state.rotatePending;
    if (!pending) {
      showStatus("Tentukan pusat rotasi terlebih dahulu.");
      return;
    }
    const size = measurement("rotate");
    if (!size || size.invalid) {
      measurementError();
      return;
    }
    updateRotatePreview(pending, size.primary);
    $("#line-length").value = String(size.primary);
    commitRotate(pending);
  }
  function validOffsetHost(object) {
    return Boolean(object) && object.height === 0 && !object.wall_axis && !object.plane_u && !object.solid_id && targetId(object) === object.id && !state.inside && ["rectangle", "circle", "polygon"].includes(object.shape) && (object.shape !== "polygon" || Boolean(object.profile));
  }
  function offsetHostAt(point) {
    const direct = pickFace(point, false)?.object;
    if (validOffsetHost(direct)) return direct;
    let best = null;
    for (const face of state.hits) {
      if (face.world.length < 3 || !validOffsetHost(face.object)) continue;
      const distance = pointToPolygonEdge(point, face.points);
      if (distance <= snapRadius && (!best || distance < best.distance))
        best = { object: face.object, distance };
    }
    return best?.object ?? null;
  }
  function offsetNormal(outline, origin) {
    const area = outline.reduce((sum, point, index) => {
      const next = outline[(index + 1) % outline.length];
      return sum + point[0] * next[1] - next[0] * point[1];
    }, 0);
    const side = area >= 0 ? 1 : -1;
    let best = null;
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
      if (length < 1e-9) continue;
      const fraction = clamp(((origin[0] - a[0]) * dx + (origin[1] - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      const distance = Math.hypot(origin[0] - a[0] - fraction * dx, origin[1] - a[1] - fraction * dy);
      if (!best || distance < best.distance)
        best = {
          distance,
          normal: [side * dy / length, -side * dx / length],
          point: [
            /** @type {number} */
            a[0] + fraction * dx,
            /** @type {number} */
            a[1] + fraction * dy
          ]
        };
    }
    return best ? { normal: best.normal, point: best.point } : null;
  }
  function updateOffsetPreview(pending, raw) {
    const sign = raw > 1e-6 ? 1 : raw < -1e-6 ? -1 : pending.sign || -1;
    const distance = state.snapping ? snap(raw, 0.05) : round(raw);
    pending.sign = Math.sign(distance) || sign;
    pending.distance = distance;
    pending.contour = Math.abs(distance) >= 1e-3 ? offsetOutline(pending.outline, distance) : null;
    if (document.activeElement !== $("#line-length"))
      $("#line-length").value = Math.abs(distance) >= 1e-3 ? String(displayLength(Math.abs(distance))) : "";
  }
  function offsetFace(host, contour, distance) {
    let geometry = null, shape = host.shape;
    if (host.shape === "rectangle") {
      const width = host.width + 2 * distance, depth = host.depth + 2 * distance;
      if (width <= 1e-3 || depth <= 1e-3) return null;
      geometry = { x: host.x, y: host.y, z: host.z, width, depth, height: 0, rotation: host.rotation };
    } else if (host.shape === "circle") {
      const width = host.width + 2 * distance, depth = host.depth + 2 * distance;
      if (width <= 1e-3 || depth <= 1e-3) return null;
      geometry = { x: host.x, y: host.y, z: host.z, width, depth, height: 0, rotation: host.rotation };
    } else {
      const face = QreaseeLine.polygonFromLoop(contour);
      if (!face) return null;
      shape = "polygon";
      geometry = { ...face, height: 0, rotation: 0, profile: { ...face.profile, inferred: false } };
    }
    return {
      ...host,
      id: identity(),
      name: ("Offset " + host.name).slice(0, 64),
      shape,
      ...geometry,
      solid_id: null,
      surface_role: null,
      opening_id: null,
      opening_origin: null,
      wall_axis: null,
      ...shape === "polygon" ? {} : { profile: null }
    };
  }
  function commitOffset(pending) {
    if (!pending || !pending.contour || Math.abs(pending.distance) < 1e-3) {
      showStatus("Tentukan jarak offset ke dalam atau ke luar.");
      return;
    }
    const object = offsetFace(pending.host, pending.contour, pending.distance);
    if (!object) {
      showStatus("Jarak offset menghasilkan bidang yang tidak valid.");
      return;
    }
    const distance = pending.distance;
    state.offsetPending = null;
    state.inference = null;
    $("#line-length").value = "";
    addObject(object, false).then((created) => {
      if (created) showStatus("Offset " + lengthLabel(Math.abs(distance)) + " dibuat.");
    });
    redraw();
  }
  function applyOffsetValue() {
    const pending = state.offsetPending;
    if (!pending) {
      showStatus("Klik perimeter bidang terlebih dahulu.");
      return;
    }
    const size = measurement("offset");
    if (!size || size.invalid) {
      measurementError();
      return;
    }
    updateOffsetPreview(pending, (pending.sign || -1) * size.primary);
    commitOffset(pending);
  }
  $("#search").onfocus = () => panel("objects", true);
  $("#search").oninput = () => {
    panel("objects", true);
    $("#objects").hidden = false;
    $("#tree-toggle").setAttribute("aria-expanded", "true");
    renderTree();
  };
  $("#undo").onclick = () => reverse(false);
  $("#redo").onclick = () => reverse(true);
  $("#delete").onclick = removeObject;
  $("#duplicate").onclick = () => {
    const object = currentObject();
    if (!object) return;
    addObject({
      ...object,
      container: null,
      id: identity(),
      name: [...object.name].slice(0, 55).join("") + " salinan",
      x: object.x + 0.5,
      y: object.y + 0.5
    });
  };
  function addObject(object, select2 = true) {
    const anchor = members(state.inside)[0];
    if (!anchor) return edit(null, object, "object", select2);
    const container = anchor.container;
    const copies = container.definition ? linkedMembers(anchor) : [anchor];
    const slot = container.definition ? identity() : null;
    return batch([], copies.map((copy) => ({
      ...object,
      id: copy.id === anchor.id ? object.id : identity(),
      container: { ...copy.container, slot },
      x: object.x + (copy.x - anchor.x),
      y: object.y + (copy.y - anchor.y),
      z: object.z + (copy.z - anchor.z)
    })), select2 ? [object.id] : []);
  }
  async function addLineObject(object) {
    const split = state.inside ? null : QreaseeLine.splitCrossingLines(objects(), object, identity);
    if (split && (split.before.length || split.after.length > 1)) return batch(split.before, split.after, []);
    return addObject(object);
  }
  function solidCapCenter(solidId) {
    for (const role of ["bottom", "top"]) {
      const caps = objects().filter((item) => item.solid_id === solidId && item.surface_role === role && item.shape !== "line");
      if (!caps.length) continue;
      let x = 0, y = 0, z = 0, total = 0;
      for (const cap of caps) {
        const weight = Math.max(1e-6, Math.abs(cap.width * cap.depth) || 1);
        x += cap.x * weight;
        y += cap.y * weight;
        z += cap.z * weight;
        total += weight;
      }
      return [x / total, y / total, z / total];
    }
    return null;
  }
  function surfaceNormal(object) {
    if (object.solid_id && object.surface_role === "side") {
      let normal;
      if (object.plane_u && object.plane_v) {
        const [u2, v] = [object.plane_u, object.plane_v];
        normal = [u2[1] * v[2] - u2[2] * v[1], u2[2] * v[0] - u2[0] * v[2], u2[0] * v[1] - u2[1] * v[0]];
      } else normal = [...faceFrame(object).n];
      const center = solidCapCenter(object.solid_id);
      if (center && dotPoint(normal, [
        object.x - center[0],
        object.y - center[1],
        object.z - center[2]
      ]) < 0)
        normal = normal.map((value) => -value);
      return (
        /** @type {QreaseePoint} */
        normal
      );
    }
    if (object.plane_u && object.plane_v) {
      const [u2, v] = [object.plane_u, object.plane_v];
      return [u2[1] * v[2] - u2[2] * v[1], u2[2] * v[0] - u2[0] * v[2], u2[0] * v[1] - u2[1] * v[0]];
    }
    if (!object.wall_axis) return [0, 0, 1];
    const angle = object.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    const [x, y] = object.wall_axis, u = [x * cos - y * sin, x * sin + y * cos];
    return [u[1], -u[0], 0];
  }
  function surfaceCenter(object) {
    return [object.x, object.y, object.z];
  }
  function faceFrame(object) {
    const angle = object.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    if (object.wall_axis) {
      const [x, y] = object.wall_axis;
      const u = (
        /** @type {QreaseePoint} */
        [x * cos - y * sin, x * sin + y * cos, 0]
      );
      return { u, v: [0, 0, 1], n: [u[1], -u[0], 0] };
    }
    return { u: [cos, sin, 0], v: [-sin, cos, 0], n: [0, 0, 1] };
  }
  var dotPoint = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function offsetPoint(point, delta) {
    return [point[0] + delta[0], point[1] + delta[1], point[2] + delta[2]];
  }
  function shiftSurface(object, delta) {
    return { ...object, x: object.x + delta[0], y: object.y + delta[1], z: object.z + delta[2] };
  }
  function connectionFaces(source, targetCenter, solidId, openingId = null, openingOrigin = null) {
    const from = surfaceCenter(source), delta = targetCenter.map((value, i) => value - from[i]);
    if (Math.hypot(...delta) < 1e-3) return [];
    const points = previewMesh({ ...source, height: 0 }).vertices;
    const sides = [], edges = [];
    const opening = openingId ? { opening_id: openingId, opening_origin: openingOrigin } : {};
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const c = offsetPoint(a, delta), d = offsetPoint(b, delta);
      const edgeVector = b.map((value, j) => value - a[j]);
      const edgeLength = Math.hypot(...edgeVector), offsetLength = Math.hypot(...delta);
      if (edgeLength < 1e-3) continue;
      const center = [0, 1, 2].map((j) => (a[j] + b[j] + c[j] + d[j]) / 4);
      const horizontal = [edgeVector, delta].find((vector) => Math.hypot(vector[0], vector[1]) > 1e-3);
      const horizontalLength = Math.hypot(horizontal[0], horizontal[1]);
      const verticalSpan = Math.max(a[2], b[2], c[2], d[2]) - Math.min(a[2], b[2], c[2], d[2]);
      const side = {
        id: identity(),
        name: "Sisi " + (i + 1),
        shape: "rectangle",
        x: center[0],
        y: center[1],
        z: center[2],
        height: 0,
        color: source.color,
        container: source.container ?? null,
        solid_id: solidId,
        surface_role: "side",
        ...opening
      };
      if (verticalSpan > 1e-3) Object.assign(side, {
        width: horizontalLength,
        depth: verticalSpan,
        rotation: 0,
        wall_axis: [horizontal[0] / horizontalLength, horizontal[1] / horizontalLength]
      });
      else Object.assign(side, {
        width: edgeLength,
        depth: offsetLength,
        rotation: Math.atan2(edgeVector[1], edgeVector[0]) * 180 / Math.PI
      });
      sides.push(side);
      if (!openingId) {
        for (const [first, second] of [[a, b], [c, d]]) {
          const edge = lineObject(first, second, "Tepi");
          if (edge) edges.push({
            ...edge,
            color: source.color,
            container: source.container ?? null,
            solid_id: solidId,
            surface_role: "edge",
            ...opening
          });
        }
        const upright = lineObject(a, c, "Tepi");
        if (upright) edges.push({
          ...upright,
          color: source.color,
          container: source.container ?? null,
          solid_id: solidId,
          surface_role: "edge",
          ...opening
        });
      }
    }
    return [...sides, ...edges];
  }
  function shellFromObject(source, extruded) {
    const solidId = identity(), normal = surfaceNormal(source);
    const origin = [extruded.x, extruded.y, extruded.z];
    const target = origin.map((value, i) => value + normal[i] * extruded.height);
    if (!(extruded.height > 1e-3)) return null;
    const base = {
      ...source,
      height: 0,
      solid_id: solidId,
      opening_id: null,
      opening_origin: null,
      ...source.profile ? { profile: { ...source.profile, inferred: false } } : {}
    };
    const bottom = { ...base, x: origin[0], y: origin[1], z: origin[2], surface_role: "bottom" };
    const top = { ...base, id: identity(), x: target[0], y: target[1], z: target[2], surface_role: "top" };
    return { bottom, top, pieces: [bottom, top, ...connectionFaces(bottom, target, solidId)] };
  }
  function polygonSideFace(loop, template, solidId, name) {
    const face = QreaseeLine.polygonFromLoop(loop);
    if (!face) return null;
    return {
      ...template,
      id: identity(),
      name,
      shape: "polygon",
      ...face,
      height: 0,
      rotation: 0,
      profile: { ...face.profile, inferred: false },
      solid_id: solidId,
      surface_role: "side",
      opening_id: null,
      opening_origin: null,
      wall_axis: null
    };
  }
  function polygonSolidPieces(loop, source, solidId, delta) {
    const base = { ...source, solid_id: solidId, opening_id: null, opening_origin: null, height: 0 };
    const top = polygonFace(loop.map((point) => offsetPoint(point, delta)), base, "Bidang atas");
    if (!top) return null;
    const pieces = [{ ...top, id: identity(), solid_id: solidId, surface_role: "top" }];
    for (let index = 0; index < loop.length; index++) {
      const a = loop[index], b = loop[(index + 1) % loop.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-3) continue;
      const c = offsetPoint(a, delta), d = offsetPoint(b, delta);
      const side = polygonSideFace([a, b, d, c], base, solidId, "Sisi " + (index + 1));
      if (side) pieces.push(side);
      for (const [first, second] of [[a, b], [c, d], [a, c]]) {
        const edge = lineObject(first, second, "Tepi");
        if (edge) pieces.push({
          ...edge,
          color: source.color,
          container: source.container ?? null,
          solid_id: solidId,
          surface_role: "edge"
        });
      }
    }
    return { top: pieces[0], pieces };
  }
  function shellFromPolygon(source, extruded) {
    if (!(extruded.height > 1e-3)) return null;
    const loop = previewMesh({ ...source, height: 0 }).vertices;
    if (loop.length < 3) return null;
    const normal = surfaceNormal(source), solidId = identity();
    const delta = normal.map((value) => value * extruded.height);
    const bottom = polygonFace(loop, { ...source, solid_id: solidId }, "Bidang bawah");
    const solid = polygonSolidPieces(loop, source, solidId, delta);
    if (!bottom || !solid) return null;
    return {
      bottom,
      top: solid.top,
      pieces: [{ ...bottom, id: source.id, solid_id: solidId, surface_role: "bottom", height: 0 }, ...solid.pieces]
    };
  }
  function rebuildPolygonSolid(before, after) {
    const normal = surfaceNormal(before);
    const bottom = objects().find((item) => item.solid_id === before.solid_id && item.surface_role === "bottom" && item.shape === "polygon");
    if (!bottom) return null;
    const bottomCenter = surfaceCenter(bottom);
    const start = dotPoint(normal, [
      before.x - bottomCenter[0],
      before.y - bottomCenter[1],
      before.z - bottomCenter[2]
    ]);
    const moved = after.x !== before.x || after.y !== before.y || after.z !== before.z;
    const amount = moved ? dotPoint(normal, [after.x - before.x, after.y - before.y, after.z - before.z]) : after.height;
    const span = start + amount;
    if (span < 1e-3) return null;
    const loop = previewMesh({ ...bottom, height: 0 }).vertices;
    const solid = polygonSolidPieces(loop, bottom, before.solid_id, normal.map((value) => value * span));
    if (!solid) return null;
    const removed = objects().filter((item) => item.solid_id === before.solid_id && item.id !== bottom.id);
    return batch(removed, solid.pieces, [solid.top.id]);
  }
  function loopPlaneKey(loop) {
    if (loop.length < 3) return null;
    const a = loop[0];
    let normal = null;
    for (let i = 1; i < loop.length - 1; i++) {
      const ab = [loop[i][0] - a[0], loop[i][1] - a[1], loop[i][2] - a[2]];
      const ac = [loop[i + 1][0] - a[0], loop[i + 1][1] - a[1], loop[i + 1][2] - a[2]];
      const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const length = Math.hypot(...n);
      if (length > 1e-9) {
        normal = n.map((value) => value / length);
        break;
      }
    }
    if (!normal) return null;
    if (normal.find((value) => Math.abs(value) > 1e-9) < 0) normal = normal.map((value) => -value);
    const key = normal.map((value) => Math.round(value * 1e4)).join(",") + ":" + Math.round(dotPoint(normal, a) * 1e4);
    return key;
  }
  function polygonFace(loop, template, name = template.name) {
    const face = QreaseeLine.polygonFromLoop(loop);
    if (!face) return null;
    return {
      ...template,
      id: identity(),
      name: name.slice(0, 64),
      shape: "polygon",
      ...face,
      height: 0,
      rotation: 0,
      profile: { ...face.profile, inferred: false },
      solid_id: null,
      surface_role: null,
      opening_id: null,
      opening_origin: null,
      wall_axis: null
    };
  }
  function placePlanarFace(object) {
    const loop = previewMesh({ ...object, height: 0 }).vertices;
    const key = loopPlaneKey(loop);
    if (!key) return addObject(object, false);
    const candidates = [];
    for (const item of objects()) {
      if (item.id === object.id || item.height !== 0 || item.solid_id || item.opening_id || state.inside || targetId(item) !== item.id || !["rectangle", "circle", "polygon"].includes(item.shape)) continue;
      const shapeLoop = previewMesh({ ...item, height: 0 }).vertices;
      if (loopPlaneKey(shapeLoop) !== key) continue;
      const pair = QreaseeLine.splitOverlappingLoops(loop, shapeLoop);
      if (pair?.intersection.length) candidates.push({ object: item, loop: shapeLoop, pair });
    }
    if (!candidates.length) return addObject(object, false);
    let remaining = [loop];
    for (const candidate of candidates) {
      const next = [];
      for (const region of remaining) {
        const pair = QreaseeLine.splitOverlappingLoops(region, candidate.loop);
        if (!pair) next.push(region);
        else next.push(...pair.first);
      }
      remaining = next;
    }
    const after = [];
    for (const candidate of candidates) {
      candidate.pair.second.forEach((piece, index) => {
        const face = polygonFace(piece, candidate.object);
        if (face) {
          if (index === 0) face.id = candidate.object.id;
          after.push(face);
        }
      });
      candidate.pair.intersection.forEach((piece) => {
        const face = polygonFace(piece, object, "Irisan " + object.name);
        if (face) after.push(face);
      });
    }
    remaining.forEach((piece) => {
      const face = polygonFace(piece, object);
      if (face) after.push(face);
    });
    if (!after.length) return addObject(object, false);
    return batch(candidates.map((candidate) => candidate.object), after, []);
  }
  function insertRectangle(object, host) {
    const plainHost = !host || !host.solid_id && host.height === 0;
    if (!object.wall_axis && !state.inside && plainHost) return placePlanarFace(object);
    if (!host || targetId(host) !== host.id || state.inside !== (host.container?.id ?? null))
      return addObject(object, false);
    if (host.height === 0 && !host.solid_id) {
      const pair = QreaseeLine.splitRectanglePair(host, object);
      if (!pair) return addObject(object, false);
      const container = host.container ?? object.container ?? null;
      const hostPieces = pair.host.map((geometry, index) => ({
        ...host,
        ...geometry,
        id: index === 0 ? host.id : identity(),
        name: index === 0 ? host.name : "Bidang tepi",
        soft_edges: true
      }));
      const childPieces = pair.child.map((geometry, index) => ({
        ...object,
        ...geometry,
        container,
        id: identity(),
        name: index === 0 ? object.name : "Bidang tepi"
      }));
      const intersection = {
        ...object,
        ...pair.intersection,
        container,
        id: object.id,
        name: pair.child.length ? "Bidang potong" : object.name
      };
      return batch([host], [...hostPieces, ...childPieces, intersection], []);
    }
    let surface = host, others = [];
    if (host.height > 0) {
      const shell = shellFromObject(host, host);
      if (!shell) return addObject(object, false);
      surface = shell.top;
      others = shell.pieces.filter((part) => part.id !== surface.id);
    }
    if (surface.height !== 0) return addObject(object, false);
    if (surface.solid_id && ["top", "bottom"].includes(surface.surface_role) && (surface.shape === "circle" || surface.shape === "polygon")) {
      const inner2 = {
        ...object,
        container: surface.container ?? null,
        solid_id: surface.solid_id,
        surface_role: surface.surface_role,
        opening_id: identity(),
        opening_origin: [object.x, object.y, object.z]
      };
      return batch([], [inner2], []);
    }
    const strips = QreaseeLine.splitRectangle(surface, object);
    if (!strips) return addObject(object, false);
    const pieces = strips.map((geometry, index) => ({
      ...surface,
      ...geometry,
      id: index === 0 ? surface.id : identity(),
      name: index === 0 ? surface.name : "Bidang tepi",
      soft_edges: true,
      ...surface.profile ? { profile: null } : {}
    }));
    const inner = {
      ...object,
      container: surface.container ?? null,
      ...surface.solid_id ? {
        solid_id: surface.solid_id,
        surface_role: surface.surface_role,
        opening_id: identity(),
        opening_origin: [object.x, object.y, object.z]
      } : {}
    };
    return batch([host], [...others, ...pieces, inner], []);
  }
  function openingProjection(face, bottom) {
    const normal = surfaceNormal(face);
    const distance = normal.reduce((sum, value, i) => sum + value * (surfaceCenter(bottom)[i] - surfaceCenter(face)[i]), 0);
    return shiftSurface({ ...face, height: 0 }, normal.map((value) => value * distance));
  }
  function perimeterVertices(object) {
    return previewMesh({ ...object, height: 0 }).vertices;
  }
  function collinearOverlap(a, b, c, d) {
    const ab = b.map((value, index) => value - a[index]);
    const length = Math.hypot(...ab);
    if (length < 1e-9) return null;
    const direction = ab.map((value) => value / length);
    const project = (point) => {
      const offset = point.map((value, index) => value - a[index]);
      const along = dotPoint(offset, direction);
      const closest = a.map((value, index) => value + direction[index] * along);
      return { along, distance: Math.hypot(...point.map((value, index) => value - closest[index])) };
    };
    const first = project(c), second = project(d);
    if (first.distance > 1e-4 || second.distance > 1e-4) return null;
    const start = Math.max(0, Math.min(first.along, second.along));
    const end = Math.min(length, Math.max(first.along, second.along));
    if (end - start < 1e-4) return null;
    return [
      a.map((value, index) => value + direction[index] * start),
      a.map((value, index) => value + direction[index] * end)
    ];
  }
  function boundaryOverlapSegments(first, second) {
    const a = perimeterVertices(first), b = perimeterVertices(second);
    const segments = [];
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
      const overlap = collinearOverlap(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length]);
      if (overlap) segments.push(overlap);
    }
    return segments;
  }
  function trimEdgeLines(segments) {
    if (!segments.length) return { removed: [], added: [] };
    const removed = [], added = [];
    for (const line of objects().filter((object) => object.shape === "line" && object.surface_role === "edge")) {
      const points = previewMesh(line).vertices;
      if (points.length < 2) continue;
      const a = points[0], b = points[1];
      const length = Math.hypot(...b.map((value, index) => value - a[index]));
      if (length < 1e-9) continue;
      const direction = b.map((value, index) => value - a[index]).map((value) => value / length);
      const cuts = [];
      for (const segment of segments) {
        const overlap = collinearOverlap(a, b, segment[0], segment[1]);
        if (!overlap) continue;
        const start = dotPoint(overlap[0].map((value, index) => value - a[index]), direction);
        const end = dotPoint(overlap[1].map((value, index) => value - a[index]), direction);
        cuts.push([Math.max(0, Math.min(start, end)), Math.min(length, Math.max(start, end))]);
      }
      if (!cuts.length) continue;
      cuts.sort((first, second) => first[0] - second[0]);
      const merged = [];
      for (const interval of cuts) {
        const last = merged[merged.length - 1];
        if (last && interval[0] <= last[1] + 1e-4) last[1] = Math.max(last[1], interval[1]);
        else merged.push([...interval]);
      }
      const parts = [];
      let cursor = 0;
      for (const [start, end] of merged) {
        if (start - cursor > 1e-4) parts.push([cursor, start]);
        cursor = Math.max(cursor, end);
      }
      if (length - cursor > 1e-4) parts.push([cursor, length]);
      removed.push(line);
      parts.forEach(([start, end], index) => {
        const piece = lineObject(
          /** @type {QreaseePoint} */
          a.map((value, axis) => value + direction[axis] * start),
          /** @type {QreaseePoint} */
          a.map((value, axis) => value + direction[axis] * end),
          line.name
        );
        if (!piece) return;
        added.push({
          ...piece,
          id: index === 0 ? line.id : identity(),
          container: line.container ?? null,
          color: line.color,
          solid_id: line.solid_id,
          surface_role: "edge",
          hidden: line.hidden,
          soft_edges: line.soft_edges,
          hide_edges: line.hide_edges
        });
      });
    }
    return { removed, added };
  }
  function trimAdjacentWalls(face, walls, excludedIds, skipLines = false) {
    const removed = [], added = [], kept = [], cuts = [];
    const used = new Set(excludedIds || []);
    for (const wall of walls) {
      let best = null, bestPieces = null, bestArea = 0;
      for (const candidate of objects()) {
        if (used.has(candidate.id) || candidate.shape !== "rectangle" || candidate.solid_id !== face.solid_id || candidate.opening_id || !["top", "bottom", "side"].includes(candidate.surface_role)) continue;
        const pieces = QreaseeLine.splitRectangle(candidate, wall);
        if (!pieces) continue;
        const area = candidate.width * candidate.depth - pieces.reduce((sum, piece) => sum + piece.width * piece.depth, 0);
        if (area <= 1e-6 || area <= bestArea) continue;
        best = candidate;
        bestPieces = pieces;
        bestArea = area;
      }
      if (!best) {
        if (!adjacentBoundaryBase(wall, face.solid_id)) kept.push(wall);
        continue;
      }
      used.add(best.id);
      removed.push(best);
      bestPieces.forEach((geometry, index) => added.push({
        ...best,
        ...geometry,
        id: index === 0 ? best.id : identity(),
        name: index === 0 ? best.name : "Bidang tepi",
        soft_edges: true
      }));
      cuts.push(...boundaryOverlapSegments(best, wall));
    }
    const lineTrim = skipLines ? { removed: [], added: [] } : trimEdgeLines(cuts);
    removed.push(...lineTrim.removed);
    added.push(...lineTrim.added);
    return { removed, added, walls: kept };
  }
  function uniqueObjects(items) {
    const map = /* @__PURE__ */ new Map();
    for (const item of items) if (item && !map.has(item.id)) map.set(item.id, item);
    return [...map.values()];
  }
  function samePlaneObjects(first, second) {
    const a = faceFrame(first), b = faceFrame(second);
    return Math.abs(dotPoint(a.n, b.n)) > 0.9999 && Math.abs(dotPoint(a.n, [second.x - first.x, second.y - first.y, second.z - first.z])) < 1e-4;
  }
  function adjacentBoundaryBase(wall, solidId) {
    for (const object of objects()) {
      if (object.id === wall.id || object.shape !== "rectangle" || object.opening_id || object.solid_id !== solidId || !["top", "bottom", "side"].includes(object.surface_role)) continue;
      if (samePlaneObjects(object, wall)) return object;
    }
    return null;
  }
  function patchFace(base, geometry) {
    return {
      ...base,
      ...geometry,
      id: identity(),
      name: "Bidang tepi",
      shape: "rectangle",
      height: 0,
      soft_edges: true,
      opening_id: null,
      opening_origin: null,
      color: base.color,
      material: base.material ?? null,
      surface_role: base.surface_role,
      rotation: base.rotation,
      wall_axis: base.wall_axis ?? null,
      plane_u: base.plane_u ?? null,
      plane_v: base.plane_v ?? null,
      profile: base.profile ?? null
    };
  }
  function restoreAdjacentWalls(restored, oldWalls, newWalls, restoreLines) {
    const added = [];
    for (let index = 0; index < oldWalls.length; index++) {
      const oldWall = oldWalls[index];
      const base = adjacentBoundaryBase(oldWall, oldWall.solid_id);
      if (!base) continue;
      const newWall = newWalls?.[index];
      let pieces;
      if (!newWall) pieces = [oldWall];
      else {
        pieces = QreaseeLine.splitRectangle(oldWall, newWall);
        if (pieces === null) continue;
      }
      for (const geometry of pieces) added.push(patchFace(base, geometry));
      if (restoreLines) {
        for (const segment of boundaryOverlapSegments(oldWall, restored)) {
          const line = lineObject(segment[0], segment[1], "Tepi");
          if (line) added.push({
            ...line,
            id: identity(),
            solid_id: base.solid_id,
            surface_role: "edge",
            container: base.container ?? null,
            color: base.color
          });
        }
      }
    }
    return added;
  }
  function pullPreview(before, after) {
    if (!(before.solid_id && before.opening_id && ["top", "side", "pocket"].includes(before.surface_role))) return null;
    const normal = surfaceNormal(before);
    const moved = after.x !== before.x || after.y !== before.y || after.z !== before.z;
    const amount = moved ? dotPoint([after.x - before.x, after.y - before.y, after.z - before.z], normal) : after.height;
    if (before.surface_role === "side" && amount > 1e-3) return null;
    const origin = before.opening_origin ?? surfaceCenter(before);
    const base = surfaceCenter(after);
    const target = moved ? base : base.map((value, index) => value + normal[index] * after.height);
    const targetOffset = dotPoint(normal, target.map((value, index) => value - origin[index]));
    const point = targetOffset >= -1e-3 ? origin : target;
    const flat = { ...after, x: point[0], y: point[1], z: point[2], height: 0 };
    const extra = targetOffset >= -1e-3 ? [] : trimAdjacentWalls(
      flat,
      connectionFaces(flat, origin, before.solid_id, before.opening_id, origin),
      /* @__PURE__ */ new Set([before.id, flat.id]),
      true
    ).walls;
    const hidden = /* @__PURE__ */ new Set();
    for (const item of objects())
      if (item.id !== before.id && item.opening_id && item.opening_id === before.opening_id)
        hidden.add(item.id);
    return { hidden, update: flat, extra };
  }
  function openingHostPieces(face, origin) {
    const normal = surfaceNormal(face), offset = dotPoint(normal, origin);
    return objects().filter((item) => item.id !== face.id && item.solid_id === face.solid_id && item.surface_role === "side" && !item.opening_id && Math.abs(dotPoint(surfaceNormal(item), normal) - 1) < 1e-4 && Math.abs(dotPoint(normal, [item.x, item.y, item.z]) - offset) < 1e-4);
  }
  function cutOpening(face, bottom, origin) {
    const projected = openingProjection(face, bottom);
    const bottomStrips = QreaseeLine.splitRectangle(bottom, projected);
    if (!bottomStrips) return false;
    const oldOpening = objects().filter((item) => item.opening_id === face.opening_id && item.id !== face.id);
    const pieces = bottomStrips.map((geometry, index) => ({
      ...bottom,
      ...geometry,
      id: index === 0 ? bottom.id : identity(),
      name: index === 0 ? bottom.name : "Bidang bawah"
    }));
    const walls = connectionFaces(projected, origin, face.solid_id, face.opening_id, origin);
    const hostPieces = openingHostPieces(face, origin);
    const trim = trimAdjacentWalls(face, walls, /* @__PURE__ */ new Set([
      face.id,
      bottom.id,
      ...oldOpening.map((item) => item.id),
      ...hostPieces.map((item) => item.id)
    ]));
    return batch(
      uniqueObjects([face, bottom, ...oldOpening, ...hostPieces, ...trim.removed]),
      uniqueObjects([...pieces, ...trim.walls, ...trim.added, ...hostPieces]),
      []
    );
  }
  function pocketOpening(face, bottom, target, origin) {
    const oldOpening = objects().filter((item) => item.opening_id === face.opening_id && item.id !== face.id);
    const normal = surfaceNormal(face);
    const offset = normal.reduce((sum, value, i) => sum + value * (target[i] - origin[i]), 0);
    const opposite = normal.reduce((sum, value, i) => sum + value * (surfaceCenter(bottom)[i] - origin[i]), 0);
    const hostPieces = openingHostPieces(face, origin);
    if (offset >= -1e-3) {
      const restored = {
        ...face,
        x: origin[0],
        y: origin[1],
        z: origin[2],
        height: 0,
        surface_role: face.wall_axis ? "side" : "top",
        opening_id: null,
        opening_origin: null
      };
      const oldWalls2 = connectionFaces(face, origin, face.solid_id, face.opening_id, origin);
      const patches2 = restoreAdjacentWalls(restored, oldWalls2, [], true);
      return batch(
        uniqueObjects([face, ...oldOpening, ...hostPieces]),
        uniqueObjects([
          restored,
          ...patches2,
          ...hostPieces.map((item) => ({ ...item, hide_edges: false }))
        ]),
        [restored.id]
      );
    }
    if (offset <= opposite + 1e-3) return cutOpening(face, bottom, origin);
    const floor = {
      ...face,
      x: target[0],
      y: target[1],
      z: target[2],
      height: 0,
      surface_role: "pocket",
      opening_origin: origin
    };
    const oldWalls = connectionFaces(face, origin, face.solid_id, face.opening_id, origin);
    const walls = connectionFaces(floor, origin, face.solid_id, face.opening_id, origin);
    const patches = restoreAdjacentWalls(floor, oldWalls, walls, false);
    const trim = trimAdjacentWalls(face, walls, /* @__PURE__ */ new Set([
      face.id,
      floor.id,
      bottom.id,
      ...oldOpening.map((item) => item.id),
      ...hostPieces.map((item) => item.id)
    ]));
    return batch(
      uniqueObjects([face, ...oldOpening, ...hostPieces, ...trim.removed]),
      uniqueObjects([floor, ...trim.walls, ...trim.added, ...patches, ...hostPieces]),
      [floor.id]
    );
  }
  function shellFromCircle(source, extruded) {
    if (!(extruded.height > 1e-3)) return null;
    const solidId = identity(), normal = surfaceNormal(source);
    const origin = [extruded.x, extruded.y, extruded.z];
    const target = origin.map((value, i) => value + normal[i] * extruded.height);
    const base = { ...source, height: 0, solid_id: solidId, opening_id: null, opening_origin: null };
    const bottom = { ...base, x: origin[0], y: origin[1], z: origin[2], surface_role: "bottom", name: "Bidang bawah" };
    const top = { ...base, id: identity(), x: target[0], y: target[1], z: target[2], surface_role: "top", name: "Bidang atas" };
    const side = {
      ...base,
      id: identity(),
      x: origin[0],
      y: origin[1],
      z: origin[2],
      height: extruded.height,
      surface_role: "side",
      name: "Sisi silinder"
    };
    return { bottom, top, side, pieces: [bottom, top, side] };
  }
  function pullCircleTop(before, after) {
    const side = objects().find((item) => item.solid_id === before.solid_id && item.surface_role === "side" && item.shape === "circle");
    const bottom = objects().find((item) => item.solid_id === before.solid_id && item.surface_role === "bottom");
    if (!side || !bottom) return null;
    const normal = surfaceNormal(before);
    const center = [before.x, before.y, before.z];
    const moved = after.x !== before.x || after.y !== before.y || after.z !== before.z;
    const amount = moved ? -after.height : after.height;
    const target = center.map((value, i) => value + normal[i] * amount);
    const base = [bottom.x, bottom.y, bottom.z];
    const span = Math.max(1e-3, normal.reduce((sum, value, i) => sum + value * (target[i] - base[i]), 0));
    const top = base.map((value, i) => value + normal[i] * span);
    const newSide = { ...side, x: base[0], y: base[1], z: base[2], height: span };
    const newTop = { ...before, x: top[0], y: top[1], z: top[2], height: 0 };
    return { top: newTop, side: newSide, previous: side };
  }
  function rebuildRectangleSolid(before, after) {
    const solidId = before.solid_id;
    if (!solidId) return null;
    const all = objects().filter((item) => item.solid_id === solidId);
    const bottoms = all.filter((item) => item.surface_role === "bottom" && item.shape === "rectangle");
    const tops = all.filter((item) => item.surface_role === "top" && item.shape === "rectangle");
    if (bottoms.length !== 1 || tops.length !== 1 || all.some((item) => item.opening_id)) return null;
    const bottom = bottoms[0], top = tops[0];
    const { u, v, n } = faceFrame(bottom);
    let origin = [bottom.x, bottom.y, bottom.z];
    let width = bottom.width, depth = bottom.depth;
    let height = dotPoint([top.x - origin[0], top.y - origin[1], top.z - origin[2]], n);
    if (!(height > 1e-3)) return null;
    const moved = after.x !== before.x || after.y !== before.y || after.z !== before.z;
    if (before.surface_role === "top") {
      const center = [before.x, before.y, before.z];
      const amount = moved ? -after.height : after.height;
      const target = center.map((value, i) => value + n[i] * amount);
      height = Math.max(1e-3, dotPoint([target[0] - origin[0], target[1] - origin[1], target[2] - origin[2]], n));
    } else if (before.surface_role === "side") {
      const normal = surfaceNormal(before);
      const amount = moved ? dotPoint([after.x - before.x, after.y - before.y, after.z - before.z], normal) : after.height;
      const alongU = dotPoint(normal, u), alongV = dotPoint(normal, v);
      if (Math.abs(alongU) > 0.999) {
        const next = Math.max(2e-3, width + amount), applied = next - width;
        origin = origin.map((value, i) => value + normal[i] * applied / 2);
        width = next;
      } else if (Math.abs(alongV) > 0.999) {
        const next = Math.max(2e-3, depth + amount), applied = next - depth;
        origin = origin.map((value, i) => value + normal[i] * applied / 2);
        depth = next;
      } else return null;
    } else return null;
    const topCenter = origin.map((value, i) => value + n[i] * height);
    const bottomNext = {
      ...bottom,
      x: origin[0],
      y: origin[1],
      z: origin[2],
      width,
      depth,
      height: 0,
      solid_id: solidId,
      surface_role: "bottom",
      opening_id: null,
      opening_origin: null
    };
    const topNext = {
      ...top,
      x: topCenter[0],
      y: topCenter[1],
      z: topCenter[2],
      width,
      depth,
      height: 0,
      solid_id: solidId,
      surface_role: "top",
      opening_id: null,
      opening_origin: null
    };
    const parts = connectionFaces(bottomNext, topCenter, solidId);
    const oldSides = all.filter((item) => item.surface_role === "side");
    const newSides = parts.filter((item) => item.surface_role === "side");
    newSides.forEach((side, index) => {
      const old = oldSides[index];
      if (old) {
        side.id = old.id;
        side.name = old.name;
        side.color = old.color;
        if (old.hide_edges) side.hide_edges = true;
      }
    });
    const quietSolid = all.some((item) => item.hide_edges);
    const visibleParts = quietSolid ? parts.filter((item) => item.surface_role !== "edge") : parts;
    const selected = before.surface_role === "top" ? topNext.id : newSides[oldSides.findIndex((item) => item.id === before.id)]?.id ?? before.id;
    return { before: all, after: [bottomNext, topNext, ...visibleParts], selected };
  }
  function commitPull(before, after) {
    if (before.solid_id && before.opening_id && before.surface_role === "side" && before.shape === "rectangle") {
      const normal = surfaceNormal(before);
      const moved = after.x !== before.x || after.y !== before.y || after.z !== before.z;
      const amount = moved ? dotPoint([after.x - before.x, after.y - before.y, after.z - before.z], normal) : after.height;
      if (amount > 1e-3) {
        const clean = { ...before, solid_id: null, surface_role: null, opening_id: null, opening_origin: null };
        const extruded = {
          ...after,
          solid_id: null,
          surface_role: null,
          opening_id: null,
          opening_origin: null,
          height: Math.max(1e-3, amount)
        };
        const shell = shellFromObject(clean, extruded);
        if (shell) {
          const planePoint = [before.x, before.y, before.z];
          const planeOffset = dotPoint(normal, planePoint);
          const hostPieces = objects().filter((item) => item.id !== before.id && item.solid_id === before.solid_id && item.surface_role === "side" && Math.abs(dotPoint(surfaceNormal(item), normal) - 1) < 1e-4 && Math.abs(dotPoint(normal, [item.x, item.y, item.z]) - planeOffset) < 1e-4);
          const mergedHost = hostPieces.map((item) => ({ ...item, hide_edges: true }));
          const pieces = shell.pieces.filter((piece) => piece.surface_role !== "edge").map((piece) => piece.surface_role === "side" || piece.surface_role === "bottom" ? { ...piece, hide_edges: true } : piece);
          return batch([before, ...hostPieces], [...pieces, ...mergedHost], [shell.top.id]);
        }
      }
    }
    if (before.solid_id && before.opening_id && ["top", "side", "pocket"].includes(before.surface_role)) {
      const origin = before.opening_origin ?? surfaceCenter(before), normal = surfaceNormal(before);
      const sideOpening = before.surface_role === "side" || before.surface_role === "pocket" && Boolean(before.wall_axis);
      const bottom = sideOpening ? objects().find((item) => item.id !== before.id && item.solid_id === before.solid_id && item.surface_role === "side" && item.shape === "rectangle" && dotPoint(surfaceNormal(item), normal) < -0.999 && QreaseeLine.splitRectangle(item, openingProjection(before, item))) : objects().find((item) => item.solid_id === before.solid_id && item.surface_role === "bottom" && item.shape === "rectangle" && QreaseeLine.splitRectangle(item, openingProjection(before, item)));
      const base = surfaceCenter(after);
      const moved = after.x !== before.x || after.y !== before.y || after.z !== before.z;
      const target = moved ? base : base.map((value, i) => value + normal[i] * after.height);
      const targetOffset = normal.reduce((sum, value, i) => sum + value * (target[i] - origin[i]), 0);
      if (bottom && (targetOffset < -1e-3 || before.surface_role === "pocket"))
        return pocketOpening(before, bottom, target, origin);
    }
    if (before.solid_id && before.shape === "polygon" && before.surface_role === "top") {
      const rebuilt = rebuildPolygonSolid(before, after);
      if (rebuilt) return rebuilt;
    }
    if (before.shape === "polygon" && !before.solid_id && after.height > 1e-3) {
      const shell = shellFromPolygon(before, after);
      if (shell) return batch([before], shell.pieces, [shell.top.id]);
    }
    if (before.solid_id && before.shape === "rectangle" && (before.surface_role === "top" || before.surface_role === "side")) {
      const rebuilt = rebuildRectangleSolid(before, after);
      if (rebuilt) return batch(rebuilt.before, rebuilt.after, [rebuilt.selected]);
      showStatus("Sisi balok ini belum dapat ditarik karena memiliki bukaan.");
      return Promise.resolve(false);
    }
    if (before.solid_id && before.surface_role === "top" && before.shape === "circle") {
      const pull = pullCircleTop(before, after);
      if (pull) return batch([before, pull.previous], [pull.top, pull.side], [pull.top.id]);
    }
    if (before.shape === "circle" && !before.solid_id && after.height > 1e-3) {
      const shell = shellFromCircle(before, after);
      if (shell) return batch([before], shell.pieces, [shell.top.id]);
    }
    if (before.shape === "rectangle" && after.height > 1e-3) {
      const shell = shellFromObject(before, after);
      if (shell) return batch([before], shell.pieces, [shell.top.id]);
    }
    return edit(before, after);
  }
  function openingThroughOffset(face) {
    if (!face?.solid_id || !face.opening_id || !["top", "side", "pocket"].includes(face.surface_role))
      return null;
    const origin = face.opening_origin ?? surfaceCenter(face);
    const normal = surfaceNormal(face);
    const sideOpening = face.surface_role === "side" || face.surface_role === "pocket" && Boolean(face.wall_axis);
    const bottom = sideOpening ? objects().find((item) => item.id !== face.id && item.solid_id === face.solid_id && item.surface_role === "side" && item.shape === "rectangle" && dotPoint(surfaceNormal(item), normal) < -0.999 && QreaseeLine.splitRectangle(item, openingProjection(face, item))) : objects().find((item) => item.solid_id === face.solid_id && item.surface_role === "bottom" && item.shape === "rectangle" && QreaseeLine.splitRectangle(item, openingProjection(face, item)));
    if (!bottom) return null;
    return normal.reduce((sum, value, i) => sum + value * (surfaceCenter(bottom)[i] - origin[i]), 0);
  }
  function capMeshWithHole(cap, holeLoop, solidId) {
    const outer = previewMesh({ ...cap, height: 0 }).vertices;
    if (outer.length < 3 || holeLoop.length < 3) return null;
    const z = outer[0][2];
    if (!Number.isFinite(z) || outer.some((point) => Math.abs(point[2] - z) > 1e-5) || holeLoop.some((point) => Math.abs(point[2] - z) > 1e-5)) return null;
    const center = [cap.x, cap.y, cap.z];
    const outerRing = (
      /** @type {[number,number][]} */
      outer.map((point) => [point[0] - center[0], point[1] - center[1]])
    );
    const holeRing = (
      /** @type {[number,number][]} */
      holeLoop.map((point) => [point[0] - center[0], point[1] - center[1]])
    );
    const faces = QreaseeLine.triangulateWithHoles(outerRing, [holeRing]);
    if (!faces.length) return null;
    const vertices = [...outer, ...holeLoop].map((point) => [
      point[0] - center[0],
      point[1] - center[1],
      point[2] - center[2]
    ]);
    return {
      ...cap,
      id: identity(),
      shape: "mesh",
      x: center[0],
      y: center[1],
      z: center[2],
      width: cap.width,
      depth: cap.depth,
      height: 0,
      rotation: 0,
      geometry: { vertices, faces },
      hide_edges: true,
      solid_id: solidId,
      surface_role: cap.surface_role,
      opening_id: null,
      opening_origin: null,
      plane_u: null,
      plane_v: null,
      profile: null,
      wall_axis: null
    };
  }
  function capRimLines(cap, loop, solidId) {
    const lines = [];
    for (let index = 0; index < loop.length; index++) {
      const line = lineObject(loop[index], loop[(index + 1) % loop.length], "Tepi");
      if (line) lines.push({
        ...line,
        color: cap.color,
        container: cap.container ?? null,
        solid_id: solidId,
        surface_role: "edge"
      });
    }
    return lines;
  }
  function capOpeningPair(face) {
    if (!face?.solid_id || !face.opening_id || !["top", "bottom"].includes(face.surface_role))
      return null;
    const host = objects().find((item) => item.id !== face.id && item.solid_id === face.solid_id && item.surface_role === face.surface_role && item.height === 0 && (item.shape === "circle" || item.shape === "polygon"));
    if (!host) return null;
    const otherRole = face.surface_role === "top" ? "bottom" : "top";
    const opposite = objects().find((item) => item.solid_id === face.solid_id && item.surface_role === otherRole && item.height === 0 && (item.shape === "circle" || item.shape === "polygon"));
    return opposite ? { host, opposite } : null;
  }
  function cutCapThroughOpening(face, host, opposite) {
    const hostLoop = previewMesh({ ...face, height: 0 }).vertices;
    const oppositeLoop = previewMesh(openingProjection(face, opposite)).vertices;
    const hostMesh = capMeshWithHole(host, hostLoop, face.solid_id);
    const oppositeMesh = capMeshWithHole(opposite, oppositeLoop, face.solid_id);
    if (!hostMesh || !oppositeMesh) return false;
    const walls = connectionFaces(
      face,
      surfaceCenter(opposite),
      face.solid_id,
      face.opening_id,
      face.opening_origin ?? surfaceCenter(face)
    );
    const hostOuter = previewMesh({ ...host, height: 0 }).vertices;
    const oppositeOuter = previewMesh({ ...opposite, height: 0 }).vertices;
    const oldOpening = objects().filter((item) => item.opening_id === face.opening_id && item.id !== face.id);
    return batch(
      [host, opposite, face, ...oldOpening],
      [
        hostMesh,
        oppositeMesh,
        ...walls,
        ...capRimLines(host, hostLoop, face.solid_id),
        ...capRimLines(opposite, oppositeLoop, face.solid_id),
        ...capRimLines(host, hostOuter, face.solid_id),
        ...capRimLines(opposite, oppositeOuter, face.solid_id)
      ],
      []
    );
  }
  function pushThroughOpening(face) {
    const pair = capOpeningPair(face);
    if (pair) {
      state.drawPending = null;
      state.drag = null;
      state.linePress = null;
      state.inference = null;
      state.selected.delete(face.id);
      const result2 = cutCapThroughOpening(face, pair.host, pair.opposite);
      if (!result2) {
        showStatus("Bukaan belum dapat dipotong pada tutup solid ini.");
        return false;
      }
      if (typeof result2.then === "function")
        result2.then((saved) => {
          if (saved) showStatus("Bukaan menembus balok dibuat.");
        });
      else showStatus("Bukaan menembus balok dibuat.");
      return true;
    }
    const opposite = openingThroughOffset(face);
    if (opposite === null || opposite >= -1e-3) return false;
    const origin = face.opening_origin ?? surfaceCenter(face);
    const normal = surfaceNormal(face);
    const target = origin.map((value, i) => value + normal[i] * (opposite - 2e-3));
    state.drawPending = null;
    state.drag = null;
    state.linePress = null;
    state.inference = null;
    state.selected.delete(face.id);
    const result = commitPull(face, { ...face, x: target[0], y: target[1], z: target[2], height: 0 });
    if (result && typeof result.then === "function")
      result.then((saved) => {
        if (saved) showStatus("Bukaan menembus balok dibuat.");
      });
    else if (result) showStatus("Bukaan menembus balok dibuat.");
    return true;
  }
  function enterContainer(id) {
    if (!members(id).length) return;
    state.inside = id;
    state.selected.clear();
    refresh();
  }
  $("#edit-container").onclick = () => enterContainer(onlySelected());
  function exitContainer() {
    const id = state.inside;
    state.inside = null;
    state.selected = new Set(id ? [id] : []);
    refresh();
  }
  $("#exit-container").onclick = exitContainer;
  $("#remove-container").onclick = removeObject;
  $("#explode-container").onclick = () => {
    const before = members(onlySelected());
    if (before.length) batch(before, before.map((object) => ({ ...object, container: null })), before.map((object) => object.id));
  };
  $("#copy-container").onclick = () => {
    const source = members(onlySelected());
    if (!source.length) return;
    const id = identity();
    const offset = Math.max(0.5, Math.max(...source.map((o) => o.x + Math.max(Math.abs(o.width), Math.abs(o.depth)) / 2)) - Math.min(...source.map((o) => o.x - Math.max(Math.abs(o.width), Math.abs(o.depth)) / 2)) + 0.5);
    batch([], source.map((object) => ({
      ...object,
      id: identity(),
      x: object.x + offset,
      container: { ...object.container, id }
    })), [id]);
  };
  function createContainer(component) {
    const sources = objects().filter((object) => state.selected.has(object.id) && !object.container);
    if (!sources.length) return;
    const name = component ? "Component" : "Group";
    $("#create-title").textContent = "Buat " + name;
    $("#container-name").value = name;
    const dialog = $("#container-dialog");
    dialog.showModal();
    $("#container-name").select();
    $("#container-form").onsubmit = (event) => {
      event.preventDefault();
      const label = $("#container-name").value.trim();
      if (!label) return;
      const id = identity(), definition = component ? identity() : null;
      dialog.close();
      batch(sources, sources.map((object) => ({ ...object, container: { id, name: label, definition, slot: definition ? identity() : null } })), [id]);
    };
  }
  $("#cancel-container").onclick = () => $("#container-dialog").close();
  $("#object-form").oninput = (event) => {
    event.currentTarget.dataset.dirty = "yes";
  };
  $("#object-form").onsubmit = (event) => {
    event.preventDefault();
    if (!objectBaseline) return;
    const values = (
      /** @type {Record<string, any>} */
      Object.fromEntries(new FormData(event.currentTarget))
    );
    for (const field of lengthFields) values[field] = Number(values[field]) / unitFactors[displayUnit];
    values.rotation = Number(values.rotation);
    edit(objectBaseline, { ...objectBaseline, ...values });
  };
  $("#sheet-form").oninput = (event) => {
    event.currentTarget.dataset.dirty = "yes";
  };
  $("#sheet-form").onsubmit = (event) => {
    event.preventDefault();
    if (!sheetBaseline) return;
    const values = (
      /** @type {Record<string, any>} */
      Object.fromEntries(new FormData(event.currentTarget))
    );
    if (!state.canManageShare) values.title = sheetBaseline.title;
    values.scale = Number(values.scale);
    values.cut_height = Number(values.cut_height) / unitFactors[displayUnit];
    edit(sheetBaseline, { ...sheetBaseline, ...values }, "sheet");
  };
  $("#new-project").onclick = () => {
    $("#file-menu").open = false;
    openRoom(true);
  };
  $("#demo-project").onclick = () => {
    $("#file-menu").open = false;
    openRoom(false);
  };
  $("#all-projects").onclick = () => {
    $("#file-menu").open = false;
    showProjectHome();
  };
  $("#home-new").onclick = () => {
    $("#home-message").textContent = "Membuat proyek\u2026";
    openRoom(true);
  };
  $("#home-example").onclick = () => {
    $("#home-message").textContent = "Membuka contoh\u2026";
    openRoom(false);
  };
  $("#home-theme").onclick = () => $("#theme-toggle").click();
  $("#share").onclick = () => {
    if (!state.room) return;
    renderShareDialog();
    $("#share-feedback").textContent = "";
    $("#share-dialog").showModal();
  };
  $("#share-role").onchange = (event) => {
    event.target.blur();
    changeShareRole(
      /** @type {HTMLSelectElement} */
      event.target.value
    );
  };
  $("#display-name").onchange = (event) => {
    state.name = String(event.target.value || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 32) || "Tamu";
    event.target.value = state.name;
    localStorage.setItem("qreasee-name", state.name);
    sync();
  };
  $("#copy-link").onclick = async () => {
    const input = $("#share-link");
    input.select();
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(input.value);
      else if (!document.execCommand("copy")) throw new Error("copy");
      $("#share-feedback").textContent = "Tautan disalin.";
    } catch {
      $("#share-feedback").textContent = "Tekan Ctrl+C untuk menyalin tautan yang dipilih.";
    }
  };
  $("#rename-project").onclick = () => {
    if (!state.doc || !state.canManageShare || !canEditModel()) return;
    const dialog = $("#rename-project-dialog");
    const input = $("#rename-project-name");
    input.value = state.doc.sheet.title;
    dialog.showModal();
    input.focus();
    input.select();
  };
  $("#rename-project-cancel").onclick = () => $("#rename-project-dialog").close();
  $("#rename-project-form").onsubmit = async (event) => {
    event.preventDefault();
    if (!state.doc || !state.canManageShare || !canEditModel()) return;
    const title = $("#rename-project-name").value.trim();
    if (!title || title.length > 80) return;
    const before = state.doc.sheet;
    const saved = await edit(before, { ...before, title }, "sheet");
    if (saved) $("#rename-project-dialog").close();
  };
  function download(extension, mime, body) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([body], { type: mime }));
    link.href = url;
    link.download = (state.doc.sheet.title.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "qreasee") + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
    $("#file-menu").open = false;
  }
  $("#export-json").onclick = () => {
    if (state.doc) download(".qreasee.json", "application/json", JSON.stringify(state.doc, null, 2));
  };
  for (const [quick, action] of [
    ["export-model-quick", "export-dwg"],
    ["export-layout-quick", "export-layout-dwg"],
    ["export-data-quick", "export-json"]
  ]) {
    $("#" + quick).onclick = () => {
      $("#export-quick-menu").open = false;
      $("#" + action).click();
    };
  }
  $("#export-obj").onclick = () => {
    if (!state.doc) return;
    let offset = 1;
    const output = ["# Qreasee \xB7 meters \xB7 Z up"];
    state.meshes.forEach((mesh, index) => {
      const object = state.doc.objects[index];
      output.push("o " + object.name.replace(/[^\p{L}\p{N}_-]+/gu, "_"));
      mesh.vertices.forEach((vertex) => output.push("v " + vertex.join(" ")));
      if (mesh.faces.length) mesh.faces.forEach((face) => output.push("f " + face.map((i) => i + offset).join(" ")));
      else output.push("l " + offset + " " + (offset + 1));
      offset += mesh.vertices.length;
    });
    download(".obj", "text/plain;charset=utf-8", output.join("\n") + "\n");
  };
  $("#export-dwg").onclick = async () => {
    if (!state.doc) return;
    const button = $("#export-dwg");
    button.disabled = true;
    try {
      const { exportDwg } = await import("./cad-export.js");
      const bytes = exportDwg(state.meshes);
      download(".dwg", "application/acad", bytes);
      showStatus("Model DWG berhasil diunduh.");
    } catch (error) {
      showStatus("Ekspor DWG gagal: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      button.disabled = false;
    }
  };
  $("#export-layout-dwg").onclick = async () => {
    if (!state.doc) return;
    const button = $("#export-layout-dwg");
    button.disabled = true;
    try {
      drawSheet();
      const { exportLayoutDwg } = await import("./cad-export.js");
      const bytes = exportLayoutDwg($("#sheet"));
      download("-layout.dwg", "application/acad", bytes);
      showStatus("Lembar Layout DWG berhasil diunduh.");
    } catch (error) {
      showStatus("Ekspor Layout DWG gagal: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      button.disabled = false;
    }
  };
  $("#import-skp").onclick = () => $("#skp-file").click();
  $("#import-skp-quick").onclick = () => {
    if (canEditModel() && !state.busy) $("#skp-file").click();
  };
  $("#skp-file").onchange = async (event) => {
    const input = (
      /** @type {HTMLInputElement} */
      event.target
    );
    const file = input.files?.[0];
    input.value = "";
    $("#file-menu").open = false;
    if (!file || !state.doc) return;
    const button = $("#import-skp");
    button.disabled = true;
    try {
      const { importSkp } = await import("./skp-import.js");
      const imported = importSkp(await file.arrayBuffer(), file.name);
      if (state.doc.objects.length + imported.length > 2e3) throw new Error("Ruang model melebihi batas 2000 objek.");
      if (JSON.stringify({ type: "batch", before: [], after: imported }).length > 2e6) throw new Error("Impor terlalu besar untuk satu perubahan kolaborasi.");
      const deadline = Date.now() + 6e3;
      while (state.busy && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 100));
      if (state.busy) throw new Error("Penyimpanan masih berjalan. Coba impor lagi sesaat lagi.");
      const saved = await batch([], imported, [imported[0].container.id]);
      if (saved) showStatus(`${imported.length} bagian SketchUp berhasil diimpor.`);
    } catch (error) {
      showStatus("Impor SKP gagal: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      button.disabled = false;
    }
  };
  function basis(yaw, pitch) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    return ([x, y, z]) => [cy * x + sy * y, sy * sp * x - cy * sp * y - cp * z, sy * cp * x - cy * cp * y + sp * z];
  }
  function cameraAxes() {
    if (camera.axes) return camera.axes;
    const project = basis(camera.yaw, camera.pitch);
    const columns = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(
      /** @param {QreaseePoint} axis */
      (axis) => project(axis)
    );
    camera.axes = [0, 1, 2].map((row) => columns.map((column) => column[row]));
    return camera.axes;
  }

  // web/studio/modeling-entry.js
  Object.assign(window, {
    renderTree,
    selectModelGrid,
    updateGrid,
    renameGrid,
    removeGrid,
    select,
    selectBox,
    selectConnected,
    toggleHideTarget,
    toggleHideSelection,
    removeObject,
    moveSources,
    movePreview,
    moveBaseZ,
    moveSupportZ,
    eraseLinesAt,
    eraseLinesAlong,
    eraseLineTargets,
    moveDestination,
    updateRotatePreview,
    commitRotate,
    applyRotateValue,
    offsetHostAt,
    offsetNormal,
    updateOffsetPreview,
    commitOffset,
    applyOffsetValue,
    addObject,
    addLineObject,
    surfaceNormal,
    surfaceCenter,
    dotPoint,
    offsetPoint,
    shiftSurface,
    placePlanarFace,
    insertRectangle,
    pullPreview,
    commitPull,
    pushThroughOpening,
    enterContainer,
    exitContainer,
    createContainer,
    download,
    basis,
    cameraAxes
  });
})();
(() => {
  // web/studio/renderer.js
  var RENDERER_CONTRACT_VERSION = 1;
  var RENDERER_STORAGE_KEY = "qreasee-renderer";
  var RENDERER_MODES = Object.freeze(["canvas", "webgl2", "auto"]);
  var registry = /* @__PURE__ */ new Map();
  var disabled = /* @__PURE__ */ new Set();
  var cachedPreference = null;
  var cachedRenderer = null;
  var stats = {
    contract: RENDERER_CONTRACT_VERSION,
    renderer: "canvas",
    label: "Canvas 2D",
    frames: 0,
    faces: 0,
    lastMs: 0,
    averageMs: 0,
    maxMs: 0,
    totalMs: 0,
    /** @type {{from:string,to:string,reason:string}|null} */
    fallback: null
  };
  function isRendererMode(value) {
    return value === "canvas" || value === "webgl2" || value === "auto";
  }
  function rendererPreference() {
    if (cachedPreference) return cachedPreference;
    let requested = null;
    try {
      requested = new URLSearchParams(location.search).get("renderer");
    } catch {
    }
    if (!isRendererMode(requested)) {
      try {
        requested = localStorage.getItem(RENDERER_STORAGE_KEY);
      } catch {
      }
    }
    cachedPreference = isRendererMode(requested) ? requested : "canvas";
    return cachedPreference;
  }
  function setRendererPreference(mode) {
    if (!isRendererMode(mode)) throw new Error("Unknown renderer mode: " + mode);
    cachedPreference = mode;
    cachedRenderer = null;
    stats.fallback = null;
    try {
      localStorage.setItem(RENDERER_STORAGE_KEY, mode);
    } catch {
    }
    const redraw2 = (
      /** @type {any} */
      globalThis.redraw
    );
    if (typeof redraw2 === "function") redraw2();
    return mode;
  }
  function registerRenderer(renderer) {
    if (!renderer || typeof renderer.id !== "string" || !renderer.id)
      throw new Error("Renderer needs a non-empty id.");
    if (typeof renderer.render !== "function")
      throw new Error("Renderer " + renderer.id + " needs render(hits, viewport, options).");
    registry.set(renderer.id, renderer);
    disabled.delete(renderer.id);
    cachedRenderer = null;
  }
  function getRenderer(id) {
    return registry.get(id) || null;
  }
  function availableRenderers() {
    return [...registry.values()].filter((item) => isAvailable(item)).map((item) => item.id);
  }
  function isAvailable(renderer) {
    if (disabled.has(renderer.id)) return false;
    try {
      return Boolean(renderer.available());
    } catch {
      return false;
    }
  }
  function resolveRenderer() {
    if (cachedRenderer && isAvailable(cachedRenderer)) return cachedRenderer;
    const preference = rendererPreference();
    const order = preference === "auto" ? ["webgl2", "canvas"] : [preference, "canvas"];
    for (const id of order) {
      const renderer = registry.get(id);
      if (renderer && isAvailable(renderer)) {
        const fallback = preference === id ? null : {
          from: preference,
          to: id,
          reason: id === "canvas" ? registry.has(preference) ? "unavailable" : "not-registered" : "fallback"
        };
        if (fallback && !stats.fallback) stats.fallback = fallback;
        cachedRenderer = renderer;
        return renderer;
      }
    }
    const canvas2 = registry.get("canvas");
    if (!canvas2) throw new Error("No renderer registered.");
    cachedRenderer = canvas2;
    return canvas2;
  }
  function renderScene(hits, viewport, options) {
    const faces = Array.isArray(hits) ? hits : [];
    let renderer = resolveRenderer();
    const start = performance.now();
    try {
      renderer.render(faces, viewport, options || {});
    } catch (error) {
      if (renderer.id === "canvas") throw error;
      disabled.add(renderer.id);
      cachedRenderer = null;
      stats.fallback = {
        from: renderer.id,
        to: "canvas",
        reason: "runtime-error: " + /** @type {Error} */
        (error?.message || error)
      };
      renderer = resolveRenderer();
      renderer.render(faces, viewport, options || {});
    }
    const elapsed = performance.now() - start;
    stats.frames += 1;
    stats.faces = faces.length;
    stats.lastMs = elapsed;
    stats.totalMs += elapsed;
    stats.maxMs = Math.max(stats.maxMs, elapsed);
    stats.averageMs = stats.frames ? stats.totalMs / stats.frames : 0;
    stats.renderer = renderer.id;
    stats.label = renderer.label || renderer.id;
    stats.fps = 1e3 / Math.max(1e-4, stats.lastMs);
    return renderer;
  }
  function rendererStats() {
    return {
      contract: RENDERER_CONTRACT_VERSION,
      renderer: stats.renderer,
      label: stats.label,
      frames: stats.frames,
      faces: stats.faces,
      lastMs: stats.lastMs,
      averageMs: stats.averageMs,
      maxMs: stats.maxMs,
      fps: stats.fps,
      fallback: stats.fallback
    };
  }
  function resetRendererStats() {
    stats.frames = 0;
    stats.faces = 0;
    stats.totalMs = 0;
    stats.lastMs = 0;
    stats.averageMs = 0;
    stats.maxMs = 0;
    stats.fps = 0;
    stats.fallback = null;
    return rendererStats();
  }
  function createCanvasRenderer(paint) {
    return {
      id: "canvas",
      label: "Canvas 2D",
      available: () => typeof paint === "function" && typeof document !== "undefined",
      render: (hits, viewport, options) => paint(hits, viewport, options)
    };
  }
  function probeWebGL2() {
    if (typeof document === "undefined") return { supported: false, reason: "no-document" };
    let probe = null;
    try {
      probe = document.createElement("canvas");
      const gl = probe.getContext("webgl2", { antialias: false, depth: true });
      if (!gl) return { supported: false, reason: "webgl2-unavailable" };
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      const info = {
        supported: true,
        vendor: String(gl.getParameter(gl.VENDOR)),
        renderer: String(debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
        version: String(gl.getParameter(gl.VERSION)),
        maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
        timerQuery: Boolean(gl.getExtension("EXT_disjoint_timer_query_webgl2"))
      };
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return info;
    } catch (error) {
      return { supported: false, reason: (
        /** @type {Error} */
        error?.message || String(error)
      ) };
    } finally {
      probe = null;
    }
  }

  // node_modules/earcut/src/earcut.js
  var steiners = /* @__PURE__ */ new Set();
  var filteredOut = false;
  function earcut(data, holeIndices, dim = 2) {
    const hasHoles = holeIndices && holeIndices.length;
    const outerLen = hasHoles ? holeIndices[0] * dim : data.length;
    if (steiners.size) steiners.clear();
    let outerNode = linkedList(data, 0, outerLen, dim, true);
    const triangles = [];
    if (!outerNode || outerNode.next === outerNode.prev) return triangles;
    let minX = 0, minY = 0, invSize = 0;
    if (hasHoles) outerNode = eliminateHoles(data, holeIndices, outerNode, dim);
    if (data.length > 80 * dim) {
      minX = data[0];
      minY = data[1];
      let maxX = minX;
      let maxY = minY;
      for (let i = dim; i < outerLen; i += dim) {
        const x = data[i];
        const y = data[i + 1];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      invSize = Math.max(maxX - minX, maxY - minY);
      invSize = invSize !== 0 ? 32767 / invSize : 0;
    }
    earcutLinked(outerNode, triangles, minX, minY, invSize);
    return triangles;
  }
  function linkedList(data, start, end, dim, clockwise) {
    let last = null;
    if (clockwise === signedArea(data, start, end, dim) > 0) {
      for (let i = start; i < end; i += dim) last = insertNode(i / dim | 0, data[i], data[i + 1], last);
    } else {
      for (let i = end - dim; i >= start; i -= dim) last = insertNode(i / dim | 0, data[i], data[i + 1], last);
    }
    if (last && equals(last, last.next)) {
      removeNode(last);
      last = last.next;
    }
    return last;
  }
  function filterPoints(start, end = start) {
    const full = end === start;
    let p = start, again;
    do {
      again = false;
      if (p !== p.next && (steiners.size === 0 || !steiners.has(p)) && (equals(p, p.next) || area(p.prev, p, p.next) === 0)) {
        if (full || p === end) end = p.prev;
        filteredOut = true;
        removeNode(p);
        p = p.prev;
        again = true;
      } else if (full || p !== end) {
        p = p.next;
        again = !full;
      }
    } while (again || p !== end);
    return end;
  }
  function earcutLinked(ear, triangles, minX, minY, invSize) {
    if (invSize) indexCurve(ear, minX, minY, invSize);
    let stop = ear, cured = false;
    while (ear.prev !== ear.next) {
      const prev = ear.prev;
      const next = ear.next;
      if (area(prev, ear, next) < 0 && (invSize ? isEarHashed(ear, minX, minY, invSize) : isEar(ear))) {
        triangles.push(prev.i, ear.i, next.i);
        removeNode(ear);
        ear = next;
        stop = next;
        continue;
      }
      ear = next;
      if (ear === stop) {
        filteredOut = false;
        ear = filterPoints(ear);
        if (filteredOut) {
          stop = ear;
          continue;
        }
        if (!cured) {
          ear = cureLocalIntersections(ear, triangles);
          stop = ear;
          cured = true;
          continue;
        }
        splitEarcut(ear, triangles, minX, minY, invSize);
        break;
      }
    }
  }
  function isEar(ear) {
    const a = ear.prev, b = ear, c = ear.next, ax = a.x, bx = b.x, cx = c.x, ay = a.y, by = b.y, cy = c.y, x0 = Math.min(ax, bx, cx), y0 = Math.min(ay, by, cy), x1 = Math.max(ax, bx, cx), y1 = Math.max(ay, by, cy);
    let p = c.next;
    while (p !== a) {
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && !(ax === p.x && ay === p.y) && pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) && area(p.prev, p, p.next) >= 0) return false;
      p = p.next;
    }
    return true;
  }
  function isEarHashed(ear, minX, minY, invSize) {
    const a = ear.prev, b = ear, c = ear.next, ax = a.x, bx = b.x, cx = c.x, ay = a.y, by = b.y, cy = c.y, x0 = Math.min(ax, bx, cx), y0 = Math.min(ay, by, cy), x1 = Math.max(ax, bx, cx), y1 = Math.max(ay, by, cy), minZ = zOrder(x0, y0, minX, minY, invSize), maxZ = zOrder(x1, y1, minX, minY, invSize);
    let p = ear.prevZ;
    while (p && p.z >= minZ) {
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && p !== c && !(ax === p.x && ay === p.y) && pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) && area(p.prev, p, p.next) >= 0) return false;
      p = p.prevZ;
    }
    let n = ear.nextZ;
    while (n && n.z <= maxZ) {
      if (n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1 && n !== c && !(ax === n.x && ay === n.y) && pointInTriangle(ax, ay, bx, by, cx, cy, n.x, n.y) && area(n.prev, n, n.next) >= 0) return false;
      n = n.nextZ;
    }
    return true;
  }
  function cureLocalIntersections(start, triangles) {
    let p = start;
    let cured = false;
    do {
      const a = p.prev, b = p.next.next;
      if (intersects(a, p, p.next, b, false) && locallyInside(a, b) && locallyInside(b, a)) {
        triangles.push(a.i, p.i, b.i);
        removeNode(p);
        removeNode(p.next);
        p = start = b;
        cured = true;
      }
      p = p.next;
    } while (p !== start);
    return cured ? filterPoints(p) : p;
  }
  function splitEarcut(start, triangles, minX, minY, invSize) {
    let a = start;
    do {
      let b = a.next.next;
      while (b !== a.prev) {
        if (a.i !== b.i && isValidDiagonal(a, b)) {
          let c = splitPolygon(a, b);
          a = filterPoints(a, a.next);
          c = filterPoints(c, c.next);
          earcutLinked(a, triangles, minX, minY, invSize);
          earcutLinked(c, triangles, minX, minY, invSize);
          return;
        }
        b = b.next;
      }
      a = a.next;
    } while (a !== start);
  }
  var indexActive = false;
  function eliminateHoles(data, holeIndices, outerNode, dim) {
    const queue = [];
    for (let i = 0, len = holeIndices.length; i < len; i++) {
      const start = holeIndices[i] * dim;
      const end = i < len - 1 ? holeIndices[i + 1] * dim : data.length;
      const list = (
        /** @type {Node} */
        linkedList(data, start, end, dim, false)
      );
      if (list === list.next) steiners.add(list);
      queue.push(getLeftmost(list));
    }
    queue.sort(compareXYSlope);
    buildBlockIndex(data.length / dim, holeIndices.length);
    indexSegment(outerNode, outerNode);
    indexActive = true;
    for (let i = 0; i < queue.length; i++) {
      outerNode = eliminateHole(queue[i], outerNode);
    }
    indexActive = false;
    return filterPoints(outerNode);
  }
  function compareXYSlope(a, b) {
    return a.x - b.x || a.y - b.y || (a.next.y - a.y) / (a.next.x - a.x) - (b.next.y - b.y) / (b.next.x - b.x);
  }
  function eliminateHole(hole, outerNode) {
    const bridge = findHoleBridge(hole, outerNode);
    if (!bridge) {
      return outerNode;
    }
    const bridgeReverse = splitPolygon(bridge, hole);
    const bridge2 = bridgeReverse.next;
    indexSegment(bridge, bridge2.next);
    filterPoints(bridgeReverse, bridgeReverse.next);
    return filterPoints(bridge, bridge.next);
  }
  var K = 16;
  var blockBBox = new Float64Array(0);
  var numBlocks = 0;
  var blockHead = [];
  var blockStop = [];
  function buildBlockIndex(maxNodes, numHoles) {
    const maxBlocks = Math.ceil((maxNodes + 2 * numHoles) / K) + numHoles + 2;
    if (blockBBox.length < maxBlocks * 4) blockBBox = new Float64Array(maxBlocks * 4);
    numBlocks = 0;
  }
  function indexSegment(head, stop) {
    let p = head;
    do {
      const b = numBlocks++;
      blockHead[b] = p;
      let minX = p.x, minY = p.y, maxX = p.x, maxY = p.y;
      let k = 0;
      do {
        const c = p.next;
        p.z = b;
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
        p = c;
      } while (++k < K && p !== stop);
      blockStop[b] = p;
      const g = b * 4;
      blockBBox[g] = minX;
      blockBBox[g + 1] = minY;
      blockBBox[g + 2] = maxX;
      blockBBox[g + 3] = maxY;
    } while (p !== stop);
  }
  function growBlock(head, tail) {
    const g = head.z * 4;
    if (tail.x < blockBBox[g]) blockBBox[g] = tail.x;
    if (tail.y < blockBBox[g + 1]) blockBBox[g + 1] = tail.y;
    if (tail.x > blockBBox[g + 2]) blockBBox[g + 2] = tail.x;
    if (tail.y > blockBBox[g + 3]) blockBBox[g + 3] = tail.y;
  }
  function liveBlockStop(b) {
    let stop = blockStop[b];
    while (stop.prev.next !== stop) stop = stop.next;
    blockStop[b] = stop;
    return stop;
  }
  function liveBlockHead(b) {
    let head = blockHead[b];
    while (head.prev.next !== head) head = head.next;
    blockHead[b] = head;
    return head;
  }
  function findHoleBridge(hole, outerNode) {
    let p = outerNode;
    const hx = hole.x;
    const hy = hole.y;
    let qx = -Infinity;
    let m;
    if (equals(hole, p)) return p;
    for (let b = 0, g = 0; b < numBlocks; b++, g += 4) {
      if (hy < blockBBox[g + 1] || hy > blockBBox[g + 3] || blockBBox[g] > hx || blockBBox[g + 2] <= qx) continue;
      const stop = liveBlockStop(b);
      p = liveBlockHead(b);
      do {
        if (p.prev.next === p) {
          if (equals(hole, p.next)) return p.next;
          else if (hy <= p.y && hy >= p.next.y && p.next.y !== p.y) {
            const x = p.x + (hy - p.y) * (p.next.x - p.x) / (p.next.y - p.y);
            if (x <= hx && x > qx) {
              qx = x;
              m = p.x < p.next.x ? p : p.next;
              if (x === hx) return m;
            }
          }
        }
        p = p.next;
      } while (p !== stop);
    }
    if (!m) return null;
    const mx = m.x;
    const my = m.y;
    const tminY = Math.min(hy, my);
    const tmaxY = Math.max(hy, my);
    let tanMin = Infinity;
    for (let b = 0, g = 0; b < numBlocks; b++, g += 4) {
      if (blockBBox[g + 2] < mx || blockBBox[g] > hx || blockBBox[g + 3] < tminY || blockBBox[g + 1] > tmaxY) continue;
      const stop = liveBlockStop(b);
      p = liveBlockHead(b);
      do {
        if (p.prev.next === p && hx >= p.x && p.x >= mx && hx !== p.x && // skip dead nodes
        pointInTriangle(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.x, p.y)) {
          const tan = Math.abs(hy - p.y) / (hx - p.x);
          if ((locallyInside(p, hole) || p.y === hy && p.next.y === hy && p.next.x > hx) && (tan < tanMin || tan === tanMin && (p.x > m.x || p.x === m.x && sectorContainsSector(m, p)))) {
            m = p;
            tanMin = tan;
          }
        }
        p = p.next;
      } while (p !== stop);
    }
    return m;
  }
  function sectorContainsSector(m, p) {
    return area(m.prev, m, p.prev) < 0 && area(p.next, m, m.next) < 0;
  }
  var sortArr = [];
  var sortBuf = [];
  var zArr = new Uint32Array(0);
  var zBuf = new Uint32Array(0);
  var counts = new Uint32Array(256);
  function indexCurve(start, minX, minY, invSize) {
    let p = start;
    let n = 0;
    do {
      p.z = zOrder(p.x, p.y, minX, minY, invSize);
      sortArr[n++] = p;
      p = p.next;
    } while (p !== start);
    sortNodes(n);
    let prev = null;
    for (let i = 0; i < n; i++) {
      const node = sortArr[i];
      node.prevZ = prev;
      if (prev) prev.nextZ = node;
      prev = node;
    }
    prev.nextZ = null;
    sortArr.fill(
      /** @type {Node} */
      /** @type {unknown} */
      null,
      0,
      n
    );
    sortBuf.fill(
      /** @type {Node} */
      /** @type {unknown} */
      null,
      0,
      n
    );
  }
  function sortNodes(n) {
    if (n <= 32) {
      for (let i = 1; i < n; i++) {
        const node = sortArr[i], z = node.z;
        let j = i - 1;
        while (j >= 0 && sortArr[j].z > z) {
          sortArr[j + 1] = sortArr[j];
          j--;
        }
        sortArr[j + 1] = node;
      }
      return;
    }
    if (zArr.length < n) {
      zArr = new Uint32Array(n);
      zBuf = new Uint32Array(n);
      sortBuf = new Array(n);
    }
    for (let i = 0; i < n; i++) zArr[i] = sortArr[i].z;
    radixPass(n, sortArr, zArr, sortBuf, zBuf, 0);
    radixPass(n, sortBuf, zBuf, sortArr, zArr, 8);
    radixPass(n, sortArr, zArr, sortBuf, zBuf, 16);
    radixPass(n, sortBuf, zBuf, sortArr, zArr, 24);
  }
  function radixPass(n, src, srcZ, dst, dstZ, shift) {
    counts.fill(0);
    for (let i = 0; i < n; i++) counts[srcZ[i] >>> shift & 255]++;
    let sum = 0;
    for (let b = 0; b < 256; b++) {
      const c = counts[b];
      counts[b] = sum;
      sum += c;
    }
    for (let i = 0; i < n; i++) {
      const z = srcZ[i];
      const pos = counts[z >>> shift & 255]++;
      dst[pos] = src[i];
      dstZ[pos] = z;
    }
  }
  function zOrder(x, y, minX, minY, invSize) {
    x = (x - minX) * invSize | 0;
    y = (y - minY) * invSize | 0;
    x = (x | x << 8) & 16711935;
    x = (x | x << 4) & 252645135;
    x = (x | x << 2) & 858993459;
    x = (x | x << 1) & 1431655765;
    y = (y | y << 8) & 16711935;
    y = (y | y << 4) & 252645135;
    y = (y | y << 2) & 858993459;
    y = (y | y << 1) & 1431655765;
    return x | y << 1;
  }
  function getLeftmost(start) {
    let p = start, leftmost = start;
    do {
      if (p.x < leftmost.x || p.x === leftmost.x && p.y < leftmost.y) leftmost = p;
      p = p.next;
    } while (p !== start);
    return leftmost;
  }
  function pointInTriangle(ax, ay, bx, by, cx, cy, px, py) {
    return (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
  }
  function isValidDiagonal(a, b) {
    const zeroLength = equals(a, b) && area(a.prev, a, a.next) > 0 && area(b.prev, b, b.next) > 0;
    return a.next.i !== b.i && (zeroLength || locallyInside(a, b) && locallyInside(b, a) && // // locally visible
    (area(a.prev, a, b.prev) !== 0 || area(a, b.prev, b) !== 0)) && // no opposite-facing sectors
    !intersectsPolygon(a, b) && (zeroLength || middleInside(a, b));
  }
  function area(p, q, r) {
    return (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  }
  function equals(p1, p2) {
    return p1.x === p2.x && p1.y === p2.y;
  }
  function intersects(p1, q1, p2, q2, includeBoundary = true) {
    const o1 = area(p1, q1, p2);
    const o2 = area(p1, q1, q2);
    const o3 = area(p2, q2, p1);
    const o4 = area(p2, q2, q1);
    if ((o1 > 0 && o2 < 0 || o1 < 0 && o2 > 0) && (o3 > 0 && o4 < 0 || o3 < 0 && o4 > 0)) return true;
    if (!includeBoundary) return false;
    if (o1 === 0 && onSegment(p1, p2, q1)) return true;
    if (o2 === 0 && onSegment(p1, q2, q1)) return true;
    if (o3 === 0 && onSegment(p2, p1, q2)) return true;
    if (o4 === 0 && onSegment(p2, q1, q2)) return true;
    return false;
  }
  function onSegment(p, q, r) {
    return q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
  }
  function intersectsPolygon(a, b) {
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    let p = a;
    do {
      const n = p.next;
      if (p.x > maxX && n.x > maxX || p.x < minX && n.x < minX || p.y > maxY && n.y > maxY || p.y < minY && n.y < minY) {
        p = n;
        continue;
      }
      if (p.i !== a.i && n.i !== a.i && p.i !== b.i && n.i !== b.i && intersects(p, n, a, b)) return true;
      p = n;
    } while (p !== a);
    return false;
  }
  function locallyInside(a, b) {
    return area(a.prev, a, a.next) < 0 ? area(a, b, a.next) >= 0 && area(a, a.prev, b) >= 0 : area(a, b, a.prev) < 0 || area(a, a.next, b) < 0;
  }
  function middleInside(a, b) {
    let p = a;
    let inside = false;
    const px = (a.x + b.x) / 2;
    const py = (a.y + b.y) / 2;
    do {
      const n = p.next;
      if (p.y > py !== n.y > py && px < (n.x - p.x) * (py - p.y) / (n.y - p.y) + p.x)
        inside = !inside;
      p = n;
    } while (p !== a);
    return inside;
  }
  function splitPolygon(a, b) {
    const a2 = createNode(a.i, a.x, a.y), b2 = createNode(b.i, b.x, b.y), an = a.next, bp = b.prev;
    a.next = b;
    b.prev = a;
    a2.next = an;
    an.prev = a2;
    b2.next = a2;
    a2.prev = b2;
    bp.next = b2;
    b2.prev = bp;
    return b2;
  }
  function insertNode(i, x, y, last) {
    const p = createNode(i, x, y);
    if (!last) {
      p.prev = p;
      p.next = p;
    } else {
      p.next = last.next;
      p.prev = last;
      last.next.prev = p;
      last.next = p;
    }
    return p;
  }
  function removeNode(p) {
    p.next.prev = p.prev;
    p.prev.next = p.next;
    if (p.prevZ) p.prevZ.nextZ = p.nextZ;
    if (p.nextZ) p.nextZ.prevZ = p.prevZ;
    if (indexActive) growBlock(p.prev, p.next);
  }
  function createNode(i, x, y) {
    return (
      /** @type {Node} */
      /** @type {unknown} */
      {
        i,
        // vertex index in coordinates array
        x,
        y,
        // vertex coordinates
        prev: null,
        // previous and next vertex nodes in a polygon ring
        next: null,
        z: 0,
        // z-order curve value; doubles as owning block in the hole-bridge index during eliminateHoles
        prevZ: null,
        // previous and next nodes in z-order
        nextZ: null
      }
    );
  }
  function signedArea(data, start, end, dim) {
    let sum = 0;
    for (let i = start, j = end - dim; i < end; i += dim) {
      sum += (data[j] - data[i]) * (data[i + 1] + data[j + 1]);
      j = i;
    }
    return sum;
  }

  // web/studio/renderer-webgl.js
  var FACE_STRIDE = 13;
  var EDGE_STRIDE = 6;
  var GRID_STRIDE = 6;
  var PATTERN = {
    paint: 0,
    brick: 1,
    block: 2,
    timber: 3,
    zinc: 4,
    tile: 5,
    glass: 6,
    grass: 7,
    sand: 8,
    asphalt: 9,
    metal: 10,
    ceramic: 11,
    image: 12
  };
  var FACE_VERTEX = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
layout(location=2) in vec2 aUv;
layout(location=3) in vec4 aMeta; // pattern, tile, selected, hover
layout(location=4) in float aGlass;
out vec3 vColor;
out vec2 vUv;
out float vTile;
flat out int vPattern;
flat out vec3 vFlags;
void main() {
  vColor = aColor;
  vUv = aUv;
  vTile = max(aMeta.y, 0.001);
  vPattern = int(aMeta.x + 0.5);
  vFlags = vec3(aMeta.z, aMeta.w, aGlass);
  gl_Position = vec4(aPosition, 1.0);
}`;
  var FACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUv;
in float vTile;
flat in int vPattern;
flat in vec3 vFlags;
out vec4 outColor;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float gridLine(vec2 f, float w) {
  vec2 d = min(f, 1.0 - f);
  float m = min(d.x, d.y);
  return 1.0 - smoothstep(w * 0.5, w, m);
}

float lineAt(float x, float px) {
  float w = max(px * 1.2, 1e-5);
  float d = min(fract(x), 1.0 - fract(x));
  return 1.0 - smoothstep(0.0, w, d);
}

float patternShade(int pattern, vec2 uv) {
  vec2 px = fwidth(uv);
  float shade = 1.0;
  if (pattern == 1) { // brick
    float row = floor(uv.y * 3.0);
    float cx = uv.x + mod(row, 2.0) * 0.5;
    float cy = uv.y * 3.0;
    float line = max(lineAt(cx, px.x), lineAt(cy, px.y * 3.0));
    shade = 1.0 - 0.34 * line;
  } else if (pattern == 2) { // block / AAC
    float line = max(lineAt(uv.x * 1.5, px.x * 1.5), lineAt(uv.y * 1.5, px.y * 1.5));
    shade = 1.0 - 0.28 * line;
  } else if (pattern == 3) { // timber planks
    float plank = lineAt(uv.x * 3.0, px.x * 3.0);
    float grain = hash21(floor(uv * vec2(3.0, 24.0)));
    shade = 1.0 - 0.30 * plank - 0.06 * grain;
  } else if (pattern == 4) { // zinc seams
    shade = 1.0 - 0.25 * lineAt(uv.x * 2.0, px.x * 2.0);
  } else if (pattern == 5) { // roof tiles
    float row = floor(uv.y * 1.5);
    float cx = uv.x * 1.5 + mod(row, 2.0) * 0.5;
    float cy = uv.y * 1.5;
    float line = max(lineAt(cx, px.x * 1.5), lineAt(cy, px.y * 1.5));
    shade = 1.0 - 0.32 * line;
  } else if (pattern == 7 || pattern == 8 || pattern == 9) {
    float cell = pattern == 7 ? 16.0 : pattern == 8 ? 24.0 : 20.0;
    float base = pattern == 7 ? 0.86 : pattern == 8 ? 0.92 : 0.90;
    float amp = pattern == 7 ? 0.18 : pattern == 8 ? 0.10 : 0.16;
    shade = base + amp * hash21(floor(uv * cell));
    shade = mix(shade, 1.0, smoothstep(0.12, 0.40, max(px.x, px.y)));
  } else if (pattern == 10) {
    shade = 0.94 + 0.06 * sin(uv.y * 60.0);
  } else if (pattern == 11) {
    float line = max(lineAt(uv.x * 1.5, px.x * 1.5), lineAt(uv.y * 1.5, px.y * 1.5));
    shade = 1.0 - 0.18 * line;
  } else if (pattern == 12) { // uploaded image placeholder until the atlas lands
    float c = mod(floor(uv.x * 3.0) + floor(uv.y * 3.0), 2.0);
    shade = 0.90 + 0.10 * c;
  }
  return shade;
}

void main() {
  vec3 base = vColor;
  float shade = patternShade(vPattern, vUv / vTile);
  base *= shade;
  if (vFlags.x > 0.5) {
    float stripe = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.08));
    base = mix(base, vec3(0.78, 0.47, 0.21), 0.22 + 0.18 * stripe);
  } else if (vFlags.y > 0.5) {
    base = mix(base, vec3(0.94, 0.57, 0.23), 0.14);
  }
  float alpha = vFlags.z > 0.5 ? 0.26 : 1.0;
  outColor = vec4(base, alpha);
}`;
  var EDGE_VERTEX = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
out vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = vec4(aPosition, 1.0);
}`;
  var EDGE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() { outColor = vec4(vColor, 1.0); }`;
  var BG_VERTEX = `#version 300 es
layout(location=0) in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;
  var BG_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uBottom;
out vec4 outColor;
void main() { outColor = vec4(mix(uBottom, uTop, vUv.y), 1.0); }`;
  var FloatMesh = class {
    /** @param {number} stride */
    constructor(stride) {
      this.stride = stride;
      this.data = new Float32Array(1024 * stride);
      this.vertices = 0;
    }
    reset() {
      this.vertices = 0;
    }
    /** @param {number} count */
    ensure(count) {
      const needed = (this.vertices + count) * this.stride;
      if (needed <= this.data.length) return;
      let size = this.data.length * 2;
      while (size < needed) size *= 2;
      const next = new Float32Array(size);
      next.set(this.data.subarray(0, this.vertices * this.stride));
      this.data = next;
    }
    view() {
      return this.data.subarray(0, this.vertices * this.stride);
    }
  };
  function hexRgb(hex) {
    const value = parseInt(String(hex || "#d7d9db").slice(1), 16);
    if (!Number.isFinite(value)) return [0.84, 0.85, 0.86];
    return [(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
  }
  function shadeRgb(hex, multiplier) {
    const [r, g, b] = hexRgb(hex);
    return [r * multiplier, g * multiplier, b * multiplier];
  }
  var ndcX = (x, width) => x / width * 2 - 1;
  var ndcY = (y, height) => 1 - y / height * 2;
  function depthRange(hits) {
    let min = Infinity, max = -Infinity;
    for (const face of hits) {
      for (const point of face.points) {
        const depth = point[2];
        if (!Number.isFinite(depth)) continue;
        if (depth < min) min = depth;
        if (depth > max) max = depth;
      }
    }
    if (!Number.isFinite(min)) return { min: 0, span: 1 };
    const span = max - min;
    return { min, span: span > 1e-7 ? span : 1 };
  }
  function ndcDepth(depth, range) {
    if (!Number.isFinite(depth)) return 0;
    return Math.max(0, Math.min(1, (depth - range.min) / range.span));
  }
  function faceUvs(face) {
    const world = face.world && face.world.length === face.points.length ? face.world : null;
    if (!world || world.length < 3) {
      return face.points.map((point) => [point[0] / 100, point[1] / 100]);
    }
    const origin = world[0];
    let u = null;
    for (let index = 1; index < world.length; index += 1) {
      const delta = [world[index][0] - origin[0], world[index][1] - origin[1], world[index][2] - origin[2]];
      const length = Math.hypot(delta[0], delta[1], delta[2]);
      if (length > 1e-6) {
        u = delta.map((value) => value / length);
        break;
      }
    }
    const normal = u ? faceNormal(world) : null;
    if (!u || !normal) return face.points.map((point) => [point[0] / 100, point[1] / 100]);
    const cross = [
      normal[1] * u[2] - normal[2] * u[1],
      normal[2] * u[0] - normal[0] * u[2],
      normal[0] * u[1] - normal[1] * u[0]
    ];
    const crossLength = Math.hypot(cross[0], cross[1], cross[2]);
    if (crossLength < 1e-6) return face.points.map((point) => [point[0] / 100, point[1] / 100]);
    const v = cross.map((value) => value / crossLength);
    return world.map((point) => {
      const delta = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
      return [dotPoint(delta, u), dotPoint(delta, v)];
    });
  }
  function pocketRimSet(hits) {
    const floors = new Map(hits.filter((face) => face.object.opening_id && face.object.surface_role === "pocket").map((face) => [face.object.opening_id, face.object]));
    const rim = /* @__PURE__ */ new Set();
    if (!floors.size) return rim;
    const key = (a, b) => {
      const first = a.map((value) => Math.round(value * 1e4) / 1e4);
      const second = b.map((value) => Math.round(value * 1e4) / 1e4);
      return JSON.stringify([first, second].sort());
    };
    for (const face of hits) {
      const object = face.object;
      const floor = floors.get(object?.opening_id);
      if (!floor || object.surface_role !== "side" || face.world.length < 2) continue;
      const origin = object.opening_origin || floor.opening_origin || [floor.x, floor.y, floor.z];
      const normal = surfaceNormal(floor);
      const onPlane = (point) => Math.abs(dotPoint([
        point[0] - origin[0],
        point[1] - origin[1],
        point[2] - origin[2]
      ], normal)) < 1e-4;
      for (let index = 0; index < face.world.length; index += 1) {
        const next = (index + 1) % face.world.length;
        if (onPlane(face.world[index]) && onPlane(face.world[next]))
          rim.add(key(face.world[index], face.world[next]));
      }
    }
    return rim;
  }
  function faceColor(face, options) {
    const showHidden = options.showHidden ?? state.showHidden;
    const inside = options.inside ?? state.inside;
    const hiddenFace = showHidden && face.object.hidden;
    const grayFace = showHidden && !face.object.hidden;
    const outside = Boolean(inside) && face.object.container?.id !== inside;
    if (hiddenFace) return shadeRgb("#e8932a", Math.max(0.8, face.tone));
    if (grayFace || outside) return shadeRgb("#aeb4ba", face.tone);
    return shadeRgb(face.object.color, face.section ? 0.9 : face.tone);
  }
  function isGlass(face, options) {
    const showHidden = options.showHidden ?? state.showHidden;
    const inside = options.inside ?? state.inside;
    const hiddenFace = showHidden && face.object.hidden;
    const grayFace = showHidden && !face.object.hidden;
    const outside = Boolean(inside) && face.object.container?.id !== inside;
    return face.object.material === "glass" && !hiddenFace && !grayFace && !outside && !face.section;
  }
  function patternFor(face) {
    const preset = face.object.material ? materialById.get(face.object.material) : null;
    return PATTERN[preset?.pattern] ?? 0;
  }
  function tileFor(face) {
    const preset = face.object.material ? materialById.get(face.object.material) : null;
    const meters = (preset?.tileCm ?? face.object.material_scale ?? 30) / 100;
    return meters > 1e-3 ? meters : 0.3;
  }
  function edgeColor(face, options, selected, dark) {
    const showHidden = options.showHidden ?? state.showHidden;
    if (showHidden && face.object.hidden) return "#e8932a";
    if (face.section) return "#c87936";
    if (showHidden) return "#7f8a94";
    if (selected.has(targetId(face.object))) return "#c87936";
    return dark ? "#aeb3b7" : "#4f5150";
  }
  function edgeWidth(face, options, selected) {
    const showHidden = options.showHidden ?? state.showHidden;
    if (showHidden && face.object.hidden) return 1.6;
    if (face.section) return 1.35;
    return selected.has(targetId(face.object)) ? 1.65 : 0.8;
  }
  function flatPoints(points) {
    const flat = [];
    for (const point of points) flat.push(point[0], point[1]);
    return flat;
  }
  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error("Shader compile failed: " + gl.getShaderInfoLog(shader));
    return shader;
  }
  function link(gl, vertex, fragment) {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error("Program link failed: " + gl.getProgramInfoLog(program));
    return program;
  }
  function buffer(gl, data) {
    const handle = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, handle);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    return handle;
  }
  function vao(gl, program, handle, attributes, stride) {
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, handle);
    for (const attribute of attributes) {
      gl.enableVertexAttribArray(attribute.location);
      gl.vertexAttribPointer(
        attribute.location,
        attribute.size,
        gl.FLOAT,
        false,
        stride * 4,
        attribute.offset * 4
      );
    }
    gl.bindVertexArray(null);
    return vertexArray;
  }
  function createWebGL2Renderer() {
    let canvas2 = null;
    let gl = null;
    let faceProgram = null, edgeProgram = null, bgProgram = null;
    let faceBuffer = null, edgeBuffer = null, gridBuffer = null, bgBuffer = null;
    let faceVao = null, edgeVao = null, gridVao = null, bgVao = null;
    let bgTop = null, bgBottom = null;
    const faces = new FloatMesh(FACE_STRIDE);
    const glass = new FloatMesh(FACE_STRIDE);
    const edges = new FloatMesh(EDGE_STRIDE);
    const grid = new FloatMesh(GRID_STRIDE);
    const cache = { hits: null, key: "", faceVerts: 0, glassVerts: 0, edgeVerts: 0, gridKey: "" };
    let lastWidth = 0, lastHeight = 0, lastDpr = 0;
    function ensure() {
      if (gl) return true;
      canvas2 = /** @type {HTMLCanvasElement|null} */
      document.getElementById("viewport-gl");
      if (!canvas2) return false;
      gl = /** @type {WebGL2RenderingContext|null} */
      canvas2.getContext("webgl2", {
        alpha: false,
        antialias: true,
        depth: true,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false
      });
      if (!gl) return false;
      faceProgram = link(gl, FACE_VERTEX, FACE_FRAGMENT);
      edgeProgram = link(gl, EDGE_VERTEX, EDGE_FRAGMENT);
      bgProgram = link(gl, BG_VERTEX, BG_FRAGMENT);
      bgTop = gl.getUniformLocation(bgProgram, "uTop");
      bgBottom = gl.getUniformLocation(bgProgram, "uBottom");
      faceBuffer = buffer(gl, new Float32Array(FACE_STRIDE * 4));
      edgeBuffer = buffer(gl, new Float32Array(EDGE_STRIDE * 4));
      gridBuffer = buffer(gl, new Float32Array(GRID_STRIDE * 4));
      bgBuffer = buffer(gl, new Float32Array([-1, -1, 3, -1, -1, 3]));
      faceVao = vao(gl, faceProgram, faceBuffer, [
        { location: 0, size: 3, offset: 0 },
        { location: 1, size: 3, offset: 3 },
        { location: 2, size: 2, offset: 6 },
        { location: 3, size: 4, offset: 8 },
        { location: 4, size: 1, offset: 12 }
      ], FACE_STRIDE);
      edgeVao = vao(gl, edgeProgram, edgeBuffer, [
        { location: 0, size: 3, offset: 0 },
        { location: 1, size: 3, offset: 3 }
      ], EDGE_STRIDE);
      gridVao = vao(gl, edgeProgram, gridBuffer, [
        { location: 0, size: 3, offset: 0 },
        { location: 1, size: 3, offset: 3 }
      ], GRID_STRIDE);
      bgVao = vao(gl, bgProgram, bgBuffer, [{ location: 0, size: 2, offset: 0 }], 2);
      return true;
    }
    function resize(viewport) {
      const dpr = viewport.dpr || 1;
      const width = Math.max(1, Math.round(viewport.width * dpr));
      const height = Math.max(1, Math.round(viewport.height * dpr));
      if (!canvas2 || width !== lastWidth || height !== lastHeight || dpr !== lastDpr) {
        if (canvas2) {
          canvas2.width = width;
          canvas2.height = height;
        }
        lastWidth = width;
        lastHeight = height;
        lastDpr = dpr;
      }
      if (gl) gl.viewport(0, 0, width, height);
    }
    function build(hits, options, viewport) {
      faces.reset();
      glass.reset();
      edges.reset();
      const width = viewport.width, height = viewport.height;
      const dark = options.dark ?? viewport.dark ?? document.body.dataset.theme !== "light";
      const selected = options.selected || state.selected;
      const hoverKey = options.hoverKey ?? state.hoverKey;
      const range = depthRange(hits);
      const rim = pocketRimSet(hits);
      const segmentKey = (a, b) => {
        const first = a.map((value) => Math.round(value * 1e4) / 1e4);
        const second = b.map((value) => Math.round(value * 1e4) / 1e4);
        return JSON.stringify([first, second].sort());
      };
      for (const face of hits) {
        if (face.points.length < 3) continue;
        const color = faceColor(face, options);
        const glassFace = isGlass(face, options);
        const pattern = patternFor(face);
        const tile = tileFor(face);
        const uvs = faceUvs(face);
        const isSelected = selected.has(targetId(face.object));
        const hovered = !isSelected && hoverKey && (hoverKey === face.key || face.smooth && hoverKey === face.object.id);
        const target = glassFace ? glass : faces;
        const triangles = earcut(flatPoints(face.points));
        if (triangles.length) {
          target.ensure(triangles.length);
          for (const index of triangles) {
            const point = face.points[index];
            const uv = uvs[index] || [0, 0];
            const offset = target.vertices * FACE_STRIDE;
            const data = target.data;
            data[offset] = ndcX(point[0], width);
            data[offset + 1] = ndcY(point[1], height);
            data[offset + 2] = ndcDepth(point[2], range);
            data[offset + 3] = color[0];
            data[offset + 4] = color[1];
            data[offset + 5] = color[2];
            data[offset + 6] = uv[0];
            data[offset + 7] = uv[1];
            data[offset + 8] = pattern;
            data[offset + 9] = tile;
            data[offset + 10] = isSelected ? 1 : 0;
            data[offset + 11] = hovered ? 1 : 0;
            data[offset + 12] = glassFace ? 1 : 0;
            target.vertices += 1;
          }
        }
        if (face.smooth || face.quiet) continue;
        const stroke = hexRgb(edgeColor(face, options, selected, dark));
        const thickness = Math.max(0.7, edgeWidth(face, options, selected));
        const world = face.world;
        for (let index = 0; index < face.points.length; index += 1) {
          if (face.edges && !face.edges[index]) continue;
          if (face.hiddenEdgeIndices?.has(index)) continue;
          const next = (index + 1) % face.points.length;
          if (rim.size && world.length === face.points.length && rim.has(segmentKey(world[index], world[next]))) continue;
          const a = face.points[index], b = face.points[next];
          const hides = face.edgeHides?.[index];
          const ranges = hides?.length ? hides.map((rangeItem) => [Math.max(0, rangeItem[0]), Math.min(1, rangeItem[1])]) : [[0, 1]];
          for (const [from, to] of ranges) {
            if (to - from < 1e-4) continue;
            const ax = a[0] + (b[0] - a[0]) * from, ay = a[1] + (b[1] - a[1]) * from;
            const bx = a[0] + (b[0] - a[0]) * to, by = a[1] + (b[1] - a[1]) * to;
            const az = a[2] + (b[2] - a[2]) * from, bz = a[2] + (b[2] - a[2]) * to;
            pushEdge(
              edges,
              ax,
              ay,
              az,
              bx,
              by,
              bz,
              stroke,
              thickness,
              width,
              height,
              range
            );
          }
        }
      }
      cache.faceVerts = faces.vertices;
      cache.glassVerts = glass.vertices;
      cache.edgeVerts = edges.vertices;
    }
    function pushEdge(mesh, ax, ay, az, bx, by, bz, color, thickness, width, height, range) {
      const dx = bx - ax, dy = by - ay;
      const length = Math.hypot(dx, dy);
      if (length < 1e-6) return;
      const half = thickness * 0.5;
      const nx = -dy / length * half, ny = dx / length * half;
      const z1 = ndcDepth(az, range) - 2e-4;
      const z2 = ndcDepth(bz, range) - 2e-4;
      const ax1 = ndcX(ax + nx, width), ay1 = ndcY(ay + ny, height);
      const ax2 = ndcX(ax - nx, width), ay2 = ndcY(ay - ny, height);
      const bx1 = ndcX(bx + nx, width), by1 = ndcY(by + ny, height);
      const bx2 = ndcX(bx - nx, width), by2 = ndcY(by - ny, height);
      const quad = [
        [ax1, ay1, z1],
        [bx1, by1, z2],
        [bx2, by2, z2],
        [ax1, ay1, z1],
        [bx2, by2, z2],
        [ax2, ay2, z1]
      ];
      mesh.ensure(6);
      for (const [x, y, z] of quad) {
        const offset = mesh.vertices * EDGE_STRIDE;
        const data = mesh.data;
        data[offset] = x;
        data[offset + 1] = y;
        data[offset + 2] = z;
        data[offset + 3] = color[0];
        data[offset + 4] = color[1];
        data[offset + 5] = color[2];
        mesh.vertices += 1;
      }
    }
    function buildGrid(viewport, dark) {
      const key = viewport.width + "x" + viewport.height + (dark ? "d" : "l");
      if (cache.gridKey === key) return;
      cache.gridKey = key;
      grid.reset();
      const segments = gridSegments(viewport.width, viewport.height);
      for (const segment of segments) {
        const color = hexRgb(segment.color);
        const a = segment.a, b = segment.b;
        grid.ensure(2);
        for (const point of [a, b]) {
          const offset = grid.vertices * GRID_STRIDE;
          const data = grid.data;
          data[offset] = ndcX(point[0], viewport.width);
          data[offset + 1] = ndcY(point[1], viewport.height);
          data[offset + 2] = 0;
          data[offset + 3] = color[0];
          data[offset + 4] = color[1];
          data[offset + 5] = color[2];
          grid.vertices += 1;
        }
      }
      cache.gridVerts = grid.vertices;
    }
    function upload(mesh, handle) {
      if (!mesh.vertices) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, handle);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.view(), gl.DYNAMIC_DRAW);
    }
    return {
      id: "webgl2",
      label: "WebGL2",
      available: () => ensure(),
      render(hits, viewport, options = {}) {
        if (!ensure() || !gl) throw new Error("WebGL2 unavailable");
        resize(viewport);
        if (canvas2) canvas2.style.display = "block";
        const dark = options.dark ?? viewport.dark ?? document.body.dataset.theme !== "light";
        const key = [
          options.hoverKey || "",
          [...options.selected || state.selected].sort().join(","),
          options.showHidden ?? state.showHidden,
          options.inside ?? state.inside,
          viewport.width,
          viewport.height
        ].join("|");
        if (cache.hits !== hits || cache.key !== key) {
          build(hits, options, viewport);
          cache.hits = hits;
          cache.key = key;
        }
        if (options.grid !== false) buildGrid(viewport, dark);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.useProgram(bgProgram);
        gl.uniform3fv(bgTop, dark ? [0.208, 0.227, 0.239] : [0.949, 0.957, 0.957]);
        gl.uniform3fv(bgBottom, dark ? [0.137, 0.153, 0.165] : [0.831, 0.863, 0.867]);
        gl.bindVertexArray(bgVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (grid.vertices) {
          upload(grid, gridBuffer);
          gl.useProgram(edgeProgram);
          gl.bindVertexArray(gridVao);
          gl.drawArrays(gl.LINES, 0, grid.vertices);
        }
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LESS);
        gl.depthMask(true);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1, 1);
        gl.disable(gl.BLEND);
        gl.useProgram(faceProgram);
        if (faces.vertices) {
          upload(faces, faceBuffer);
          gl.bindVertexArray(faceVao);
          gl.drawArrays(gl.TRIANGLES, 0, faces.vertices);
        }
        if (glass.vertices) {
          upload(glass, faceBuffer);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.bindVertexArray(faceVao);
          gl.drawArrays(gl.TRIANGLES, 0, glass.vertices);
          gl.disable(gl.BLEND);
          gl.depthMask(true);
        }
        if (edges.vertices) {
          upload(edges, edgeBuffer);
          gl.useProgram(edgeProgram);
          gl.polygonOffset(-1, -1);
          gl.depthFunc(gl.LEQUAL);
          gl.bindVertexArray(edgeVao);
          gl.drawArrays(gl.TRIANGLES, 0, edges.vertices);
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindVertexArray(null);
      },
      dispose() {
        if (!gl) return;
        gl.deleteProgram(faceProgram);
        gl.deleteProgram(edgeProgram);
        gl.deleteProgram(bgProgram);
        gl.deleteBuffer(faceBuffer);
        gl.deleteBuffer(edgeBuffer);
        gl.deleteBuffer(gridBuffer);
        gl.deleteBuffer(bgBuffer);
        gl.deleteVertexArray(faceVao);
        gl.deleteVertexArray(edgeVao);
        gl.deleteVertexArray(gridVao);
        gl.deleteVertexArray(bgVao);
        gl = null;
      }
    };
  }

  // web/studio/viewport.js
  function bounds(points) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const point of points) {
      point.forEach((value, index) => {
        min[index] = Math.min(min[index], value);
        max[index] = Math.max(max[index], value);
      });
    }
    return { min, max };
  }
  function focalPixels(height = canvas.clientHeight || 500) {
    return height / (2 * Math.tan(perspectiveFov / 2));
  }
  function fit() {
    const world = state.meshes.flatMap((mesh) => mesh.vertices);
    if (!world.length) world.push([-6, -4, 0], [6, 4, 0]);
    const box = bounds(world);
    camera.center = /** @type {QreaseePoint} */
    box.min.map((low, i) => (low + box.max[i]) / 2);
    const width = canvas.clientWidth || $("#layout-stage").clientWidth || 800;
    const height = canvas.clientHeight || 500;
    if (camera.perspective) {
      const focal = focalPixels(height);
      const [right, down, depth] = cameraAxes();
      let distance = 1;
      for (const point of world) {
        const relative = point.map((value, i) => value - camera.center[i]);
        const [u, v, d] = [right, down, depth].map((axis) => axis.reduce((sum, value, i) => sum + value * relative[i], 0));
        distance = Math.max(
          distance,
          d + Math.abs(u) * focal / (width * 0.69 / 2),
          d + Math.abs(v) * focal / (height * 0.63 / 2)
        );
      }
      camera.distance = distance * 1.05;
      camera.scale = focal / camera.distance;
      camera.baseDistance = camera.distance;
    } else {
      camera.distance = Math.max(8, 1.75 * Math.hypot(...box.max.map((high, i) => high - box.min[i])) / 2);
      const { min: min2, max: max2 } = bounds(world.map(projectPoint));
      camera.scale = clamp(Math.min(
        width * 0.69 / Math.max(1, max2[0] - min2[0]),
        height * 0.63 / Math.max(1, max2[1] - min2[1])
      ), 0.05, 300);
    }
    const { min, max } = bounds(world.map(projectPoint));
    camera.base = camera.scale;
    camera.x = -(min[0] + max[0]) / 2 * camera.scale;
    camera.y = -(min[1] + max[1]) / 2 * camera.scale;
    redraw();
  }
  function cameraView(value) {
    [camera.yaw, camera.pitch] = views[value];
    camera.axes = null;
    camera.perspective = value === "perspective";
    state.inference = null;
    $("#camera").value = value;
    fit();
  }
  function zoom(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
    if (camera.perspective) {
      const pivot = orbitPivot([x, y]);
      const [, , depth] = cameraAxes();
      const eye = camera.center.map((value, i) => value + camera.distance * depth[i]);
      const fromEye = Math.hypot(...eye.map((value, i) => value - pivot[i]));
      const ratio2 = 1 / factor;
      const direction = fromEye > 1e-9 ? pivot.map((value, i) => (value - eye[i]) / fromEye) : depth.map((value) => -value);
      const step = (1 - ratio2) * Math.max(fromEye, 1.2);
      const nextEye = eye.map((value, i) => value + step * direction[i]);
      camera.distance = clamp(camera.distance * ratio2, 0.1, 1e5);
      camera.center = /** @type {QreaseePoint} */
      nextEye.map((value, i) => value - camera.distance * depth[i]);
      camera.scale = focalPixels() / camera.distance;
      redraw();
      return;
    }
    const before = camera.scale;
    camera.scale = clamp(camera.scale * factor, 0.02, 750);
    const ratio = camera.scale / before;
    const dx = x - canvas.clientWidth / 2, dy = y - canvas.clientHeight / 2;
    camera.x = dx + (camera.x - dx) * ratio;
    camera.y = dy + (camera.y - dy) * ratio;
    redraw();
  }
  $("#camera").onchange = (event) => cameraView(event.target.value);
  $("#fit").onclick = fit;
  $("#zoom-in").onclick = () => zoom(1.2);
  $("#zoom-out").onclick = () => zoom(1 / 1.2);
  function projectPoint(point) {
    const relative = point.map((value, i) => value - camera.center[i]);
    const [u, v, d] = cameraAxes().map((axis) => axis.reduce((sum, value, i) => sum + value * relative[i], 0));
    const w = camera.perspective ? 1 - d / camera.distance : 1;
    return w > (camera.perspective ? nearPlane / camera.distance - 1e-9 : 0) ? [u / w, v / w, d / w, w] : [NaN, NaN, d, w];
  }
  function stagePoint(point) {
    const [x, y, depth, w] = projectPoint(point);
    return [
      canvas.clientWidth / 2 + camera.x + x * camera.scale,
      canvas.clientHeight / 2 + camera.y + y * camera.scale,
      depth,
      w
    ];
  }
  function ground(position, z = 0) {
    const [x, y] = position;
    const [rightAxis, downAxis, depthAxis] = cameraAxes();
    const u = (x - canvas.clientWidth / 2 - camera.x) / camera.scale;
    const v = (y - canvas.clientHeight / 2 - camera.y) / camera.scale;
    const vertical = u * rightAxis[2] + v * downAxis[2];
    let depth, factor = 1;
    if (camera.perspective) {
      depth = (z - camera.center[2] - vertical) / (depthAxis[2] - vertical / camera.distance);
      factor = 1 - depth / camera.distance;
      if (!Number.isFinite(factor) || factor <= nearPlane / camera.distance) return null;
    } else {
      if (Math.abs(depthAxis[2]) < 0.03) return null;
      depth = (z - camera.center[2] - vertical) / depthAxis[2];
    }
    const point = (
      /** @type {QreaseePoint2} */
      [0, 1].map((i) => camera.center[i] + factor * (u * rightAxis[i] + v * downAxis[i]) + depth * depthAxis[i])
    );
    return point.every((value) => Math.abs(value) <= 2e4) ? point : null;
  }
  function redraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function forceDraw() {
    if (camera.perspective) camera.scale = focalPixels() / camera.distance;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    draw();
  }
  function revealObjects(items) {
    if (!items?.length) return false;
    const visible = items.some((object) => {
      const point = stagePoint([object.x, object.y, object.z + (object.height || 0) / 2]);
      return Number.isFinite(point[0]) && point[0] >= 0 && point[0] <= canvas.clientWidth && point[1] >= 0 && point[1] <= canvas.clientHeight;
    });
    if (visible) return false;
    fit();
    return true;
  }
  function polygon(points) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (points.length > 2) ctx.closePath();
  }
  function strokeLine(a, b, color, width = 1) {
    polygon([a, b]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function clipNear(world) {
    const [, , depth] = cameraAxes();
    const near = nearPlane;
    const distance = (point) => camera.distance - depth.reduce((sum, value, i) => sum + value * (point[i] - camera.center[i]), 0);
    const values = world.map(distance);
    if (values.every((value) => value >= near)) return world;
    if (values.every((value) => value < near)) return [];
    const crossing = (a, b, da, db) => a.map((value, i) => value + (b[i] - value) * (near - da) / (db - da));
    if (world.length === 2) {
      const cut = crossing(world[0], world[1], values[0], values[1]);
      return values[0] >= near ? [world[0], cut] : [cut, world[1]];
    }
    const clipped = [];
    for (let i = 0; i < world.length; i++) {
      const previous = (i + world.length - 1) % world.length;
      const inside = values[i] >= near, wasInside = values[previous] >= near;
      if (inside !== wasInside) clipped.push(crossing(world[previous], world[i], values[previous], values[i]));
      if (inside) clipped.push(world[i]);
    }
    return clipped;
  }
  function scene(meshes, objects2, projection) {
    const faces = [];
    const sections = projection === stagePoint ? activeSections() : [];
    const clip = projection === stagePoint && camera.perspective;
    meshes.forEach((mesh, index) => {
      if (!mesh || !mesh.vertices || !mesh.vertices.length) return;
      const object = objects2[index];
      if (object.hidden && !state.showHidden) return;
      const projected = mesh.vertices.map(projection);
      const smooth = object.surface_role === "side" && object.shape === "circle";
      const quiet = Boolean(object.hide_edges);
      const entries = mesh.faces.length ? mesh.faces : [[0, 1]];
      for (const [entryIndex, face] of entries.entries()) {
        const original = face.map((i) => mesh.vertices[i]);
        let world = original;
        for (const section of sections) {
          world = clipSectionPolygon(world, section);
          if (!world.length) break;
        }
        if (!world.length) continue;
        const visible = clip ? clipNear(world) : world;
        if (visible.length < Math.min(face.length, 3)) continue;
        const points = visible === original ? face.map((i) => projected[i]) : visible.map(projection);
        if (points.some((point) => !Number.isFinite(point[0]))) continue;
        const area2 = points.reduce((sum, p, i) => {
          const q = points[(i + 1) % points.length];
          return sum + p[0] * q[1] - q[0] * p[1];
        }, 0);
        if (face.length > 2 && (Math.abs(area2) < 1e-6 || projection !== stagePoint && area2 > 0 && object.height)) continue;
        let tone = 1, top = false;
        if (mesh.faces.length) {
          const heights = face.map((i) => mesh.vertices[i][2]);
          top = heights.every((h) => h === object.z + object.height);
          if (smooth) {
            tone = smoothTone(world);
          } else if (!top) {
            const a = mesh.vertices[face[0]], b = mesh.vertices[face[1]];
            tone = b[1] - a[1] - (b[0] - a[0]) > 0 ? 0.82 : 0.69;
          }
        }
        const ring = object.profile?.points.length;
        const edges = visible === original && ring && face.length === 3 ? face.map((index2, i) => {
          const delta = Math.abs(index2 % ring - face[(i + 1) % face.length] % ring);
          return delta === 1 || delta === ring - 1;
        }) : null;
        faces.push({
          object,
          points,
          edges,
          world: visible,
          top,
          tone,
          cut: mesh.cut,
          hidden: Boolean(object.hidden),
          depth: points.reduce((sum, p) => sum + p[2], 0) / points.length,
          smooth,
          quiet,
          key: object.id + ":" + index + ":" + entryIndex
        });
      }
    });
    if (sections.length) faces.push(...sectionCaps(meshes, objects2, projection, sections));
    hideSoftSeams(faces);
    return orderFaces(faces);
  }
  function hideSoftSeams(faces) {
    if (!faces.length) return;
    const openingSolids = /* @__PURE__ */ new Set();
    for (const face of faces)
      if (face.object.opening_id && face.object.solid_id) openingSolids.add(face.object.solid_id);
    const softFace = (face) => Boolean(face.object.soft_edges) || Boolean(face.object.solid_id && !face.object.opening_id && openingSolids.has(face.object.solid_id));
    if (!faces.some(softFace)) return;
    const planeOf = (face) => {
      if (!face.world || face.world.length < 3) return null;
      const a = face.world[0];
      const b = face.world.find((point) => Math.hypot(...point.map((value, index) => value - a[index])) > 1e-6);
      if (!b) return null;
      const ab = b.map((value, index) => value - a[index]);
      const c = face.world.find((point) => {
        const ac2 = point.map((value, index) => value - a[index]);
        return Math.hypot(
          ab[1] * ac2[2] - ab[2] * ac2[1],
          ab[2] * ac2[0] - ab[0] * ac2[2],
          ab[0] * ac2[1] - ab[1] * ac2[0]
        ) > 1e-6;
      });
      if (!c) return null;
      const ac = c.map((value, index) => value - a[index]);
      const normal = normalizePoint(
        /** @type {QreaseePoint} */
        [
          ab[1] * ac[2] - ab[2] * ac[1],
          ab[2] * ac[0] - ab[0] * ac[2],
          ab[0] * ac[1] - ab[1] * ac[0]
        ]
      );
      return { normal, offset: dotPoint(normal, a) };
    };
    const planeCache = /* @__PURE__ */ new Map();
    const planeFor = (face) => {
      if (!planeCache.has(face)) planeCache.set(face, planeOf(face));
      return planeCache.get(face);
    };
    const samePlane = (first, second) => {
      const a = planeFor(first), b = planeFor(second);
      if (!a || !b) return false;
      const dot = dotPoint(a.normal, b.normal);
      return Math.abs(dot) > 0.9999 && Math.abs(a.offset - Math.sign(dot) * b.offset) < 1e-4;
    };
    const related = (first, second) => {
      const a = first.object.solid_id, b = second.object.solid_id;
      if (a || b) return Boolean(a && b && a === b);
      return (first.object.container?.id ?? null) === (second.object.container?.id ?? null);
    };
    const groups = /* @__PURE__ */ new Map();
    for (const face of faces) {
      if (!face.world || face.world.length < 2) continue;
      const count = face.world.length;
      const limit = count === 2 ? 1 : count;
      for (let index = 0; index < limit; index++) {
        const a = face.world[index], b = face.world[(index + 1) % count];
        const delta = b.map((value, i) => value - a[i]);
        const length = Math.hypot(...delta);
        if (length < 1e-9) continue;
        let direction = delta.map((value) => value / length);
        const first = direction.find((value) => Math.abs(value) > 1e-6) || 0;
        if (first < 0) direction = direction.map((value) => -value);
        const moment = [
          direction[1] * a[2] - direction[2] * a[1],
          direction[2] * a[0] - direction[0] * a[2],
          direction[0] * a[1] - direction[1] * a[0]
        ];
        const key = direction.map((value) => Math.round(value * 1e5)).join(",") + "|" + moment.map((value) => Math.round(value * 1e5)).join(",");
        const start = dotPoint(direction, a), end = dotPoint(direction, b);
        let group = groups.get(key);
        if (!group) {
          group = [];
          groups.set(key, group);
        }
        group.push({ face, index, flip: first < 0, start: Math.min(start, end), end: Math.max(start, end) });
      }
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      for (const entry of group) {
        if (!softFace(entry.face)) continue;
        const length = entry.end - entry.start;
        if (length <= 1e-4) continue;
        const ranges = [];
        for (const other of group) {
          if (other.face === entry.face) continue;
          const start = Math.max(entry.start, other.start), end = Math.min(entry.end, other.end);
          if (end - start <= 1e-4) continue;
          if (!samePlane(entry.face, other.face) || !related(entry.face, other.face)) continue;
          const from = entry.flip ? (entry.end - end) / length : (start - entry.start) / length;
          const till = entry.flip ? (entry.end - start) / length : (end - entry.start) / length;
          ranges.push([from, till]);
        }
        if (!ranges.length) continue;
        ranges.sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const range of ranges) {
          const last = merged[merged.length - 1];
          if (last && range[0] <= last[1] + 1e-4) last[1] = Math.max(last[1], range[1]);
          else merged.push([...range]);
        }
        if (!entry.face.edgeHides) entry.face.edgeHides = Array(entry.face.world.length);
        const current = entry.face.edgeHides[entry.index];
        if (current) current.push(...merged);
        else entry.face.edgeHides[entry.index] = merged;
      }
    }
  }
  function orderFaces(faces) {
    faces.sort((a, b) => a.depth - b.depth);
    if (faces.length > 700) return faces;
    const geometry = faces.map((face) => {
      const points = face.points;
      if (points.length < 3) return null;
      const [a, b] = points;
      const c = points.find((point) => Math.abs(side(a, b, point)) > 1e-7);
      if (!c) return null;
      const determinant = side(a, b, c);
      const dx = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / determinant;
      const dy = ((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / determinant;
      const area2 = points.reduce((sum, point, i) => sum + side([0, 0], point, points[(i + 1) % points.length]), 0);
      return { points, sign: Math.sign(area2), box: bounds(points), depth: ([x, y]) => a[2] + dx * (x - a[0]) + dy * (y - a[1]) };
    });
    const edges = faces.map(() => []);
    const incoming = faces.map(() => 0);
    for (let i = 0; i < geometry.length; i++) {
      const a = geometry[i];
      if (!a) continue;
      for (let j = i + 1; j < geometry.length; j++) {
        const b = geometry[j];
        if (!b || a.box.max.slice(0, 2).some((max, k) => max <= b.box.min[k] || b.box.max[k] <= a.box.min[k])) continue;
        const shared = overlap(a, b);
        if (shared.length < 3) continue;
        const area2 = shared.reduce((sum, point, k) => sum + side([0, 0], point, shared[(k + 1) % shared.length]), 0);
        if (Math.abs(area2) < 1e-7) continue;
        const delta = shared.reduce((sum, p) => sum + a.depth(p) - b.depth(p), 0) / shared.length;
        if (Math.abs(delta) < 1e-7) continue;
        const back = delta > 0 ? j : i, front = delta > 0 ? i : j;
        edges[back].push(front);
        incoming[front]++;
      }
    }
    const output = [];
    while (output.length < faces.length) {
      let i = incoming.findIndex((count) => count === 0);
      if (i === -1) i = incoming.findIndex((count) => count > 0);
      incoming[i] = -1;
      output.push(faces[i]);
      edges[i].forEach((index) => {
        if (incoming[index] > 0) incoming[index]--;
      });
    }
    return output;
  }
  var side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  function overlap(a, b) {
    let shape = a.points;
    for (let i = 0; i < b.points.length && shape.length; i++) {
      const start = b.points[i], end = b.points[(i + 1) % b.points.length];
      const clipped = [];
      for (let j = 0; j < shape.length; j++) {
        const p = shape[j], q = shape[(j + 1) % shape.length];
        const here = b.sign * side(start, end, p), there = b.sign * side(start, end, q);
        if (here >= 0) clipped.push(p);
        if (here >= 0 !== there >= 0) {
          const t2 = here / (here - there);
          clipped.push([p[0] + (q[0] - p[0]) * t2, p[1] + (q[1] - p[1]) * t2]);
        }
      }
      shape = clipped;
    }
    return shape;
  }
  function shade(color, multiplier) {
    const value = parseInt(color.slice(1), 16);
    return "rgb(" + [16, 8, 0].map((shift) => Math.round((value >> shift & 255) * multiplier)).join(",") + ")";
  }
  function drawMaterialTexture(face) {
    const material = face.object.material;
    const preset = material ? materialById.get(material) : null;
    if (!preset || preset.pattern === "paint" || face.points.length < 3) return;
    const world = face.world && face.world.length === face.points.length ? face.world : [];
    if (world.length < 3) return;
    const origin = world[0];
    let u = null;
    for (let i = 1; i < world.length; i++) {
      const delta = [world[i][0] - origin[0], world[i][1] - origin[1], world[i][2] - origin[2]];
      const length = Math.hypot(delta[0], delta[1], delta[2]);
      if (length > 1e-6) {
        u = delta.map((value) => value / length);
        break;
      }
    }
    const normal = u ? faceNormal(world) : null;
    if (!u || !normal) return;
    const cross = [
      normal[1] * u[2] - normal[2] * u[1],
      normal[2] * u[0] - normal[0] * u[2],
      normal[0] * u[1] - normal[1] * u[0]
    ];
    const crossLength = Math.hypot(cross[0], cross[1], cross[2]);
    if (crossLength < 1e-6) return;
    const v = cross.map((value) => value / crossLength);
    const plane = world.map((point) => {
      const delta = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
      return [dotPoint(delta, u), dotPoint(delta, v)];
    });
    const minU = Math.min(...plane.map((point) => point[0])), maxU = Math.max(...plane.map((point) => point[0]));
    const minV = Math.min(...plane.map((point) => point[1])), maxV = Math.max(...plane.map((point) => point[1]));
    const spanU = maxU - minU, spanV = maxV - minV;
    if (spanU < 1e-4 || spanV < 1e-4) return;
    const at = (a, b) => (
      /** @type {QreaseePoint} */
      [
        origin[0] + u[0] * a + v[0] * b,
        origin[1] + u[1] * a + v[1] * b,
        origin[2] + u[2] * a + v[2] * b
      ]
    );
    const project = (a, b) => stagePoint(at(a, b));
    const scaleCm = safeScale(face.object.material_scale || preset.tileCm);
    const tile = Math.max(0.02, scaleCm / 100, spanU / 220, spanV / 220);
    let seed = 2166136261;
    for (const character of face.object.id + preset.pattern) {
      seed ^= character.charCodeAt(0);
      seed = Math.imul(seed, 16777619);
    }
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      return seed / 4294967296;
    };
    const xs = face.points.map((point) => point[0]), ys = face.points.map((point) => point[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    ctx.save();
    polygon(face.points);
    ctx.clip();
    const line = (a1, b1, a2, b2, color2, width = 0.85) => {
      const first = project(a1, b1), second = project(a2, b2);
      if (!Number.isFinite(first[0]) || !Number.isFinite(second[0])) return;
      ctx.strokeStyle = color2;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(first[0], first[1]);
      ctx.lineTo(second[0], second[1]);
      ctx.stroke();
    };
    const rows = (step, color2 = "#00000038") => {
      for (let value = Math.ceil(minV / step) * step; value <= maxV; value += step)
        line(minU, value, maxU, value, color2);
    };
    if (preset.pattern === "image") {
      const image = materialImages.get(material);
      if (image && image.complete && image.naturalWidth) {
        const centerU = (minU + maxU) / 2, centerV = (minV + maxV) / 2;
        const base = project(centerU, centerV), alongU = project(centerU + 1, centerV), alongV = project(centerU, centerV + 1);
        const perPixel = tile / image.naturalWidth;
        const mx = (alongU[0] - base[0]) * perPixel, my = (alongU[1] - base[1]) * perPixel;
        const nx = (alongV[0] - base[0]) * perPixel, ny = (alongV[1] - base[1]) * perPixel;
        if (Number.isFinite(mx) && Number.isFinite(my) && Number.isFinite(nx) && Number.isFinite(ny) && Math.abs(mx * ny - my * nx) > 1e-9) {
          const pattern = ctx.createPattern(image, "repeat");
          if (pattern && pattern.setTransform && typeof DOMMatrix !== "undefined") {
            pattern.setTransform(new DOMMatrix([mx, my, nx, ny, base[0], base[1]]));
            ctx.fillStyle = pattern;
            ctx.fillRect(left, top, right - left, bottom - top);
          } else {
            const step = Math.max(tile, spanU / 24, spanV / 24);
            const scale = step / tile;
            ctx.transform(mx * scale, my * scale, nx * scale, ny * scale, base[0], base[1]);
            const startU = Math.floor((minU - centerU) / step), endU = Math.ceil((maxU - centerU) / step);
            const startV = Math.floor((minV - centerV) / step), endV = Math.ceil((maxV - centerV) / step);
            for (let row = startV; row <= endV; row++) for (let column = startU; column <= endU; column++)
              ctx.drawImage(image, column * image.naturalWidth, row * image.naturalHeight);
          }
        }
      }
      ctx.restore();
      return;
    }
    const color = preset.color || "#cccccc";
    const light = (Number("0x" + color.slice(1, 3)) * 299 + Number("0x" + color.slice(3, 5)) * 587 + Number("0x" + color.slice(5, 7)) * 114) / 1e3 > 140;
    if (preset.pattern === "brick") {
      const row = tile * 0.5;
      rows(row, "#00000042");
      for (let value = Math.ceil(minV / row) * row; value <= maxV; value += row) {
        const offset = Math.round(value / row) % 2 ? tile * 0.5 : 0;
        for (let a = Math.ceil((minU - offset) / tile) * tile + offset; a <= maxU; a += tile)
          line(a, value, a, Math.min(maxV, value + row), "#00000038");
      }
    } else if (preset.pattern === "block") {
      const row = tile * 0.4, width = tile * 0.8;
      rows(row, "#00000036");
      for (let value = Math.ceil(minV / row) * row; value <= maxV; value += row) {
        const offset = Math.round(value / row) % 2 ? width * 0.5 : 0;
        for (let a = Math.ceil((minU - offset) / width) * width + offset; a <= maxU; a += width)
          line(a, value, a, Math.min(maxV, value + row), "#00000030");
      }
    } else if (preset.pattern === "timber") {
      for (let value = Math.ceil(minV / tile) * tile; value <= maxV; value += tile) {
        line(minU, value, maxU, value, "#0000003c", 1);
        line(minU, value + tile * 0.18, maxU, value + tile * 0.18, "#00000024", 0.6);
        line(minU, value + tile * 0.46, maxU, value + tile * 0.46, "#00000018", 0.6);
        line(minU, value + tile * 0.72, maxU, value + tile * 0.72, "#ffffff1c", 0.6);
      }
    } else if (preset.pattern === "zinc" || preset.pattern === "metal") {
      for (let a = Math.ceil(minU / tile) * tile; a <= maxU; a += tile) {
        line(a, minV, a, maxV, "#00000036");
        line(a + tile * 0.03, minV, a + tile * 0.03, maxV, "#ffffff50", 0.8);
      }
    } else if (preset.pattern === "tile") {
      const row = tile * 0.42, width = tile * 0.55;
      rows(row, "#00000044");
      for (let value = Math.ceil(minV / row) * row; value <= maxV; value += row) {
        const offset = Math.round(value / row) % 2 ? width * 0.5 : 0;
        for (let a = Math.ceil((minU - offset) / width) * width + offset; a <= maxU; a += width) {
          line(a, value, a, Math.min(maxV, value + row), "#00000038");
          line(a + 8e-3, value, a + 8e-3, Math.min(maxV, value + row), "#ffffff40", 0.7);
        }
      }
    } else if (preset.pattern === "ceramic") {
      const grout = light ? "#0000002e" : "#ffffff26", bevel = light ? "#ffffff55" : "#00000030";
      for (let a = Math.ceil(minU / tile) * tile; a <= maxU; a += tile) {
        line(a, minV, a, maxV, grout, 1.1);
        line(a + 0.012, minV, a + 0.012, maxV, bevel, 0.6);
      }
      for (let value = Math.ceil(minV / tile) * tile; value <= maxV; value += tile) {
        line(minU, value, maxU, value, grout, 1.1);
        line(minU, value + 0.012, maxU, value + 0.012, bevel, 0.6);
      }
    } else if (preset.pattern === "glass") {
      ctx.fillStyle = "#ffffff12";
      ctx.fillRect(left, top, right - left, bottom - top);
      const step = tile * 1.4;
      for (let offset = minV - minU; offset <= maxV - minU; offset += step)
        line(minU, minU + offset, maxU, maxU + offset, "#ffffff3a", 1.2);
    } else if (preset.pattern === "grass" || preset.pattern === "sand" || preset.pattern === "asphalt") {
      const count = clamp(Math.round(spanU * spanV / (tile * tile) * 6), 16, 140);
      for (let i = 0; i < count; i++) {
        const point = project(minU + random() * spanU, minV + random() * spanV);
        if (!Number.isFinite(point[0])) continue;
        if (preset.pattern === "grass") {
          ctx.strokeStyle = i % 3 ? "#ffffff42" : "#00000038";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(point[0], point[1]);
          ctx.lineTo(point[0] + (random() - 0.5) * 2, point[1] - 2 - random() * 3);
          ctx.stroke();
        } else {
          ctx.fillStyle = i % 3 ? "#ffffff45" : preset.pattern === "asphalt" ? "#0000004a" : "#00000028";
          ctx.beginPath();
          ctx.arc(point[0], point[1], random() * 1.4 + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  function smoothTone(face) {
    const [a, b, c] = face;
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const length = Math.hypot(normal[0], normal[1], normal[2]) || 1;
    return 0.68 + 0.24 * Math.abs((normal[0] * 0.55 + normal[1] * 0.45) / length);
  }
  function gridSegments2(width, height) {
    const dark = document.body.dataset.theme !== "light";
    const minor = dark ? "#3f4447" : "#c4cfd1";
    const major = dark ? "#51575b" : "#acb9bd";
    const xAxis = dark ? "#5b8a76" : "#619a83";
    const yAxis = dark ? "#9c6661" : "#bd7f78";
    const samples = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const point = ground([width * i / 4, height * j / 4]);
      if (point) samples.push(point);
    }
    if (!samples.length) return [];
    const corners = samples;
    const { min, max } = bounds(corners);
    const segments = [];
    const gridLine = (start, end, color, weight) => {
      const a = stagePoint(start), b = stagePoint(end);
      if (Number.isFinite(a[0]) && Number.isFinite(b[0])) segments.push({ a, b, color, weight });
    };
    const step = Math.max(1, 10 ** Math.ceil(Math.log10(Math.max(max[0] - min[0], max[1] - min[1]) / 150)));
    for (let x = Math.floor(min[0] / step) * step; x <= max[0]; x += step) {
      gridLine(
        [x, min[1], 0],
        [x, max[1], 0],
        x === 0 ? xAxis : x % (5 * step) === 0 ? major : minor,
        x === 0 ? 1.1 : 0.75
      );
    }
    for (let y = Math.floor(min[1] / step) * step; y <= max[1]; y += step) {
      gridLine(
        [min[0], y, 0],
        [max[0], y, 0],
        y === 0 ? yAxis : y % (5 * step) === 0 ? major : minor,
        y === 0 ? 1.1 : 0.75
      );
    }
    return segments;
  }
  function drawGrid(width, height) {
    for (const segment of gridSegments2(width, height))
      strokeLine(segment.a, segment.b, segment.color, segment.weight);
  }
  function svg(name, attributes = {}, content) {
    const element = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (content !== void 0) element.textContent = content;
    return element;
  }
  function drawAxes() {
    const holder = $("#orientation");
    const axes = svg("svg", { viewBox: "0 0 83 76", "aria-hidden": true });
    const orientation = cameraAxes();
    const project = (point) => orientation.map((axis) => axis.reduce((sum, value, i) => sum + value * point[i], 0));
    axes.append(svg("circle", { cx: 42, cy: 37, r: 30, fill: "#f9fbfc", stroke: "#b9c2ca" }));
    [[1, 0, 0, "X", "#ae554d"], [0, 1, 0, "Y", "#2c725a"], [0, 0, 1, "Z", "#395f9a"]].forEach(([x, y, z, label, color]) => {
      const [dx, dy] = project([x, y, z]);
      if (Math.hypot(dx, dy) < 0.01) return;
      const a = [42 + dx * 19, 37 + dy * 19];
      axes.append(svg("line", { x1: 42, y1: 37, x2: a[0], y2: a[1], stroke: color, "stroke-width": 1.4 }));
      axes.append(svg("text", { x: 42 + dx * 24, y: 39 + dy * 24, "text-anchor": "middle", fill: color, "font-size": 8, "font-weight": 700 }, label));
    });
    axes.append(svg("circle", { cx: 42, cy: 37, r: 2, fill: "#35404d" }));
    holder.replaceChildren(axes);
  }
  function rendererViewport(width, height) {
    return {
      width,
      height,
      dpr: Math.min(2, window.devicePixelRatio || 1),
      dark: document.body.dataset.theme !== "light"
    };
  }
  function paintCanvasScene(hits, viewport, options = {}) {
    const { width, height } = viewport;
    const dpr = viewport.dpr || 1;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = options.dark ?? viewport.dark ?? document.body.dataset.theme !== "light";
    const backdrop = ctx.createLinearGradient(0, 0, 0, height);
    backdrop.addColorStop(0, dark ? "#353a3d" : "#f2f4f4");
    backdrop.addColorStop(1, dark ? "#23272a" : "#d4dcdd");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);
    if (options.grid !== false) drawGrid(width, height);
    const selectedSet = options.selected || state.selected;
    const hoverKey = options.hoverKey ?? state.hoverKey;
    const showHidden = options.showHidden ?? state.showHidden;
    const inside = options.inside ?? state.inside;
    const pocketFloors = new Map(hits.filter((face) => face.object.opening_id && face.object.surface_role === "pocket").map((face) => [face.object.opening_id, face.object]));
    const segmentKey = (a, b) => {
      const first = a.map((value) => Math.round(value * 1e4) / 1e4);
      const second = b.map((value) => Math.round(value * 1e4) / 1e4);
      return JSON.stringify([first, second].sort());
    };
    const pocketRim = /* @__PURE__ */ new Set();
    if (pocketFloors.size) {
      for (const face of hits) {
        const object = face.object;
        const floor = pocketFloors.get(object?.opening_id);
        if (!floor || object.surface_role !== "side" || face.world.length < 2) continue;
        const origin = object.opening_origin || floor.opening_origin || [floor.x, floor.y, floor.z];
        const normal = surfaceNormal(floor);
        const onPlane = (point) => Math.abs(dotPoint([
          point[0] - origin[0],
          point[1] - origin[1],
          point[2] - origin[2]
        ], normal)) < 1e-4;
        for (let index = 0; index < face.world.length; index++) {
          const next = (index + 1) % face.world.length;
          if (onPlane(face.world[index]) && onPlane(face.world[next]))
            pocketRim.add(segmentKey(face.world[index], face.world[next]));
        }
      }
    }
    for (const face of hits) {
      const selected = selectedSet.has(targetId(face.object));
      const hovered = !selected && hoverKey && (hoverKey === face.key || face.smooth && hoverKey === face.object.id);
      polygon(face.points);
      if (face.points.length > 2) {
        const hiddenFace2 = showHidden && face.object.hidden;
        const grayFace = showHidden && !face.object.hidden;
        const outsideContext = Boolean(inside) && face.object.container?.id !== inside;
        const glassFace = face.object.material === "glass" && !hiddenFace2 && !grayFace && !outsideContext && !face.section;
        ctx.fillStyle = hiddenFace2 ? shade("#e8932a", Math.max(0.8, face.tone)) : grayFace || outsideContext ? shade("#aeb4ba", face.tone) : shade(face.object.color, face.section ? 0.9 : face.tone);
        if (glassFace) {
          ctx.save();
          ctx.globalAlpha = 0.26;
          ctx.fill();
          ctx.restore();
        } else ctx.fill();
        if (!showHidden && !outsideContext) drawMaterialTexture(face);
        if (selected || hovered) {
          ctx.save();
          ctx.fillStyle = selected ? selectionPattern : hoverPattern;
          ctx.fill();
          ctx.restore();
        }
      }
      const hiddenFace = showHidden && face.object.hidden;
      ctx.strokeStyle = hiddenFace ? "#e8932a" : face.section ? "#c87936" : showHidden ? "#7f8a94" : selected ? "#c87936" : dark ? "#aeb3b7" : "#4f5150";
      ctx.lineWidth = hiddenFace ? 1.6 : face.section ? 1.35 : selected ? 1.65 : 0.8;
      if (!face.smooth && !face.quiet) {
        ctx.beginPath();
        const world = face.world;
        for (let i = 0; i < face.points.length; i++) {
          if (face.edges && !face.edges[i]) continue;
          if (face.hiddenEdgeIndices?.has(i)) continue;
          const next = (i + 1) % face.points.length;
          if (pocketRim.size && world.length === face.points.length && pocketRim.has(segmentKey(world[i], world[next]))) continue;
          const a = face.points[i], b = face.points[next];
          const hides = face.edgeHides?.[i];
          if (!hides?.length) {
            ctx.moveTo(...a.slice(0, 2));
            ctx.lineTo(...b.slice(0, 2));
            continue;
          }
          const at = (t2) => [a[0] + (b[0] - a[0]) * t2, a[1] + (b[1] - a[1]) * t2];
          let cursor = 0;
          for (const range of hides) {
            const start = Math.max(0, Math.min(1, range[0]));
            const finish = Math.max(0, Math.min(1, range[1]));
            if (start - cursor > 1e-4) {
              ctx.moveTo(...at(cursor));
              ctx.lineTo(...at(start));
            }
            cursor = Math.max(cursor, finish);
          }
          if (1 - cursor > 1e-4) {
            ctx.moveTo(...at(cursor));
            ctx.lineTo(...at(1));
          }
        }
        ctx.stroke();
      }
    }
  }
  registerRenderer(createCanvasRenderer(paintCanvasScene));
  registerRenderer(createWebGL2Renderer());
  function draw() {
    frame = 0;
    if (state.layout) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const view = rendererViewport(width, height);
    const activeRenderer = resolveRenderer();
    const glCanvas = (
      /** @type {HTMLCanvasElement|null} */
      document.getElementById("viewport-gl")
    );
    if (glCanvas) glCanvas.style.display = activeRenderer.id === "canvas" ? "none" : "block";
    if (activeRenderer.id !== "canvas") {
      const dpr = view.dpr || 1;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
    }
    const drag = state.drag;
    const pending = state.drawPending;
    if (state.doc) {
      let meshes = state.meshes, objects2 = state.doc.objects;
      let updates = drag?.updates || pending?.updates || state.movePending?.updates || state.rotatePending?.updates;
      const pullDrag = drag?.tool === "pull" && drag.object ? drag : pending?.tool === "pull" && pending.object ? pending : null;
      let hidden = null, extra = [];
      if (pullDrag && updates?.[0]) {
        const plan = pullPreview(pullDrag.object, updates[0]);
        if (plan) {
          updates = [plan.update];
          hidden = plan.hidden;
          extra = plan.extra || [];
        }
      }
      if (updates) {
        const preview = new Map(updates.map((object) => [object.id, object]));
        meshes = objects2.map((object, i) => preview.has(object.id) ? previewMesh(preview.get(object.id)) : meshes[i]);
        objects2 = objects2.map((object) => preview.get(object.id) || object);
      }
      if (extra.length) {
        objects2 = [...objects2, ...extra];
        meshes = [...meshes, ...extra.map((object) => previewMesh(object))];
      }
      if (hidden?.size) {
        const keep = new Set(updates.map((object) => object.id));
        const nextMeshes = [], nextObjects = [];
        objects2.forEach((object, i) => {
          if (hidden.has(object.id) && !keep.has(object.id)) return;
          nextObjects.push(object);
          nextMeshes.push(meshes[i]);
        });
        meshes = nextMeshes;
        objects2 = nextObjects;
      }
      const sceneKey = updates ? null : JSON.stringify([
        width,
        height,
        camera.yaw,
        camera.pitch,
        camera.axes,
        camera.center,
        camera.x,
        camera.y,
        camera.scale,
        camera.distance,
        camera.perspective,
        state.doc.sections || [],
        state.sectionPending?.origin,
        state.sectionPending?.normal,
        sectionDragPreview?.origin,
        state.showHidden
      ]);
      if (sceneCache && !updates && sceneCache.meshes === meshes && sceneCache.objects === objects2 && sceneCache.key === sceneKey) state.hits = sceneCache.faces;
      else {
        state.hits = scene(meshes, objects2, stagePoint);
        if (!updates) sceneCache = { meshes, objects: objects2, key: sceneKey, faces: state.hits };
      }
      renderScene(state.hits, view, {
        selected: state.selected,
        hoverKey: state.hoverKey,
        showHidden: state.showHidden,
        inside: state.inside,
        guides: true,
        grid: true,
        dark: view.dark
      });
    } else {
      state.hits = [];
      renderScene(state.hits, view, { guides: false, grid: true, dark: view.dark });
    }
    if (state.doc) {
      if (state.tool === "offset" && state.offsetHover?.edge) {
        const [a, b] = state.offsetHover.edge;
        strokeLine(a, b, "#3a444e", 5);
        strokeLine(a, b, "#ffffff", 2.5);
      }
      drawSectionPlanes();
      drawModelGrids();
    }
    if (state.drag?.tool === "erase" && state.drag.seen?.size) {
      for (const face of state.hits) {
        if (face.object.shape !== "line" || !state.drag.seen.has(face.object.id)) continue;
        polygon(face.points);
        ctx.strokeStyle = "#d9534f";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }
    if (drag?.tool === "select" && drag.current) {
      const left = Math.min(drag.start[0], drag.current[0]), top = Math.min(drag.start[1], drag.current[1]);
      const width2 = Math.abs(drag.current[0] - drag.start[0]), height2 = Math.abs(drag.current[1] - drag.start[1]);
      const crossing = drag.current[0] < drag.start[0];
      ctx.fillStyle = crossing ? "#3677c522" : "#168a6522";
      ctx.fillRect(left, top, width2, height2);
      ctx.save();
      ctx.setLineDash(crossing ? [5, 4] : []);
      ctx.strokeStyle = crossing ? "#3677c5" : "#168a65";
      ctx.lineWidth = 1.3;
      ctx.strokeRect(left, top, width2, height2);
      ctx.restore();
    }
    if (drag?.preview || pending?.preview) {
      const mesh = previewMesh(drag?.preview || pending.preview);
      polygon(mesh.vertices.map(stagePoint));
      if (mesh.faces.length) {
        ctx.fillStyle = "#f0913b38";
        ctx.fill();
      }
      ctx.strokeStyle = "#bf671c";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const measurement2 = state.measurePending;
    if (measurement2) {
      const a = stagePoint(measurement2.origin), b = measurement2.end ? stagePoint(measurement2.end) : null;
      if (Number.isFinite(a[0]) && (!b || Number.isFinite(b[0]))) {
        ctx.save();
        if (b) {
          strokeLine(a, b, "#bf671c", 2);
          for (const [x, y] of [a, b]) {
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = "#fff";
            ctx.fill();
            ctx.strokeStyle = "#bf671c";
            ctx.stroke();
          }
          const label = lengthLabel(measurement2.distance);
          ctx.font = "bold 12px Segoe UI, sans-serif";
          const width2 = ctx.measureText(label).width + 14, height2 = 20;
          const left = clamp(b[0] + 10, 4, canvas.clientWidth - width2 - 4);
          const top = clamp(b[1] - height2 - 8, 4, canvas.clientHeight - height2 - 4);
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(left, top, width2, height2, 4);
          else ctx.rect(left, top, width2, height2);
          ctx.fillStyle = "#fffdf8";
          ctx.fill();
          ctx.strokeStyle = "#bf671c";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#703b11";
          ctx.fillText(label, left + 7, top + 14);
        } else {
          ctx.beginPath();
          ctx.arc(a[0], a[1], 4, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#bf671c";
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    if (state.movePending?.destination) {
      const a = stagePoint(state.movePending.start), b = stagePoint(state.movePending.destination);
      if (Number.isFinite(a[0]) && Number.isFinite(b[0])) {
        strokeLine(a, b, "#c87936", 1.3);
        for (const [x, y] of [a, b]) {
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#c87936";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
    if (state.rotatePending) {
      const pivot = stagePoint(state.rotatePending.pivot);
      if (Number.isFinite(pivot[0])) {
        if (state.rotatePending.destination) {
          const end = stagePoint(state.rotatePending.destination);
          if (Number.isFinite(end[0])) strokeLine(pivot, end, "#c87936", 1.3);
        }
        ctx.beginPath();
        ctx.arc(pivot[0], pivot[1], 42, 0, Math.PI * 2);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#c8793688";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(pivot[0], pivot[1], 4, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.strokeStyle = "#c87936";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    const arcPreview = pending?.previewArc || (drag?.tool === "arc" && drag.end ? [drag.initial, drag.end] : state.arcPending?.preview);
    if (arcPreview?.length > 1) {
      ctx.beginPath();
      arcPreview.forEach((world, i) => {
        const [x, y] = stagePoint(world);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = "#bf671c";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const linePreview = state.linePending?.preview;
    if (linePreview?.length > 1) {
      const a = stagePoint(linePreview[0]), b = stagePoint(linePreview[1]);
      if (Number.isFinite(a[0]) && Number.isFinite(b[0])) {
        strokeLine(a, b, "#bf671c", 2);
        for (const [x, y] of [a, b]) {
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#bf671c";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
    const offsetContour = state.drag?.tool === "offset" ? state.drag.contour : state.offsetPending?.contour;
    if (offsetContour?.length) {
      polygon(offsetContour.map(stagePoint));
      ctx.strokeStyle = "#bf671c";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (state.offsetPending?.contour) {
      const pending2 = state.offsetPending;
      const a = stagePoint(pending2.origin);
      const b = stagePoint([
        pending2.origin[0] + pending2.normal[0] * pending2.distance,
        pending2.origin[1] + pending2.normal[1] * pending2.distance,
        pending2.z
      ]);
      if (Number.isFinite(a[0]) && Number.isFinite(b[0])) {
        strokeLine(a, b, "#bf671c", 1.2);
        for (const [x, y] of [a, b]) {
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#bf671c";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
    if (drag?.tool === "move" && drag.updates) {
      const anchor = stagePoint([drag.anchor[0] + drag.delta[0], drag.anchor[1] + drag.delta[1], drag.elevation]);
      if (Number.isFinite(anchor[0])) {
        ctx.beginPath();
        ctx.arc(anchor[0], anchor[1], 5, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.strokeStyle = "#bf671c";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (drag?.tool === "rotate") {
      const pivot = stagePoint(drag.pivot);
      if (Number.isFinite(pivot[0])) {
        strokeLine(pivot, drag.cursor || drag.start, "#c87936", 1.4);
        ctx.beginPath();
        ctx.arc(pivot[0], pivot[1], 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const snapLabel = state.inference?.label || "";
    $("#snap-feedback").textContent = snapLabel;
    $("#snap-feedback").dataset.kind = snapLabel === "Ujung" ? "endpoint" : snapLabel === "Titik tengah" ? "midpoint" : snapLabel === "Perpotongan" ? "intersection" : "";
    if (state.inference) {
      const [x, y] = stagePoint(state.inference.world);
      if (Number.isFinite(x)) {
        ctx.beginPath();
        if (state.inference.label === "Ujung") ctx.rect(x - 4, y - 4, 8, 8);
        else ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.strokeStyle = snapLabel === "Ujung" ? "#f0913b" : snapLabel === "Titik tengah" ? "#e6bf19" : snapLabel === "Perpotongan" ? "#9b59b6" : "#00856d";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    $("#zoom-label").textContent = Math.round((camera.perspective ? camera.baseDistance / camera.distance : camera.scale / camera.base) * 100) + "%";
    for (const peer of state.peers) {
      if (peer.cursor?.mode !== "model") continue;
      if (peer.cursor.line?.a && peer.cursor.line?.b) {
        const a = stagePoint(peer.cursor.line.a), b = stagePoint(peer.cursor.line.b);
        if (Number.isFinite(a[0]) && Number.isFinite(b[0])) {
          ctx.save();
          ctx.setLineDash([4, 3]);
          strokeLine(a, b, "#673dac", 1.4);
          ctx.restore();
        }
      }
      const [x, y] = stagePoint([peer.cursor.x, peer.cursor.y, peer.cursor.z ?? 0]);
      if (!Number.isFinite(x)) continue;
      polygon([[x, y], [x + 4, y + 12], [x + 7, y + 7], [x + 13, y + 7]]);
      ctx.fillStyle = "#673dac";
      ctx.fill();
      ctx.font = "11px Segoe UI, sans-serif";
      const name = peer.name || "Tamu";
      ctx.fillRect(x + 10, y + 11, ctx.measureText(name).width + 10, 16);
      ctx.fillStyle = "#fff";
      ctx.fillText(name, x + 15, y + 22);
    }
    drawCommentPins();
    drawScaleTool();
    drawAxes();
  }
  function previewMesh(object) {
    if (object.shape === "mesh" && object.geometry) {
      const angle2 = object.rotation * Math.PI / 180, sin2 = Math.sin(angle2), cos2 = Math.cos(angle2);
      const spans = [object.width, object.depth, object.height].map((size, axis) => {
        const positions = object.geometry.vertices.map((point) => point[axis]);
        const original = Math.max(...positions) - Math.min(...positions);
        return original < 1e-9 ? 1 : size / original;
      });
      return {
        vertices: object.geometry.vertices.map(([x, y, z]) => (
          /** @type {QreaseePoint} */
          [
            object.x + x * spans[0] * cos2 - y * spans[1] * sin2,
            object.y + x * spans[0] * sin2 + y * spans[1] * cos2,
            object.z + z * spans[2]
          ]
        )),
        faces: object.geometry.faces,
        cut: false
      };
    }
    if (object.shape === "circle" && object.surface_role === "side") {
      if (object.height <= 0) return { vertices: [], faces: [], cut: false };
      const w2 = object.width / 2, d2 = object.depth / 2;
      if (object.wall_axis) {
        const angle3 = object.rotation * Math.PI / 180, sin3 = Math.sin(angle3), cos3 = Math.cos(angle3);
        const [ux, uy] = object.wall_axis;
        const u = [ux * cos3 - uy * sin3, ux * sin3 + uy * cos3], n2 = [u[1], -u[0]];
        const bottom = Array.from({ length: 48 }, (_, i) => {
          const theta = i * Math.PI / 24, along = w2 * Math.cos(theta), vertical = d2 * Math.sin(theta);
          return [object.x + along * u[0], object.y + along * u[1], object.z + vertical];
        });
        const vertices3 = (
          /** @type {QreaseePoint[]} */
          [
            ...bottom,
            ...bottom.map((point) => (
              /** @type {QreaseePoint} */
              [
                point[0] + n2[0] * object.height,
                point[1] + n2[1] * object.height,
                point[2]
              ]
            ))
          ]
        );
        const faces3 = Array.from({ length: 48 }, (_, i) => [i, (i + 1) % 48, (i + 1) % 48 + 48, i + 48]);
        return { vertices: vertices3, faces: faces3, cut: false };
      }
      const angle2 = object.rotation * Math.PI / 180, sin2 = Math.sin(angle2), cos2 = Math.cos(angle2);
      const outline2 = Array.from({ length: 48 }, (_, i) => {
        const theta = i * Math.PI / 24;
        return [
          object.x + w2 * Math.cos(theta) * cos2 - d2 * Math.sin(theta) * sin2,
          object.y + w2 * Math.cos(theta) * sin2 + d2 * Math.sin(theta) * cos2
        ];
      });
      const vertices2 = (
        /** @type {QreaseePoint[]} */
        [
          ...outline2.map((point) => (
            /** @type {QreaseePoint} */
            [point[0], point[1], object.z]
          )),
          ...outline2.map((point) => (
            /** @type {QreaseePoint} */
            [point[0], point[1], object.z + object.height]
          ))
        ]
      );
      const faces2 = Array.from({ length: 48 }, (_, i) => [i, (i + 1) % 48, (i + 1) % 48 + 48, i + 48]);
      return { vertices: vertices2, faces: faces2, cut: false };
    }
    if (object.plane_u && object.plane_v && object.profile) {
      const u = object.plane_u, v = object.plane_v, normal = surfaceNormal(object);
      const vertices2 = object.profile.points.map(([a, b]) => (
        /** @type {QreaseePoint} */
        [
          object.x + u[0] * a * object.width + v[0] * b * object.depth,
          object.y + u[1] * a * object.width + v[1] * b * object.depth,
          object.z + u[2] * a * object.width + v[2] * b * object.depth
        ]
      ));
      const top = QreaseeLine.triangulate(object.profile.points);
      const faces2 = object.height > 0 ? top.map((face) => [...face].reverse()) : top.map((face) => [...face]);
      if (object.height > 0) {
        const count = vertices2.length;
        vertices2.push(...vertices2.map((point) => offsetPoint(point, normal.map((value) => value * object.height))));
        for (let i = 0; i < count; i++) faces2.push([i, (i + 1) % count, (i + 1) % count + count, i + count]);
        faces2.push(...top.map((face) => face.map((index) => index + count)));
      }
      return { vertices: vertices2, faces: faces2, cut: false };
    }
    if (object.wall_axis) {
      const angle2 = object.rotation * Math.PI / 180;
      const cos2 = Math.cos(angle2), sin2 = Math.sin(angle2);
      const [ux, uy] = object.wall_axis;
      const u = [ux * cos2 - uy * sin2, ux * sin2 + uy * cos2], n2 = [u[1], -u[0]];
      const w2 = object.width / 2, d2 = object.depth / 2;
      const outline2 = object.shape === "circle" ? Array.from({ length: 48 }, (_, i) => {
        const theta = i * Math.PI / 24;
        return [w2 * Math.cos(theta), d2 * Math.sin(theta)];
      }) : [[-w2, -d2], [w2, -d2], [w2, d2], [-w2, d2]];
      const count = outline2.length;
      const vertices2 = outline2.map(([along, vertical]) => (
        /** @type {QreaseePoint} */
        [object.x + along * u[0], object.y + along * u[1], object.z + vertical]
      ));
      const faces2 = [Array.from({ length: count }, (_, i) => i)];
      if (object.height > 0) {
        vertices2.push(...vertices2.map(([x, y, z]) => (
          /** @type {QreaseePoint} */
          [x + object.height * n2[0], y + object.height * n2[1], z]
        )));
        faces2.splice(0, 1, Array.from({ length: count }, (_, i) => count - 1 - i));
        for (let i = 0; i < count; i++) faces2.push([i, (i + 1) % count, (i + 1) % count + count, i + count]);
        faces2.push(Array.from({ length: count }, (_, i) => i + count));
      }
      return { vertices: vertices2, faces: faces2, cut: false };
    }
    const w = object.width / 2, d = object.depth / 2;
    const angle = object.rotation * Math.PI / 180, sin = Math.sin(angle), cos = Math.cos(angle);
    const outline = object.shape === "line" ? [[-w, -d], [w, d]] : object.shape === "rectangle" ? [[-w, -d], [w, -d], [w, d], [-w, d]] : object.shape === "polygon" ? object.profile.points.map(([x, y]) => [x * object.width, y * object.depth]) : Array.from({ length: 48 }, (_, i) => [w * Math.cos(i * Math.PI / 24), d * Math.sin(i * Math.PI / 24)]);
    const layer = (z) => outline.map(([x, y]) => [object.x + x * cos - y * sin, object.y + x * sin + y * cos, z]);
    const n = outline.length;
    const vertices = layer(object.z);
    const faces = [];
    if (object.shape === "line") {
      vertices[1][2] += object.height || 0;
      return { vertices, faces, cut: false };
    }
    if (n > 2) {
      const base = Array.from({ length: n }, (_, i) => i);
      const top = object.shape === "polygon" ? QreaseeLine.triangulate(object.profile.points) : [base];
      if (object.height > 0) {
        vertices.push(...layer(object.z + object.height));
        faces.push(
          ...top.map((face) => [...face].reverse()),
          ...base.map((i) => [i, (i + 1) % n, (i + 1) % n + n, i + n]),
          ...top.map((face) => face.map((i) => i + n))
        );
      } else faces.push(...top);
    }
    return { vertices, faces, cut: false };
  }
  function contains(point, polygonPoints) {
    if (polygonPoints.length === 2) {
      const [[ax, ay], [bx, by]] = polygonPoints;
      const dx = bx - ax, dy = by - ay;
      const t2 = clamp(((point[0] - ax) * dx + (point[1] - ay) * dy) / Math.max(0.01, dx * dx + dy * dy), 0, 1);
      return Math.hypot(point[0] - ax - t2 * dx, point[1] - ay - t2 * dy) < 6;
    }
    let inside = false;
    const [x, y] = point;
    for (let i = 0, j = polygonPoints.length - 1; i < polygonPoints.length; j = i++) {
      const [a, b] = polygonPoints[i], [c, d] = polygonPoints[j];
      if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
    }
    return inside;
  }
  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  function pickFace(point, preferLine) {
    const face = state.hits.findLast((candidate) => contains(point, candidate.points));
    if (preferLine && face?.object.shape === "polygon" && face.object.height === 0) {
      return state.hits.findLast((candidate) => candidate.object.shape === "line" && Math.abs(candidate.object.z - face.object.z) < 1e-5 && contains(point, candidate.points)) || face;
    }
    return face;
  }
  function pointToPolygonEdge(point, points) {
    let best = Infinity;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const abx = b[0] - a[0], aby = b[1] - a[1];
      const length = abx * abx + aby * aby;
      const t2 = length > 1e-9 ? clamp(((point[0] - a[0]) * abx + (point[1] - a[1]) * aby) / length, 0, 1) : 0;
      best = Math.min(best, Math.hypot(point[0] - a[0] - abx * t2, point[1] - a[1] - aby * t2));
    }
    return best;
  }
  function pickRectangleFace(point) {
    let containing = null, fallback = null, vertex = null;
    for (let index = 0; index < state.hits.length; index++) {
      const face = state.hits[index];
      if (face.world.length < 3) continue;
      const wall = QreaseeLine.verticalWall(face.world);
      if (!wall) continue;
      const occluded = state.hits.some((other, otherIndex) => otherIndex > index && other.world?.length >= 3 && contains(point, other.points) && pointToPolygonEdge(point, other.points) > 1.5);
      if (occluded) continue;
      if (contains(point, face.points)) containing = { face, wall, index };
      const distance = pointToPolygonEdge(point, face.points);
      if (distance <= snapRadius && (!fallback || index > fallback.index || index === fallback.index && distance < fallback.distance))
        fallback = { face, wall, distance, index };
      let vertexDistance = Infinity;
      for (const projected of face.points)
        vertexDistance = Math.min(
          vertexDistance,
          Math.hypot(projected[0] - point[0], projected[1] - point[1])
        );
      if (vertexDistance > snapRadius) continue;
      if (!vertex || vertexDistance < vertex.distance || Math.abs(vertexDistance - vertex.distance) < 1e-4 && index > vertex.index)
        vertex = { face, wall, distance: vertexDistance, index };
    }
    if (vertex) return { face: vertex.face, wall: vertex.wall };
    if (containing) return { face: containing.face, wall: containing.wall };
    if (fallback) return { face: fallback.face, wall: fallback.wall };
    return { face: pickFace(point, false), wall: null };
  }
  function sameVerticalPlane(first, second) {
    const dot = first.normal[0] * second.normal[0] + first.normal[1] * second.normal[1];
    if (Math.abs(dot) < 0.9999) return false;
    return Math.abs((second.origin[0] - first.origin[0]) * first.normal[0] + (second.origin[1] - first.origin[1]) * first.normal[1]) < 1e-4;
  }
  function orbitPivot(point) {
    const face = pickFace(point, false);
    if (!face) {
      const xy = ground(point, camera.center[2]);
      return xy ? [...xy, camera.center[2]] : [...camera.center];
    }
    if (face.world.length < 3) {
      const xy = ground(point, face.object.z);
      return xy ? [...xy, face.object.z] : [...face.world[0]];
    }
    const [right, down, depth] = cameraAxes();
    const u = (point[0] - canvas.clientWidth / 2 - camera.x) / camera.scale;
    const v = (point[1] - canvas.clientHeight / 2 - camera.y) / camera.scale;
    const origin = camera.perspective ? camera.center.map((value, i) => value + camera.distance * depth[i]) : camera.center.map((value, i) => value + u * right[i] + v * down[i]);
    const ray = camera.perspective ? depth.map((value, i) => u * right[i] + v * down[i] - camera.distance * value) : depth;
    const [a, b, c] = face.world;
    const ab = b.map((value, i) => value - a[i]), ac = c.map((value, i) => value - a[i]);
    const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const dot = (left, right2) => left.reduce((sum, value, i) => sum + value * right2[i], 0);
    const divisor = dot(normal, ray);
    if (Math.abs(divisor) < 1e-9) return [...a];
    const t2 = dot(normal, a.map((value, i) => value - origin[i])) / divisor;
    if (!Number.isFinite(t2) || camera.perspective && t2 < 0) return [...a];
    return origin.map((value, i) => value + t2 * ray[i]);
  }
  function pointOnVerticalPlane(point, origin, horizontalNormal) {
    const [right, down, depth] = cameraAxes();
    const u = (point[0] - canvas.clientWidth / 2 - camera.x) / camera.scale;
    const v = (point[1] - canvas.clientHeight / 2 - camera.y) / camera.scale;
    const eye = camera.perspective ? camera.center.map((value, i) => value + camera.distance * depth[i]) : camera.center.map((value, i) => value + u * right[i] + v * down[i]);
    const ray = camera.perspective ? depth.map((value, i) => u * right[i] + v * down[i] - camera.distance * value) : depth;
    const divisor = horizontalNormal[0] * ray[0] + horizontalNormal[1] * ray[1];
    if (Math.abs(divisor) < 1e-8) return null;
    const t2 = (horizontalNormal[0] * (origin[0] - eye[0]) + horizontalNormal[1] * (origin[1] - eye[1])) / divisor;
    if (!Number.isFinite(t2) || camera.perspective && t2 < 0) return null;
    return (
      /** @type {QreaseePoint} */
      eye.map((value, i) => value + t2 * ray[i])
    );
  }
  function onVerticalPlane(world, origin, normal) {
    return Math.abs((world[0] - origin[0]) * normal[0] + (world[1] - origin[1]) * normal[1]) < 1e-4;
  }
  function wallDrawingPoint(point, wall, base) {
    const hit = infer(point, void 0, /* @__PURE__ */ new Set(), (world) => onVerticalPlane(world, wall.origin, wall.normal));
    if (hit) return hit;
    const raw = pointOnVerticalPlane(point, wall.origin, wall.normal);
    if (!raw) return null;
    if (!state.snapping) return { world: raw, label: "Bidang vertikal" };
    const anchor = base ?? wall.origin;
    const along = snap((raw[0] - anchor[0]) * wall.axis[0] + (raw[1] - anchor[1]) * wall.axis[1]);
    const vertical = snap(raw[2] - anchor[2]);
    return {
      world: [anchor[0] + along * wall.axis[0], anchor[1] + along * wall.axis[1], anchor[2] + vertical],
      label: "Grid " + lengthLabel(0.25)
    };
  }
  function distanceToSegment(point, a, b) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [point[0] - a[0], point[1] - a[1], point[2] - a[2]];
    const length = dotPoint(ab, ab);
    const t2 = length > 1e-12 ? clamp(dotPoint(ap, ab) / length, 0, 1) : 0;
    return Math.hypot(point[0] - a[0] - ab[0] * t2, point[1] - a[1] - ab[1] * t2, point[2] - a[2] - ab[2] * t2);
  }
  function onFaceBoundary(point, vertices) {
    if (vertices.length < 2) return false;
    const count = vertices.length === 2 ? 1 : vertices.length;
    for (let i = 0; i < count; i++) {
      if (distanceToSegment(point, vertices[i], vertices[(i + 1) % vertices.length]) < 1e-4) return true;
    }
    return false;
  }
  function segmentClosestPoint(a, b, c, d) {
    const u = b.map((value, index) => value - a[index]);
    const v = d.map((value, index) => value - c[index]);
    const w = a.map((value, index) => value - c[index]);
    const dot = (left, right) => left.reduce((sum, value, index) => sum + value * right[index], 0);
    const a2 = dot(u, u), b2 = dot(u, v), c2 = dot(v, v), d2 = dot(u, w), e2 = dot(v, w);
    const denominator = a2 * c2 - b2 * b2;
    let sc = 0, tc = 0;
    if (denominator > 1e-12) {
      sc = clamp((b2 * e2 - c2 * d2) / denominator, 0, 1);
      tc = clamp((a2 * e2 - b2 * d2) / denominator, 0, 1);
    } else {
      sc = 0;
      tc = c2 > 1e-12 ? clamp(e2 / c2, 0, 1) : 0;
    }
    const p = a.map((value, index) => value + u[index] * sc);
    const q = c.map((value, index) => value + v[index] * tc);
    return {
      point: (
        /** @type {QreaseePoint} */
        p.map((value, index) => (value + q[index]) / 2)
      ),
      distance: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    };
  }
  function infer(point, elevation, excluded = /* @__PURE__ */ new Set(), accept) {
    if (!state.snapping) return null;
    let best = null;
    const add = (world, label, penalty, owner, force = false) => {
      if (elevation !== void 0 && Math.abs(world[2] - elevation) > 1e-5) return;
      if (accept && !accept(world)) return;
      const projected = stagePoint(world);
      if (!Number.isFinite(projected[0]) || !Number.isFinite(projected[1])) return;
      const distance = Math.hypot(projected[0] - point[0], projected[1] - point[1]);
      if (!(distance <= snapRadius)) return;
      const hit = !force && state.hits.findLast((face) => !excluded.has(face.object.id) && contains(projected, face.points));
      if (hit && hit.object.id !== owner && !(hit.object.shape === "polygon" && hit.object.height === 0 && Math.abs(hit.object.z - world[2]) < 1e-5) && !onFaceBoundary(world, hit.world)) return;
      const score = distance + penalty;
      const depth = Number.isFinite(projected[2]) ? projected[2] : -Infinity;
      if (best) {
        if (score > best.score + 1.5) return;
        if (score >= best.score - 1.5 && depth <= best.depth) return;
      }
      best = { world, label, score, depth };
    };
    const interpolate = (a, b, t2) => a.map((value, i) => value + (b[i] - value) * t2);
    for (const face of state.hits) {
      if (excluded.has(face.object.id)) continue;
      const count = face.world.length;
      for (let i = 0; i < (count === 2 ? 1 : count); i++) {
        if (face.edges && !face.edges[i]) continue;
        if (face.hiddenEdgeIndices?.has(i)) continue;
        const next = (i + 1) % count, a = face.world[i], b = face.world[next];
        const p = face.points[i], q = face.points[next], dx = q[0] - p[0], dy = q[1] - p[1];
        const owner = face.object.id;
        add(a, "Ujung", 0, owner);
        if (count === 2) add(b, "Ujung", 0, owner);
        add(interpolate(a, b, 0.5), "Titik tengah", 4, owner);
        const length = dx * dx + dy * dy;
        if (length < 0.01) continue;
        const fraction = clamp(((point[0] - p[0]) * dx + (point[1] - p[1]) * dy) / length, 0, 1);
        const t2 = fraction * p[3] / ((1 - fraction) * q[3] + fraction * p[3]);
        add(interpolate(a, b, t2), "Pada tepi", 10, owner);
      }
    }
    const nearLines = state.hits.filter((face) => {
      if (face.object.shape !== "line" || face.world.length !== 2 || excluded.has(face.object.id))
        return false;
      const xs = face.points.map((item) => item[0]), ys = face.points.map((item) => item[1]);
      return point[0] >= Math.min(...xs) - snapRadius && point[0] <= Math.max(...xs) + snapRadius && point[1] >= Math.min(...ys) - snapRadius && point[1] <= Math.max(...ys) + snapRadius;
    });
    for (let i = 0; i < nearLines.length; i++) {
      for (let j = i + 1; j < nearLines.length; j++) {
        const first = nearLines[i], second = nearLines[j];
        if (first.object.id === second.object.id) continue;
        const hit = segmentClosestPoint(
          first.world[0],
          first.world[1],
          second.world[0],
          second.world[1]
        );
        if (!hit || hit.distance > 1e-4) continue;
        add(hit.point, "Perpotongan", 1.5, null, true);
      }
    }
    return best;
  }
  function drawingPoint(point, elevation, excluded = /* @__PURE__ */ new Set()) {
    const face = elevation === void 0 ? pickFace(point, false) : null;
    const surface = face?.world?.length && face.world.every((vertex) => Math.abs(vertex[2] - face.world[0][2]) < 1e-5) ? face.world[0][2] : 0;
    const z = elevation ?? surface;
    const hit = infer(point, z, excluded);
    if (hit) return hit;
    const xy = ground(point, z);
    if (!xy) return null;
    return {
      world: (
        /** @type {QreaseePoint} */
        [...state.snapping ? xy.map((value) => snap(value)) : xy.map(round), z]
      ),
      label: state.snapping ? "Grid " + lengthLabel(0.25) : ""
    };
  }
  function drawingCandidate(drag, point) {
    if (drag.wall && (drag.tool === "rectangle" || drag.tool === "circle")) {
      const picked = pickRectangleFace(point);
      const pickedObject = picked.face?.object;
      const sameOwner = Boolean(pickedObject) && (pickedObject.solid_id ?? null) === (drag.host?.solid_id ?? null) && (pickedObject.container?.id ?? null) === (drag.host?.container?.id ?? null);
      if (sameOwner && picked.wall && !sameVerticalPlane(drag.wall, picked.wall) && contains(point, picked.face.points) && pointToPolygonEdge(point, picked.face.points) > 1.5 && onVerticalPlane(drag.initial, picked.wall.origin, picked.wall.normal)) {
        drag.wall = picked.wall;
        drag.host = pickedObject;
      }
    }
    let candidate = drag.wall && (drag.tool === "rectangle" || drag.tool === "circle") ? wallDrawingPoint(point, drag.wall, drag.initial) : drawingPoint(point, drag.tool === "line" ? void 0 : drag.initial[2]);
    if (!candidate?.world) return null;
    if (drag.tool === "line" && state.snapping && !["Ujung", "Titik tengah", "Pada tepi"].includes(candidate.label))
      candidate = QreaseeLine.axisSnap(drag.initial, point, stagePoint) || candidate;
    return candidate;
  }
  function shapePreview(drag, b) {
    const a = drag.initial, tool = drag.tool, size = measurement(tool);
    if (size?.invalid) return null;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const radius = drag.wall ? Math.hypot(dx, dy, b[2] - a[2]) : Math.hypot(dx, dy);
    if (tool === "rectangle") {
      const dimensions = size ? { x: size.primary, y: size.secondary } : void 0;
      const geometry = drag.host?.shape === "rectangle" && (!drag.wall || drag.host.wall_axis) ? QreaseeLine.rectangleInFrame(a, b, drag.host, dimensions) : size ? QreaseeLine.measuredRectangle(a, b, size.primary, size.secondary, drag.wall?.axis) : drag.wall ? QreaseeLine.verticalRectangle(a, b, drag.wall.axis) : { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: a[2], width: Math.abs(dx), depth: Math.abs(dy) };
      return geometry && {
        id: drag.id,
        name: "Bidang persegi",
        shape: "rectangle",
        ...geometry,
        height: 0,
        rotation: 0,
        color: "#dfcbb8"
      };
    }
    if (tool === "circle") {
      if (radius < 1e-3) return null;
      const exact = size?.primary ?? radius;
      return {
        id: drag.id,
        name: "Bidang lingkaran",
        shape: "circle",
        x: a[0],
        y: a[1],
        z: a[2],
        width: exact * 2,
        depth: exact * 2,
        height: 0,
        rotation: 0,
        ...drag.wall ? { wall_axis: drag.wall.axis } : {},
        color: "#dfcbb8"
      };
    }
    if (tool === "line") {
      const end = size ? QreaseeLine.measuredEndpoint(a, b, size.primary) : b;
      return end && lineObject(a, end);
    }
    return null;
  }
  var SCALE_EPS = 1e-5;
  var scaleBoxCache = { key: null, bounds: null, grips: [], sources: [] };
  var scaleScreenGrips = [];
  var scaleHoverKey = null;
  function scaleSources() {
    const collected = /* @__PURE__ */ new Map();
    const add = (object) => {
      if (!object || collected.has(object.id)) return;
      collected.set(object.id, object);
      for (const child of members(object.id)) add(child);
    };
    for (const id of state.selected) {
      const group = members(id);
      if (group.length) {
        for (const object of group) add(object);
      } else {
        const object = objects().find((item) => item.id === id);
        if (object) add(object);
      }
    }
    const sources = [...collected.values()];
    return sources.some((object) => object.container?.definition) ? null : sources;
  }
  function scaleBoundsFor(sources) {
    if (!sources?.length) return null;
    const points = [];
    for (const object of sources) {
      const mesh = previewMesh(object);
      if (!mesh?.vertices) continue;
      for (const point of mesh.vertices)
        if (point.every(Number.isFinite)) points.push(point);
    }
    return points.length ? bounds(points) : null;
  }
  function scaleGripAxes(point, box) {
    return [0, 1, 2].map((axis) => {
      const extent = box.max[axis] - box.min[axis];
      return extent > SCALE_EPS && (Math.abs(point[axis] - box.min[axis]) < SCALE_EPS || Math.abs(point[axis] - box.max[axis]) < SCALE_EPS);
    });
  }
  function buildScaleGrips(box) {
    if (!box) return [];
    const { min, max } = box;
    const middle = min.map((value, axis) => (value + max[axis]) / 2);
    const unique = /* @__PURE__ */ new Map();
    const add = (point, type, priority) => {
      const axes = scaleGripAxes(point, box);
      if (!axes.some(Boolean)) return;
      const key = point.map((value) => Math.round(value * 1e4)).join(",");
      const existing = unique.get(key);
      if (existing && existing.priority >= priority) return;
      unique.set(key, { point, axes, type, priority, key });
    };
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++)
      add([x ? max[0] : min[0], y ? max[1] : min[1], z ? max[2] : min[2]], "corner", 3);
    for (let centered = 0; centered < 3; centered++) {
      const others = [0, 1, 2].filter((axis) => axis !== centered);
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const point = [...middle];
        point[others[0]] = a ? max[others[0]] : min[others[0]];
        point[others[1]] = b ? max[others[1]] : min[others[1]];
        add(point, "edge", 2);
      }
    }
    for (let axis = 0; axis < 3; axis++) for (let side2 = 0; side2 < 2; side2++) {
      const point = [...middle];
      point[axis] = side2 ? max[axis] : min[axis];
      add(point, "face", 1);
    }
    return [...unique.values()];
  }
  function scaleCacheKey() {
    return (state.doc?.revision ?? -1) + "|" + (state.inside || "") + "|" + [...state.selected].sort().join(",");
  }
  function currentScaleBox() {
    if (state.drag?.tool === "scale") {
      const sources = state.drag.updates || state.drag.sources;
      const box = scaleBoundsFor(sources);
      return { sources, bounds: box, grips: buildScaleGrips(box) };
    }
    const key = scaleCacheKey();
    if (scaleBoxCache.key !== key) {
      const sources = scaleSources();
      const box = sources?.length ? scaleBoundsFor(sources) : null;
      scaleBoxCache = { key, bounds: box, grips: buildScaleGrips(box), sources: sources || [] };
    }
    return scaleBoxCache;
  }
  function refreshScaleScreenGrips() {
    const box = currentScaleBox();
    scaleScreenGrips = [];
    for (const grip of box.grips || []) {
      const screen = stagePoint(grip.point);
      if (Number.isFinite(screen[0]) && Number.isFinite(screen[1]))
        scaleScreenGrips.push({ ...grip, screen });
    }
    return box;
  }
  function scaleGripAt(point) {
    let best = null, distance = 9;
    for (const grip of scaleScreenGrips) {
      const candidate = Math.hypot(point[0] - grip.screen[0], point[1] - grip.screen[1]);
      if (candidate <= distance) {
        best = grip;
        distance = candidate;
      }
    }
    return best;
  }
  function scaleAnchorFor(grip, box, ctrl, uniform) {
    const center = box.min.map((value, axis) => (value + box.max[axis]) / 2);
    const anchor = [...grip.point];
    for (let axis = 0; axis < 3; axis++) {
      const extent = box.max[axis] - box.min[axis];
      if (extent <= SCALE_EPS || !uniform && !grip.axes[axis]) continue;
      if (ctrl) anchor[axis] = center[axis];
      else if (Math.abs(grip.point[axis] - box.min[axis]) < SCALE_EPS) anchor[axis] = box.max[axis];
      else if (Math.abs(grip.point[axis] - box.max[axis]) < SCALE_EPS) anchor[axis] = box.min[axis];
      else anchor[axis] = center[axis];
    }
    return anchor;
  }
  function scaleFactorsFor(drag, pointer2, ctrl, shift) {
    const { grip, bounds: box } = drag;
    const anchor = scaleAnchorFor(grip, box, ctrl, shift);
    const factors = [1, 1, 1], weights = [0, 0, 0];
    const origin = stagePoint(grip.point);
    let bestAxis = -1, bestWeight = 0;
    for (let axis = 0; axis < 3; axis++) {
      const extent = box.max[axis] - box.min[axis];
      if (extent <= SCALE_EPS || !shift && !grip.axes[axis]) continue;
      const base = grip.point[axis] - anchor[axis];
      if (Math.abs(base) < 1e-6) continue;
      const probe = Math.max(1e-3, extent * 0.25);
      const probePoint = (
        /** @type {QreaseePoint} */
        [...grip.point]
      );
      probePoint[axis] += probe;
      const projected = stagePoint(probePoint);
      if (!Number.isFinite(projected[0]) || !Number.isFinite(projected[1])) continue;
      const dx = projected[0] - origin[0], dy = projected[1] - origin[1];
      const pixels = Math.hypot(dx, dy);
      if (pixels < 0.6) continue;
      const along = ((pointer2[0] - drag.start[0]) * dx + (pointer2[1] - drag.start[1]) * dy) / pixels;
      const world = along / (pixels / probe);
      factors[axis] = clamp(1 + world / base, 0.01, 100);
      weights[axis] = pixels * Math.abs(base);
      if (weights[axis] > bestWeight) {
        bestAxis = axis;
        bestWeight = weights[axis];
      }
    }
    let display = bestAxis >= 0 ? factors[bestAxis] : 1;
    if (shift) {
      let total = 0, weight = 0;
      for (let axis = 0; axis < 3; axis++) {
        if (weights[axis] <= 0) continue;
        total += factors[axis] * weights[axis];
        weight += weights[axis];
      }
      const uniform = weight > 0 ? clamp(total / weight, 0.01, 100) : 1;
      for (let axis = 0; axis < 3; axis++)
        factors[axis] = box.max[axis] - box.min[axis] > SCALE_EPS ? uniform : 1;
      display = uniform;
    }
    return { factors, anchor, display };
  }
  function objectLocalAxes(object) {
    const angle = object.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    if (object.wall_axis) {
      const [x, y] = object.wall_axis;
      const u = [x * cos - y * sin, x * sin + y * cos, 0];
      return { u, v: [0, 0, 1], n: [u[1], -u[0], 0] };
    }
    if (object.plane_u && object.plane_v) {
      const u = object.plane_u, v = object.plane_v;
      return { u, v, n: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] };
    }
    return { u: [cos, sin, 0], v: [-sin, cos, 0], n: [0, 0, 1] };
  }
  function scaleObject(object, anchor, factors) {
    const [sx, sy, sz] = factors;
    const scaled = {
      ...object,
      x: anchor[0] + (object.x - anchor[0]) * sx,
      y: anchor[1] + (object.y - anchor[1]) * sy,
      z: anchor[2] + (object.z - anchor[2]) * sz
    };
    if (object.shape === "line") {
      scaled.width = object.width * sx;
      scaled.depth = object.depth * sy;
      scaled.height = object.height * sz;
      return scaled;
    }
    const axes = objectLocalAxes(object);
    const stretch = (axis) => Math.hypot(axis[0] * sx, axis[1] * sy, axis[2] * sz);
    scaled.width = Math.max(1e-3, object.width * stretch(axes.u));
    scaled.depth = Math.max(1e-3, object.depth * stretch(axes.v));
    scaled.height = object.height * stretch(axes.n);
    return scaled;
  }
  function startScaleDrag(grip, start) {
    if (state.busy) return false;
    const sources = scaleSources();
    if (!sources?.length) {
      showStatus("Pilih objek atau Group terlebih dahulu.");
      return false;
    }
    const box = scaleBoundsFor(sources);
    if (!box) return false;
    const match = buildScaleGrips(box).find((item) => item.key === grip.key);
    if (!match) return false;
    state.drag = {
      tool: "scale",
      start,
      object: sources[0],
      sources,
      bounds: box,
      grip: match,
      anchor: scaleAnchorFor(match, box, false, false),
      factors: [1, 1, 1],
      displayFactor: 1,
      modifiers: { ctrl: false, shift: false },
      updates: null
    };
    scaleHoverKey = null;
    $("#line-length").value = "";
    showStatus("Skala \xB7 tentang titik lawan \xB7 Ctrl = pusat \xB7 Shift = seragam");
    redraw();
    return true;
  }
  function updateScaleDrag(drag, pointer2, ctrl, shift) {
    drag.modifiers = { ctrl, shift };
    const result = scaleFactorsFor(drag, pointer2, ctrl, shift);
    drag.anchor = result.anchor;
    drag.factors = result.factors;
    drag.displayFactor = result.display;
    drag.updates = drag.sources.map((object) => scaleObject(object, result.anchor, result.factors));
    if (document.activeElement !== $("#line-length"))
      $("#line-length").value = result.display.toFixed(2);
    showStatus("Skala " + result.display.toFixed(2) + (ctrl ? " \xB7 tentang pusat" : " \xB7 tentang titik lawan") + (shift ? " \xB7 seragam" : ""));
  }
  function applyScaleTypedFactor(factor) {
    const drag = state.drag;
    if (!drag || drag.tool !== "scale" || !(factor > 0)) return;
    const shift = Boolean(drag.modifiers?.shift), ctrl = Boolean(drag.modifiers?.ctrl);
    const anchor = scaleAnchorFor(drag.grip, drag.bounds, ctrl, shift);
    const factors = [1, 1, 1];
    for (let axis = 0; axis < 3; axis++) {
      if (drag.bounds.max[axis] - drag.bounds.min[axis] <= SCALE_EPS) continue;
      if (shift || drag.grip.axes[axis]) factors[axis] = factor;
    }
    drag.anchor = anchor;
    drag.factors = factors;
    drag.displayFactor = factor;
    drag.updates = drag.sources.map((object) => scaleObject(object, anchor, factors));
    if (document.activeElement !== $("#line-length"))
      $("#line-length").value = String(factor);
    showStatus("Skala " + factor.toFixed(2) + " \xB7 tekan Enter untuk menerapkan");
  }
  function commitScaleDrag(drag) {
    $("#line-length").value = "";
    if (state.busy) {
      showStatus("Tunggu penyimpanan selesai.");
      return;
    }
    if (!drag?.updates) {
      showStatus("Tarik pegangan kotak skala terlebih dahulu.");
      return;
    }
    const changed = drag.updates.some((object, index) => JSON.stringify(object) !== JSON.stringify(drag.sources[index]));
    if (!changed) {
      showStatus("Skala tidak berubah.");
      return;
    }
    const selection = [...state.selected], display = drag.displayFactor || 1;
    batch(drag.sources, drag.updates, selection).then((saved) => {
      if (saved) {
        showStatus("Skala " + display.toFixed(2) + " diterapkan.");
        if (typeof scheduleThumbnailCapture === "function") scheduleThumbnailCapture();
      }
    });
    redraw();
  }
  function drawScaleTool() {
    if (state.tool !== "scale" || state.layout || !state.doc) {
      scaleHoverKey = null;
      scaleScreenGrips = [];
      return;
    }
    const data = currentScaleBox();
    if (!data.bounds || !data.grips.length) {
      scaleHoverKey = null;
      scaleScreenGrips = [];
      return;
    }
    const { min, max } = data.bounds;
    const corners = [];
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++)
      corners.push(stagePoint([x ? max[0] : min[0], y ? max[1] : min[1], z ? max[2] : min[2]]));
    const cornerIndex = (x, y, z) => x * 4 + y * 2 + z;
    const dark = document.body.dataset.theme !== "light";
    ctx.save();
    ctx.strokeStyle = dark ? "#f2bd50" : "#c98716";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
      for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
        if (x + dx > 1 || y + dy > 1 || z + dz > 1) continue;
        const a = corners[cornerIndex(x, y, z)], b = corners[cornerIndex(x + dx, y + dy, z + dz)];
        if (!Number.isFinite(a[0]) || !Number.isFinite(b[0])) continue;
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
      }
    }
    ctx.stroke();
    scaleScreenGrips = [];
    const anchor = state.drag?.tool === "scale" ? state.drag.anchor : null;
    for (const grip of data.grips) {
      const screen = stagePoint(grip.point);
      if (!Number.isFinite(screen[0]) || !Number.isFinite(screen[1])) continue;
      scaleScreenGrips.push({ ...grip, screen });
      const hovered = !state.drag && scaleHoverKey === grip.key;
      const fixed = anchor && Math.abs(anchor[0] - grip.point[0]) < 1e-4 && Math.abs(anchor[1] - grip.point[1]) < 1e-4 && Math.abs(anchor[2] - grip.point[2]) < 1e-4;
      const size = hovered || fixed ? 9 : 7;
      ctx.fillStyle = fixed || hovered ? "#e75d4d" : "#63d48e";
      ctx.strokeStyle = fixed || hovered ? "#ffd8cd" : "#17342c";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.rect(screen[0] - size / 2, screen[1] - size / 2, size, size);
      ctx.fill();
      ctx.stroke();
    }
    if (anchor) {
      const screen = stagePoint(anchor);
      if (Number.isFinite(screen[0])) {
        ctx.beginPath();
        ctx.arc(screen[0], screen[1], 5, 0, Math.PI * 2);
        ctx.fillStyle = "#e75d4d";
        ctx.fill();
        ctx.strokeStyle = "#ffd8cd";
        ctx.stroke();
      }
    }
    if (!state.drag && scaleHoverKey) {
      const grip = scaleScreenGrips.find((item) => item.key === scaleHoverKey);
      if (grip) {
        const names = [0, 1, 2].filter((axis) => grip.axes[axis]).map((axis) => ["X", "Y", "Z"][axis]);
        const label = t("Skala") + " " + (names.join(" \xB7 ") || "");
        ctx.font = "11px Segoe UI, sans-serif";
        const width = ctx.measureText(label).width + 14;
        const x = clamp(grip.screen[0] + 14, 8, canvas.clientWidth - width - 8);
        const y = clamp(grip.screen[1] - 32, 8, canvas.clientHeight - 30);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, width, 22, 6);
        else ctx.rect(x, y, width, 22);
        ctx.fillStyle = "#0e171bdc";
        ctx.fill();
        ctx.strokeStyle = "#5b6c76";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#f2f7fa";
        ctx.fillText(label, x + 7, y + 15);
      }
    }
    ctx.restore();
  }
  function pullChange(drag, point) {
    const size = measurement("pull");
    if (size?.invalid) return null;
    const { height } = drag.object, normal = surfaceNormal(drag.object), base = surfaceCenter(drag.object);
    const current = stagePoint(offsetPoint(base, normal.map((value) => value * height)));
    const next = stagePoint(offsetPoint(base, normal.map((value) => value * (height + 1))));
    const direction = [next[0] - current[0], next[1] - current[1]];
    const movement = [point[0] - drag.start[0], point[1] - drag.start[1]];
    const projected = movement[0] * direction[0] + movement[1] * direction[1];
    const magnitude = direction[0] ** 2 + direction[1] ** 2;
    if (magnitude < 1e-6 || Math.abs(projected) < 1e-5) return null;
    const amount = size ? Math.sign(projected) * size.primary : state.snapping ? snap(projected / magnitude, 0.05) : round(projected / magnitude);
    return height === 0 && amount < 0 ? { ...shiftSurface(drag.object, normal.map((value) => value * amount)), height: -amount } : { ...drag.object, height: Math.max(0, height + amount) };
  }
  function lineTarget(point) {
    const candidate = drawingPoint(point);
    if (!state.linePending || !state.snapping) return candidate;
    if (candidate && ["Ujung", "Titik tengah", "Pada tepi", "Perpotongan"].includes(candidate.label))
      return candidate;
    const axis = QreaseeLine.axisSnap(state.linePending.a, point, stagePoint);
    return axis || candidate;
  }
  function arcPoints(a, b, bulge) {
    const dx = b[0] - a[0], dy = b[1] - a[1], chord = Math.hypot(dx, dy);
    if (chord < 1e-3) return [];
    const normal = [-dy / chord, dx / chord];
    const midpoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const height = (bulge[0] - midpoint[0]) * normal[0] + (bulge[1] - midpoint[1]) * normal[1];
    if (Math.abs(height) < 1e-3) return [];
    const radius = chord * chord / (8 * height) + height / 2;
    const center = [midpoint[0] + (height - radius) * normal[0], midpoint[1] + (height - radius) * normal[1]];
    const start = Math.atan2(a[1] - center[1], a[0] - center[0]);
    const finish = Math.atan2(b[1] - center[1], b[0] - center[0]);
    const tau = Math.PI * 2;
    const sweep = height > 0 ? -((start - finish + tau) % tau) : (finish - start + tau) % tau;
    const count = clamp(Math.ceil(Math.abs(sweep) * 16), 8, 64);
    return Array.from({ length: count + 1 }, (_, i) => {
      const angle = start + sweep * i / count;
      return [center[0] + Math.abs(radius) * Math.cos(angle), center[1] + Math.abs(radius) * Math.sin(angle), a[2]];
    });
  }
  function addArc(points) {
    addLineChain(points, false, "Busur");
  }
  function lineObject(a, b, name = "Garis") {
    const width = b[0] - a[0], depth = b[1] - a[1], height = b[2] - a[2];
    if (Math.hypot(width, depth, height) <= 1e-3) return null;
    return {
      id: identity(),
      name,
      shape: "line",
      x: (a[0] + b[0]) / 2,
      y: (a[1] + b[1]) / 2,
      z: a[2],
      width,
      depth,
      height,
      rotation: 0,
      color: "#dfcbb8"
    };
  }
  function addLineChain(points, closed, name) {
    const segments = Array.from({ length: closed ? points.length : points.length - 1 }, (_, i) => lineObject(points[i], points[(i + 1) % points.length], name)).filter(Boolean);
    if (segments.length) batch([], segments, []);
  }
  function offsetOutline(outline, distance) {
    const count = outline.length;
    const area2 = outline.reduce((sum, p, i) => {
      const q = outline[(i + 1) % count];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0);
    const side2 = area2 >= 0 ? 1 : -1;
    const edges = outline.map((a, i) => {
      const b = outline[(i + 1) % count], dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
      return { direction: [dx, dy], normal: [side2 * dy / length, -side2 * dx / length] };
    });
    return outline.map((vertex, i) => {
      const previous = edges[(i + count - 1) % count], next = edges[i];
      const a = [vertex[0] + previous.normal[0] * distance, vertex[1] + previous.normal[1] * distance];
      const b = [vertex[0] + next.normal[0] * distance, vertex[1] + next.normal[1] * distance];
      const cross = (p, q) => p[0] * q[1] - p[1] * q[0];
      const divisor = cross(previous.direction, next.direction);
      if (Math.abs(divisor) < 1e-9) return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, vertex[2]];
      const shift = cross([b[0] - a[0], b[1] - a[1]], next.direction) / divisor;
      return [a[0] + shift * previous.direction[0], a[1] + shift * previous.direction[1], vertex[2]];
    });
  }
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (state.layout || !state.doc) return;
    const point = pointer(event);
    const section = sectionPlaneAt(point, activeSectionId);
    if (section) {
      showSectionMenu(section, event.clientX, event.clientY);
      return;
    }
    const face = pickFace(point, false);
    if (!face) {
      hideObjectMenu();
      return;
    }
    showObjectMenu(targetId(face.object), event.clientX, event.clientY);
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(Math.exp(-clamp(event.deltaY, -400, 400) * 15e-4), ...pointer(event));
  }, { passive: false });
  canvas.addEventListener("pointerdown", (event) => {
    if (state.drag || event.button > 2) return;
    const start = pointer(event);
    const tool = event.button === 1 ? event.shiftKey ? "pan" : "orbit" : event.button === 2 ? "pan" : state.tool;
    if (!canEditModel() && !["select", "orbit", "pan", "measure"].includes(tool)) {
      showStatus("Akses ini tidak dapat mengubah model.");
      return;
    }
    if (event.button === 0 && tool === "scale") {
      if (state.busy) return;
      refreshScaleScreenGrips();
      const grip = scaleGripAt(start);
      if (grip) {
        if (startScaleDrag(grip, start)) {
          state.drag.modifiers = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
          canvas.setPointerCapture(event.pointerId);
        }
        return;
      }
      const picked = pickFace(start, false);
      if (picked) {
        const id = targetId(picked.object);
        if (!state.selected.has(id)) {
          select(id, false);
          scaleHoverKey = null;
        }
        if (state.selected.size && scaleSources() === null)
          showStatus("Untuk Component, gunakan Edit isi sebelum skala.");
        else
          showStatus("Tarik pegangan kotak skala. Ctrl = tentang pusat, Shift = seragam.");
        redraw();
        return;
      }
      if (state.selected.size) select(null);
      showStatus("Pilih objek atau Group, lalu tarik pegangan skala.");
      return;
    }
    if (event.button === 0 && tool === "select") {
      const pin = commentPinAt(start);
      if (pin) {
        focusCommentTarget(pin.target);
        return;
      }
      const grid = modelGridAt(start);
      if (grid) {
        selectModelGrid(grid.id);
        return;
      }
    }
    if (event.button === 0 && ["select", "section"].includes(tool) && !state.sectionPending) {
      const section = sectionPlaneAt(start, activeSectionId);
      if (section) {
        activeSectionId = section.id;
        state.drag = {
          tool: "section-move",
          start,
          section,
          base: section.origin,
          normal: normalizePoint(section.normal),
          origin: section.origin,
          moved: false,
          offset: 0
        };
        canvas.setPointerCapture(event.pointerId);
        toggleSections(true);
        renderSections();
        showStatus("Geser bidang sepanjang normal; lepas untuk menetapkan.");
        redraw();
        return;
      }
    }
    if (event.button === 0 && state.drawPending?.tool === tool) {
      const pending = state.drawPending, size = measurement(tool);
      if (size?.invalid) {
        measurementError();
        return;
      }
      if (tool === "pull") {
        const update = pullChange(pending, start);
        if (!update) {
          showStatus("Klik pada arah tarik yang jelas.");
          return;
        }
        state.drawPending = null;
        $("#line-length").value = "";
        commitPull(pending.object, update);
        return;
      }
      const candidate = drawingCandidate(pending, start);
      if (!candidate) {
        showStatus("Arahkan klik kedua pada bidang gambar.");
        return;
      }
      if (tool === "arc") {
        if (size) {
          const points = QreaseeLine.radiusArc(pending.initial, candidate.world, size.primary, size.secondary);
          if (!points.length) {
            showStatus("Klik menjauh dari titik pusat untuk menentukan arah busur.");
            return;
          }
          state.drawPending = null;
          $("#line-length").value = "";
          addArc(points);
        } else {
          state.drawPending = null;
          state.arcPending = { a: pending.initial, b: candidate.world, preview: [pending.initial, candidate.world] };
          showStatus("Klik ketiga untuk menentukan lengkung busur.");
        }
        redraw();
        return;
      }
      const object = shapePreview(pending, candidate.world);
      if (!object || object.width < 1e-3 || object.depth < 1e-3) {
        showStatus("Klik pada arah yang membentuk ukuran bidang.");
        return;
      }
      state.drawPending = null;
      $("#line-length").value = "";
      if (tool === "rectangle") insertRectangle(object, pending.host);
      else placePlanarFace(
        /** @type {QreaseeObject} */
        object
      );
      redraw();
      return;
    }
    if (tool === "arc" && state.arcPending) {
      if (!state.doc || state.busy) return;
      const pending = state.arcPending;
      const candidate = drawingPoint(start, pending.a[2]);
      const points = candidate ? arcPoints(pending.a, pending.b, candidate.world) : [];
      if (!points.length) {
        showStatus("Gerakkan kursor menjauh dari garis untuk menentukan lengkung busur.");
        return;
      }
      state.arcPending = null;
      addArc(points);
      redraw();
      return;
    }
    if (tool === "line") {
      if (!state.doc || state.busy) return;
      if (state.linePending) {
        const candidate = lineTarget(start);
        if (!candidate) {
          showStatus("Arahkan kursor ke bidang untuk melanjutkan garis.");
          return;
        }
        completeLinePoint(candidate.world);
        return;
      }
      const initial = infer(start, void 0) || drawingPoint(start);
      if (!initial) {
        showStatus("Gunakan denah atau tampilan 3D untuk menggambar.");
        return;
      }
      state.linePress = { start, initial: initial.world };
      state.inference = initial;
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === "orbit" || tool === "pan") {
      const axes = cameraAxes().map((axis) => [...axis]);
      const pivot = tool === "orbit" ? orbitPivot(start) : null;
      const relative = pivot?.map((value, i) => value - camera.center[i]);
      const coordinates = relative?.length ? axes.map((axis) => axis.reduce((sum, value, i) => sum + value * relative[i], 0)) : null;
      state.drag = { tool, start, camera: { ...camera }, axes, pivot, coordinates };
    } else {
      if (!state.doc || state.busy) return;
      if (tool === "erase") {
        const seen = /* @__PURE__ */ new Set();
        eraseLinesAt(start, seen);
        state.drag = { tool: "erase", start, seen, last: start };
        state.inference = null;
        state.hoverKey = null;
        canvas.setPointerCapture(event.pointerId);
        redraw();
        return;
      }
      if (tool === "section") {
        placeSectionAt(start);
        return;
      }
      if (tool === "bucket") {
        const face2 = pickFace(start, false);
        if (!face2) {
          showStatus("Klik permukaan objek untuk menerapkan material.");
          return;
        }
        if (state.inside && face2.object.container?.id !== state.inside) {
          showStatus("Klik bidang di dalam Group/Component, atau keluar dari Edit isi.");
          return;
        }
        paintMaterial(targetId(face2.object), bucketMaterial);
        return;
      }
      let face = pickFace(start, tool !== "pull");
      let planeWall = null;
      if (tool === "rectangle" || tool === "circle") {
        const picked = pickRectangleFace(start);
        face = picked.face;
        planeWall = picked.wall;
      }
      if (tool === "select") {
        if (face) select(targetId(face.object), event.shiftKey);
        else {
          state.drag = { tool: "select", start, current: start, additive: event.shiftKey };
          canvas.setPointerCapture(event.pointerId);
        }
        return;
      }
      if (tool === "move") {
        if (state.movePending) {
          const pending = state.movePending;
          const destination = moveDestination(start, pending);
          if (!destination) {
            showStatus("Arahkan klik tujuan pada bidang yang terlihat.");
            return;
          }
          const supportZ = event.altKey ? moveSupportZ(start, pending) : null;
          if (event.altKey && supportZ === null) {
            showStatus("Alt + klik memerlukan bidang horizontal yang terlihat.");
            return;
          }
          const updates = movePreview(pending.sources, pending.start, destination.world, supportZ, pending.baseZ);
          const dx = updates[0].x - pending.sources[0].x, dy = updates[0].y - pending.sources[0].y, dz = updates[0].z - pending.sources[0].z;
          if (Math.hypot(dx, dy, dz) < 1e-3) {
            showStatus("Titik tujuan masih sama dengan titik awal.");
            return;
          }
          const selection = [...state.selected];
          const lifted = Math.abs(dz) >= 1e-3;
          state.movePending = null;
          state.inference = null;
          batch(pending.sources, updates, selection).then((moved) => {
            if (moved) showStatus(pending.sources.length + " objek dipindahkan" + (supportZ !== null ? " \xB7 dasar pada Z " + lengthLabel(supportZ) : lifted ? " (\u0394Z " + lengthLabel(dz) + ")." : "."));
          });
          redraw();
          return;
        }
        const sources = moveSources();
        if (!sources.length) {
          showStatus("Pilih objek terlebih dahulu, lalu tentukan titik awal.");
          return;
        }
        const hit = infer(start, void 0) || drawingPoint(start);
        if (!hit) {
          showStatus("Tentukan titik awal pada bidang yang terlihat.");
          return;
        }
        state.movePending = {
          start: hit.world,
          z: hit.world[2],
          sources,
          baseZ: moveBaseZ(sources),
          axis: null,
          pointer: start,
          excluded: new Set(sources.map((object2) => object2.id)),
          destination: null,
          updates: null
        };
        state.inference = hit.label ? hit : null;
        showStatus("Klik titik tujuan untuk memindahkan " + sources.length + " objek. Alt + klik pada lantai untuk menumpukan dasar objek; panah Atas/Bawah mengunci Z.");
        redraw();
        return;
      }
      if (tool === "rotate") {
        if (state.rotatePending) {
          const pending = state.rotatePending;
          const destination = moveDestination(start, pending);
          if (!destination) {
            showStatus("Arahkan kursor pada bidang untuk menentukan sudut.");
            return;
          }
          let angle = Math.atan2(
            destination.world[1] - pending.pivot[1],
            destination.world[0] - pending.pivot[0]
          ) * 180 / Math.PI;
          angle = state.snapping ? snap(angle, 5) : round(angle);
          updateRotatePreview(pending, angle);
          commitRotate(pending);
          return;
        }
        const sources = moveSources();
        if (!sources.length) {
          showStatus("Pilih objek terlebih dahulu, lalu klik pusat rotasi.");
          return;
        }
        const hit = infer(start, void 0) || drawingPoint(start);
        if (!hit) {
          showStatus("Tentukan pusat rotasi pada bidang yang terlihat.");
          return;
        }
        state.rotatePending = {
          sources,
          pivot: hit.world,
          z: hit.world[2],
          excluded: new Set(sources.map((object2) => object2.id)),
          angle: 0,
          updates: null
        };
        state.inference = hit.label ? hit : null;
        $("#line-length").value = "";
        showStatus("Pusat rotasi ditetapkan. Gerakkan kursor atau ketik sudut lalu Enter.");
        redraw();
        return;
      }
      if (tool === "offset") {
        if (state.offsetPending) {
          const pending = state.offsetPending;
          const end = ground(start, pending.z);
          if (end) updateOffsetPreview(
            pending,
            (end[0] - pending.origin[0]) * pending.normal[0] + (end[1] - pending.origin[1]) * pending.normal[1]
          );
          commitOffset(pending);
          return;
        }
        const host = offsetHostAt(start);
        if (!host) {
          showStatus("Klik perimeter bidang datar yang akan di-offset.");
          return;
        }
        const outline = previewMesh({ ...host, height: 0 }).vertices;
        const origin = ground(start, host.z);
        if (!origin || outline.length < 3) {
          showStatus("Gunakan denah atau tampilan 3D untuk Offset.");
          return;
        }
        const point = (
          /** @type {QreaseePoint} */
          [origin[0], origin[1], host.z]
        );
        const edge = offsetNormal(outline, point);
        if (!edge) {
          showStatus("Perimeter bidang tidak valid untuk Offset.");
          return;
        }
        const startPoint = (
          /** @type {QreaseePoint} */
          [edge.point[0], edge.point[1], host.z]
        );
        state.offsetPending = {
          host,
          outline,
          origin: startPoint,
          z: host.z,
          normal: edge.normal,
          distance: 0,
          sign: -1,
          contour: null
        };
        state.inference = null;
        $("#line-length").value = "";
        showStatus("Gerakkan ke dalam atau ke luar bidang; klik kedua atau ketik jarak lalu Enter.");
        redraw();
        return;
      }
      const object = face?.object;
      if (tool === "measure") {
        const origin = infer(start, void 0) || drawingPoint(start);
        if (!origin) {
          showStatus("Gunakan denah atau tampilan 3D untuk mengukur.");
          return;
        }
        state.measurePending = { origin: origin.world, elevation: origin.world[2], end: null, distance: 0 };
        state.inference = origin.label ? origin : null;
        showStatus("Titik awal ukur ditetapkan. Gerakkan kursor ke titik akhir.");
        redraw();
        return;
      }
      if (tool === "pull") {
        if (!object || !face.top && !object.wall_axis && !object.plane_u) {
          showStatus("Pilih bidang yang akan ditarik.");
          return;
        }
        if (targetId(object) !== object.id) {
          showStatus("Gunakan tampilan 3D dan buka Edit isi untuk mengubah permukaan Group atau Component.");
          return;
        }
        const id = targetId(object);
        const selected = members(id);
        const sources = selected.length ? selected : [object];
        const owned = new Set(sources.map((item) => item.id));
        const elevation = object.z;
        const origin = ground(start, elevation);
        select(id);
        state.drag = { tool, start, object, sources, owned, elevation, origin, anchor: [...origin || [0, 0], elevation] };
        showStatus("Tarik permukaan sepanjang normal, atau ketik jarak lalu Enter.");
        redraw();
      } else if (tool === "arc" && state.inside) {
        showStatus("Keluar dari Edit isi sebelum menggambar busur.");
        return;
      } else if (tool === "arc") {
        const initial = drawingPoint(start);
        if (!initial) {
          showStatus("Gunakan denah atau tampilan 3D untuk memasang busur.");
          return;
        }
        state.drag = { tool, start, initial: initial.world };
      } else {
        if ((tool === "rectangle" || tool === "circle") && planeWall) {
          const initial2 = wallDrawingPoint(start, planeWall);
          if (!initial2) {
            showStatus("Arah pandang sejajar bidang vertikal. Putar kamera sedikit.");
            return;
          }
          state.drag = { tool, start, initial: initial2.world, id: identity(), wall: planeWall, host: face?.object };
          state.inference = initial2;
          showStatus(tool === "rectangle" ? "Sudut pertama ditetapkan. Klik sudut berlawanan atau ketik X x Y lalu Enter." : "Pusat ditetapkan. Klik titik tepi atau ketik radius lalu Enter.");
          redraw();
          canvas.setPointerCapture(event.pointerId);
          return;
        }
        const planeZ = (tool === "rectangle" || tool === "circle") && face && face.world.length >= 3 && face.world.every((vertex) => Math.abs(vertex[2] - face.world[0][2]) < 1e-5) ? face.world[0][2] : null;
        const initial = planeZ === null ? drawingPoint(start) : drawingPoint(start, planeZ);
        if (!initial) {
          showStatus("Gunakan denah atau aksonometri untuk menggambar.");
          return;
        }
        state.drag = {
          tool,
          start,
          initial: initial.world,
          id: identity(),
          host: tool === "rectangle" || tool === "circle" ? face?.object : null
        };
        state.inference = initial;
        showStatus(tool === "rectangle" ? "Sudut pertama ditetapkan. Klik sudut berlawanan atau ketik X x Y lalu Enter." : "Pusat ditetapkan. Klik titik tepi atau ketik radius lalu Enter.");
        redraw();
      }
    }
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    const point = pointer(event);
    const gridHover = !state.drag && state.tool === "select" ? modelGridAt(point) : null;
    if (layoutRuntime.hoverGridId !== gridHover?.id) {
      layoutRuntime.hoverGridId = gridHover?.id || null;
      redraw();
    }
    if (!state.drag && state.tool === "select")
      canvas.style.cursor = commentPinAt(point) || gridHover ? "pointer" : "";
    const onGround = ground(point);
    state.cursor = onGround ? { mode: "model", x: round(onGround[0]), y: round(onGround[1]), z: 0 } : null;
    updateCoordinates();
    let drag = state.drag;
    if (drag?.tool === "scale") {
      updateScaleDrag(drag, point, event.ctrlKey || event.metaKey, event.shiftKey);
      redraw();
      return;
    }
    if (!drag && state.linePress && Math.hypot(point[0] - state.linePress.start[0], point[1] - state.linePress.start[1]) > 4) {
      state.drag = { tool: "line", start: state.linePress.start, initial: state.linePress.initial, id: identity() };
      state.linePress = null;
      drag = state.drag;
    }
    if (!drag && state.tool === "select" && !state.drawPending) {
      const hovered = gridHover ? null : pickFace(point, false);
      state.hoverKey = hovered ? hovered.smooth ? hovered.object.id : hovered.key : null;
    } else state.hoverKey = null;
    if (!drag) {
      if (state.tool === "scale") {
        refreshScaleScreenGrips();
        const grip = scaleGripAt(point);
        const key = grip?.key || null;
        canvas.style.cursor = grip ? "nwse-resize" : "default";
        state.hoverKey = null;
        if (key !== scaleHoverKey) {
          scaleHoverKey = key;
          if (grip) {
            const names = [0, 1, 2].filter((axis) => grip.axes[axis]).map((axis) => ["X", "Y", "Z"][axis]);
            showStatus("Skala " + (names.join(" \xB7 ") || "") + " \xB7 Ctrl = tentang pusat \xB7 Shift = seragam");
          } else if (state.selected.size) {
            showStatus("Tarik pegangan kotak skala. Ctrl = tentang pusat, Shift = seragam.");
          } else {
            showStatus("Pilih objek atau Group, lalu tarik pegangan skala.");
          }
          redraw();
        }
        return;
      }
      if (state.sectionPending) {
        const pending = state.sectionPending;
        const distance = sectionAxisDistance(point, pending.base, pending.normal);
        if (distance !== null) {
          const value = state.snapping ? snap(distance, 0.05) : round(distance);
          pending.offset = value;
          pending.origin = /** @type {QreaseePoint} */
          pending.base.map(
            (coordinate, index) => coordinate + pending.normal[index] * value
          );
          showStatus("Geser bidang " + lengthLabel(value) + " sepanjang normal; klik kedua untuk menetapkan.");
        }
        state.inference = null;
        redraw();
        return;
      }
      if (state.measurePending) {
        const pending = state.measurePending;
        const candidate = infer(point, void 0) || drawingPoint(point, pending.elevation);
        pending.end = candidate?.world || null;
        pending.distance = pending.end ? Math.hypot(
          pending.end[0] - pending.origin[0],
          pending.end[1] - pending.origin[1],
          pending.end[2] - pending.origin[2]
        ) : 0;
        state.inference = candidate?.label ? candidate : null;
        if (pending.end) {
          state.cursor = { mode: "model", x: round(pending.end[0]), y: round(pending.end[1]), z: round(pending.end[2]) };
          updateCoordinates();
          showStatus("Jarak " + lengthLabel(pending.distance) + " \xB7 klik untuk titik awal baru.");
        }
        redraw();
        return;
      }
      if (state.movePending) {
        const pending = state.movePending;
        pending.pointer = point;
        const destination = moveDestination(point, pending);
        const supportZ = event.altKey ? moveSupportZ(point, pending) : null;
        pending.destination = destination?.world || null;
        pending.updates = destination ? movePreview(
          pending.sources,
          pending.start,
          destination.world,
          supportZ,
          pending.baseZ
        ) : null;
        state.inference = destination?.label ? destination : null;
        if (destination) {
          const dz = pending.updates[0].z - pending.sources[0].z;
          showStatus(supportZ !== null ? "Dasar objek pada bidang Z " + lengthLabel(supportZ) + " \xB7 Alt + klik untuk menetapkan" : pending.axis === "z" ? "Sumbu Z terkunci \xB7 \u0394Z " + lengthLabel(dz) + " \xB7 klik kedua untuk menetapkan" : "Pindah \xB7 \u0394Z " + lengthLabel(dz) + (destination.label ? " \xB7 " + destination.label : ""));
        } else if (pending.axis === "z") {
          showStatus("Sumbu Z tidak terlihat pada arah kamera ini. Putar tampilan atau tekan panah lagi.");
        }
        redraw();
        return;
      }
      if (state.rotatePending) {
        const pending = state.rotatePending;
        const destination = moveDestination(point, pending);
        pending.destination = destination?.world || null;
        if (destination && document.activeElement !== $("#line-length")) {
          let angle = Math.atan2(
            destination.world[1] - pending.pivot[1],
            destination.world[0] - pending.pivot[0]
          ) * 180 / Math.PI;
          angle = state.snapping ? snap(angle, 5) : round(angle);
          updateRotatePreview(pending, angle);
          showStatus("Sudut " + angle.toFixed(1) + "\xB0");
        } else if (!destination) pending.updates = null;
        state.inference = destination?.label ? destination : null;
        redraw();
        return;
      }
      if (state.offsetPending) {
        const pending = state.offsetPending;
        const end = ground(point, pending.z);
        if (end && document.activeElement !== $("#line-length")) {
          const raw = (end[0] - pending.origin[0]) * pending.normal[0] + (end[1] - pending.origin[1]) * pending.normal[1];
          updateOffsetPreview(pending, raw);
          showStatus("Offset " + lengthLabel(Math.abs(pending.distance)) + (pending.distance < 0 ? " ke dalam" : " ke luar"));
        }
        state.inference = null;
        redraw();
        return;
      }
      if (state.tool === "offset" && !state.offsetPending) {
        const host = offsetHostAt(point);
        if (host) {
          const outline = previewMesh({ ...host, height: 0 }).vertices;
          const projected = outline.map(stagePoint);
          let edge = null, bestDistance = Infinity;
          for (let index = 0; index < projected.length; index++) {
            const next = (index + 1) % projected.length;
            if (!Number.isFinite(projected[index][0]) || !Number.isFinite(projected[next][0])) continue;
            const distance = pointToPolygonEdge(point, [projected[index], projected[next]]);
            if (distance < bestDistance) {
              bestDistance = distance;
              edge = [projected[index], projected[next]];
            }
          }
          state.offsetHover = { host, outline, edge: bestDistance <= 30 ? edge : null };
          state.inference = infer(point, void 0, /* @__PURE__ */ new Set(), (world) => onFaceBoundary(world, outline));
        } else {
          state.offsetHover = null;
          state.inference = null;
        }
        redraw();
        return;
      }
      if (state.drawPending) {
        const pending = state.drawPending;
        pending.hover = point;
        if (pending.tool === "pull") {
          const update = pullChange(pending, point);
          pending.updates = update ? [update] : null;
        } else {
          const candidate = drawingCandidate(pending, point);
          state.inference = candidate?.label ? candidate : null;
          if (pending.tool === "arc") {
            const size = measurement("arc");
            pending.previewArc = candidate && size && !size.invalid ? QreaseeLine.radiusArc(pending.initial, candidate.world, size.primary, size.secondary) : candidate ? [pending.initial, candidate.world] : [];
          } else pending.preview = candidate ? shapePreview(pending, candidate.world) : null;
        }
      } else if (state.tool === "line" && state.linePending) {
        if (document.activeElement !== $("#line-length") || !state.linePending.b) {
          const candidate = lineTarget(point);
          const size = measurement("line");
          const exact = candidate && size && !size.invalid ? QreaseeLine.measuredEndpoint(state.linePending.a, candidate.world, size.primary) : null;
          state.linePending.raw = candidate?.world || null;
          state.linePending.b = exact || candidate?.world || null;
          state.linePending.preview = state.linePending.b ? [state.linePending.a, state.linePending.b] : [state.linePending.a];
          state.inference = candidate?.label ? { ...candidate, world: exact || candidate.world } : null;
          updateLineLength();
        }
        const end = state.linePending.b;
        if (end) {
          state.cursor = {
            mode: "model",
            x: round(end[0]),
            y: round(end[1]),
            z: round(end[2]),
            line: { a: roundPoint(state.linePending.a), b: roundPoint(end) }
          };
          updateCoordinates();
        }
      } else if (state.tool === "arc" && state.arcPending) {
        const candidate = drawingPoint(point, state.arcPending.a[2]);
        state.arcPending.preview = candidate ? arcPoints(state.arcPending.a, state.arcPending.b, candidate.world) : [];
        state.inference = candidate?.label ? candidate : null;
        showStatus("Klik untuk menetapkan lengkung busur. Esc untuk membatalkan.");
      } else if (state.tool === "move") {
        const hovered = pickFace(point, true)?.object;
        const id = targetId(hovered);
        const owned = new Set(members(id).length ? members(id).map((item) => item.id) : hovered ? [hovered.id] : []);
        state.inference = owned.size ? infer(point, void 0, new Set(objects().filter((item) => !owned.has(item.id)).map((item) => item.id))) : null;
      } else if (state.tool === "section") {
        const face = pickFace(point, false);
        const normal = face ? faceNormal(face.world) : null;
        state.sectionHover = face && normal && face.world.length >= 3 ? { origin: face.world.reduce((sum, vertex) => sum.map((value, index) => value + vertex[index] / face.world.length), [0, 0, 0]), normal } : null;
        state.inference = null;
      } else {
        const hit = ["line", "rectangle", "circle", "measure"].includes(state.tool) ? drawingPoint(point) : null;
        state.inference = hit?.label ? hit : null;
        if (hit) state.cursor = { mode: "model", x: round(hit.world[0]), y: round(hit.world[1]), z: round(hit.world[2]) };
      }
      if (!state.inference?.label) state.inference = null;
      redraw();
      return;
    }
    if (drag.tool === "select") {
      drag.current = point;
      redraw();
      return;
    }
    state.inference = null;
    const dx = point[0] - drag.start[0], dy = point[1] - drag.start[1];
    if ((drag.tool === "rectangle" || drag.tool === "circle") && Math.hypot(dx, dy) >= 4) drag.moved = true;
    if (drag.tool === "section-move") {
      const distance = sectionAxisDistance(point, drag.base, drag.normal);
      if (distance !== null) {
        const value = state.snapping ? snap(distance, 0.05) : round(distance);
        drag.offset = value;
        drag.origin = /** @type {QreaseePoint} */
        drag.base.map(
          (coordinate, index) => coordinate + drag.normal[index] * value
        );
        drag.moved = Math.abs(value) > 1e-3 || drag.moved;
        sectionDragPreview = { section: drag.section, origin: drag.origin };
        showStatus("Geser bidang " + lengthLabel(value) + " sepanjang normal.");
      }
      redraw();
      return;
    }
    if (drag.tool === "erase") {
      eraseLinesAlong(drag.last, point, drag.seen);
      drag.last = point;
      redraw();
      return;
    }
    if (drag.tool === "orbit") {
      const speed = 2 * Math.PI / Math.max(480, canvas.clientHeight);
      camera.yaw = drag.camera.yaw - dx * speed;
      camera.pitch = clamp(drag.camera.pitch + dy * speed, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
      camera.axes = null;
      const axes = cameraAxes();
      camera.center = drag.pivot.map((value, i) => value - drag.coordinates.reduce((sum, coordinate, j) => sum + coordinate * axes[j][i], 0));
      if (!camera.perspective) $("#camera").value = "iso";
    } else if (drag.tool === "pan") {
      camera.x = drag.camera.x + dx;
      camera.y = drag.camera.y + dy;
    } else if (drag.tool === "offset") {
      const end = ground(point, drag.elevation);
      if (!end) {
        drag.contour = null;
        redraw();
        return;
      }
      const raw = (end[0] - drag.origin[0]) * drag.normal[0] + (end[1] - drag.origin[1]) * drag.normal[1];
      const limit = Math.min(drag.object.width, drag.object.depth) / 2 - 0.01;
      drag.distance = clamp(state.snapping ? snap(raw, 0.05) : round(raw), -limit, 100);
      drag.contour = Math.abs(drag.distance) > 1e-3 ? offsetOutline(drag.outline, drag.distance) : null;
      showStatus("Offset " + lengthLabel(drag.distance));
    } else if (drag.tool === "arc") {
      const candidate = drawingPoint(point, drag.initial[2]);
      drag.end = candidate?.world || null;
      state.inference = candidate?.label ? candidate : null;
      if (drag.end) showStatus("Klik berikutnya untuk menentukan lengkung busur.");
    } else if (drag.tool === "rotate") {
      const end = ground(point, drag.pivot[2]);
      if (!end) {
        drag.updates = null;
        redraw();
        return;
      }
      drag.cursor = point;
      const [x, y] = drag.pivot;
      const rad = Math.atan2(end[1] - y, end[0] - x) - drag.initial;
      const degrees = (rad * 180 / Math.PI + 540) % 360 - 180;
      const angle = state.snapping ? snap(degrees, 5) : round(degrees);
      const cos = Math.cos(angle * Math.PI / 180), sin = Math.sin(angle * Math.PI / 180);
      drag.updates = drag.sources.map((object) => ({
        ...object,
        x: x + (object.x - x) * cos - (object.y - y) * sin,
        y: y + (object.x - x) * sin + (object.y - y) * cos,
        rotation: ((object.rotation + angle + 180) % 360 + 360) % 360 - 180
      }));
      showStatus("Rotasi " + angle.toFixed(1) + "\xB0");
    } else if (drag.tool === "pull") {
      drag.hover = point;
      const update = pullChange(drag, point);
      drag.updates = update ? [update] : null;
      if (update) showStatus("Tinggi " + lengthLabel(update.height));
    } else if (drag.tool === "move") {
      const end = ground(point, drag.elevation);
      if (!end) {
        drag.updates = null;
        redraw();
        return;
      }
      const projected = stagePoint([drag.anchor[0] + end[0] - drag.origin[0], drag.anchor[1] + end[1] - drag.origin[1], drag.elevation]);
      state.inference = infer(projected, drag.elevation, drag.owned);
      const delta = state.inference ? state.inference.world.slice(0, 2).map((value, i) => value - drag.anchor[i]) : end.map((value, i) => state.snapping ? snap(value - drag.origin[i]) : round(value - drag.origin[i]));
      drag.delta = delta;
      drag.updates = drag.sources.map((object) => ({ ...object, x: object.x + delta[0], y: object.y + delta[1] }));
      showStatus(state.inference ? "Snap " + state.inference.label + " \xB7 X " + state.inference.world[0].toFixed(3) + "  Y " + state.inference.world[1].toFixed(3) : "Pindah \xB7 \u0394X " + delta[0].toFixed(3) + "  \u0394Y " + delta[1].toFixed(3));
    } else {
      const a = drag.initial;
      const candidate = drawingCandidate(drag, point);
      if (!candidate) {
        drag.preview = null;
        redraw();
        return;
      }
      state.inference = candidate.label ? candidate : null;
      const b = candidate.world;
      drag.preview = drag.tool === "arc" ? null : shapePreview(drag, b);
      if (drag.tool === "line") state.cursor = {
        mode: "model",
        x: round(b[0]),
        y: round(b[1]),
        z: round(b[2]),
        line: { a: roundPoint(a), b: roundPoint(b) }
      };
    }
    redraw();
  });
  canvas.addEventListener("pointerleave", () => {
    if (!state.layout) state.cursor = null;
    state.hoverKey = null;
    state.sectionHover = null;
    state.offsetHover = null;
    layoutRuntime.hoverGridId = null;
    state.inference = null;
    redraw();
  });
  canvas.addEventListener("dblclick", (event) => {
    if (state.tool === "line" && state.linePending) {
      finishLine();
      return;
    }
    if (!["select", "bucket", "pull"].includes(state.tool)) return;
    const point = pointer(event);
    const under = state.hits.filter((candidate) => contains(point, candidate.points));
    const face = under.findLast((candidate) => candidate.object.opening_id) || under.at(-1);
    if (!face) return;
    const sameContext = !face.object.container || state.inside === face.object.container.id;
    if (sameContext && ["select", "pull"].includes(state.tool) && pushThroughOpening(face.object)) return;
    if (!["select", "bucket"].includes(state.tool)) return;
    if (face.object.container) enterContainer(face.object.container.id);
  });
  canvas.addEventListener("click", (event) => {
    if (event.detail !== 3 || state.tool !== "select" || state.layout || !state.doc) return;
    const face = pickFace(pointer(event), true);
    if (face) selectConnected(face.object, event.shiftKey);
  });
  canvas.addEventListener("pointerup", () => {
    const drag = state.drag;
    state.drag = null;
    if (state.cursor) delete state.cursor.line;
    if (drag?.tool === "scale") {
      commitScaleDrag(drag);
      state.inference = null;
      redraw();
      return;
    }
    if (drag?.tool === "section-move") {
      if (drag.moved) {
        const after = { ...drag.section, origin: roundPoint(drag.origin) };
        commit({ type: "section", before: drag.section, after }).then((saved) => {
          sectionDragPreview = null;
          if (saved) {
            activeSectionId = after.id;
            showStatus("Bidang potong digeser.");
          }
          redraw();
        });
      } else {
        sectionDragPreview = null;
        showStatus("Bidang potong dipilih. Geser atau tekan Delete untuk menghapus.");
      }
      redraw();
      return;
    }
    if (drag?.tool === "erase") {
      const targets = eraseLineTargets(drag.seen);
      if (targets.length) batch(targets, [], []).then((deleted) => {
        if (deleted) showStatus(targets.length === 1 ? "Garis dihapus." : targets.length + " garis dihapus.");
      });
      redraw();
      return;
    }
    if (state.linePress && !drag) {
      const initial = state.linePress.initial;
      state.linePress = null;
      if (initial) beginLine(initial);
      redraw();
      return;
    }
    state.linePress = null;
    if (drag?.tool === "select") {
      if (Math.hypot(drag.current[0] - drag.start[0], drag.current[1] - drag.start[1]) >= 4)
        selectBox(drag.start, drag.current, drag.additive);
      else if (!drag.additive) select(null);
    } else if (drag?.tool === "arc" && drag.end && Math.hypot(drag.end[0] - drag.initial[0], drag.end[1] - drag.initial[1]) > 1e-3) {
      const size = measurement("arc");
      if (size && !size.invalid) {
        const points = QreaseeLine.radiusArc(drag.initial, drag.end, size.primary, size.secondary);
        if (points.length) {
          addArc(points);
          $("#line-length").value = "";
        }
      } else state.arcPending = { a: drag.initial, b: drag.end, preview: [drag.initial, drag.end] };
    } else if (drag?.tool === "offset" && drag.contour) {
      addLineChain(drag.contour, true, "Kontur offset");
    } else if (drag?.preview) {
      const object = drag.preview;
      const valid = object.shape === "line" ? Math.hypot(object.width, object.depth, object.height) > 1e-3 : object.width > 1e-3 && object.depth > 1e-3;
      const clickLike = (drag.tool === "rectangle" || drag.tool === "circle") && !drag.moved;
      if (valid && !clickLike) {
        if (drag.tool === "rectangle") insertRectangle(object, drag.host);
        else if (drag.tool === "line") addLineObject(object);
        else placePlanarFace(object);
        $("#line-length").value = "";
      } else if (clickLike || drag.tool !== "line" && !valid) {
        state.drawPending = { ...drag, preview: null, previewArc: null, updates: null };
        showStatus(drag.tool === "rectangle" ? "Sudut pertama ditetapkan. Klik sudut berlawanan atau ketik X x Y lalu Enter." : drag.tool === "circle" ? "Pusat ditetapkan. Klik titik tepi atau ketik radius lalu Enter." : "Masukkan ukuran bila perlu, lalu klik arah pada kanvas.");
      }
    } else if (drag?.updates && drag.updates.some((object, i) => JSON.stringify(object) !== JSON.stringify(drag.sources[i]))) {
      if (["move", "rotate"].includes(drag.tool) && targetId(drag.object) !== drag.object.id) {
        batch(drag.sources, drag.updates, [targetId(drag.object)]);
      } else if (drag.tool === "pull") commitPull(drag.object, drag.updates[0]);
      else edit(drag.object, drag.updates[0]);
      if (drag.tool === "pull") $("#line-length").value = "";
    } else if (drag && ["rectangle", "circle", "arc", "pull"].includes(drag.tool)) {
      state.drawPending = { ...drag, preview: null, previewArc: null, updates: null };
      showStatus(drag.tool === "rectangle" ? "Sudut pertama ditetapkan. Klik sudut berlawanan atau ketik X x Y lalu Enter." : drag.tool === "circle" ? "Pusat ditetapkan. Klik titik tepi atau ketik radius lalu Enter." : "Masukkan ukuran bila perlu, lalu klik arah pada kanvas.");
    }
    redraw();
  });
  canvas.addEventListener("lostpointercapture", () => {
    if (state.drag || state.linePress) {
      state.drag = null;
      state.linePress = null;
      sectionDragPreview = null;
      redraw();
    }
  });
  canvas.addEventListener("pointerleave", () => {
    if (state.tool === "scale" && !state.drag && scaleHoverKey) {
      scaleHoverKey = null;
      redraw();
    }
  });
  window.addEventListener("keydown", (event) => {
    const dialog = document.querySelector("dialog[open]");
    const target = (
      /** @type {HTMLElement} */
      event.target
    );
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable;
    if (event.key === "Escape") {
      if (dialog) return;
      if (!$("#account-menu").hidden) {
        accountMenu(false);
        return;
      }
      if (!$("#object-menu").hidden) {
        hideObjectMenu();
        return;
      }
      if (!$("#comment-composer").hidden) {
        closeCommentComposer();
        return;
      }
      if (!$("#sections-panel").hidden) {
        toggleSections(false);
        return;
      }
      if (state.drag) {
        state.drag = null;
        state.inference = null;
        setTool("select");
        redraw();
        return;
      }
      if (state.arcPending) {
        state.arcPending = null;
        state.inference = null;
        setTool("select");
        redraw();
        return;
      }
      if (state.drawPending) {
        state.drawPending = null;
        state.inference = null;
        setTool("select");
        redraw();
        return;
      }
      if (state.movePending) {
        state.movePending = null;
        state.inference = null;
        setTool("select");
        redraw();
        return;
      }
      if (state.rotatePending) {
        state.rotatePending = null;
        state.inference = null;
        setTool("select");
        redraw();
        return;
      }
      if (state.offsetPending) {
        state.offsetPending = null;
        state.inference = null;
        setTool("select");
        redraw();
        return;
      }
      if (state.measurePending) {
        state.measurePending = null;
        state.inference = null;
        showStatus("Pengukuran dibatalkan. Klik titik awal baru atau Esc untuk keluar.");
        redraw();
        return;
      }
      if (state.sectionPending) {
        state.sectionPending = null;
        state.inference = null;
        showStatus("Bidang potong dibatalkan.");
        redraw();
        return;
      }
      if (state.linePending) {
        finishLine();
        setTool("select");
        return;
      }
      if (typing) return;
      if (state.inside) {
        exitContainer();
        return;
      }
      if (!state.layout && state.tool !== "select") {
        setTool("select");
        state.inference = null;
        redraw();
        return;
      }
      if (state.selected.size) select(null);
      return;
    }
    if (dialog || typing) return;
    if (event.key === "Enter") {
      const pending = state.drawPending || state.linePending || state.rotatePending || state.offsetPending || state.drag && ["pull", "scale"].includes(state.drag.tool);
      if (pending) {
        event.preventDefault();
        const input = $("#line-length");
        input.focus({ preventScroll: true });
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        return;
      }
    }
    const key = event.key.toUpperCase();
    const buttonFocus = ["BUTTON", "SUMMARY"].includes(target.tagName);
    if (state.movePending && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const pending = state.movePending;
      pending.axis = pending.axis === "z" ? null : "z";
      const destination = pending.pointer ? moveDestination(pending.pointer, pending) : null;
      pending.destination = destination?.world || null;
      pending.updates = destination ? movePreview(pending.sources, pending.start, destination.world) : null;
      state.inference = destination?.label ? destination : null;
      if (pending.axis === "z" && destination) {
        showStatus("Sumbu Z terkunci \xB7 \u0394Z " + lengthLabel(destination.world[2] - pending.start[2]) + " \xB7 klik kedua untuk menetapkan");
      } else if (pending.axis === "z") {
        pending.axis = null;
        showStatus("Sumbu Z tidak terlihat pada arah kamera ini. Putar tampilan lalu coba lagi.");
      } else {
        showStatus("Gerak bebas pada bidang dan snap 3D. Tekan panah lagi untuk sumbu Z.");
      }
      redraw();
      return;
    }
    if (key === "DELETE" || key === "BACKSPACE") {
      if (state.layout || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      const section = activeSectionId ? sectionPlanes().find((item) => item.id === activeSectionId) : null;
      if (section) {
        removeSection(section);
        return;
      }
      removeObject();
      return;
    }
    if (buttonFocus && !/^[a-z]$/i.test(event.key)) return;
    if ((["line", "rectangle", "circle", "arc", "pull"].includes(state.tool) || state.tool === "scale" && state.drag?.tool === "scale" || state.tool === "rotate" && state.rotatePending || state.tool === "offset" && state.offsetPending) && !state.layout && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const pattern = state.tool === "rotate" ? /^[0-9.\-]$/ : state.tool === "scale" ? /^[0-9.,]$/ : /^[0-9.,;xX.]$/;
      if (pattern.test(event.key)) {
        event.preventDefault();
        const input = $("#line-length");
        input.focus({ preventScroll: true });
        input.value = event.key === "." ? "0." : event.key;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && ["Z", "Y"].includes(key)) {
      event.preventDefault();
      reverse(event.shiftKey || key === "Y");
      return;
    }
    if (state.layout || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Space") {
      event.preventDefault();
      state.drag = null;
      state.inference = null;
      setTool("select");
      redraw();
      return;
    }
    if (key === "F" && event.shiftKey) {
      event.preventDefault();
      fit();
      return;
    }
    if (key === "H") {
      event.preventDefault();
      if (event.shiftKey) setHiddenMode(!state.showHidden);
      else toggleHideSelection();
      return;
    }
    if (key === "G" || key === "Q") {
      if (!canEditModel()) {
        showStatus("Akses ini tidak dapat mengubah model.");
        return;
      }
      event.preventDefault();
      createContainer(key === "Q");
      return;
    }
    const tool = Object.entries(tools).find(([, value]) => value[1] === key);
    if (tool) setTool(tool[0]);
  });
  new ResizeObserver(() => {
    if (camera.perspective) camera.scale = focalPixels() / camera.distance;
    forceDraw();
  }).observe(canvas);
  window.addEventListener("resize", () => {
    if (camera.perspective) camera.scale = focalPixels() / camera.distance;
    forceDraw();
  });
  var lastCanvasSize = "";
  function watchCanvasSize() {
    const size = canvas.clientWidth + "x" + canvas.clientHeight;
    if (size !== lastCanvasSize) {
      lastCanvasSize = size;
      if (camera.perspective) camera.scale = focalPixels() / camera.distance;
      forceDraw();
    }
    requestAnimationFrame(watchCanvasSize);
  }
  requestAnimationFrame(watchCanvasSize);

  // web/studio/viewport-entry.js
  Object.assign(window, {
    bounds,
    fit,
    zoom,
    stagePoint,
    redraw,
    polygon,
    scene,
    side,
    overlap,
    shade,
    svg,
    draw,
    previewMesh,
    contains,
    pointer,
    pickFace,
    pointToPolygonEdge,
    infer,
    drawingPoint,
    drawingCandidate,
    shapePreview,
    scaleSources,
    applyScaleTypedFactor,
    commitScaleDrag,
    pullChange,
    addArc,
    lineObject,
    offsetOutline,
    gridSegments: gridSegments2,
    forceDraw,
    revealObjects,
    // Public renderer contract. 5A.2 registers `webgl2` here; Canvas remains the
    // default until the WebGL2 pass matches texture, selection, and section.
    qreaseeRenderer: {
      contract: RENDERER_CONTRACT_VERSION,
      modes: RENDERER_MODES,
      storageKey: RENDERER_STORAGE_KEY,
      get preference() {
        return rendererPreference();
      },
      setPreference: setRendererPreference,
      isMode: isRendererMode,
      available: availableRenderers,
      active: resolveRenderer,
      get: getRenderer,
      register: registerRenderer,
      renderScene,
      stats: rendererStats,
      resetStats: resetRendererStats,
      probeWebGL2
    }
  });
  redraw();
})();
(() => {
  // web/studio/layout.js
  var layoutDefaults = () => ({
    views: [
      { id: "base-plan", mode: "plan", x: 14, y: 14, w: 222, h: 130, title: "DENAH", scale: void 0, grid: false },
      { id: "base-iso", mode: "iso", x: 242, y: 14, w: 164, h: 130, title: "AKSONOMETRI", scale: void 0, grid: false },
      { id: "base-front", mode: "front", x: 14, y: 150, w: 222, h: 98, title: "TAMPAK DEPAN", scale: void 0, grid: false },
      { id: "base-right", mode: "right", x: 242, y: 150, w: 164, h: 98, title: "TAMPAK KANAN", scale: void 0, grid: false }
    ],
    texts: [],
    dimensions: [],
    gridLines: []
  });
  var sheetLayout = () => state.doc?.sheet.layout || layoutDefaults();
  var grids = () => sheetLayout().gridLines || [];
  var gridProjectionCache = { meshes: null, plans: null, scale: null, entries: /* @__PURE__ */ new Map() };
  function nextGridName() {
    const taken = new Set(grids().map((grid) => grid.name.toUpperCase()));
    const last = grids().at(-1)?.name?.trim().toUpperCase() || "";
    const nextAlpha = (name) => {
      let value = 0;
      for (const letter of name) value = value * 26 + letter.charCodeAt(0) - 64;
      value++;
      let result = "";
      while (value) {
        value--;
        result = String.fromCharCode(65 + value % 26) + result;
        value = Math.floor(value / 26);
      }
      return result;
    };
    let candidate = /^\d+$/.test(last) ? String(Number(last) + 1) : /^[A-Z]+$/.test(last) ? nextAlpha(last) : "A";
    while (taken.has(candidate)) candidate = /^\d+$/.test(candidate) ? String(Number(candidate) + 1) : nextAlpha(candidate);
    return candidate;
  }
  function layoutProjection(view) {
    const scale = view.scale || state.doc?.sheet.scale;
    if (gridProjectionCache.meshes !== state.meshes || gridProjectionCache.plans !== state.plans || gridProjectionCache.scale !== state.doc?.sheet.scale) {
      gridProjectionCache = { meshes: state.meshes, plans: state.plans, scale: state.doc?.sheet.scale, entries: /* @__PURE__ */ new Map() };
    }
    const key = [view.id, view.mode, view.x, view.y, view.w, view.h, scale].join(":");
    if (gridProjectionCache.entries.has(key)) return gridProjectionCache.entries.get(key);
    const raw = basis(views[view.mode][0], views[view.mode][1]);
    const meshes = view.mode === "plan" ? state.plans : state.meshes;
    const points = meshes.flatMap((mesh) => mesh.vertices.map(raw));
    const { min, max } = points.length ? bounds(points) : { min: [-5, -5, -1], max: [5, 5, 3] };
    const spanX = Math.max(0.05, max[0] - min[0]), spanY = Math.max(0.05, max[1] - min[1]);
    const usableH = view.h - (view.mode === "plan" ? 35 : 19);
    const factor = view.mode === "iso" ? Math.min((view.w - 20) / spanX, usableH / spanY) : 1e3 / scale;
    const center = [view.x + view.w / 2, view.y + 7 + usableH / 2];
    const project = (world) => {
      const [a, b] = raw(world);
      return [
        center[0] + (a - (min[0] + max[0]) / 2) * factor - view.x,
        center[1] + (b - (min[1] + max[1]) / 2) * factor - view.y
      ];
    };
    const unprojectX = (localX) => (view.x + localX - center[0]) / factor + (min[0] + max[0]) / 2;
    const unprojectY = (localY) => (view.y + localY - center[1]) / factor + (min[1] + max[1]) / 2;
    const result = { project, unprojectX, unprojectY, factor };
    gridProjectionCache.entries.set(key, result);
    return result;
  }
  function gridWorldFromLocal(view, a, b) {
    const projection = layoutProjection(view);
    if (view.mode === "plan") return [
      [projection.unprojectX(a[0]), -projection.unprojectY(a[1])],
      [projection.unprojectX(b[0]), -projection.unprojectY(b[1])]
    ];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const mesh of state.meshes) for (const point of mesh.vertices) {
      minX = Math.min(minX, point[0]);
      maxX = Math.max(maxX, point[0]);
      minY = Math.min(minY, point[1]);
      maxY = Math.max(maxY, point[1]);
    }
    if (!Number.isFinite(minX)) {
      minX = minY = -5;
      maxX = maxY = 5;
    } else {
      minX -= 1;
      minY -= 1;
      maxX += 1;
      maxY += 1;
    }
    const coordinate = projection.unprojectX((a[0] + b[0]) / 2);
    if (view.mode === "front") return [[coordinate, minY], [coordinate, maxY]];
    if (view.mode === "right") return [[minX, coordinate], [maxX, coordinate]];
    return null;
  }
  function gridWorldEndpoints(grid) {
    if (grid.worldA && grid.worldB) return [grid.worldA, grid.worldB];
    const view = sheetLayout().views.find((item) => item.id === grid.viewId);
    return view ? gridWorldFromLocal(view, grid.a, grid.b) : null;
  }
  function gridBaseSegment(grid, view) {
    if (grid.hidden || view.mode === "iso") return null;
    if (grid.viewId === view.id && !grid.worldA) return [grid.a, grid.b];
    const world = gridWorldEndpoints(grid);
    if (!world) return null;
    const projection = layoutProjection(view);
    if (view.mode === "plan") return world.map(([x, y]) => projection.project([x, y, 0]));
    if (view.mode === "front" && Math.abs(world[0][0] - world[1][0]) < 0.05) {
      const x = projection.project([world[0][0], 0, 0])[0];
      return [[x, 5], [x, view.h - 15]];
    }
    if (view.mode === "right" && Math.abs(world[0][1] - world[1][1]) < 0.05) {
      const x = projection.project([0, world[0][1], 0])[0];
      return [[x, 5], [x, view.h - 15]];
    }
    return null;
  }
  function gridSegment(grid, view) {
    const segment = gridBaseSegment(grid, view);
    if (!segment) return null;
    const drag = layoutRuntime.drag;
    if (drag?.kind === "grid" && drag.id === grid.id && drag.viewId === view.id)
      return segment.map(([x, y]) => [x + drag.dx, y + drag.dy]);
    return segment;
  }
  function modelGridHeight() {
    let low = Infinity, high = -Infinity;
    for (const mesh of state.meshes) for (const point of mesh.vertices) {
      low = Math.min(low, point[2]);
      high = Math.max(high, point[2]);
    }
    return Number.isFinite(low) ? [low - 0.3, high + 0.5] : [0, 3];
  }
  function modelGridScreenLine(grid, z = modelGridHeight()[0]) {
    const world = gridWorldEndpoints(grid);
    if (!world) return null;
    const points = world.map(([x, y]) => stagePoint([x, y, z]));
    return points.every((point) => point.slice(0, 2).every(Number.isFinite)) ? points : null;
  }
  function modelGridAt(point) {
    let best = null, distance = 9;
    const bottom = modelGridHeight()[0];
    for (const grid of grids()) {
      if (grid.hidden) continue;
      const segment = modelGridScreenLine(grid, bottom);
      if (!segment) continue;
      const [a, b] = segment, dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
      const t2 = length > 1e-9 ? clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length, 0, 1) : 0;
      const gap = Math.hypot(point[0] - a[0] - dx * t2, point[1] - a[1] - dy * t2);
      if (gap < distance) {
        distance = gap;
        best = grid;
      }
    }
    return best;
  }
  function drawModelGrids() {
    const [bottom, top] = modelGridHeight();
    for (const grid of grids()) {
      if (grid.hidden) continue;
      const world = gridWorldEndpoints(grid), low = modelGridScreenLine(grid, bottom);
      if (!world || !low) continue;
      const selected = grid.id === layoutRuntime.selectedGridId, hovered = grid.id === layoutRuntime.hoverGridId;
      const high = world.map(([x2, y2]) => stagePoint([x2, y2, top]));
      if (selected && high.every((point) => point.slice(0, 2).every(Number.isFinite))) {
        ctx.beginPath();
        ctx.moveTo(low[0][0], low[0][1]);
        ctx.lineTo(low[1][0], low[1][1]);
        ctx.lineTo(high[1][0], high[1][1]);
        ctx.lineTo(high[0][0], high[0][1]);
        ctx.closePath();
        ctx.fillStyle = "#299ce83b";
        ctx.fill();
        ctx.strokeStyle = "#1685d0";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = selected || hovered ? "#1596ef" : "#4c8db7";
      ctx.lineWidth = selected || hovered ? 2 : 1.25;
      ctx.beginPath();
      ctx.moveTo(low[0][0], low[0][1]);
      ctx.lineTo(low[1][0], low[1][1]);
      ctx.stroke();
      ctx.restore();
      const [x, y] = low[0];
      ctx.beginPath();
      ctx.arc(x, y, selected || hovered ? 10 : 8, 0, Math.PI * 2);
      ctx.fillStyle = selected ? "#d7efff" : "#f7fbfd";
      ctx.fill();
      ctx.strokeStyle = "#2879ac";
      ctx.stroke();
      ctx.fillStyle = "#215b81";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(grid.name, x, y + 3.3);
    }
  }
  function saveSheetLayout(layout) {
    if (!state.doc || state.busy) return Promise.resolve(false);
    return edit(state.doc.sheet, { ...state.doc.sheet, layout }, "sheet");
  }
  function sheetPoint(event) {
    const matrix = $("#sheet").getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }
  function inlineLayoutEdit(element, value, maxLength, onSave) {
    const box = element.getBBox();
    const width = Math.min(285, Math.max(35, box.width + 12));
    const x = clamp(box.x, 10, 410 - width), y = clamp(box.y - 1, 10, 281);
    const editor = svg("foreignObject", { x, y, width, height: 9 });
    const input = document.createElement("input");
    input.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
    input.setAttribute("aria-label", "Edit teks pada lembar");
    input.style.cssText = "box-sizing:border-box;width:100%;height:100%;border:1px solid #ec8d35;border-radius:2px;background:white;color:#23313b;font:5px Segoe UI,sans-serif;padding:0 2px";
    input.maxLength = maxLength;
    input.value = value;
    editor.append(input);
    $("#sheet").append(editor);
    input.focus();
    input.select();
    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      editor.remove();
      const next = input.value.trim();
      if (commit && next !== value) onSave(next);
      else drawSheet();
    };
    input.addEventListener("pointerdown", (event) => event.stopPropagation());
    input.addEventListener("dblclick", (event) => event.stopPropagation());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      }
      if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));
  }
  function layoutViewAt(point) {
    return [...sheetLayout().views].reverse().find((view) => point[0] >= view.x && point[0] <= view.x + view.w && point[1] >= view.y && point[1] <= view.y + view.h);
  }
  function selectLayoutItem(kind, id) {
    layoutRuntime.selected = { kind, id };
    layoutRuntime.selectedGridId = kind === "grid" ? id : null;
    const panel = $("#layout-selection");
    panel.hidden = false;
    const view = kind === "view" ? sheetLayout().views.find((item2) => item2.id === id) : null;
    const item = kind === "text" ? sheetLayout().texts.find((item2) => item2.id === id) : null;
    const grid = kind === "grid" ? (sheetLayout().gridLines || []).find((item2) => item2.id === id) : null;
    $("#layout-view-title-row").hidden = !view;
    $("#layout-view-scale-row").hidden = !view || view.mode === "iso";
    $("#layout-text-row").hidden = !item;
    $("#layout-grid-name-row").hidden = !grid;
    $("#layout-grid-visibility").hidden = !grid;
    if (view) {
      $("#layout-view-title").value = view.title;
      $("#layout-view-scale").value = String(view.scale || state.doc.sheet.scale);
    }
    if (item) $("#layout-text-value").value = item.text;
    if (grid) $("#layout-grid-name").value = grid.name;
    if (grid) $("#layout-grid-visibility").textContent = grid.hidden ? "Tampilkan grid" : "Sembunyikan grid";
    drawSheet();
  }
  function setLayoutTool(tool) {
    if (tool !== "select" && !layoutRuntime.activeViewId) return;
    layoutRuntime.tool = tool;
    layoutRuntime.dimensionStart = null;
    layoutRuntime.gridPending = null;
    layoutRuntime.gridHover = null;
    $("#layout-stage").dataset.tool = tool;
    document.querySelectorAll(".layout-tool").forEach(
      /** @param {HTMLElement} button */
      (button) => button.classList.toggle("active", button.dataset.layoutTool === tool)
    );
    drawSheet();
  }
  function enterLayoutView(id) {
    const view = sheetLayout().views.find((item) => item.id === id);
    if (!view) return;
    layoutRuntime.activeViewId = id;
    $("#layout-stage").classList.add("editing-view");
    $("#layout-mode-label").textContent = "Mengedit view: " + view.title;
    $("#layout-finish").hidden = false;
    $("#layout-view-tools").hidden = false;
    $(".layout-title-details").open = false;
    setLayoutTool("select");
    selectLayoutItem("view", id);
  }
  function exitLayoutView() {
    layoutRuntime.activeViewId = null;
    layoutRuntime.gridPending = null;
    layoutRuntime.gridHover = null;
    layoutRuntime.dimensionStart = null;
    $("#layout-stage").classList.remove("editing-view");
    $("#layout-mode-label").textContent = "Double click view untuk mengedit isinya";
    $("#layout-finish").hidden = true;
    $("#layout-view-tools").hidden = true;
    setLayoutTool("select");
  }
  function drawSheet() {
    const sheet = $("#sheet");
    sheet.replaceChildren(svg("rect", { width: 420, height: 297, fill: "#fff" }));
    if (!state.doc) return;
    const { objects, sheet: settings } = state.doc;
    const add = (name, attrs, text2) => sheet.append(svg(name, attrs, text2));
    add("rect", { x: 9, y: 9, width: 402, height: 279, fill: "none", stroke: "#33404c", "stroke-width": 0.42 });
    const text = (x, y, value, options = {}) => add("text", { x, y, fill: "#23313b", "font-family": "Segoe UI, Arial, sans-serif", "font-size": 3.2, ...options }, value);
    const layout = sheetLayout();
    const viewports = layout.views.map((view) => layoutRuntime.drag?.kind === "view" && layoutRuntime.drag.id === view.id ? { ...view, x: layoutRuntime.drag.x, y: layoutRuntime.drag.y } : view);
    let clipped = false;
    for (const view of viewports) {
      const { id, x, y, w, h, mode } = view, dimensions = mode === "plan";
      const viewScale = view.scale || settings.scale;
      const frame = svg("g", { "data-view-id": id, class: [layoutRuntime.selected?.kind === "view" && layoutRuntime.selected.id === id ? "layout-selected" : "", layoutRuntime.activeViewId === id ? "layout-active" : ""].filter(Boolean).join(" ") });
      sheet.append(frame);
      const addView = (name, attrs, value) => frame.append(svg(name, attrs, value));
      const viewText = (tx, ty, value, options = {}) => addView("text", { x: tx, y: ty, fill: "#23313b", "font-family": "Segoe UI, Arial, sans-serif", "font-size": 3.2, ...options }, value);
      const meshes = mode === "plan" ? state.plans : state.meshes;
      addView("rect", { x, y, width: w, height: h, fill: "#fdfdfd", stroke: "#c1c9ce", "stroke-width": 0.28 });
      const raw = basis(views[mode][0], views[mode][1]);
      const points = meshes.flatMap((mesh) => mesh.vertices.map(raw));
      const clipId = "clip-" + id;
      const clip = svg("clipPath", { id: clipId });
      clip.append(svg("rect", { x: x + 1, y: y + 1, width: w - 2, height: h - 13 }));
      sheet.append(clip);
      const drawing = svg("g", { "clip-path": "url(#" + clipId + ")" });
      frame.append(drawing);
      if (view.grid && mode !== "iso") {
        const spacing = Math.max(18, Math.min(70, 5e3 / viewScale));
        const grid = svg("g", { "clip-path": "url(#" + clipId + ")", stroke: "#c4cfd4", "stroke-width": 0.18 });
        for (let gx = x + spacing, i = 0; gx < x + w - 4; gx += spacing, i++) {
          grid.append(svg("line", { x1: gx, y1: y + 3, x2: gx, y2: y + h - 14 }));
          viewText(gx, y + 5, String.fromCharCode(65 + i), { "text-anchor": "middle", "font-size": 2.7, fill: "#58707d" });
        }
        for (let gy = y + spacing, i = 1; gy < y + h - 14; gy += spacing, i++) {
          grid.append(svg("line", { x1: x + 3, y1: gy, x2: x + w - 3, y2: gy }));
          viewText(x + 5, gy - 1, String(i), { "font-size": 2.7, fill: "#58707d" });
        }
        frame.insertBefore(grid, drawing);
      }
      if (points.length) {
        const { min, max } = bounds(points);
        const spanX = Math.max(0.05, max[0] - min[0]), spanY = Math.max(0.05, max[1] - min[1]);
        const usableH = h - (dimensions ? 35 : 19);
        const factor = mode === "iso" ? Math.min((w - 20) / spanX, usableH / spanY) : 1e3 / viewScale;
        const center = [x + w / 2, y + 7 + usableH / 2];
        const convert = ([a, b, c]) => [
          center[0] + (a - (min[0] + max[0]) / 2) * factor,
          center[1] + (b - (min[1] + max[1]) / 2) * factor,
          c
        ];
        if (mode !== "iso" && (spanX * factor > w - 12 || spanY * factor > usableH)) clipped = true;
        for (const face of scene(meshes, objects, (point) => convert(raw(point)))) {
          drawing.append(svg(face.points.length === 2 ? "polyline" : "polygon", {
            points: face.points.map(([px, py]) => round(px) + "," + round(py)).join(" "),
            fill: face.points.length === 2 ? "none" : mode === "iso" ? shade(face.object.color, face.tone) : face.cut ? "#626c73" : "#f6f5f0",
            stroke: face.smooth || face.quiet ? "none" : face.edges ? "none" : "#2e3941",
            "stroke-width": 0.24,
            "stroke-linejoin": "round"
          }));
          face.edges?.forEach((edge, i) => {
            if (!edge) return;
            const [x1, y1] = face.points[i], [x2, y2] = face.points[(i + 1) % face.points.length];
            drawing.append(svg("line", { x1, y1, x2, y2, stroke: "#2e3941", "stroke-width": 0.24 }));
          });
        }
        if (dimensions && spanX * factor <= w - 12 && spanY * factor <= usableH) {
          const start = convert(min), end = convert(max), dy = end[1] + 7;
          const line = (x1, y1, x2, y2) => addView("line", { x1, y1, x2, y2, stroke: "#566774", "stroke-width": 0.22 });
          line(start[0], end[1] + 1, start[0], dy + 2);
          line(end[0], end[1] + 1, end[0], dy + 2);
          line(start[0], dy, end[0], dy);
          line(start[0] - 1, dy + 1, start[0] + 1, dy - 1);
          line(end[0] - 1, dy + 1, end[0] + 1, dy - 1);
          viewText(center[0], dy - 1.5, lengthLabel(max[0] - min[0]), { "text-anchor": "middle", "font-size": 2.9 });
        }
      }
      for (const grid of layout.gridLines || []) {
        const segment = gridSegment(grid, view);
        if (!segment) continue;
        const [ax, ay] = segment[0], [bx, by] = segment[1];
        const head = [x + ax, y + ay], tail = [x + bx, y + by];
        const mark = svg("g", { "data-grid-id": grid.id, class: "layout-grid" + (layoutRuntime.selectedGridId === grid.id ? " layout-selected" : "") });
        mark.append(svg("line", { x1: head[0], y1: head[1], x2: tail[0], y2: tail[1], stroke: "#437a9e", "stroke-width": 0.34, "stroke-dasharray": "3 1.4" }));
        mark.append(svg("line", { x1: head[0], y1: head[1], x2: tail[0], y2: tail[1], stroke: "transparent", "stroke-width": 5 }));
        mark.append(svg("circle", { cx: head[0], cy: head[1], r: 3.1, fill: "#fff", stroke: "#366b91", "stroke-width": 0.45 }));
        mark.append(svg("text", { x: head[0], y: head[1] + 1, "text-anchor": "middle", fill: "#225579", "font-family": "Segoe UI, Arial, sans-serif", "font-size": 2.7, "font-weight": 700 }, grid.name));
        mark.append(svg("circle", { cx: tail[0], cy: tail[1], r: 0.65, fill: "#366b91" }));
        frame.append(mark);
      }
      if (layoutRuntime.gridPending?.viewId === id) {
        const [ax, ay] = layoutRuntime.gridPending.a, [bx, by] = layoutRuntime.gridHover || layoutRuntime.gridPending.a;
        addView("line", { x1: x + ax, y1: y + ay, x2: x + bx, y2: y + by, stroke: "#e78c38", "stroke-width": 0.45, "stroke-dasharray": "2 1" });
        addView("circle", { cx: x + ax, cy: y + ay, r: 3, fill: "#fff", stroke: "#e78c38", "stroke-width": 0.5 });
      }
      for (const dimension of layout.dimensions.filter((item) => item.viewId === id)) {
        let aLocal = dimension.a, bLocal = dimension.b;
        const gridA = dimension.gridA && (layout.gridLines || []).find((item) => item.id === dimension.gridA);
        const gridB = dimension.gridB && (layout.gridLines || []).find((item) => item.id === dimension.gridB);
        if (gridA && gridB) {
          const segmentA = gridSegment({ ...gridA, hidden: false }, view), segmentB = gridSegment({ ...gridB, hidden: false }, view);
          if (!segmentA || !segmentB) continue;
          const dx = segmentA[1][0] - segmentA[0][0], dy = segmentA[1][1] - segmentA[0][1], len = Math.hypot(dx, dy) || 1;
          const normal = [-dy / len, dx / len], distance = (segmentB[0][0] - segmentA[0][0]) * normal[0] + (segmentB[0][1] - segmentA[0][1]) * normal[1];
          aLocal = [segmentA[0][0] - dx / len * 7, segmentA[0][1] - dy / len * 7];
          bLocal = [aLocal[0] + normal[0] * distance, aLocal[1] + normal[1] * distance];
        }
        const [ax, ay] = aLocal, [bx, by] = bLocal;
        const horizontal = Math.abs(bx - ax) >= Math.abs(by - ay);
        const offset = gridA ? 0 : 6;
        const a = [x + ax, y + ay], b = [x + bx, y + by];
        const p1 = horizontal ? [a[0], a[1] + offset] : [a[0] + offset, a[1]];
        const p2 = horizontal ? [b[0], a[1] + offset] : [a[0] + offset, b[1]];
        const dimensionGroup = svg("g", { "data-dimension-id": dimension.id, class: layoutRuntime.selected?.kind === "dimension" && layoutRuntime.selected.id === dimension.id ? "layout-selected" : "" });
        for (const [s, e] of [[a, p1], [b, p2], [p1, p2]]) dimensionGroup.append(svg("line", { x1: s[0], y1: s[1], x2: e[0], y2: e[1], stroke: "#284c5e", "stroke-width": 0.3 }));
        dimensionGroup.append(svg("line", { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: "transparent", "stroke-width": 5 }));
        for (const p of [p1, p2]) addView("circle", { cx: p[0], cy: p[1], r: 0.7, fill: "#284c5e" });
        const metres = Math.hypot(bx - ax, by - ay) * viewScale / 1e3;
        dimensionGroup.append(svg("text", { x: (p1[0] + p2[0]) / 2, y: (p1[1] + p2[1]) / 2 - 1.2, "text-anchor": "middle", "font-family": "Segoe UI, Arial, sans-serif", "font-size": 3, fill: "#284c5e" }, lengthLabel(metres)));
        frame.append(dimensionGroup);
      }
      const caption = mode === "plan" ? view.title + "  /  " + t("POTONG") + " " + lengthLabel(settings.cut_height) : view.title;
      viewText(x + 3, y + h - 5, caption, { "font-weight": 700, "data-view-caption": id });
      viewText(x + w - 3, y + h - 5, mode === "iso" ? "TANPA SKALA" : "1:" + viewScale, { "text-anchor": "end", fill: "#52616d", "font-size": 2.9 });
    }
    add("line", { x1: 9, y1: 254, x2: 411, y2: 254, stroke: "#33404c", "stroke-width": 0.42 });
    add("line", { x1: 310, y1: 254, x2: 310, y2: 288, stroke: "#33404c", "stroke-width": 0.42 });
    add("line", { x1: 367, y1: 254, x2: 367, y2: 288, stroke: "#33404c", "stroke-width": 0.42 });
    text(15, 261, "PROYEK", { "font-size": 2.9, "font-weight": 700, fill: "#52616d" });
    text(15, 271, settings.title, { "font-size": 5.5, "font-weight": 700, "data-sheet-field": "title" });
    if (settings.room_title) text(15, 278, settings.room_title, { "font-size": 3.4, "font-weight": 600, "data-sheet-field": "room_title" });
    const noteWords = settings.notes.replace(/\s+/g, " ").trim().split(" ");
    let noteLine = "", noteY = 284;
    for (const word of noteWords) {
      if ((noteLine + " " + word).length > 135 && noteLine) {
        text(15, noteY, noteLine, { "font-size": 2.8, fill: "#52616d" });
        noteY += 4;
        noteLine = "";
      }
      noteLine += (noteLine ? " " : "") + word;
    }
    const noteClip = svg("clipPath", { id: "clip-notes" });
    noteClip.append(svg("rect", { x: 15, y: 275, width: 289, height: 12 }));
    sheet.append(noteClip);
    text(15, noteY, noteLine, { "font-size": 2.5, fill: "#52616d", "clip-path": "url(#clip-notes)", "data-sheet-field": "notes" });
    text(315, 261, "FORMAT / SKALA", { "font-size": 2.9, "font-weight": 700, fill: "#52616d" });
    const viewportScales = new Set(layout.views.filter((view) => view.mode !== "iso").map((view) => view.scale || settings.scale));
    text(315, 269, "A3  /  " + (viewportScales.size > 1 ? "BERAGAM" : "1:" + (viewportScales.values().next().value || settings.scale)), { "font-size": 4.5 });
    text(315, 276, "DIGAMBAR  " + (settings.drawn_by || "\u2014"), { "font-size": 2.6, "data-sheet-field": "drawn_by" });
    text(315, 282, "DIPERIKSA  " + (settings.checked_by || "\u2014"), { "font-size": 2.6, "data-sheet-field": "checked_by" });
    text(372, 261, "NO. GAMBAR", { "font-size": 2.9, "font-weight": 700, fill: "#52616d" });
    text(372, 272, settings.number, { "font-size": 4.6, "font-weight": 700, "textLength": Math.min(33, Math.max(4, settings.number.length * 2.8)), "lengthAdjust": "spacingAndGlyphs", "data-sheet-field": "number" });
    if (settings.issue_date) text(372, 283, settings.issue_date, { "font-size": 2.7, fill: "#52616d", "data-sheet-field": "issue_date" });
    for (const item of layout.texts) {
      const draft = layoutRuntime.drag?.kind === "text" && layoutRuntime.drag.id === item.id ? layoutRuntime.drag : null;
      const x = draft?.x ?? item.x, y = draft?.y ?? item.y;
      const group = svg("g", { "data-text-id": item.id, class: [layoutRuntime.selected?.kind === "text" && layoutRuntime.selected.id === item.id ? "layout-selected" : "", item.viewId === layoutRuntime.activeViewId ? "layout-active" : ""].filter(Boolean).join(" ") });
      group.append(svg("rect", { x: x - 1, y: y - item.size, width: Math.max(12, item.text.length * item.size * 0.55), height: item.size + 2, fill: "transparent", stroke: layoutRuntime.selected?.id === item.id ? "#ec8d35" : "none", "stroke-width": 0.5 }));
      group.append(svg("text", { x, y, fill: "#23313b", "font-family": "Segoe UI, Arial, sans-serif", "font-size": item.size }, item.text));
      sheet.append(group);
    }
    $("#scale-note").textContent = clipped ? "Ada tampilan yang terpotong. Gunakan penyebut skala yang lebih besar." : "Untuk menjaga skala, cetak A3 pada ukuran aktual (100%).";
    drawLayoutCursors();
    if (!layoutRuntime.drag && !layoutRuntime.gridPending) {
      const thumbnail = sheet.cloneNode(true);
      thumbnail.id = "sheet-mini";
      thumbnail.querySelector(".remote-cursors")?.remove();
      $("#layout-mini").replaceChildren(thumbnail);
    }
  }
  function drawLayoutCursors() {
    const sheet = $("#sheet");
    sheet.querySelector(".remote-cursors")?.remove();
    const group = svg("g", { class: "remote-cursors", "pointer-events": "none" });
    for (const peer of state.peers) {
      if (peer.cursor?.mode !== "layout") continue;
      const { x, y } = peer.cursor;
      const cursor = svg("g", { transform: "translate(" + x + " " + y + ")", fill: "#673dac" });
      cursor.append(svg("path", { d: "M0 0l2 6 1.4-2.4 3.2-.2z" }));
      cursor.append(svg("text", { x: 4, y: 8, "font-size": 3.2, "font-weight": 700 }, peer.name || "Tamu"));
      group.append(cursor);
    }
    sheet.append(group);
  }
  $("#sheet").addEventListener("pointermove", (event) => {
    const point = sheetPoint(event);
    if (!point) return;
    state.cursor = { mode: "layout", x: round(point[0]), y: round(point[1]) };
    if (layoutRuntime.gridPending) {
      const view = sheetLayout().views.find((item) => item.id === layoutRuntime.gridPending.viewId);
      if (view) layoutRuntime.gridHover = layoutSnap(view, point);
      drawSheet();
      return;
    }
    if (layoutRuntime.drag) {
      if (layoutRuntime.drag.kind === "grid") {
        layoutRuntime.drag.dx = point[0] - layoutRuntime.drag.start[0];
        layoutRuntime.drag.dy = point[1] - layoutRuntime.drag.start[1];
        drawSheet();
        return;
      }
      const source = layoutRuntime.drag.kind === "view" ? sheetLayout().views.find((item) => item.id === layoutRuntime.drag.id) : sheetLayout().texts.find((item) => item.id === layoutRuntime.drag.id);
      if (!source) return;
      layoutRuntime.drag.x = source.x + point[0] - layoutRuntime.drag.start[0];
      layoutRuntime.drag.y = source.y + point[1] - layoutRuntime.drag.start[1];
      drawSheet();
    }
  });
  $("#sheet").addEventListener("pointerleave", () => {
    if (state.layout) state.cursor = null;
  });
  function addLayoutView(mode, point = [26, 22]) {
    if (!state.doc || sheetLayout().views.length >= 24) return;
    const names = { plan: "DENAH", front: "TAMPAK DEPAN", right: "TAMPAK KANAN", iso: "AKSONOMETRI" };
    const view = {
      id: identity(),
      mode,
      x: clamp(point[0], 9, 291),
      y: clamp(point[1], 9, 172),
      w: 120,
      h: 80,
      title: names[mode],
      scale: mode === "iso" ? void 0 : state.doc.sheet.scale,
      grid: false
    };
    const layout = sheetLayout();
    saveSheetLayout({ ...layout, views: [...layout.views, view] }).then((saved) => {
      if (saved) selectLayoutItem("view", view.id);
    });
  }
  function layoutSnap(view, point) {
    const meshes = view.mode === "plan" ? state.plans : state.meshes;
    const raw = basis(views[view.mode][0], views[view.mode][1]);
    const projected = meshes.flatMap((mesh) => mesh.vertices.map(raw));
    if (!projected.length) return [point[0] - view.x, point[1] - view.y];
    const { min, max } = bounds(projected), spanX = Math.max(0.05, max[0] - min[0]), spanY = Math.max(0.05, max[1] - min[1]);
    const usableH = view.h - (view.mode === "plan" ? 35 : 19), factor = 1e3 / (view.scale || state.doc.sheet.scale);
    const center = [view.x + view.w / 2, view.y + 7 + usableH / 2];
    const candidates = projected.map(([a, b]) => [
      center[0] + (a - (min[0] + max[0]) / 2) * factor,
      center[1] + (b - (min[1] + max[1]) / 2) * factor
    ]);
    const nearest = candidates.reduce((best, item) => Math.hypot(item[0] - point[0], item[1] - point[1]) < Math.hypot(best[0] - point[0], best[1] - point[1]) ? item : best, point);
    const snapPoint = Math.hypot(nearest[0] - point[0], nearest[1] - point[1]) < 5 ? nearest : point;
    return [clamp(snapPoint[0] - view.x, 0, view.w), clamp(snapPoint[1] - view.y, 0, view.h)];
  }
  $("#sheet").addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !state.doc) return;
    if (event.target.closest("[data-sheet-field],[data-view-caption]")) return;
    const point = sheetPoint(event);
    if (!point) return;
    const view = layoutViewAt(point);
    if (layoutRuntime.tool !== "select" && (!layoutRuntime.activeViewId || view?.id !== layoutRuntime.activeViewId)) {
      showStatus("Double click view yang ingin diedit terlebih dahulu.");
      return;
    }
    if (layoutRuntime.tool === "text") {
      const value = prompt("Teks dalam view:");
      if (value?.trim()) {
        const layout = sheetLayout();
        const item = {
          id: identity(),
          viewId: view.id,
          x: clamp(point[0], view.x + 2, view.x + view.w - 2),
          y: clamp(point[1], view.y + 6, view.y + view.h - 13),
          text: value.trim().slice(0, 150),
          size: 4
        };
        saveSheetLayout({ ...layout, texts: [...layout.texts, item] }).then((saved) => {
          if (saved) selectLayoutItem("text", item.id);
        });
      }
      setLayoutTool("select");
      return;
    }
    if (layoutRuntime.tool === "grid") {
      if (!view || view.mode === "iso") {
        showStatus("Grid tersedia pada denah dan tampak ortografis.");
        return;
      }
      const local = layoutSnap(view, point);
      if (!layoutRuntime.gridPending || layoutRuntime.gridPending.viewId !== view.id) {
        layoutRuntime.gridPending = { viewId: view.id, a: local };
        layoutRuntime.gridHover = local;
        showStatus("Kepala grid ditetapkan. Klik titik ekornya.");
        drawSheet();
        return;
      }
      const start = layoutRuntime.gridPending;
      if (Math.hypot(local[0] - start.a[0], local[1] - start.a[1]) < 2) return;
      const layout = sheetLayout(), name = nextGridName();
      const world = gridWorldFromLocal(view, start.a, local);
      if (!world) {
        showStatus("Grid tidak dapat dibuat pada view ini.");
        return;
      }
      const line = { id: identity(), viewId: view.id, a: start.a, b: local, name, worldA: world[0], worldB: world[1], hidden: false };
      layoutRuntime.gridPending = null;
      layoutRuntime.gridHover = null;
      saveSheetLayout({ ...layout, gridLines: [...layout.gridLines || [], line] }).then((saved) => {
        if (saved) selectLayoutItem("grid", line.id);
      });
      showStatus("Grid " + line.name + " dibuat. Klik kepala grid berikutnya.");
      return;
    }
    if (layoutRuntime.tool === "dimension") {
      if (!view || view.mode === "iso") {
        showStatus("Dimensi tersedia pada denah dan tampak ortografis.");
        return;
      }
      const gridId = event.target.closest("[data-grid-id]")?.getAttribute("data-grid-id");
      const layout = sheetLayout(), grid = (layout.gridLines || []).find((item) => item.id === gridId && gridSegment(item, view));
      if (!grid) {
        showStatus("Klik batang grid pertama, lalu batang grid sebelahnya.");
        return;
      }
      if (!layoutRuntime.dimensionStart || layoutRuntime.dimensionStart.viewId !== view.id) {
        layoutRuntime.dimensionStart = { viewId: view.id, gridId: grid.id };
        showStatus("Grid " + grid.name + " dipilih. Klik batang grid kedua.");
      } else {
        const first = (layout.gridLines || []).find((item) => item.id === layoutRuntime.dimensionStart.gridId);
        if (!first || first.id === grid.id) return;
        const firstSegment = gridSegment(first, view), secondSegment = gridSegment(grid, view);
        if (!firstSegment || !secondSegment) return;
        const ad = [firstSegment[1][0] - firstSegment[0][0], firstSegment[1][1] - firstSegment[0][1]], bd = [secondSegment[1][0] - secondSegment[0][0], secondSegment[1][1] - secondSegment[0][1]];
        const parallel = Math.abs((ad[0] * bd[0] + ad[1] * bd[1]) / (Math.hypot(...ad) * Math.hypot(...bd)));
        if (parallel < 0.98) {
          showStatus("Dimensi antar-grid memerlukan dua garis sejajar.");
          return;
        }
        const dimension = { id: identity(), viewId: view.id, a: firstSegment[0], b: secondSegment[0], gridA: first.id, gridB: grid.id };
        saveSheetLayout({ ...layout, dimensions: [...layout.dimensions, dimension] });
        layoutRuntime.dimensionStart = null;
        showStatus("Dimensi antar-grid dibuat. Pilih pasangan berikutnya.");
      }
      return;
    }
    const target = event.target.closest("[data-grid-id],[data-dimension-id],[data-text-id],[data-view-id]");
    const kind = target?.hasAttribute("data-grid-id") ? "grid" : target?.hasAttribute("data-dimension-id") ? "dimension" : target?.hasAttribute("data-text-id") ? "text" : target?.hasAttribute("data-view-id") ? "view" : null;
    if (kind) {
      const attribute = { grid: "data-grid-id", dimension: "data-dimension-id", text: "data-text-id", view: "data-view-id" }[kind];
      const id = target.getAttribute(attribute);
      if (layoutRuntime.activeViewId && kind === "view" && id !== layoutRuntime.activeViewId) {
        showStatus("Double click view lain untuk beralih.");
        return;
      }
      if (layoutRuntime.activeViewId && kind === "grid" && (!view || view.id !== layoutRuntime.activeViewId || !grids().some((item) => item.id === id && gridSegment(item, view)))) return;
      selectLayoutItem(kind, id);
      if (layoutRuntime.activeViewId && kind === "grid") {
        layoutRuntime.drag = { kind: "grid", id, viewId: view.id, start: point, dx: 0, dy: 0 };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
      if (layoutRuntime.activeViewId && kind !== "text") return;
      const source = kind === "view" ? sheetLayout().views.find((item) => item.id === id) : sheetLayout().texts.find((item) => item.id === id);
      if (!source) return;
      layoutRuntime.drag = { kind: kind === "view" ? "view" : "text", id, start: point, x: source.x, y: source.y };
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (point[1] >= 254) {
      $(".layout-title-details").open = true;
      $(".layout-title-details").scrollIntoView({ block: "nearest" });
    } else {
      layoutRuntime.selected = null;
      $("#layout-selection").hidden = true;
      drawSheet();
    }
  });
  $("#sheet").addEventListener("pointerup", (event) => {
    if (!layoutRuntime.drag) return;
    const drag = layoutRuntime.drag;
    layoutRuntime.drag = null;
    if (drag.kind === "grid") {
      const grid = grids().find((item) => item.id === drag.id);
      const view = sheetLayout().views.find((item) => item.id === drag.viewId);
      if (!grid || !view) return;
      if (Math.hypot(drag.dx, drag.dy) < 0.5) {
        drawSheet();
        return;
      }
      const world = gridWorldEndpoints(grid), factor = layoutProjection(view).factor;
      if (!world || !factor) return;
      const delta = view.mode === "plan" ? [drag.dx / factor, -drag.dy / factor] : view.mode === "front" ? [drag.dx / factor, 0] : [0, drag.dx / factor];
      if (Math.hypot(...delta) < 1e-5) {
        drawSheet();
        return;
      }
      updateGrid(grid.id, {
        worldA: [world[0][0] + delta[0], world[0][1] + delta[1]],
        worldB: [world[1][0] + delta[0], world[1][1] + delta[1]]
      });
      return;
    }
    const source = drag.kind === "view" ? sheetLayout().views.find((item) => item.id === drag.id) : sheetLayout().texts.find((item) => item.id === drag.id);
    if (!source) return;
    const host = drag.kind === "text" && source.viewId ? sheetLayout().views.find((item) => item.id === source.viewId) : null;
    const x = drag.kind === "view" ? clamp(drag.x, 9, 411 - source.w) : host ? clamp(drag.x, host.x + 2, host.x + host.w - 2) : clamp(drag.x, 9, 411);
    const y = drag.kind === "view" ? clamp(drag.y, 9, 252 - source.h) : host ? clamp(drag.y, host.y + 6, host.y + host.h - 13) : clamp(drag.y, 9, 288);
    if (Math.hypot(x - source.x, y - source.y) < 0.5) {
      drawSheet();
      return;
    }
    const layout = sheetLayout();
    const key = drag.kind === "view" ? "views" : "texts";
    saveSheetLayout({ ...layout, [key]: layout[key].map((item) => item.id === drag.id ? { ...item, x, y } : item) });
  });
  $("#sheet").addEventListener("pointercancel", () => {
    layoutRuntime.drag = null;
    drawSheet();
  });
  $("#sheet").addEventListener("dblclick", (event) => {
    const caption = event.target.closest("[data-view-caption]");
    if (caption) {
      const id2 = caption.getAttribute("data-view-caption");
      const view = sheetLayout().views.find((item) => item.id === id2);
      if (view) inlineLayoutEdit(caption, view.title, 80, (title) => {
        if (!title) return;
        const layout = sheetLayout();
        saveSheetLayout({ ...layout, views: layout.views.map((item) => item.id === id2 ? { ...item, title } : item) });
      });
      return;
    }
    const fieldElement = event.target.closest("[data-sheet-field]");
    if (fieldElement) {
      const field = fieldElement.getAttribute("data-sheet-field");
      const limits = { title: 80, room_title: 80, notes: 200, number: 20, drawn_by: 40, checked_by: 40, issue_date: 10 };
      if (!(field in limits)) return;
      if (field === "title" && !state.canManageShare) {
        showStatus("Hanya pemilik proyek yang dapat mengganti nama proyek.");
        return;
      }
      inlineLayoutEdit(fieldElement, state.doc.sheet[field] || "", limits[field], (value) => {
        if ((field === "title" || field === "number") && !value) return;
        if (field === "issue_date" && value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          showStatus("Tanggal gunakan format YYYY-MM-DD.");
          drawSheet();
          return;
        }
        edit(state.doc.sheet, { ...state.doc.sheet, [field]: value }, "sheet");
      });
      return;
    }
    const id = event.target.closest("[data-view-id]")?.getAttribute("data-view-id") || layoutViewAt(sheetPoint(event))?.id;
    if (id) enterLayoutView(id);
  });
  $("#layout-finish").onclick = exitLayoutView;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.layout && layoutRuntime.activeViewId && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
      event.preventDefault();
      event.stopPropagation();
      if (layoutRuntime.gridPending || layoutRuntime.dimensionStart) setLayoutTool("select");
      else exitLayoutView();
    }
  }, true);
  document.querySelectorAll(".layout-tool").forEach(
    /** @param {HTMLElement} button */
    (button) => button.onclick = () => setLayoutTool(button.dataset.layoutTool)
  );
  $("#layout-zoom").onchange = (event) => {
    layoutRuntime.zoom = Number(event.target.value);
    $("#layout-stage").style.setProperty("--layout-sheet-width", 840 * layoutRuntime.zoom + "px");
  };
  function stepLayoutZoom(direction) {
    const levels = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
    const index = levels.indexOf(layoutRuntime.zoom);
    $("#layout-zoom").value = String(levels[clamp(index + direction, 0, levels.length - 1)]);
    $("#layout-zoom").dispatchEvent(new Event("change"));
  }
  $("#layout-zoom-out").onclick = () => stepLayoutZoom(-1);
  $("#layout-zoom-in").onclick = () => stepLayoutZoom(1);
  $("#layout-canvas").addEventListener("wheel", (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    stepLayoutZoom(event.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  $("#layout-mini").onclick = () => {
    $("#layout-canvas").scrollTo({ left: 0, top: 0, behavior: "smooth" });
  };
  document.querySelectorAll("[data-view-mode]").forEach(
    /** @param {HTMLElement} button */
    (button) => {
      button.onclick = () => addLayoutView(button.dataset.viewMode);
      button.ondragstart = (event) => event.dataTransfer.setData("text/qreasee-view", button.dataset.viewMode);
    }
  );
  $("#sheet").ondragover = (event) => {
    if (event.dataTransfer.types.includes("text/qreasee-view")) event.preventDefault();
  };
  $("#sheet").ondrop = (event) => {
    event.preventDefault();
    const mode = event.dataTransfer.getData("text/qreasee-view");
    const point = sheetPoint(event);
    if (mode && point) addLayoutView(mode, point);
  };
  $("#layout-view-title").onchange = (event) => {
    if (layoutRuntime.selected?.kind !== "view") return;
    const layout = sheetLayout(), title = event.target.value.trim();
    if (!title) return;
    saveSheetLayout({ ...layout, views: layout.views.map((item) => item.id === layoutRuntime.selected.id ? { ...item, title } : item) });
  };
  $("#layout-view-scale").onchange = (event) => {
    if (layoutRuntime.selected?.kind !== "view") return;
    const scale = Number(event.target.value);
    if (![25, 50, 75, 100, 150, 200, 500].includes(scale)) return;
    const layout = sheetLayout();
    saveSheetLayout({ ...layout, views: layout.views.map((item) => item.id === layoutRuntime.selected.id ? { ...item, scale } : item) });
  };
  $("#layout-text-value").onchange = (event) => {
    if (layoutRuntime.selected?.kind !== "text") return;
    const layout = sheetLayout(), value = event.target.value.trim();
    if (!value) return;
    saveSheetLayout({ ...layout, texts: layout.texts.map((item) => item.id === layoutRuntime.selected.id ? { ...item, text: value } : item) });
  };
  $("#layout-grid-name").onchange = (event) => {
    if (layoutRuntime.selected?.kind !== "grid") return;
    renameGrid(layoutRuntime.selected.id, event.target.value);
  };
  $("#layout-grid-visibility").onclick = () => {
    if (layoutRuntime.selected?.kind !== "grid") return;
    const grid = grids().find((item) => item.id === layoutRuntime.selected.id);
    if (!grid) return;
    updateGrid(grid.id, { hidden: !grid.hidden });
    $("#layout-grid-visibility").textContent = grid.hidden ? "Sembunyikan grid" : "Tampilkan grid";
  };
  $("#layout-delete").onclick = () => {
    if (!layoutRuntime.selected) return;
    if (layoutRuntime.selected.kind === "grid") {
      removeGrid(layoutRuntime.selected.id);
      return;
    }
    const layout = sheetLayout();
    const deletingActiveView = layoutRuntime.selected.kind === "view" && layoutRuntime.selected.id === layoutRuntime.activeViewId;
    const next = layoutRuntime.selected.kind === "view" ? {
      ...layout,
      views: layout.views.filter((item) => item.id !== layoutRuntime.selected.id),
      gridLines: (layout.gridLines || []).filter((item) => item.viewId !== layoutRuntime.selected.id || item.worldA),
      texts: layout.texts.filter((item) => item.viewId !== layoutRuntime.selected.id),
      dimensions: layout.dimensions.filter((item) => item.viewId !== layoutRuntime.selected.id)
    } : layoutRuntime.selected.kind === "dimension" ? { ...layout, dimensions: layout.dimensions.filter((item) => item.id !== layoutRuntime.selected.id) } : { ...layout, texts: layout.texts.filter((item) => item.id !== layoutRuntime.selected.id) };
    layoutRuntime.selected = null;
    $("#layout-selection").hidden = true;
    if (deletingActiveView) exitLayoutView();
    saveSheetLayout(next);
  };
  window.addEventListener("hashchange", () => roomFromHash() ? openRoom() : showProjectHome());
  var lastSync = Date.now() + Math.random() * 1200;
  setInterval(() => {
    if (document.hidden || !state.room) return;
    const fast = state.linePending || state.peers.some((peer) => peer.cursor?.line);
    const base = window.qreaseeCloudPost ? fast ? 750 : 2e3 : 350;
    const interval = Math.min(3e4, base * 2 ** state.syncFailures);
    if (Date.now() - lastSync >= interval) {
      lastSync = Date.now() + Math.random() * Math.min(interval * 0.2, 1e3);
      sync();
    }
  }, 250);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastSync = Date.now();
      sync();
    }
  });
  window.addEventListener("online", () => {
    lastSync = Date.now();
    sync();
  });

  // web/studio/layout-entry.js
  Object.assign(window, {
    sheetLayout,
    grids,
    modelGridAt,
    drawModelGrids,
    saveSheetLayout,
    exitLayoutView,
    drawSheet,
    drawLayoutCursors
  });
  window.initI18n?.();
  if (roomFromHash()) openRoom();
  else {
    renderHomeAccount();
    if (window.qreaseeAuth) window.qreaseeAuth.ready.then(() => renderProjectHome()).catch(() => renderProjectHome());
    else renderProjectHome();
  }
})();
