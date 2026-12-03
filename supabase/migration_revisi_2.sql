-- =============================================================================
-- AjakMain E-Voting by Inlife Surabaya — Migrasi Revisi 2
-- =============================================================================
-- Cakupan skrip ini (idempoten, aman dijalankan ulang):
-- 1. Audit & tambahkan kolom yang hilang di products (bonus_votes, stock, dll),
--    events, participants, event_entries, dan ballot_codes.
-- 2. Pastikan seluruh kolom foto (image_url, cover_url) bersifat nullable (opsional).
-- 3. Pastikan ballot_codes.code memiliki indeks unik.
-- 4. Konversi isi tabel categories lama (mis. "Band Terbaik", "Vokal terbaik")
--    menjadi event berstatus 'draft' tanpa menghapus event "Voting Utama".
-- 5. Hapus kolom event_entries.category_id dan participants.category.
--    (Tabel categories dan participants.vote_count baru di-drop setelah seluruh
--     kode frontend selesai dibersihkan pada tahap akhir.)
-- 6. Buat bucket Supabase Storage 'images' (JPG/PNG/WebP, maks 2 MB) & kebijakan RLS.
-- 7. Reload schema cache PostgREST agar kolom bonus_votes langsung dikenali.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Audit & lengkapi kolom pada tabel products (memperbaiki error bonus_votes)
-- -----------------------------------------------------------------------------
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS price integer NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS bonus_votes integer NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock integer NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Pastikan foto produk tidak wajib (nullable)
ALTER TABLE public.products ALTER COLUMN image_url DROP NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Audit kolom pada tabel events, participants, event_entries, ballot_codes
-- -----------------------------------------------------------------------------
-- events
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS cover_url text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft';
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS start_at timestamptz;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS end_at timestamptz;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.events ALTER COLUMN cover_url DROP NOT NULL;

-- participants (data master: nama & foto opsional)
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.participants ALTER COLUMN image_url DROP NOT NULL;

-- event_entries
ALTER TABLE public.event_entries ADD COLUMN IF NOT EXISTS vote_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.event_entries ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- ballot_codes
ALTER TABLE public.ballot_codes ADD COLUMN IF NOT EXISTS buyer_name text;
ALTER TABLE public.ballot_codes ADD COLUMN IF NOT EXISTS buyer_email text;
ALTER TABLE public.ballot_codes ADD COLUMN IF NOT EXISTS item_purchased text;
ALTER TABLE public.ballot_codes ADD COLUMN IF NOT EXISTS total_votes integer NOT NULL DEFAULT 0;
ALTER TABLE public.ballot_codes ADD COLUMN IF NOT EXISTS remaining_votes integer NOT NULL DEFAULT 0;
ALTER TABLE public.ballot_codes ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Pastikan kolom ballot_codes.code unik
CREATE UNIQUE INDEX IF NOT EXISTS idx_ballot_codes_code_unique
  ON public.ballot_codes (code);

-- -----------------------------------------------------------------------------
-- 3. Konversi kategori lama menjadi event berstatus 'draft'
--    (tidak menghapus event "Voting Utama")
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.categories') IS NOT NULL THEN
    INSERT INTO public.events (title, description, status)
    SELECT DISTINCT
      trim(c.name),
      'Event hasil konversi dari kategori sebelumnya. Atur jadwal dan penempatan kandidat lewat Admin.',
      'draft'
    FROM public.categories c
    WHERE c.name IS NOT NULL
      AND trim(c.name) <> ''
      AND NOT EXISTS (
        SELECT 1
        FROM public.events e
        WHERE lower(trim(e.title)) = lower(trim(c.name))
      );
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 4. Hapus kolom relasi kategori dari event_entries dan participants
--    (Tabel public.categories baru di-drop setelah tidak ada kode yang memakainya)
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_event_entries_category_id;
ALTER TABLE public.event_entries DROP COLUMN IF EXISTS category_id;
ALTER TABLE public.participants DROP COLUMN IF EXISTS category;

-- -----------------------------------------------------------------------------
-- 5. Setup Supabase Storage bucket 'images' (maks 2 MB; JPG, PNG, WebP)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'images',
  'images',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "images public read" ON storage.objects;
CREATE POLICY "images public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'images');

-- SEMENTARA, selama Admin masih memakai kunci anon. Wajib dibatasi ke admin
-- login saat Supabase Auth dipasang (Bagian 7).
DROP POLICY IF EXISTS "images anon write" ON storage.objects;
CREATE POLICY "images anon write" ON storage.objects
  FOR ALL USING (bucket_id = 'images') WITH CHECK (bucket_id = 'images');

-- -----------------------------------------------------------------------------
-- 6. Muat ulang schema cache PostgREST agar kolom baru langsung terdeteksi
-- -----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
