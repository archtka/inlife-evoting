# AjakMain E-Voting by Inlife Surabaya

Platform **e-voting multi-event** untuk acara **Inlife Surabaya** yang terintegrasi dengan katalog sponsor **Telkomsel** dan paket suara mandiri. Dibangun menggunakan **React 19**, **Vite 8**, **Tailwind CSS v3**, dan **Supabase** (PostgreSQL, Auth, Row Level Security, RPC, & Storage).

---

## Fitur Utama & Keunggulan Teknis

- **Arsitektur Dual-Bundle (Publik & Admin Terpisah):** Satu basis kode menghasilkan dua bundle terpisah (`dist/` untuk publik, `dist-admin/` untuk admin), sehingga kode panel internal tidak pernah ikut terkirim ke browser pengguna publik.
- **Transaksi Atomik Anti *Race Condition*:** Mutasi suara (`cast_vote`), pembelian produk (`purchase_product`), dan pembelian paket suara (`purchase_vote_package`) dijalankan melalui PostgreSQL `SECURITY DEFINER` RPC dengan `SELECT ... FOR UPDATE` row locking agar kuota suara dan stok tidak pernah minus atau terpakai ganda.
- **Row Level Security (RLS) Ketat:** Pengguna publik (`anon`) hanya diizinkan membaca data publik dan memanggil RPC terbatas; seluruh operasi tulis CRUD dan unggah Storage hanya dibuka untuk akun terautentikasi yang terdaftar di tabel `public.admin_users`.
- **Optimasi Media di Sisi Klien:** Kompresi & resize foto otomatis (maksimal 1200 px, konversi WebP dengan fallback JPEG) sebelum diunggah ke Supabase Storage menggunakan Canvas API.
- **UI Responsif & Aksesibel:** Desain *dark glassmorphism* dengan bottom-sheet modal di mobile, focus trap keyboard, `prefers-reduced-motion`, dan self-hosted fonts (`Plus Jakarta Sans` & `Instrument Serif`).

---

## Arsitektur Sistem

```mermaid
flowchart LR
  Public["Public Web App\n(index.html -> dist/)"] -->|Read Public Data & Call RPCs| Supabase["Supabase\n(PostgreSQL + RLS + RPC + Storage)"]
  Admin["Admin Dashboard\n(apps/admin/index.html -> dist-admin/)"] -->|Supabase Auth + Admin CRUD| Supabase
```

### Relasi Data Utama (ERD Ringkas)
- `events` (1) — (N) `event_entries` (N) — (1) `participants`
- `products` & `vote_packages` → menghasilkan `ballot_codes` (`INLIFE-XXXXX`) melalui RPC transaksi
- `admin_users` → terhubung ke `auth.users` untuk verifikasi fungsi `public.is_admin()`

---

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v3, React Router v7, Lucide React
- **Backend-as-a-Service:** Supabase (PostgreSQL, PostgREST, Auth, Storage, PL/pgSQL RPC)
- **Code Quality & CI:** ESLint 10 (`eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`), GitHub Actions CI

---

## Persiapan Lokal

1. **Clone repositori & instal dependensi:**
   ```bash
   git clone https://github.com/archtka/inlife-evoting.git
   cd inlife-evoting
   npm install
   ```
2. **Konfigurasi environment variable:**
   Salin `.env.example` menjadi `.env`, lalu isi kredensial proyek Supabase Anda:
   ```bash
   cp .env.example .env
   ```
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   ```
3. **Jalankan server pengembangan:**
   - **Situs Publik** (`http://localhost:5173`):
     ```bash
     npm run dev
     ```
   - **Panel Admin** (`http://localhost:5174`):
     ```bash
     npm run dev:admin
     ```

---

## Setup Database (Supabase SQL Editor)

Jalankan skrip SQL berikut secara berurutan di **Supabase Dashboard → SQL Editor**:

1. `supabase/00_initial_schema.sql` — Skema tabel dasar (`categories`, `participants`, `products`, `ballot_codes`) untuk database baru.
2. `supabase/migration_multi_event.sql` — Tabel `events`, `event_entries`, migrasi event default, dan RPC `cast_vote`.
3. `supabase/seed_telkomsel_products.sql` — Data awal 4 produk Telkomsel (SIMPATI, Halo, by.U, 5G & RoaMAX).
4. `supabase/migration_revisi_2.sql` — Audit kolom, konversi kategori lama, dan pembuatan bucket Storage `images`.
5. `supabase/migration_security_hardening.sql` — Tabel `admin_users`, fungsi `is_admin()`, RPC `purchase_product` & `check_ballot_code`, serta kebijakan RLS menyeluruh.
6. `supabase/migration_vote_packages.sql` — Tabel `vote_packages`, seed 4 paket suara mandiri, RLS, dan RPC `purchase_vote_package`.

### Mendaftarkan Akun Admin Pertama
1. Buat akun di **Supabase Dashboard → Authentication → Users → Add user**.
2. Daftarkan akun tersebut sebagai admin melalui SQL Editor:
   ```sql
   INSERT INTO public.admin_users (user_id, email)
   SELECT id, email FROM auth.users WHERE email = 'admin@domainanda.com'
   ON CONFLICT (user_id) DO NOTHING;
   ```

---

## Catatan Mode Simulasi Pembayaran (Portfolio Demo)

> Panel QRIS (`QrisDummyPanel.jsx`) berjalan dalam **mode simulasi demo** sehingga pengguna dapat menguji alur lengkap pembelian paket/produk hingga penerbitan kode `INLIFE-XXXXX` dan pemungutan suara secara mandiri.
> Untuk lingkungan produksi nyata dengan transaksi uang asli, RPC `purchase_product` dan `purchase_vote_package` harus dibatasi ke `service_role` dan hanya dipanggil melalui **Payment Gateway Webhook / Supabase Edge Function** setelah verifikasi signature pembayaran.

---

## Build & Deploy Terpisah (Vercel / Netlify / Cloudflare Pages)

Hubungkan repositori yang sama ke **dua proyek hosting terpisah**:

| Target | Build Command | Output Directory | Env Vars |
| :--- | :--- | :--- | :--- |
| **Situs Publik** | `npm run build` | `dist` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| **Panel Admin** | `npm run build:admin` | `dist-admin` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

Verifikasi lint dan kedua build sekaligus secara lokal:
```bash
npm run lint && npm run build:all
```
