# BrickBack 9999 — Panduan Eksekusi di Kiro

Paket ini berisi folder `.kiro` (spek resmi buat Kiro) + README + LICENSE.
Tujuannya: lo bikin proyeknya **di dalam Kiro** supaya pemakaian Kiro-nya
tercatat (syarat submission Kiroween) dan kredit 4.000-nya kepakai buat
proyek ini.

## Langkah

1. **Bikin folder proyek baru** di Mac lo, misal `brickback-9999`.
2. **Copy isi zip ini ke folder itu** — pastikan folder `.kiro` berada di
   root proyek (sejajar dengan README.md):
   ```
   brickback-9999/
   ├── .kiro/specs/brickback-9999/
   │   ├── requirements.md
   │   ├── design.md
   │   └── tasks.md
   ├── README.md
   └── LICENSE
   ```
3. **Buka folder itu di Kiro IDE.**
4. Di panel Kiro, buka spec **brickback-9999** (Kiro membaca
   `.kiro/specs/`). Cek sekilas requirements/design/tasks-nya.
5. Klik **Run all tasks** (atau jalankan per task biar bisa dicek bertahap —
   disarankan per kelompok: task 1–7 dulu = engine, baru 8–11 = gamenya).
6. Setelah kode jadi, **tes lokal**: buka `index.html` di browser
   (atau `npx serve .` dari terminal di folder proyek) — mainkan 4 gamenya,
   cek high score tersimpan setelah reload.
7. **Push ke GitHub** sebagai repo PUBLIK (nama saran: `brickback-9999`).
   Jangan gitignore folder `.kiro` — itu bukti pemakaian Kiro, wajib ikut.
8. **Rekam video demo < 3 menit** (YouTube, publik): tunjukkan menu + keempat
   game dimainkan. Upload, simpan link-nya buat form submission.
9. **Submit di Devpost** (kiroween.devpost.com) sebelum
   **Sabtu 5 Des 2026, 05:00 WIB**: kategori **Resurrection**, link repo,
   link video, link aplikasi (GitHub Pages dari repo yang sama bisa dipakai:
   Settings → Pages → deploy from branch `main`).

## Catatan

- Kredit kepakai per task yang dijalankan Kiro — 4.000 kredit jauh lebih
  dari cukup buat proyek sebesar ini; nggak perlu diirit-irit, tapi jangan
  dihabiskan buat proyek lain (aturan grant-nya: khusus submission).
- Kalau ada task yang hasilnya ngaco, jangan rebuild dari nol: minta Kiro
  betulkan task itu saja (kredit jauh lebih hemat, riwayat spek tetap rapi).
- Semua nama/kode/aset di spek ini original — jangan ganti nama game jadi
  merek dagang perangkat aslinya.
