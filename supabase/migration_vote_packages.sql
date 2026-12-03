-- =============================================================================
-- AjakMain E-Voting by Inlife Surabaya — Tabel Paket Suara & RPC (Revisi 3)
-- =============================================================================
-- Idempoten: aman dijalankan ulang di Supabase SQL Editor.
-- Membutuhkan fungsi public.is_admin() dari migration_security_hardening.sql.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tabel vote_packages & data awal
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vote_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  votes integer NOT NULL CHECK (votes > 0),
  price integer NOT NULL CHECK (price >= 0),
  is_popular boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

INSERT INTO public.vote_packages (name, votes, price, is_popular, sort_order)
SELECT *
FROM (
  VALUES
    ('Paket Starter', 5,   25000,  false, 1),
    ('Paket Favorit', 15,  65000,  true,  2),
    ('Paket Sultan',  50,  200000, false, 3),
    ('Paket Mega',    100, 350000, false, 4)
) AS v(name, votes, price, is_popular, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.vote_packages);

-- -----------------------------------------------------------------------------
-- 2. Kebijakan RLS untuk vote_packages
-- -----------------------------------------------------------------------------
ALTER TABLE public.vote_packages ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.vote_packages TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.vote_packages TO authenticated;

DROP POLICY IF EXISTS "vote_packages public read" ON public.vote_packages;
CREATE POLICY "vote_packages public read"
  ON public.vote_packages
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "vote_packages admin write" ON public.vote_packages;
CREATE POLICY "vote_packages admin write"
  ON public.vote_packages
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. RPC purchase_vote_package (atomik, security definer)
--    Membuat kode suara unik INLIFE-XXXXX di ballot_codes berdasarkan paket aktif.
--    Tidak pernah menambah suara langsung tanpa kode suara.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_vote_package(
  p_package_id uuid,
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
  v_pkg record;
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
      'message', 'Nama lengkap wajib diisi.'
    );
  END IF;

  IF length(v_digits) < 9 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Masukkan nomor WhatsApp yang valid (minimal 9 digit angka).'
    );
  END IF;

  IF p_package_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Paket suara yang dipilih tidak valid.'
    );
  END IF;

  SELECT id, name, votes, price, is_active
    INTO v_pkg
    FROM public.vote_packages
   WHERE id = p_package_id;

  IF NOT FOUND OR NOT v_pkg.is_active THEN
    RETURN jsonb_build_object(
      'ok', false,
      'message', 'Paket suara tidak tersedia atau sudah dinonaktifkan.'
    );
  END IF;

  LOOP
    v_attempt := v_attempt + 1;
    IF v_attempt > 10 THEN
      RAISE EXCEPTION 'Gagal membuat kode suara unik setelah beberapa percobaan.';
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
        v_pkg.name,
        v_pkg.votes,
        v_pkg.votes
      );
      EXIT;
    EXCEPTION
      WHEN unique_violation THEN
        -- Ulangi generate kode bila bentrok
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Pembelian paket suara berhasil.',
    'code', v_code,
    'package_name', v_pkg.name,
    'votes', v_pkg.votes,
    'price', v_pkg.price
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_vote_package(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purchase_vote_package(uuid, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
