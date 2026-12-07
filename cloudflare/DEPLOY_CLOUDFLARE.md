# Panduan Deploy Full Cloudflare (Workers + D1 + Mabar + Code.gs Spreadsheet)

Aplikasi ini siap dijalankan **100% gratis tanpa kartu kredit** di **Cloudflare Workers + D1 + Durable Objects**, dengan kombinasi **Google Apps Script (`Code.gs`)**.

## Langkah 1 — Siapkan Database D1 di Cloudflare
1. Masuk ke folder proyek di komputer Anda lalu jalankan:
   ```bash
   npm install
   npx wrangler login
   npx wrangler d1 create mis-al-quran-db
   ```
2. Salin `database_id` yang tampil di terminal, lalu tempel ke file `wrangler.toml` pada baris:
   ```toml
   database_id = "PASTE_DATABASE_ID_ANDA_DI_SINI"
   ```
3. Buat tabel-tabel D1 dengan menjalankan:
   ```bash
   npx wrangler d1 execute mis-al-quran-db --remote --file=cloudflare/schema.sql
   ```

## Langkah 2 — Atur Rahasia Sesi Login
Jalankan perintah berikut sekali saja agar token login guru/kepsek aman di seluruh server Cloudflare:
```bash
npx wrangler secret put SESSION_SECRET
```
*(Ketik kalimat acak panjang apa saja lalu tekan Enter.)*

## Langkah 3 — Build & Deploy ke Cloudflare
```bash
npm run build
npx wrangler deploy
```
Setelah selesai, Anda akan mendapatkan URL publik `https://mis-unggulan-al-quran-3d.<subdomain>.workers.dev` yang sudah mencakup:
- Game 3D & PWA Installable di HP
- Fitur Mabar Real-Time (Durable Objects WebSocket)
- Login Guru & Kepsek menggunakan **Username + PIN** (disimpan di D1)

## Langkah 4 — Hubungkan Google Spreadsheet (`Code.gs`)
1. Buka Google Spreadsheet sekolah -> **Ekstensi → Apps Script**.
2. Salin seluruh isi file `cloudflare/Code.gs` ke editor Apps Script.
3. Klik **Terapkan → Deployment baru → Aplikasi Web** (*Jalankan sebagai: Saya*, *Akses: Siapa saja*).
4. Salin URL Web App (`https://script.google.com/macros/s/.../exec`).
5. Buka aplikasi game -> klik **Kepsek / Admin** -> klaim/login akun Kepala Sekolah -> buka tab **Data Guru & Kepsek** -> tempel URL Web App di bagian **Integrasi Google Spreadsheet (`Code.gs`)**.

Sejak saat itu, setiap nilai siswa otomatis tercatat di **D1** sekaligus tersalin ke tab **Rekap Nilai** di Google Spreadsheet, dan guru dapat mengimpor soal dari tab **Bank Soal** Spreadsheet.
