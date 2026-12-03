-- =============================================================================
-- AjakMain E-Voting by Inlife Surabaya — Pengerasan Keamanan & Auth (Bagian 5)
-- =============================================================================
-- PENTING:
-- 1. Cadangkan (backup) database Supabase Anda sebelum menjalankan skrip ini.
-- 2. Buat minimal 1 user admin di Supabase Dashboard -> Authentication -> Users
--    (email & password), lalu daftarkan ke public.admin_users dengan query di
--    bagian paling bawah file ini!
-- 3. Setelah skrip ini dijalankan:
--    - Anon HANYA bisa SELECT data publik (events, participants, event_entries,
--      products) dan memanggil RPC (cast_vote, purchase_product, check_ballot_code).
--    - Anon TIDAK BISA lagi menulis ke tabel mana pun atau membaca ballot_codes.
--    - Hanya admin yang sudah login Supabase Auth & terdaftar di admin_users yang
--      bisa CRUD data, membaca ballot_codes, dan mengunggah/menghapus foto Storage.
--    - Kolom lama participants.vote_count & tabel categories dihapus permanen.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabel admin_users & fungsi helper is_admin()
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.admin_users TO authenticated;

DROP POLICY IF EXISTS "Users can check own admin status" ON public.admin_users;
CREATE POLICY "Users can check own admin status"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.admin_users
     WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. RPC purchase_product (atomik, security definer)
--    Mengurangi stok & membuat kode unik INLIFE-XXXXX dalam satu transaksi.
--    Tidak pernah menambah suara langsung tanpa kode ballot.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_product(
  p_product_id text,
  p_buyer_name text,
  p_phone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_phone text;
  v_digits text;
  v_product record;
  v_new_stock integer;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_attempt integer := 0;
  v_idx integer;
  v_suffix text;
BEGIN
  v_name := trim(coalesce(p_buyer_name, ''));
  v_phone := trim(coalesce(p_phone, ''));
  v_digits := regexp_replace(v_phone, '\D', '', 'g');

  IF v_name = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Mohon masukkan nama lengkap Anda.'
    );
  END IF;

  IF length(v_digits) < 9 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Mohon masukkan nomor WhatsApp yang valid (minimal 9 digit angka).'
    );
  END IF;

  IF trim(coalesce(p_product_id, '')) = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Produk yang dipilih tidak valid.'
    );
  END IF;

  -- Kunci baris produk agar stok aman dari race condition
  SELECT id, name, price, bonus_votes, stock
    INTO v_product
    FROM public.products
   WHERE id::text = trim(p_product_id)
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Produk tidak ditemukan di database.'
    );
  END IF;

  IF COALESCE(v_product.stock, 0) <= 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Maaf, stok produk ini baru saja habis.'
    );
  END IF;

  IF COALESCE(v_product.bonus_votes, 0) <= 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Produk ini belum memiliki bonus suara. Pilih produk lain atau hubungi panitia.'
    );
  END IF;

  -- Generate kode unik INLIFE-XXXXX dengan retry bila terjadi bentrok unik
  LOOP
    v_attempt := v_attempt + 1;
    IF v_attempt > 10 THEN
      RAISE EXCEPTION 'Gagal membuat kode ballot unik setelah beberapa percobaan.';
    END IF;

    v_suffix := '';
    FOR v_idx IN 1..5 LOOP
      v_suffix := v_suffix || substr(v_chars, 1 + floor(random() * length(v_chars))::integer, 1);
    END LOOP;
    v_code := 'INLIFE-' || v_suffix;

    BEGIN
      INSERT INTO public.ballot_codes (
        code,
        buyer_name,
        buyer_email,
        item_purchased,
        total_votes,
        remaining_votes
      )
      VALUES (
        v_code,
        v_name,
        v_phone,
        v_product.name,
        v_product.bonus_votes,
        v_product.bonus_votes
      );
      EXIT;
    EXCEPTION
      WHEN unique_violation THEN
        -- Ulangi generate kode jika bentrok
    END;
  END LOOP;

  -- Kurangi stok produk dalam transaksi yang sama
  UPDATE public.products
     SET stock = stock - 1
   WHERE id = v_product.id
  RETURNING stock INTO v_new_stock;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Pembayaran berhasil diproses.',
    'code', v_code,
    'product_name', v_product.name,
    'price', v_product.price,
    'bonus_votes', v_product.bonus_votes,
    'remaining_stock', v_new_stock
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_product(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purchase_product(text, text, text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. RPC check_ballot_code (security definer)
--    Memungkinkan publik mengecek sisa kuota 1 kode spesifik tanpa membuka
--    akses SELECT tabel ballot_codes secara umum.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_ballot_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_row record;
BEGIN
  v_code := upper(trim(coalesce(p_code, '')));
  IF v_code = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Masukkan kode ballot terlebih dahulu.'
    );
  END IF;

  SELECT code, buyer_name, total_votes, remaining_votes
    INTO v_row
    FROM public.ballot_codes
   WHERE upper(trim(code)) = v_code
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Kode ballot tidak ditemukan. Periksa kembali penulisan kode Anda.'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'code', v_row.code,
    'buyer_name', v_row.buyer_name,
    'total_votes', COALESCE(v_row.total_votes, v_row.remaining_votes, 0),
    'remaining_votes', COALESCE(v_row.remaining_votes, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_ballot_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_ballot_code(text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Pengerasan RLS seluruh tabel (hapus semua kebijakan lama & pasang RLS ketat)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_tbl text;
  v_pol record;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['events', 'participants', 'event_entries', 'products', 'ballot_codes']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);

    FOR v_pol IN
      SELECT policyname
        FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = v_tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_tbl);
    END LOOP;
  END LOOP;
END
$$;

-- Tabel publik: anon & authenticated boleh SELECT, hanya admin login boleh menulis
CREATE POLICY "events_public_read"
  ON public.events FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "events_admin_write"
  ON public.events FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "participants_public_read"
  ON public.participants FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "participants_admin_write"
  ON public.participants FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "event_entries_public_read"
  ON public.event_entries FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "event_entries_admin_write"
  ON public.event_entries FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "products_public_read"
  ON public.products FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "products_admin_write"
  ON public.products FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Tabel ballot_codes: hanya admin login yang boleh membaca & mengelola langsung
CREATE POLICY "ballot_codes_admin_all"
  ON public.ballot_codes FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. Pengerasan Storage bucket 'images' (cabut "images anon write")
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "images anon write" ON storage.objects;
DROP POLICY IF EXISTS "images public read" ON storage.objects;
DROP POLICY IF EXISTS "images admin insert" ON storage.objects;
DROP POLICY IF EXISTS "images admin update" ON storage.objects;
DROP POLICY IF EXISTS "images admin delete" ON storage.objects;

CREATE POLICY "images public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'images');

CREATE POLICY "images admin insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'images' AND public.is_admin());

CREATE POLICY "images admin update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'images' AND public.is_admin())
  WITH CHECK (bucket_id = 'images' AND public.is_admin());

CREATE POLICY "images admin delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'images' AND public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Bersihkan kolom & tabel lama yang sudah tidak dipakai kode
-- -----------------------------------------------------------------------------
ALTER TABLE public.participants DROP COLUMN IF EXISTS vote_count;
ALTER TABLE public.participants DROP COLUMN IF EXISTS category;
DROP TABLE IF EXISTS public.categories CASCADE;

NOTIFY pgrst, 'reload schema';

-- =============================================================================
-- LANGKAH WAJIB SETELAH MENJALANKAN SKRIP INI:
-- 1. Buat akun admin di Supabase Dashboard -> Authentication -> Users -> Add user
-- 2. Daftarkan user tersebut ke public.admin_users dengan menjalankan:
--
-- INSERT INTO public.admin_users (user_id, email)
-- SELECT id, email FROM auth.users WHERE email = 'admin@domainanda.com'
-- ON CONFLICT (user_id) DO NOTHING;
-- =============================================================================
