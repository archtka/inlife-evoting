-- =============================================================================
-- AjakMain E-Voting by Inlife Surabaya — Seed 4 Produk Telkomsel (Fase 3)
-- =============================================================================
-- Idempoten: hanya menambahkan produk jika namanya belum ada di tabel products.
-- Sumber foto: Unsplash (bebas royalti — silakan ganti dengan aset resmi
-- Telkomsel bila sudah tersedia melalui Dashboard Admin -> Manajemen Produk).
-- =============================================================================

INSERT INTO public.products (name, description, price, bonus_votes, stock, image_url)
SELECT *
FROM (
  VALUES
    (
      'Telkomsel SIMPATI',
      'Layanan prabayar Telkomsel (kartu SIM fisik & eSIM) dengan pilihan paket internet berkecepatan tinggi, telepon, serta berbagai benefit tambahan di MyTelkomsel.',
      50000,
      10,
      100,
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80'
    ),
    (
      'Telkomsel Halo',
      'Layanan pascabayar unggulan Telkomsel dengan tagihan bulanan praktis, kuota besar, prioritas jaringan, dan beragam benefit eksklusif pelanggan Halo.',
      150000,
      35,
      50,
      'https://images.unsplash.com/photo-1556656793-08538906a9f8?auto=format&fit=crop&w=900&q=80'
    ),
    (
      'by.U',
      'Layanan seluler serba digital pertama di Indonesia. Bebas pilih nomor, atur kuota utama dan topping favorit sesukamu langsung lewat aplikasi by.U.',
      35000,
      7,
      150,
      'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?auto=format&fit=crop&w=900&q=80'
    ),
    (
      'Telkomsel 5G & RoaMAX',
      'Nikmati konektivitas jaringan Hyper 5G dan paket roaming luar negeri RoaMAX (tersedia juga eSIM) dengan kuota besar tanpa perlu ganti kartu di berbagai negara.',
      120000,
      25,
      75,
      'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=900&q=80'
    )
) AS v(name, description, price, bonus_votes, stock, image_url)
WHERE NOT EXISTS (
  SELECT 1 FROM public.products p WHERE lower(trim(p.name)) = lower(trim(v.name))
);
