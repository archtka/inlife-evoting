# AjakMain E-Voting by Inlife Surabaya

Website e-voting multi-event untuk acara **Inlife Surabaya** yang disponsori produk **Telkomsel**, dibangun dengan React 19, Vite, Tailwind CSS v3, Plus Jakarta Sans (`@fontsource-variable/plus-jakarta-sans`), dan Supabase.

## Arsitektur Aplikasi (Terpisah Publik & Admin)

Repositori ini menghasilkan **dua aplikasi terpisah** dari satu basis kode dan satu database Supabase:

1. **Situs Publik** (`index.html` → `dist/`)
   - Hanya berisi halaman voting publik (**Voting | Produk Telkomsel**), tanpa tautan dan tanpa bundle kode Admin.
   - Seluruh mutasi suara & pembelian berjalan melalui RPC `security definer` (`cast_vote`, `purchase_product`, `purchase_vote_package`, `check_ballot_code`).
2. **Aplikasi Admin** (`apps/admin/index.html` → `dist-admin/`)
   - Dijalankan & di-deploy terpisah (mis. subdomain `admin.<domain>`).
   - Dilindungi **Supabase Auth** (email + kata sandi) dan diverifikasi terhadap tabel `public.admin_users` serta kebijakan RLS khusus admin.

---

## Persiapan Lokal

1. Instal dependensi:
   ```bash
   npm install
   ```
2. Pastikan file `.env` di root proyek berisi kredensial Supabase:
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   ```
3. Jalankan server pengembangan:
   - **Situs Publik** (http://localhost:5173):
     ```bash
     npm run dev
     ```
   - **Aplikasi Admin** (http://localhost:5174):
     ```bash
     npm run dev:admin
     ```

---

## Urutan Migrasi Database (Supabase SQL Editor)

Cadangkan data Supabase terlebih dahulu, lalu jalankan skrip SQL berikut secara berurutan di **Supabase Dashboard → SQL Editor**:

1. `supabase/migration_multi_event.sql` — Skema awal `events`, `event_entries`, migrasi data lama ke *"Voting Utama"*, dan RPC `cast_vote`.
2. `supabase/seed_telkomsel_products.sql` — Seed awal 4 produk Telkomsel (SIMPATI, Halo, by.U, 5G & RoaMAX).
3. `supabase/migration_revisi_2.sql` — Perbaikan kolom `products.bonus_votes`, konversi kategori lama menjadi event `draft`, penghapusan kolom kategori, dan pembuatan bucket Storage `images`.
4. `supabase/migration_security_hardening.sql` — Pembuatan tabel `admin_users`, fungsi `is_admin()`, RPC `purchase_product` & `check_ballot_code`, pengerasan RLS seluruh tabel & Storage bucket `images`, serta pembersihan kolom `participants.vote_count` dan tabel `categories`.
5. `supabase/migration_vote_packages.sql` — Pembuatan tabel `vote_packages` (seed 4 paket suara mandiri), kebijakan RLS, dan RPC `purchase_vote_package`.

### Mendaftarkan Akun Admin Pertama
1. Buka **Supabase Dashboard → Authentication → Users → Add user** dan buat akun dengan email & kata sandi.
2. Jalankan SQL berikut di SQL Editor (ganti email sesuai akun yang baru dibuat):
   ```sql
   INSERT INTO public.admin_users (user_id, email)
   SELECT id, email FROM auth.users WHERE email = 'admin@domainanda.com'
   ON CONFLICT (user_id) DO NOTHING;
   ```

---

## Panduan Deploy ke Subdomain Terpisah (Vercel / Netlify / Cloudflare Pages)

Hubungkan repositori Git yang sama ke **dua proyek hosting terpisah**:

### 1. Situs Publik (contoh: `ajakmain.inlifesurabaya.id`)
- **Build command**: `npm run build`
- **Output directory**: `dist`
- **Environment variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

### 2. Situs Admin (contoh: `admin.ajakmain.inlifesurabaya.id`)
- **Build command**: `npm run build:admin`
- **Output directory**: `dist-admin`
- **Environment variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

Untuk memeriksa kedua build sekaligus secara lokal:
```bash
npm run lint && npm run build:all
```
