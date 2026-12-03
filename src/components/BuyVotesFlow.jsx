import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Check, CheckCircle2, Copy } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatRupiah, purchaseVotePackage } from '../lib/ballot'
import QrisDummyPanel from './QrisDummyPanel'
import Button from './ui/Button'
import Field, { INPUT_BASE_CLASS } from './ui/Field'

/**
 * Komponen tunggal alur "Beli suara" (paket mandiri) yang dipakai ulang di:
 * 1. Popup Vote pada kartu kandidat (Home.jsx)
 * 2. Popup "Mulai vote" dari navbar (UseVote.jsx)
 */
export default function BuyVotesFlow({
  onApplyCode,
  onCodeGenerated,
  onDataUpdated,
  onBusyChange,
}) {
  const [packages, setPackages] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [selectedId, setSelectedId] = useState('')
  const [buyerName, setBuyerName] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [step, setStep] = useState('form') // 'form' | 'qris' | 'receipt'
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const queryActivePackages = useCallback(async () => {
    const { data, error } = await supabase
      .from('vote_packages')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })

    if (error) throw error
    return data ?? []
  }, [])

  const applyPackages = useCallback((list) => {
    setPackages(list)
    setSelectedId((prev) => {
      if (prev && list.some((item) => item.id === prev)) return prev
      const popular = list.find((item) => item.is_popular)
      return popular?.id || list[0]?.id || ''
    })
  }, [])

  useEffect(() => {
    let active = true

    queryActivePackages()
      .then((list) => {
        if (!active) return
        applyPackages(list)
        setLoadError('')
      })
      .catch((err) => {
        if (!active) return
        console.error('[AjakMain] Gagal memuat tabel vote_packages:', err)
        setPackages([])
        setLoadError('Paket suara belum bisa dimuat. Coba lagi sebentar lagi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [queryActivePackages, applyPackages])

  async function handleRetryPackages() {
    setLoading(true)
    setLoadError('')
    try {
      const list = await queryActivePackages()
      applyPackages(list)
    } catch (err) {
      console.error('[AjakMain] Gagal memuat ulang tabel vote_packages:', err)
      setPackages([])
      setLoadError('Paket suara belum bisa dimuat. Coba lagi sebentar lagi.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    onBusyChange?.(submitting)
  }, [submitting, onBusyChange])

  const selectedPackage =
    packages.find((pkg) => pkg.id === selectedId) || packages[0] || null

  function handleProceedToQris(e) {
    e.preventDefault()
    if (!selectedPackage) return

    setFormError('')
    const nextErrors = {}
    const trimmedName = buyerName.trim()
    const trimmedWa = whatsapp.trim()

    if (!trimmedName) {
      nextErrors.name = 'Nama lengkap wajib diisi.'
    }
    if (!trimmedWa || trimmedWa.replace(/\D/g, '').length < 9) {
      nextErrors.whatsapp =
        'Masukkan nomor WhatsApp yang valid (minimal 9 digit angka).'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setStep('qris')
  }

  async function handleConfirmQrisPayment() {
    if (!selectedPackage) return
    setFormError('')
    setSubmitting(true)

    try {
      const result = await purchaseVotePackage({
        packageId: selectedPackage.id,
        buyerName: buyerName.trim(),
        whatsapp: whatsapp.trim(),
      })
      setReceipt(result)
      setStep('receipt')
      onCodeGenerated?.(result.code)
      onDataUpdated?.()
    } catch (err) {
      setFormError(
        err.message ||
          'Pembelian paket suara belum bisa diproses sekarang. Coba lagi sebentar lagi.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCopyCode() {
    if (!receipt?.code) return
    try {
      await navigator.clipboard.writeText(receipt.code)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      setFormError('Gagal menyalin otomatis. Silakan salin kode secara manual.')
    }
  }

  if (step === 'receipt' && receipt) {
    return (
      <div className="space-y-7">
        <div className="rounded-2xl border border-accent/35 bg-accent/[0.10] p-6 text-center">
          <CheckCircle2
            aria-hidden="true"
            className="mx-auto h-10 w-10 text-accent"
          />
          <span className="mt-2.5 block text-sm font-medium text-accent">
            Pembayaran berhasil — {receipt.packageName}
          </span>
          <p className="mt-2 select-all font-mono text-3xl font-bold tracking-wider text-heading">
            {receipt.code}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            Kuota tersedia: {receipt.votes} suara
          </p>
          <div className="mt-5 flex justify-center">
            <Button variant="secondary" size="sm" onClick={handleCopyCode}>
              <span className="inline-flex items-center gap-1.5">
                {copiedCode ? (
                  <Check aria-hidden="true" className="h-4 w-4 text-accent" />
                ) : (
                  <Copy aria-hidden="true" className="h-4 w-4" />
                )}
                {copiedCode ? 'Kode tersalin' : 'Salin kode'}
              </span>
            </Button>
          </div>
        </div>

        <Button
          variant="primary"
          withArrow
          className="w-full"
          onClick={() => onApplyCode?.(receipt)}
        >
          Pakai kode ini
        </Button>
      </div>
    )
  }

  if (step === 'qris' && selectedPackage) {
    return (
      <QrisDummyPanel
        itemTitle={selectedPackage.name}
        itemSubtitle={`${selectedPackage.votes} suara`}
        amount={selectedPackage.price}
        buyerName={buyerName.trim()}
        whatsapp={whatsapp.trim()}
        tone="accent"
        submitting={submitting}
        error={formError}
        onBack={() => {
          setFormError('')
          setStep('form')
        }}
        onConfirm={handleConfirmQrisPayment}
      />
    )
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-28 rounded-2xl" />
        ))}
      </div>
    )
  }

  if (loadError) {
    return (
      <div role="alert" className="error-box space-y-4 rounded-2xl p-5 text-sm">
        <div className="flex items-start gap-2.5">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{loadError}</span>
        </div>
        <Button variant="secondary" size="sm" onClick={handleRetryPackages}>
          Coba lagi
        </Button>
      </div>
    )
  }

  if (packages.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-8 text-center text-sm text-muted">
        Belum ada paket suara yang tersedia.
      </div>
    )
  }

  return (
    <form onSubmit={handleProceedToQris} noValidate className="space-y-7">
      {/* Pilihan paket suara */}
      <div className="space-y-3">
        <p className="text-sm font-medium text-ink">
          Pilih paket suara
          <span aria-hidden="true" className="ml-1 font-bold text-danger">
            *
          </span>
        </p>

        <div
          role="radiogroup"
          aria-label="Pilihan paket suara"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {packages.map((pkg) => {
            const isSelected = selectedPackage?.id === pkg.id

            return (
              <button
                key={pkg.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setSelectedId(pkg.id)
                  setFormError('')
                }}
                className={`flex min-h-[108px] cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition-colors duration-150 ${
                  isSelected
                    ? 'border-accent bg-accent/[0.12] text-heading'
                    : 'border-white/[0.08] bg-white/[0.04] text-muted hover:border-white/[0.14]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-base font-bold ${
                        isSelected ? 'text-heading' : 'text-muted'
                      }`}
                    >
                      {pkg.name}
                    </span>
                    {pkg.is_popular && (
                      <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-[13px] font-semibold text-accent">
                        Populer
                      </span>
                    )}
                  </div>

                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-accent bg-accent text-bg'
                        : 'border-white/[0.14] bg-transparent'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span
                    className={`text-base font-bold ${
                      isSelected ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    {pkg.votes} suara
                  </span>
                  <span
                    className={`text-sm font-semibold ${
                      isSelected ? 'text-heading' : 'text-muted'
                    }`}
                  >
                    {formatRupiah(pkg.price)}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Data pembeli */}
      <div className="space-y-5">
        <Field label="Nama lengkap" required error={fieldErrors.name}>
          {(id) => (
            <input
              id={id}
              type="text"
              required
              aria-required="true"
              autoComplete="off"
              value={buyerName}
              onChange={(e) => {
                setBuyerName(e.target.value)
                if (fieldErrors.name)
                  setFieldErrors((p) => ({ ...p, name: '' }))
              }}
              className={INPUT_BASE_CLASS}
            />
          )}
        </Field>

        <Field
          label="Nomor WhatsApp"
          required
          error={fieldErrors.whatsapp}
          helper="Masukkan minimal 9 digit nomor aktif."
        >
          {(id) => (
            <input
              id={id}
              type="tel"
              inputMode="tel"
              required
              aria-required="true"
              autoComplete="off"
              value={whatsapp}
              onChange={(e) => {
                setWhatsapp(e.target.value)
                if (fieldErrors.whatsapp)
                  setFieldErrors((p) => ({ ...p, whatsapp: '' }))
              }}
              className={INPUT_BASE_CLASS}
            />
          )}
        </Field>
      </div>

      {formError && (
        <div
          role="alert"
          className="error-box flex items-start gap-2.5 rounded-xl px-4 py-3.5 text-sm"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        withArrow
        disabled={submitting || !selectedPackage}
        className="w-full"
      >
        Bayar dengan QRIS — {formatRupiah(selectedPackage?.price)}
      </Button>
    </form>
  )
}
