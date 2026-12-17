import { useId, useRef, useState } from 'react'
import { AlertCircle, RefreshCw, Trash2, Upload } from 'lucide-react'
import {
  deleteImageFromStorage,
  uploadImageToStorage,
  validateImageFile,
} from '../lib/storage'
import Button from './ui/Button'

export default function ImageUpload({
  value = '',
  onChange,
  folder = 'general',
  label = 'Foto (opsional)',
  helperText = 'Format JPG, PNG, atau WebP. Maksimal 2 MB, otomatis diperkecil ke 1200 px.',
  aspectClass = 'aspect-[16/10]',
  disabled = false,
}) {
  const inputId = useId()
  const inputRef = useRef(null)
  const sessionUploadsRef = useRef(new Set())
  const [uploading, setUploading] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')

  const isBusy = disabled || uploading || removing

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError('')
    const validationErr = validateImageFile(file)
    if (validationErr) {
      setError(validationErr)
      return
    }

    const previousUrl = value
    setUploading(true)

    try {
      const publicUrl = await uploadImageToStorage(file, folder)
      sessionUploadsRef.current.add(publicUrl)
      onChange?.(publicUrl)

      // Hanya hapus file sementara yang baru diunggah di sesi form ini;
      // jangan hapus foto lama yang masih direferensikan database sebelum form disimpan.
      if (
        previousUrl &&
        previousUrl !== publicUrl &&
        sessionUploadsRef.current.has(previousUrl)
      ) {
        await deleteImageFromStorage(previousUrl)
        sessionUploadsRef.current.delete(previousUrl)
      }
    } catch (err) {
      setError(
        err.message ||
          'Gagal mengunggah foto. Periksa koneksi internet dan izin penyimpanan Supabase.',
      )
    } finally {
      setUploading(false)
    }
  }

  async function handleRemovePhoto() {
    if (!value || isBusy) return
    setError('')
    setRemoving(true)

    try {
      const oldUrl = value
      onChange?.('')
      if (sessionUploadsRef.current.has(oldUrl)) {
        await deleteImageFromStorage(oldUrl)
        sessionUploadsRef.current.delete(oldUrl)
      }
    } catch (err) {
      setError(err.message || 'Gagal menghapus foto.')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-sm font-medium text-ink">
        {label}
      </label>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={isBusy}
        onChange={handleFileChange}
        className="sr-only"
      />

      {value ? (
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-bg/70">
          <div
            className={`relative w-full overflow-hidden bg-surface ${aspectClass}`}
          >
            <img
              src={value}
              alt="Pratinjau foto"
              className="h-full w-full object-cover"
            />
            {(uploading || removing) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg/80 text-ink backdrop-blur-sm">
                <span className="spinner" aria-hidden="true" />
                <span className="text-[13px] font-semibold">
                  {uploading ? 'Mengunggah foto...' : 'Menghapus foto...'}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-surface/80 px-4 py-3">
            <span className="text-[13px] text-muted">Foto tersimpan</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => inputRef.current?.click()}
              >
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  Ganti foto
                </span>
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={isBusy}
                onClick={handleRemovePhoto}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Hapus foto
                </span>
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => inputRef.current?.click()}
          className="flex min-h-[128px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-input-line bg-bg/60 px-5 py-6 text-center transition-colors duration-150 hover:border-accent/60 hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? (
            <div className="flex items-center gap-2.5 text-sm font-semibold text-accent">
              <span className="spinner" aria-hidden="true" />
              <span>Memperkecil dan mengunggah foto...</span>
            </div>
          ) : (
            <>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.05] text-accent">
                <Upload aria-hidden="true" className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-ink">
                Pilih file foto dari perangkat
              </span>
              <span className="text-[13px] text-muted">{helperText}</span>
            </>
          )}
        </button>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[13px] font-medium text-danger-soft"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
