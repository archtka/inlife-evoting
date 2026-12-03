import { supabase } from './supabase'

export const IMAGES_BUCKET = 'images'
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB
export const MAX_IMAGE_DIMENSION = 1200
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function getExtensionFromMime(mimeType) {
  if (mimeType === 'image/png') return 'png'
  if (mimeType === 'image/webp') return 'webp'
  return 'jpg'
}

export function validateImageFile(file) {
  if (!file) {
    return 'File gambar tidak ditemukan.'
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Format file tidak didukung. Gunakan file JPG, PNG, atau WebP.'
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Ukuran file terlalu besar. Maksimal ukuran gambar adalah 2 MB.'
  }
  return null
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('File gambar tidak dapat dibaca oleh browser.'))
    }
    img.src = objectUrl
  })
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal memproses ukuran gambar.'))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality,
    )
  })
}

/**
 * Mengecilkan gambar di browser agar sisi terpanjang maksimal 1200 px.
 */
export async function resizeImageIfNeeded(file) {
  const img = await loadImageElement(file)
  const { width, height } = img

  const longestSide = Math.max(width, height)
  if (longestSide <= MAX_IMAGE_DIMENSION && file.size <= MAX_IMAGE_BYTES) {
    return { blob: file, mimeType: file.type }
  }

  const scale =
    longestSide > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / longestSide : 1
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar kanvas.')
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

  const targetMime =
    file.type === 'image/png' ? 'image/png' : file.type || 'image/jpeg'
  const quality = targetMime === 'image/png' ? undefined : 0.85

  let blob = await canvasToBlob(canvas, targetMime, quality)

  // Jika hasil PNG masih > 2 MB, ubah ke WebP agar muat batas 2 MB
  if (blob.size > MAX_IMAGE_BYTES && targetMime === 'image/png') {
    blob = await canvasToBlob(canvas, 'image/webp', 0.85)
    return { blob, mimeType: 'image/webp' }
  }

  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error(
      'Ukuran gambar masih melebihi 2 MB setelah dikompres. Pilih gambar yang lebih kecil.',
    )
  }

  return { blob, mimeType: targetMime }
}

/**
 * Mengunggah gambar ke Supabase Storage bucket 'images' dan mengembalikan URL publik.
 */
export async function uploadImageToStorage(file, folder = 'general') {
  const validationError = validateImageFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const { blob, mimeType } = await resizeImageIfNeeded(file)
  const ext = getExtensionFromMime(mimeType)
  const randomSuffix = Math.random().toString(36).slice(2, 10)
  const filePath = `${folder}/${Date.now()}-${randomSuffix}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from(IMAGES_BUCKET)
    .upload(filePath, blob, {
      contentType: mimeType,
      upsert: false,
    })

  if (uploadError) {
    throw new Error(
      `Gagal mengunggah foto ke bucket Storage "${IMAGES_BUCKET}": ${uploadError.message}. Pastikan skrip migration_revisi_2.sql (bucket & kebijakan Storage) sudah dijalankan.`,
    )
  }

  const { data } = supabase.storage.from(IMAGES_BUCKET).getPublicUrl(filePath)
  if (!data?.publicUrl) {
    throw new Error('Foto berhasil diunggah, tetapi URL publik tidak ditemukan.')
  }

  return data.publicUrl
}

/**
 * Mengekstrak path file di bucket 'images' dari URL publik Supabase Storage.
 */
export function extractStoragePathFromUrl(publicUrl) {
  if (!publicUrl || typeof publicUrl !== 'string') return null
  const marker = `/storage/v1/object/public/${IMAGES_BUCKET}/`
  const idx = publicUrl.indexOf(marker)
  if (idx === -1) return null
  const rawPath = publicUrl.slice(idx + marker.length).split('?')[0]
  try {
    return decodeURIComponent(rawPath)
  } catch {
    return rawPath
  }
}

/**
 * Menghapus file dari bucket 'images' berdasarkan URL publik.
 * Tidak melempar error bila URL bukan berasal dari bucket 'images'.
 */
export async function deleteImageFromStorage(publicUrl) {
  const path = extractStoragePathFromUrl(publicUrl)
  if (!path) return

  const { error } = await supabase.storage.from(IMAGES_BUCKET).remove([path])
  if (error) {
    // Biarkan pemanggil memutuskan apakah perlu ditangani; log agar mudah dilacak
    console.warn('Gagal menghapus file lama di Storage:', error.message)
  }
}
