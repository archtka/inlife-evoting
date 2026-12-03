import { supabase } from './supabase'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateVoteCode() {
  let suffix = ''
  for (let i = 0; i < 5; i += 1) {
    suffix += CODE_ALPHABET.charAt(
      Math.floor(Math.random() * CODE_ALPHABET.length),
    )
  }
  return `INLIFE-${suffix}`
}

export function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0)
}

/**
 * Mengubah pesan error mentah Supabase menjadi pesan Bahasa Indonesia yang jelas
 * dengan menyebut tabel atau kolom bermasalah serta langkah perbaikannya.
 */
export function formatSupabaseError(err, tableName = '') {
  const raw = err?.message || String(err || '')
  const lower = raw.toLowerCase()

  const schemaMatch = raw.match(
    /Could not find the '([^']+)' column of '([^']+)'/i,
  )
  if (schemaMatch) {
    const [, col, tbl] = schemaMatch
    return `Kolom "${col}" belum ada di tabel "${tbl}". Jalankan skrip migrasi SQL terbaru di SQL Editor Supabase lalu coba lagi.`
  }

  if (lower.includes('could not find the function')) {
    return `Fungsi server Supabase belum tersedia (${raw}). Jalankan skrip migrasi SQL terbaru di SQL Editor Supabase.`
  }

  if (lower.includes('relation') && lower.includes('does not exist')) {
    return `Tabel ${tableName ? `"${tableName}" ` : ''}belum tersedia di database Supabase. Pastikan skrip migrasi SQL sudah dijalankan.`
  }

  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return `Akses ke tabel ${tableName ? `"${tableName}" ` : ''}ditolak oleh kebijakan RLS Supabase. Pastikan Anda masuk sebagai admin yang terdaftar di tabel admin_users.`
  }

  if (lower.includes('duplicate key') || err?.code === '23505') {
    if (tableName === 'event_entries') {
      return 'Kandidat tersebut sudah terpasang pada event yang dipilih.'
    }
    return `Data duplikat pada tabel ${tableName ? `"${tableName}"` : 'database'}. Pastikan nilai unik tidak bertabrakan.`
  }

  if (lower.includes('foreign key constraint') || err?.code === '23503') {
    if (lower.includes('participant')) {
      return 'Kandidat tidak ditemukan. Muat ulang halaman lalu pilih kandidat lagi.'
    }
    if (lower.includes('event')) {
      return 'Event tidak ditemukan. Muat ulang halaman lalu pilih event lagi.'
    }
    return 'Data yang dipilih tidak ditemukan. Muat ulang halaman lalu coba lagi.'
  }

  return raw || 'Terjadi kesalahan saat menghubungi database Supabase.'
}

/**
 * Membuat kode suara unik INLIFE-XXXXX di tabel ballot_codes dengan retry otomatis bila bentrok.
 * Digunakan oleh Admin (authenticated admin_users) untuk pembuatan kode manual.
 */
export async function createUniqueBallotCode({
  buyerName,
  buyerContact,
  itemPurchased,
  votes,
  maxAttempts = 5,
}) {
  let lastError = null

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = generateVoteCode()
    const { data, error } = await supabase
      .from('ballot_codes')
      .insert([
        {
          code,
          buyer_name: buyerName,
          buyer_email: buyerContact,
          item_purchased: itemPurchased,
          total_votes: votes,
          remaining_votes: votes,
        },
      ])
      .select('*')
      .single()

    if (!error && data) {
      return data
    }

    const isConflict =
      error?.code === '23505' ||
      error?.message?.toLowerCase().includes('duplicate key')

    if (!isConflict) {
      throw new Error(formatSupabaseError(error, 'ballot_codes'))
    }
    lastError = error
  }

  throw new Error(
    `Gagal membuat kode suara unik setelah beberapa percobaan (${lastError?.message || 'kode bentrok'}). Silakan coba lagi.`,
  )
}

/**
 * Mengecek sisa kuota satu kode suara secara aman melalui RPC security definer.
 */
export async function checkVoteCodeQuota(code) {
  const normalized = (code || '').trim().toUpperCase()
  if (!normalized) {
    throw new Error('Masukkan kode suara terlebih dahulu sebelum mengecek kuota.')
  }

  const { data, error } = await supabase.rpc('check_ballot_code', {
    p_code: normalized,
  })

  if (error) {
    console.error('[AjakMain] Gagal memeriksa kode suara:', error)
    throw new Error(
      'Kode suara belum bisa diperiksa sekarang. Coba lagi sebentar lagi.',
    )
  }

  if (!data?.ok) {
    const message = (data?.message || '')
      .replace(/ballot/gi, 'suara')
    throw new Error(
      message ||
        'Kode suara tidak ditemukan. Periksa kembali penulisan kode Anda.',
    )
  }

  return {
    code: data.code,
    buyer_name: data.buyer_name,
    total_votes: Number(data.total_votes) || 0,
    remaining_votes: Number(data.remaining_votes) || 0,
  }
}

/**
 * Mengirim suara lewat RPC cast_vote dan memastikan pesan respons memakai istilah "suara".
 */
export async function castVoteWithCode({ code, entryId, amount }) {
  const normalized = (code || '').trim().toUpperCase()
  if (!normalized) {
    throw new Error('Masukkan kode suara Anda terlebih dahulu.')
  }

  const { data, error } = await supabase.rpc('cast_vote', {
    p_code: normalized,
    p_entry_id: entryId,
    p_amount: amount,
  })

  if (error) {
    console.error('[AjakMain] Gagal mengirim suara:', error)
    throw new Error(
      'Suara belum bisa dikirim sekarang. Periksa koneksi internet lalu coba lagi.',
    )
  }

  if (!data?.ok) {
    const cleanMsg = (data?.message || '').replace(/ballot/gi, 'suara')
    throw new Error(
      cleanMsg ||
        'Suara gagal dikirim. Periksa kembali kode suara dan sisa kuota Anda.',
    )
  }

  return {
    remaining: Number(data.remaining) || 0,
    newVoteCount: data.new_vote_count,
  }
}

/**
 * Alur beli produk Telkomsel secara atomik via RPC purchase_product (security definer).
 * Mengurangi stok produk dan membuat kode suara unik INLIFE-XXXXX dalam satu transaksi.
 */
export async function purchaseProductForCode({
  productId,
  buyerName,
  whatsapp,
}) {
  const trimmedName = (buyerName || '').trim()
  const trimmedWa = (whatsapp || '').trim()

  if (!trimmedName) {
    throw new Error('Nama lengkap wajib diisi.')
  }
  if (!trimmedWa || trimmedWa.replace(/\D/g, '').length < 9) {
    throw new Error('Masukkan nomor WhatsApp yang valid (minimal 9 digit angka).')
  }

  const { data, error } = await supabase.rpc('purchase_product', {
    p_product_id: String(productId),
    p_buyer_name: trimmedName,
    p_phone: trimmedWa,
  })

  if (error) {
    console.error('[AjakMain] Gagal memproses pembelian produk:', error)
    throw new Error(
      'Pembelian produk belum bisa diproses sekarang. Coba lagi sebentar lagi.',
    )
  }

  if (!data?.ok) {
    const cleanMsg = (data?.message || '').replace(/ballot/gi, 'suara')
    throw new Error(
      cleanMsg ||
        'Pembayaran gagal diproses. Tidak ada kode suara yang dibuat dan stok tidak berkurang.',
    )
  }

  return {
    code: data.code,
    product: {
      id: productId,
      name: data.product_name,
      price: data.price,
    },
    buyerName: trimmedName,
    whatsapp: trimmedWa,
    bonusVotes: Number(data.bonus_votes) || 0,
    remainingStock: Number(data.remaining_stock) || 0,
  }
}

/**
 * Alur beli paket suara mandiri (vote_packages) secara atomik via RPC purchase_vote_package.
 */
export async function purchaseVotePackage({ packageId, buyerName, whatsapp }) {
  const trimmedName = (buyerName || '').trim()
  const trimmedWa = (whatsapp || '').trim()

  if (!trimmedName) {
    throw new Error('Nama lengkap wajib diisi.')
  }
  if (!trimmedWa || trimmedWa.replace(/\D/g, '').length < 9) {
    throw new Error('Masukkan nomor WhatsApp yang valid (minimal 9 digit angka).')
  }

  const { data, error } = await supabase.rpc('purchase_vote_package', {
    p_package_id: packageId,
    p_buyer_name: trimmedName,
    p_phone: trimmedWa,
  })

  if (error) {
    console.error('[AjakMain] Gagal memproses pembelian paket suara:', error)
    throw new Error(
      'Pembelian paket suara belum bisa diproses sekarang. Coba lagi sebentar lagi.',
    )
  }

  if (!data?.ok) {
    const cleanMsg = (data?.message || '').replace(/ballot/gi, 'suara')
    throw new Error(
      cleanMsg ||
        'Pembelian paket suara gagal diproses. Tidak ada kode suara yang dibuat.',
    )
  }

  return {
    code: data.code,
    packageName: data.package_name,
    votes: Number(data.votes) || 0,
    price: Number(data.price) || 0,
    buyerName: trimmedName,
    whatsapp: trimmedWa,
  }
}
