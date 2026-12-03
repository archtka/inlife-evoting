-- =============================================================================
-- AjakMain E-Voting by Inlife Surabaya — Migrasi Multi-Event (Fase 0)
-- =============================================================================
-- PENTING:
-- 1. Cadangkan (backup) database Supabase Anda terlebih dahulu sebelum menjalankan
--    skrip ini di SQL Editor.
-- 2. Skrip ini bersifat idempoten (aman dijalankan ulang tanpa menduplikasi data).
-- 3. Kolom lama (participants.vote_count & participants.category) TIDAK dihapus
--    pada fase ini agar komponen lama tetap berjalan sampai Fase 7 selesai.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tabel events
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  cover_url text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'ended')),
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_status ON public.events (status);

-- -----------------------------------------------------------------------------
-- 2. Tambah kolom event_id ke tabel categories (kategori = grup dalam event)
-- -----------------------------------------------------------------------------
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.events(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_categories_event_id ON public.categories (event_id);

-- -----------------------------------------------------------------------------
-- 3. Tabel event_entries (otomatis menyesuaikan tipe id pada categories & participants)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_cat_id_type text;
  v_part_id_type text;
BEGIN
  IF to_regclass('public.event_entries') IS NULL THEN
    SELECT format_type(a.atttypid, a.atttypmod)
      INTO v_cat_id_type
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = 'categories'
       AND a.attname = 'id'
       AND NOT a.attisdropped;

    SELECT format_type(a.atttypid, a.atttypmod)
      INTO v_part_id_type
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = 'participants'
       AND a.attname = 'id'
       AND NOT a.attisdropped;

    IF v_cat_id_type IS NULL OR v_part_id_type IS NULL THEN
      RAISE EXCEPTION 'Tabel public.categories atau public.participants dengan kolom id tidak ditemukan.';
    END IF;

    EXECUTE format($sql$
      CREATE TABLE public.event_entries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
        category_id %s NULL REFERENCES public.categories(id) ON DELETE SET NULL,
        participant_id %s NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
        vote_count integer NOT NULL DEFAULT 0 CHECK (vote_count >= 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT event_entries_event_participant_unique UNIQUE (event_id, participant_id)
      )
    $sql$, v_cat_id_type, v_part_id_type);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_event_entries_event_id ON public.event_entries (event_id);
CREATE INDEX IF NOT EXISTS idx_event_entries_category_id ON public.event_entries (category_id);
CREATE INDEX IF NOT EXISTS idx_event_entries_participant_id ON public.event_entries (participant_id);

-- -----------------------------------------------------------------------------
-- 4. Tandai kolom lama pada participants sebagai usang (belum dihapus)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'participants' AND column_name = 'vote_count'
  ) THEN
    COMMENT ON COLUMN public.participants.vote_count IS
      'DEPRECATED: Suara kini dihitung di event_entries.vote_count. Hapus pada Fase 7.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'participants' AND column_name = 'category'
  ) THEN
    COMMENT ON COLUMN public.participants.category IS
      'DEPRECATED: Grup/kategori kini di event_entries.category_id. Hapus pada Fase 7.';
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 5. Migrasi data lama ke event default "Voting Utama" (idempoten)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_default_event_id uuid;
  v_has_part_category boolean;
  v_has_part_vote_count boolean;
BEGIN
  -- Ambil atau buat event default "Voting Utama"
  SELECT id INTO v_default_event_id
    FROM public.events
   WHERE title = 'Voting Utama'
   ORDER BY created_at ASC
   LIMIT 1;

  IF v_default_event_id IS NULL THEN
    INSERT INTO public.events (title, description, status, start_at)
    VALUES (
      'Voting Utama',
      'Event voting utama AjakMain by Inlife Surabaya (hasil migrasi data awal).',
      'active',
      now()
    )
    RETURNING id INTO v_default_event_id;
  END IF;

  -- Kaitkan seluruh kategori lama yang belum punya event_id ke "Voting Utama"
  UPDATE public.categories
     SET event_id = v_default_event_id
   WHERE event_id IS NULL;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'participants' AND column_name = 'category'
  ) INTO v_has_part_category;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'participants' AND column_name = 'vote_count'
  ) INTO v_has_part_vote_count;

  -- Pastikan kategori yang hanya tertulis di participants.category juga dibuat di categories
  IF v_has_part_category THEN
    EXECUTE format($sql$
      INSERT INTO public.categories (name, event_id)
      SELECT DISTINCT trim(p.category), %L::uuid
        FROM public.participants p
       WHERE p.category IS NOT NULL
         AND trim(p.category) <> ''
         AND NOT EXISTS (
           SELECT 1
             FROM public.categories c
            WHERE c.event_id = %L::uuid
              AND lower(trim(c.name)) = lower(trim(p.category))
         )
    $sql$, v_default_event_id, v_default_event_id);
  END IF;

  -- Pindahkan seluruh kandidat lama ke event_entries pada "Voting Utama"
  IF v_has_part_category AND v_has_part_vote_count THEN
    EXECUTE format($sql$
      INSERT INTO public.event_entries (event_id, category_id, participant_id, vote_count)
      SELECT
        %L::uuid,
        (
          SELECT c.id
            FROM public.categories c
           WHERE c.event_id = %L::uuid
             AND lower(trim(c.name)) = lower(trim(coalesce(p.category, '')))
           LIMIT 1
        ),
        p.id,
        GREATEST(COALESCE(p.vote_count, 0), 0)
      FROM public.participants p
      ON CONFLICT (event_id, participant_id) DO NOTHING
    $sql$, v_default_event_id, v_default_event_id);
  ELSIF v_has_part_vote_count THEN
    EXECUTE format($sql$
      INSERT INTO public.event_entries (event_id, category_id, participant_id, vote_count)
      SELECT %L::uuid, NULL, p.id, GREATEST(COALESCE(p.vote_count, 0), 0)
        FROM public.participants p
      ON CONFLICT (event_id, participant_id) DO NOTHING
    $sql$, v_default_event_id);
  ELSE
    EXECUTE format($sql$
      INSERT INTO public.event_entries (event_id, category_id, participant_id, vote_count)
      SELECT %L::uuid, NULL, p.id, 0
        FROM public.participants p
      ON CONFLICT (event_id, participant_id) DO NOTHING
    $sql$, v_default_event_id);
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 6. Fungsi RPC cast_vote (atomik, security definer)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cast_vote(
  p_code text,
  p_entry_id uuid,
  p_amount integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_entry record;
  v_ballot record;
  v_new_remaining integer;
  v_new_vote_count integer;
BEGIN
  v_code := upper(trim(coalesce(p_code, '')));

  IF v_code = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Kode ballot tidak boleh kosong.',
      'remaining', 0
    );
  END IF;

  IF p_entry_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Kandidat pada event tidak valid.',
      'remaining', 0
    );
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Jumlah suara harus minimal 1.',
      'remaining', 0
    );
  END IF;

  -- Kunci baris event_entries & cek status/jadwal event
  SELECT
    ee.id,
    ee.vote_count,
    e.title AS event_title,
    e.status AS event_status,
    e.start_at,
    e.end_at
  INTO v_entry
  FROM public.event_entries ee
  JOIN public.events e ON e.id = ee.event_id
  WHERE ee.id = p_entry_id
  FOR UPDATE OF ee;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Kandidat pada event yang dipilih tidak ditemukan.',
      'remaining', 0
    );
  END IF;

  IF v_entry.event_status <> 'active' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Event ini sedang tidak aktif sehingga tidak dapat menerima suara.',
      'remaining', 0
    );
  END IF;

  IF v_entry.start_at IS NOT NULL AND now() < v_entry.start_at THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Voting untuk event ini belum dimulai.',
      'remaining', 0
    );
  END IF;

  IF v_entry.end_at IS NOT NULL AND now() > v_entry.end_at THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Waktu voting untuk event ini sudah berakhir.',
      'remaining', 0
    );
  END IF;

  -- Kunci baris ballot_codes & periksa kuota
  SELECT id, remaining_votes
    INTO v_ballot
    FROM public.ballot_codes
   WHERE upper(trim(code)) = v_code
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Kode ballot tidak ditemukan. Periksa kembali kode yang Anda masukkan.',
      'remaining', 0
    );
  END IF;

  IF COALESCE(v_ballot.remaining_votes, 0) <= 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Kuota suara pada kode ballot ini sudah habis (0 tersisa).',
      'remaining', 0
    );
  END IF;

  IF v_ballot.remaining_votes < p_amount THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', format('Kuota tidak mencukupi. Sisa kuota kode ini adalah %s suara.', v_ballot.remaining_votes),
      'remaining', v_ballot.remaining_votes
    );
  END IF;

  -- Potong kuota & tambah suara dalam satu transaksi atomik
  UPDATE public.ballot_codes
     SET remaining_votes = remaining_votes - p_amount
   WHERE id = v_ballot.id
  RETURNING remaining_votes INTO v_new_remaining;

  UPDATE public.event_entries
     SET vote_count = vote_count + p_amount
   WHERE id = p_entry_id
  RETURNING vote_count INTO v_new_vote_count;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Suara berhasil ditambahkan.',
    'remaining', v_new_remaining,
    'new_vote_count', v_new_vote_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cast_vote(text, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cast_vote(text, uuid, integer) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. Kebijakan RLS Fase 0 (anon boleh SELECT pada tabel publik; izin tulis lama
--    tidak dicabut sampai Fase 6/7 selesai)
-- -----------------------------------------------------------------------------
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_entries ENABLE ROW LEVEL SECURITY;

-- Kebijakan SELECT publik untuk tabel baru & lama
DROP POLICY IF EXISTS "Public read events" ON public.events;
CREATE POLICY "Public read events"
  ON public.events FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read event_entries" ON public.event_entries;
CREATE POLICY "Public read event_entries"
  ON public.event_entries FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read categories" ON public.categories;
CREATE POLICY "Public read categories"
  ON public.categories FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read participants" ON public.participants;
CREATE POLICY "Public read participants"
  ON public.participants FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products"
  ON public.products FOR SELECT TO anon, authenticated USING (true);

-- Kebijakan tulis sementara pada tabel baru agar Admin Fase 5 berjalan sebelum
-- pindah ke Supabase Auth di Fase 6 & pengerasan RPC di Fase 7.
DROP POLICY IF EXISTS "Temp anon write events until fase 6" ON public.events;
CREATE POLICY "Temp anon write events until fase 6"
  ON public.events FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Temp anon write event_entries until fase 6" ON public.event_entries;
CREATE POLICY "Temp anon write event_entries until fase 6"
  ON public.event_entries FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 8. Query Verifikasi (jalankan opsional setelah skrip selesai)
-- -----------------------------------------------------------------------------
-- SELECT e.title, e.status, count(ee.id) AS total_kandidat, coalesce(sum(ee.vote_count), 0) AS total_suara
--   FROM public.events e
--   LEFT JOIN public.event_entries ee ON ee.event_id = e.id
--  GROUP BY e.id, e.title, e.status;
