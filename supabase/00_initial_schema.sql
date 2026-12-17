-- =============================================================================
-- AjakMain E-Voting by Inlife Surabaya — Base Schema (Fresh Database Bootstrap)
-- =============================================================================
-- Jalankan skrip ini PERTAMA kali hanya pada proyek Supabase baru yang masih
-- kosong, sebelum menjalankan skrip migrasi lainnya (1 s.d. 5).
-- Seluruh perintah bersifat idempoten (IF NOT EXISTS).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tabel categories sementara diperlukan oleh migration_multi_event.sql
-- dan akan dibersihkan otomatis pada migration_security_hardening.sql.
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  price integer NOT NULL DEFAULT 0 CHECK (price >= 0),
  bonus_votes integer NOT NULL DEFAULT 0 CHECK (bonus_votes >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ballot_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  buyer_name text,
  buyer_email text,
  item_purchased text,
  total_votes integer NOT NULL DEFAULT 0 CHECK (total_votes >= 0),
  remaining_votes integer NOT NULL DEFAULT 0 CHECK (remaining_votes >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
