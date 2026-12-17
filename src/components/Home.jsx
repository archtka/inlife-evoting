import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  Search,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  castVoteWithCode,
  checkVoteCodeQuota,
  formatRupiah,
  purchaseProductForCode,
} from '../lib/ballot'
import Avatar, { ProductImage } from './Avatar'
import BuyVotesFlow from './BuyVotesFlow'
import QrisDummyPanel from './QrisDummyPanel'
import Button from './ui/Button'
import Card from './ui/Card'
import Field, { INPUT_BASE_CLASS } from './ui/Field'
import GlassPanel from './ui/GlassPanel'
import IconButton from './ui/IconButton'
import Modal from './ui/Modal'
import SegmentedTabs from './ui/SegmentedTabs'
import Tag from './ui/Tag'

function formatDateShort(isoString) {
  if (!isoString) return null
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function formatDurationRemaining(diffMs) {
  if (diffMs <= 0) return 'Selesai'
  const totalMinutes = Math.floor(diffMs / 60000)
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) {
    return hours > 0
      ? `Berakhir dalam ${days} hari ${hours} jam`
      : `Berakhir dalam ${days} hari`
  }
  if (hours > 0) {
    return minutes > 0
      ? `Berakhir dalam ${hours} jam ${minutes} menit`
      : `Berakhir dalam ${hours} jam`
  }
  return `Berakhir dalam ${Math.max(1, minutes)} menit`
}

function getEventTiming(event, nowMs) {
  const startMs = event.start_at ? new Date(event.start_at).getTime() : null
  const endMs = event.end_at ? new Date(event.end_at).getTime() : null
  const createdMs = event.created_at
    ? new Date(event.created_at).getTime()
    : null

  if (
    event.status === 'ended' ||
    (endMs !== null && !Number.isNaN(endMs) && nowMs > endMs)
  ) {
    return {
      key: 'ended',
      label: 'Selesai',
      canVote: false,
      badgeClass: 'border border-white/[0.08] bg-bg/85 text-muted',
      progressPercent: 100,
      timeText: 'Selesai',
      reason: 'Waktu voting untuk event ini sudah berakhir.',
    }
  }

  if (event.status === 'draft') {
    const startLabel = formatDateShort(event.start_at)
    return {
      key: 'draft',
      label: 'Terjadwal',
      canVote: false,
      badgeClass: 'border border-white/[0.12] bg-bg/85 text-ink',
      progressPercent: 0,
      timeText: startLabel ? `Mulai tanggal ${startLabel}` : 'Jadwal menyusul',
      reason: 'Event ini belum dibuka untuk voting.',
    }
  }

  if (startMs !== null && !Number.isNaN(startMs) && nowMs < startMs) {
    const startLabel = formatDateShort(event.start_at)
    return {
      key: 'scheduled',
      label: 'Terjadwal',
      canVote: false,
      badgeClass: 'border border-white/[0.12] bg-bg/85 text-ink',
      progressPercent: 0,
      timeText: startLabel ? `Mulai tanggal ${startLabel}` : 'Segera dimulai',
      reason: startLabel
        ? `Voting akan dimulai pada ${startLabel}.`
        : 'Voting untuk event ini belum dimulai.',
    }
  }

  let progressPercent = 50
  let timeText = 'Sedang berlangsung'
  if (endMs !== null && !Number.isNaN(endMs)) {
    const remainingMs = Math.max(0, endMs - nowMs)
    timeText = formatDurationRemaining(remainingMs)
    const originMs =
      startMs !== null && !Number.isNaN(startMs)
        ? startMs
        : createdMs !== null && !Number.isNaN(createdMs)
          ? createdMs
          : nowMs
    const totalDuration = endMs - originMs
    if (totalDuration > 0) {
      const elapsed = Math.min(totalDuration, Math.max(0, nowMs - originMs))
      progressPercent = Math.min(
        100,
        Math.max(4, Math.round((elapsed / totalDuration) * 100)),
      )
    }
  }

  return {
    key: 'active',
    label: 'Sedang berjalan',
    canVote: true,
    badgeClass: 'border border-accent/35 bg-accent/[0.12] text-accent',
    progressPercent,
    timeText,
    reason: '',
  }
}

function EventCover({ src, title, className = 'h-full w-full' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const validSrc = src && src.trim() && failedSrc !== src ? src.trim() : null

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={title}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={`object-cover ${className}`}
      />
    )
  }

  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden bg-gradient-to-br from-surface-hi via-surface to-bg ${className}`}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent/[0.12] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-accent/[0.06] blur-2xl" />
    </div>
  )
}

function RankPill({ rank }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center rounded-full bg-gradient-to-b from-accent-hi to-accent px-3 py-1 text-[13px] font-bold text-bg shadow-btn-primary">
        Peringkat 1
      </span>
    )
  }
  if (rank === 2 || rank === 3) {
    return (
      <span className="inline-flex items-center rounded-full border border-white/[0.12] bg-bg/85 px-3 py-1 text-[13px] font-semibold text-heading backdrop-blur-sm">
        Peringkat {rank}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full border border-white/[0.08] bg-bg/85 px-2.5 py-1 text-[13px] font-medium text-muted backdrop-blur-sm">
      #{rank}
    </span>
  )
}

function CardGridSkeleton({ count = 3, colsClass = 'md:grid-cols-2 lg:grid-cols-3' }) {
  return (
    <div className={`grid grid-cols-1 gap-6 ${colsClass}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <Card key={idx} className="overflow-hidden">
          <div className="skeleton aspect-[16/9] w-full" />
          <div className="space-y-3 p-6">
            <div className="skeleton h-6 w-2/3 rounded-lg" />
            <div className="skeleton h-4 w-full rounded-lg" />
            <div className="skeleton h-4 w-4/5 rounded-lg" />
            <div className="skeleton mt-4 h-10 w-full rounded-xl" />
          </div>
        </Card>
      ))}
    </div>
  )
}

/**
 * Hero Carousel 2 slide bergaya kaca berlapis glow, judul campuran sans + Instrument Serif italic,
 * berpindah otomatis setiap 5 detik dan mendukung geser sentuh/mouse tanpa tombol panah kiri/kanan.
 */
function HeroCarousel({ onStartVoting, onViewProducts }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const dragStartXRef = useRef(null)

  const slides = [
    {
      id: 'voting-slide',
      label: 'Slide 1 dari 2',
      tone: 'accent',
      tag: 'Voting resmi Inlife Surabaya',
      titleStart: 'Dukung kandidat ',
      titleAccent: 'terbaikmu',
      subtitle: 'Satu suara bisa mengubah klasemen.',
      ctaLabel: 'Mulai voting',
      onCta: onStartVoting,
      imageSrc: '/hero/hero-voting.webp',
      imageAlt: 'Foto Bernadya sebagai sorotan kandidat voting Inlife Surabaya',
      imageClass: 'object-cover object-top',
    },
    {
      id: 'telkomsel-slide',
      label: 'Slide 2 dari 2',
      tone: 'tsel',
      tag: 'Didukung Telkomsel',
      titleStart: 'Beli produk Telkomsel, dapatkan ',
      titleAccent: 'bonus suara',
      subtitle: 'Belanja kebutuhan seluler, jagoanmu ikut diuntungkan.',
      ctaLabel: 'Lihat produk',
      onCta: onViewProducts,
      imageSrc: '/hero/hero-telkomsel.jpg',
      imageAlt: 'Kartu perdana Telkomsel SIMPATI',
      imageClass: 'object-cover object-center',
    },
  ]

  useEffect(() => {
    if (isPaused) return undefined
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) return undefined

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1))
    }, 5000)
    return () => clearInterval(timer)
  }, [isPaused, slides.length])

  function handlePrev() {
    setActiveIndex((prev) => (prev === 0 ? slides.length - 1 : prev - 1))
  }

  function handleNext() {
    setActiveIndex((prev) => (prev === slides.length - 1 ? 0 : prev + 1))
  }

  function handlePointerDown(e) {
    if (e.target instanceof HTMLElement && e.target.closest('button, a')) return
    setIsPaused(true)
    dragStartXRef.current = e.clientX
  }

  function handlePointerUp(e) {
    if (dragStartXRef.current === null) return
    const deltaX = e.clientX - dragStartXRef.current
    dragStartXRef.current = null
    setIsPaused(false)
    if (deltaX < -40) handleNext()
    else if (deltaX > 40) handlePrev()
  }

  function handlePointerCancel() {
    dragStartXRef.current = null
    setIsPaused(false)
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      handleNext()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      handlePrev()
    }
  }

  const isTselSlide = activeIndex === 1

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Sorotan utama AjakMain E-Voting"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        dragStartXRef.current = null
        setIsPaused(false)
      }}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className="glass-panel relative cursor-grab overflow-hidden rounded-3xl select-none active:cursor-grabbing"
    >
      {/* Glow atmosfer halus di bagian atas wadah hero (maksimal 14%) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 left-1/2 h-64 w-3/4 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-200 ${
          isTselSlide ? 'bg-tsel/[0.14]' : 'bg-accent/[0.14]'
        }`}
      />

      <div
        className="flex transition-transform duration-200 ease-out"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {slides.map((slide, idx) => {
          const isActive = idx === activeIndex
          const isRed = slide.tone === 'tsel'

          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={slide.label}
              aria-hidden={!isActive}
              className="w-full shrink-0 p-7 sm:p-10 lg:p-14"
            >
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
                {/* Teks rata kiri */}
                <div className="order-2 text-left lg:order-1 lg:col-span-6">
                  <Tag tone={isRed ? 'tsel' : 'accent'}>{slide.tag}</Tag>

                  {idx === 0 ? (
                    <h1 className="mt-5 text-[30px] font-bold leading-[1.15] text-heading sm:text-4xl lg:text-5xl">
                      {slide.titleStart}
                      <span
                        className={`heading-serif text-[1.12em] ${
                          isRed ? 'text-tsel-soft' : 'text-accent-hi'
                        }`}
                      >
                        {slide.titleAccent}
                      </span>
                    </h1>
                  ) : (
                    <h2 className="mt-5 text-[30px] font-bold leading-[1.15] text-heading sm:text-4xl lg:text-5xl">
                      {slide.titleStart}
                      <span
                        className={`heading-serif text-[1.12em] ${
                          isRed ? 'text-tsel-soft' : 'text-accent-hi'
                        }`}
                      >
                        {slide.titleAccent}
                      </span>
                    </h2>
                  )}

                  <p className="mt-4 max-w-lg text-base leading-relaxed text-muted sm:text-lg">
                    {slide.subtitle}
                  </p>

                  <div className="mt-8 flex justify-start">
                    <Button
                      variant={isRed ? 'tsel' : 'primary'}
                      size="lg"
                      withArrow
                      tabIndex={isActive ? 0 : -1}
                      onClick={slide.onCta}
                    >
                      {slide.ctaLabel}
                    </Button>
                  </div>
                </div>

                {/* Gambar kanan dalam bingkai kaca tenang */}
                <div className="relative order-1 lg:order-2 lg:col-span-6">
                  <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2">
                    <img
                      src={slide.imageSrc}
                      alt={slide.imageAlt}
                      draggable={false}
                      className={`h-52 w-full rounded-xl sm:h-64 lg:h-80 ${slide.imageClass}`}
                    />
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Indikator titik bawah (tanpa tombol panah kiri/kanan, langsung swipe & auto-pindah) */}
      <div className="relative flex items-center justify-between gap-4 border-t border-white/[0.08] px-7 py-3 sm:px-10 lg:px-14">
        <div className="flex items-center gap-1.5">
          {slides.map((slide, idx) => {
            const isCurrent = idx === activeIndex
            const dotColor =
              idx === 1
                ? isCurrent
                  ? 'w-8 bg-tsel'
                  : 'w-2.5 bg-white/20 hover:bg-white/35'
                : isCurrent
                  ? 'w-8 bg-accent'
                  : 'w-2.5 bg-white/20 hover:bg-white/35'

            return (
              <button
                key={slide.id}
                type="button"
                aria-label={slide.label}
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => setActiveIndex(idx)}
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full"
              >
                <span
                  className={`block h-2.5 rounded-full transition-all duration-150 ${dotColor}`}
                />
              </button>
            )
          })}
        </div>

        <span className="text-[13px] text-muted">Geser untuk pindah slide</span>
      </div>
    </section>
  )
}

/**
 * Modal Beli Langsung untuk Produk Telkomsel (portal + bottom sheet, tema merah).
 */
function DirectProductCheckoutModal({
  product,
  onClose,
  onPurchased,
  onUseCodeForVoting,
}) {
  const [buyerName, setBuyerName] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [step, setStep] = useState('form') // 'form' | 'qris' | 'receipt'
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [copied, setCopied] = useState(false)

  function handleProceedToQris(e) {
    e.preventDefault()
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

  async function handleConfirmQris() {
    setFormError('')
    setSubmitting(true)

    try {
      const result = await purchaseProductForCode({
        productId: product.id,
        buyerName: buyerName.trim(),
        whatsapp: whatsapp.trim(),
      })
      setReceipt(result)
      setStep('receipt')
      onPurchased?.(result.code)
    } catch (err) {
      setFormError(
        err.message ||
          'Pembayaran gagal diproses. Tidak ada kode suara yang dibuat dan stok tidak berkurang.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCopy() {
    if (!receipt?.code) return
    try {
      await navigator.clipboard.writeText(receipt.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setFormError('Gagal menyalin otomatis. Silakan salin kode secara manual.')
    }
  }

  const stock = Number(product.stock) || 0
  const bonusVotes = Number(product.bonus_votes) || 0
  const formId = 'direct-product-checkout-form'

  let footerNode
  if (step === 'receipt' && receipt) {
    footerNode = (
      <Button
        variant="primary"
        withArrow
        className="w-full"
        onClick={() => onUseCodeForVoting?.(receipt.code)}
      >
        Pakai kode untuk vote
      </Button>
    )
  } else if (step === 'qris') {
    footerNode = (
      <Button
        variant="tsel"
        withArrow
        disabled={submitting}
        onClick={handleConfirmQris}
        className="w-full"
      >
        {submitting
          ? 'Memverifikasi pembayaran...'
          : 'Saya sudah bayar (simulasi)'}
      </Button>
    )
  } else {
    footerNode = (
      <Button
        type="submit"
        form={formId}
        variant="tsel"
        withArrow
        disabled={submitting || stock <= 0}
        className="w-full"
      >
        Bayar dengan QRIS — {formatRupiah(product.price)}
      </Button>
    )
  }

  const modalTitle =
    step === 'receipt'
      ? 'Pembayaran berhasil'
      : step === 'qris'
        ? 'Selesaikan pembayaran QRIS'
        : 'Beli langsung produk Telkomsel'

  const modalSubtitle =
    step === 'receipt'
      ? 'Kode suara siap dipakai di event mana pun'
      : step === 'qris'
        ? 'Pindai QR simulasi lalu konfirmasi untuk menerbitkan kode suara'
        : 'Tanpa keranjang — bonus kode suara langsung terbit'

  return (
    <Modal
      title={modalTitle}
      subtitle={modalSubtitle}
      onClose={onClose}
      disableClose={submitting}
      tone="tsel"
      footer={footerNode}
    >
      {step === 'receipt' && receipt ? (
        <div className="space-y-7">
          <div className="rounded-2xl border border-accent/30 bg-accent/[0.10] p-6 text-center">
            <CheckCircle2
              aria-hidden="true"
              className="mx-auto h-10 w-10 text-accent"
            />
            <span className="mt-2.5 block text-sm font-medium text-muted">
              Kode suara Anda
            </span>
            <p className="mt-1.5 select-all font-mono text-3xl font-bold tracking-wider text-heading">
              {receipt.code}
            </p>
            <div className="mt-5 flex justify-center">
              <Button variant="secondary" size="sm" onClick={handleCopy}>
                <span className="inline-flex items-center gap-1.5">
                  {copied ? (
                    <Check aria-hidden="true" className="h-4 w-4 text-accent" />
                  ) : (
                    <Copy aria-hidden="true" className="h-4 w-4" />
                  )}
                  {copied ? 'Kode tersalin' : 'Salin kode'}
                </span>
              </Button>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-bg/70 p-5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted">Produk</span>
              <span className="font-semibold text-heading">
                {receipt.product.name}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Total bayar</span>
              <span className="font-bold text-heading">
                {formatRupiah(receipt.product.price)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Bonus kuota suara</span>
              <span className="font-bold text-accent">
                +{receipt.bonusVotes} suara
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Nomor WhatsApp</span>
              <span className="font-medium text-ink">{receipt.whatsapp}</span>
            </div>
          </div>
        </div>
      ) : step === 'qris' ? (
        <QrisDummyPanel
          itemTitle={product.name}
          itemSubtitle={`+${bonusVotes} bonus suara`}
          amount={product.price}
          buyerName={buyerName.trim()}
          whatsapp={whatsapp.trim()}
          tone="tsel"
          submitting={submitting}
          error={formError}
          showActions={false}
          onBack={() => {
            setFormError('')
            setStep('form')
          }}
          onConfirm={handleConfirmQris}
        />
      ) : (
        <form
          id={formId}
          onSubmit={handleProceedToQris}
          noValidate
          className="space-y-6"
        >
          <div className="rounded-2xl border border-white/[0.08] bg-bg/70 p-5">
            <div className="mb-3 flex items-center justify-between text-[13px]">
              <span className="font-medium text-muted">Ringkasan pesanan</span>
              <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-0.5 font-medium text-ink">
                Sisa stok: {stock}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-white/[0.08]">
                <ProductImage src={product.image_url} alt={product.name} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-heading">
                  {product.name}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">
                  {product.description || 'Layanan resmi Telkomsel'}
                </p>
                <span className="badge-tsel-bonus mt-2 inline-block rounded-full px-2.5 py-0.5 text-[13px] font-semibold">
                  +{bonusVotes} bonus suara
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3.5">
              <span className="text-sm text-muted">Total pembayaran</span>
              <span className="text-xl font-bold text-heading">
                {formatRupiah(product.price)}
              </span>
            </div>
          </div>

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
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>{formError}</span>
            </div>
          )}
        </form>
      )}
    </Modal>
  )
}

/**
 * Popup Vote pada kartu kandidat (portal + bottom sheet).
 * Dua pilihan jelas: Punya kode suara (auto-cek kuota) | Beli suara (paket mandiri).
 * Tautan teks kecil di bawah ke tab Produk Telkomsel.
 */
function VoteCandidateModal({
  entry,
  event,
  initialCode = '',
  onClose,
  onDataUpdated,
  onCodeGenerated,
  onGoToProducts,
}) {
  const [method, setMethod] = useState('code') // 'code' | 'buy'
  const [buyingBusy, setBuyingBusy] = useState(false)

  // Pilihan 1: Punya kode suara (auto-cek kuota)
  const [voteCode, setVoteCode] = useState(initialCode.toUpperCase())
  const [voteAmount, setVoteAmount] = useState('1')
  const [checkingCode, setCheckingCode] = useState(false)
  const [checkedQuota, setCheckedQuota] = useState(null)
  const [codeCheckError, setCodeCheckError] = useState('')
  const [submittingVote, setSubmittingVote] = useState(false)
  const [voteSuccess, setVoteSuccess] = useState(null)

  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')

  const isBusy = submittingVote || buyingBusy
  const candidateName = entry.participant?.name || 'Kandidat'
  const candidateImage = entry.participant?.image_url

  // Cek kuota otomatis dengan jeda singkat ketika kode terisi lengkap (>= 6 karakter)
  useEffect(() => {
    const normalized = voteCode.trim().toUpperCase()
    if (method !== 'code' || normalized.length < 6 || voteSuccess) {
      return undefined
    }

    let cancelled = false
    const timer = setTimeout(() => {
      setCheckingCode(true)
      setCodeCheckError('')
      checkVoteCodeQuota(normalized)
        .then((data) => {
          if (cancelled) return
          setCheckedQuota(data)
          setCodeCheckError('')
        })
        .catch((err) => {
          if (cancelled) return
          setCheckedQuota(null)
          setCodeCheckError(
            err.message ||
              'Kode suara tidak ditemukan. Periksa kembali penulisan kode Anda.',
          )
        })
        .finally(() => {
          if (!cancelled) setCheckingCode(false)
        })
    }, 450)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [voteCode, method, voteSuccess])

  async function handleSubmitVote(e) {
    e.preventDefault()
    setFormError('')
    const nextErrors = {}

    const normalized = voteCode.trim().toUpperCase()
    const amount = Number.parseInt(voteAmount, 10)

    if (!normalized) {
      nextErrors.code = 'Kode suara wajib diisi.'
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      nextErrors.amount = 'Masukkan jumlah suara berupa angka minimal 1.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setSubmittingVote(true)

    try {
      const res = await castVoteWithCode({
        code: normalized,
        entryId: entry.id,
        amount,
      })

      setVoteSuccess({
        candidateName,
        eventTitle: event.title,
        votesAdded: amount,
        remaining: res.remaining,
        newVoteCount:
          res.newVoteCount ?? (Number(entry.vote_count) || 0) + amount,
      })

      onDataUpdated?.()
    } catch (err) {
      setFormError(
        err.message ||
          'Gagal mengirim suara. Periksa kode suara dan sisa kuota Anda lalu coba lagi.',
      )
    } finally {
      setSubmittingVote(false)
    }
  }

  function handleApplyBoughtCode(receipt) {
    if (!receipt?.code) return
    setVoteCode(receipt.code)
    setCheckedQuota({
      code: receipt.code,
      buyer_name: receipt.buyerName,
      remaining_votes: receipt.votes,
    })
    setCodeCheckError('')
    setVoteAmount('1')
    setFormError('')
    setFieldErrors({})
    setMethod('code')
  }

  const voteFormId = 'popup-vote-code-form'

  let footerNode = null
  if (voteSuccess) {
    footerNode = (
      <Button variant="primary" className="w-full" onClick={onClose}>
        Selesai
      </Button>
    )
  } else if (method === 'code') {
    footerNode = (
      <Button
        type="submit"
        form={voteFormId}
        variant="primary"
        withArrow
        disabled={submittingVote}
        className="w-full"
      >
        {submittingVote ? 'Mengirim suara...' : 'Kirim suara'}
      </Button>
    )
  }

  return (
    <Modal
      title={voteSuccess ? 'Suara berhasil masuk' : `Vote untuk ${candidateName}`}
      subtitle={event.title}
      onClose={onClose}
      disableClose={isBusy}
      footer={footerNode}
    >
      {voteSuccess ? (
        <div className="space-y-7">
          <div className="rounded-2xl border border-accent/30 bg-accent/[0.10] p-6 text-center">
            <CheckCircle2
              aria-hidden="true"
              className="mx-auto h-10 w-10 text-accent"
            />
            <h3 className="mt-3 text-xl font-bold text-heading">
              Terima kasih, suaramu untuk {voteSuccess.candidateName} berhasil
              masuk.
            </h3>
            <p className="mt-2 text-sm text-muted">
              Sebanyak {voteSuccess.votesAdded} suara ditambahkan pada event{' '}
              <strong className="text-heading">{voteSuccess.eventTitle}</strong>.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-bg/70 p-5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted">Event</span>
              <span className="font-semibold text-heading">
                {voteSuccess.eventTitle}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Kandidat</span>
              <span className="font-semibold text-heading">
                {voteSuccess.candidateName}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Total suara saat ini</span>
              <span className="font-bold text-accent">
                {Number(voteSuccess.newVoteCount).toLocaleString('id-ID')} suara
              </span>
            </div>
            <div className="flex justify-between gap-4 border-t border-white/[0.08] pt-3">
              <span className="text-muted">Sisa kuota kode Anda</span>
              <span className="font-bold text-heading">
                {voteSuccess.remaining} suara
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-7">
          {/* Ringkasan kandidat */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-bg/70 p-4">
            <Avatar
              src={candidateImage}
              name={candidateName}
              variant="circle"
              className="h-12 w-12 shrink-0"
              textClassName="text-base"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-heading">
                {candidateName}
              </p>
              <p className="truncate text-[13px] text-muted">{event.title}</p>
            </div>
            <div className="shrink-0 text-right">
              <span className="block text-[13px] text-muted">Suara</span>
              <span className="text-base font-bold text-accent">
                {(Number(entry.vote_count) || 0).toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          {/* Dua kartu pilihan: aktif vs tidak aktif jelas berbeda */}
          <div className="space-y-2.5">
            <div
              role="tablist"
              aria-label="Pilih cara voting"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={method === 'code'}
                onClick={() => {
                  setMethod('code')
                  setFormError('')
                  setFieldErrors({})
                }}
                className={`min-h-[76px] cursor-pointer rounded-2xl border p-4 text-left transition-colors duration-150 ${
                  method === 'code'
                    ? 'border-accent bg-accent/[0.12] text-heading'
                    : 'border-white/[0.08] bg-white/[0.04] text-muted hover:border-white/[0.14]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-bold ${
                      method === 'code' ? 'text-heading' : 'text-muted'
                    }`}
                  >
                    Punya kode suara
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      method === 'code'
                        ? 'border-accent bg-accent text-bg'
                        : 'border-white/[0.14]'
                    }`}
                  >
                    {method === 'code' && (
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    )}
                  </span>
                </div>
                <span className="mt-1.5 block text-[13px] text-muted">
                  Masukkan kode yang sudah dimiliki
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={method === 'buy'}
                onClick={() => {
                  setMethod('buy')
                  setFormError('')
                  setFieldErrors({})
                }}
                className={`min-h-[76px] cursor-pointer rounded-2xl border p-4 text-left transition-colors duration-150 ${
                  method === 'buy'
                    ? 'border-accent bg-accent/[0.12] text-heading'
                    : 'border-white/[0.08] bg-white/[0.04] text-muted hover:border-white/[0.14]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-bold ${
                      method === 'buy' ? 'text-heading' : 'text-muted'
                    }`}
                  >
                    Beli suara
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      method === 'buy'
                        ? 'border-accent bg-accent text-bg'
                        : 'border-white/[0.14]'
                    }`}
                  >
                    {method === 'buy' && (
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    )}
                  </span>
                </div>
                <span className="mt-1.5 block text-[13px] text-muted">
                  Paket suara langsung tanpa produk
                </span>
              </button>
            </div>

            {/* Tautan kecil ke tab Produk Telkomsel */}
            <div className="text-center">
              <button
                type="button"
                onClick={onGoToProducts}
                className="group inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-2 text-[13px] font-medium text-muted underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline"
              >
                <span>Mau bonus suara? Lihat produk Telkomsel</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </button>
            </div>
          </div>

          {/* ==================== PILIHAN 1: PUNYA KODE SUARA ==================== */}
          {method === 'code' && (
            <form
              id={voteFormId}
              onSubmit={handleSubmitVote}
              noValidate
              className="space-y-5"
            >
              <Field
                label="Kode suara"
                required
                error={fieldErrors.code || codeCheckError}
              >
                {(id) => (
                  <div className="space-y-2">
                    <input
                      id={id}
                      type="text"
                      required
                      aria-required="true"
                      autoComplete="off"
                      value={voteCode}
                      onChange={(e) => {
                        setVoteCode(e.target.value.toUpperCase())
                        setCheckedQuota(null)
                        setCodeCheckError('')
                        if (fieldErrors.code)
                          setFieldErrors((p) => ({ ...p, code: '' }))
                      }}
                      className={`${INPUT_BASE_CLASS} font-mono uppercase tracking-wider`}
                    />
                    {checkingCode && (
                      <p className="flex items-center gap-2 text-[13px] text-muted">
                        <span className="spinner" aria-hidden="true" />
                        <span>Memeriksa sisa kuota...</span>
                      </p>
                    )}
                    {!checkingCode && checkedQuota && !codeCheckError && (
                      <p className="flex items-center gap-1.5 text-[13px] font-medium text-accent">
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        <span>
                          Kode valid milik {checkedQuota.buyer_name || 'Pembeli'}{' '}
                          — sisa {checkedQuota.remaining_votes} suara
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </Field>

              <Field
                label="Jumlah suara"
                required
                error={fieldErrors.amount}
                rightSlot={
                  checkedQuota && checkedQuota.remaining_votes > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setVoteAmount(String(checkedQuota.remaining_votes))
                      }
                      className="text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
                    >
                      Pakai semua ({checkedQuota.remaining_votes})
                    </button>
                  ) : null
                }
              >
                {(id) => (
                  <input
                    id={id}
                    type="number"
                    min={1}
                    required
                    aria-required="true"
                    autoComplete="off"
                    value={voteAmount}
                    onChange={(e) => {
                      setVoteAmount(e.target.value)
                      if (fieldErrors.amount)
                        setFieldErrors((p) => ({ ...p, amount: '' }))
                    }}
                    className={`${INPUT_BASE_CLASS} font-bold`}
                  />
                )}
              </Field>

              {formError && (
                <div
                  role="alert"
                  className="error-box flex items-start gap-2.5 rounded-xl px-4 py-3.5 text-sm"
                >
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>{formError}</span>
                </div>
              )}
            </form>
          )}

          {/* ==================== PILIHAN 2: BELI SUARA (KOMPONEN TUNGGAL) ==================== */}
          {method === 'buy' && (
            <BuyVotesFlow
              onApplyCode={handleApplyBoughtCode}
              onCodeGenerated={onCodeGenerated}
              onDataUpdated={onDataUpdated}
              onBusyChange={setBuyingBusy}
            />
          )}
        </div>
      )}
    </Modal>
  )
}

/**
 * Modal Detail Kandidat: menampilkan foto besar, peringkat, perolehan suara,
 * persentase suara di event, serta daftar event lain yang diikuti kandidat.
 */
function CandidateDetailModal({
  entry,
  event,
  otherParticipations = [],
  onClose,
  onStartVote,
  onJumpToEvent,
}) {
  const candidateName = entry.participant?.name || 'Kandidat'
  const candidateImg = entry.participant?.image_url
  const candidateVotes = Number(entry.vote_count) || 0
  const eventTotalVotes = Number(event.totalVotes) || 0
  const sharePercent =
    eventTotalVotes > 0
      ? ((candidateVotes / eventTotalVotes) * 100).toFixed(1)
      : '0.0'

  const footerNode = event.timing.canVote ? (
    <Button variant="primary" withArrow className="w-full" onClick={onStartVote}>
      Vote untuk {candidateName}
    </Button>
  ) : (
    <Button variant="secondary" className="w-full" onClick={onClose}>
      Tutup
    </Button>
  )

  return (
    <Modal
      title={candidateName}
      subtitle={`Detail kandidat di ${event.title}`}
      onClose={onClose}
      footer={footerNode}
    >
      <div className="space-y-6">
        {/* Foto besar kandidat */}
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-bg">
          <Avatar
            src={candidateImg}
            name={candidateName}
            variant="block"
            className="h-full w-full"
            textClassName="text-6xl"
          />
          <div className="absolute left-4 top-4">
            <RankPill rank={entry.rank} />
          </div>
        </div>

        {/* Statistik suara pada event ini */}
        <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-bg/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted">
              Perolehan di event ini
            </span>
            <span
              className={`rounded-full px-3 py-0.5 text-[13px] font-semibold ${event.timing.badgeClass}`}
            >
              {event.timing.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
              <span className="block text-[13px] text-muted">Total suara</span>
              <span className="mt-1 block text-2xl font-bold text-accent">
                {candidateVotes.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
              <span className="block text-[13px] text-muted">Porsi suara</span>
              <span className="mt-1 block text-2xl font-bold text-heading">
                {sharePercent}%
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[13px] text-muted">
              <span>Posisi terhadap peringkat 1</span>
              <span className="font-semibold text-ink">
                Peringkat #{entry.rank}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent to-accent-hi transition-all duration-200"
                style={{ width: `${entry.proportion}%` }}
              />
            </div>
          </div>
        </div>

        {/* Event lain yang diikuti kandidat */}
        {otherParticipations.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-ink">
              Event lain yang diikuti
            </p>
            <div className="space-y-2">
              {otherParticipations.map((item) => (
                <button
                  key={item.entryId}
                  type="button"
                  onClick={() => onJumpToEvent?.(item.eventId)}
                  className="flex w-full min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left transition-colors duration-150 hover:border-white/[0.14] hover:bg-white/[0.06]"
                >
                  <span className="truncate text-sm font-semibold text-heading">
                    {item.eventTitle}
                  </span>
                  <span className="shrink-0 text-[13px] font-semibold text-accent">
                    {item.votes.toLocaleString('id-ID')} suara
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

export default function Home({
  refreshTrigger = 0,
  navSignal = null,
  onSectionChange,
  onDataChanged,
}) {
  const [sectionTab, setSectionTab] = useState('voting') // 'voting' | 'products'
  const [events, setEvents] = useState([])
  const [entries, setEntries] = useState([])
  const [products, setProducts] = useState([])
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [productsError, setProductsError] = useState('')

  const [selectedEventId, setSelectedEventId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [productSearch, setProductSearch] = useState('')

  const [detailCandidateContext, setDetailCandidateContext] = useState(null)
  const [activeVoteContext, setActiveVoteContext] = useState(null)
  const [directPurchaseProduct, setDirectPurchaseProduct] = useState(null)
  const [savedVoteCode, setSavedVoteCode] = useState('')

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!navSignal || navSignal.nonce <= 0) return undefined
    const timer = setTimeout(() => {
      if (navSignal.target === 'products') {
        setSectionTab('products')
        document
          .getElementById('products-grid')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else if (navSignal.target === 'voting') {
        setSectionTab('voting')
        document
          .getElementById('voting-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else {
        setSectionTab('voting')
        setSelectedEventId(null)
        setSearchQuery('')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }, 30)
    return () => clearTimeout(timer)
  }, [navSignal])

  const fetchAllData = useCallback(async () => {
    const [eventsRes, entriesRes, productsRes] = await Promise.all([
      supabase
        .from('events')
        .select('*')
        .neq('status', 'ended')
        .order('created_at', { ascending: true }),
      supabase
        .from('event_entries')
        .select(
          'id, event_id, participant_id, vote_count, created_at, participant:participants(id, name, image_url)',
        )
        .order('vote_count', { ascending: false }),
      supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false }),
    ])

    let productsData = productsRes.data
    let prodErr = productsRes.error
    if (prodErr && prodErr.message?.toLowerCase().includes('created_at')) {
      const retry = await supabase.from('products').select('*')
      productsData = retry.data
      prodErr = retry.error
    }

    if (eventsRes.error) throw eventsRes.error
    if (entriesRes.error) throw entriesRes.error
    if (prodErr) {
      console.error('[AjakMain] Gagal memuat produk Telkomsel:', prodErr)
    }

    return {
      events: eventsRes.data ?? [],
      entries: entriesRes.data ?? [],
      products: prodErr ? [] : (productsData ?? []),
      productsError: prodErr
        ? 'Daftar produk Telkomsel belum bisa dimuat. Coba lagi sebentar lagi.'
        : '',
    }
  }, [])

  useEffect(() => {
    let active = true

    fetchAllData()
      .then((data) => {
        if (!active) return
        setEvents(data.events)
        setEntries(data.entries)
        setProducts(data.products)
        setProductsError(data.productsError)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        console.error('[AjakMain] Gagal memuat data voting:', err)
        setError('Data voting belum bisa dimuat. Coba lagi sebentar lagi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [fetchAllData, refreshTrigger])

  async function handleRefresh() {
    setRefreshing(true)
    setError('')
    setNowMs(Date.now())
    try {
      const data = await fetchAllData()
      setEvents(data.events)
      setEntries(data.entries)
      setProducts(data.products)
      setProductsError(data.productsError)
    } catch (err) {
      console.error('[AjakMain] Gagal memuat ulang data voting:', err)
      setError('Data voting belum bisa dimuat. Coba lagi sebentar lagi.')
    } finally {
      setRefreshing(false)
    }
  }

  const visibleEvents = useMemo(() => {
    return events
      .map((ev) => {
        const timing = getEventTiming(ev, nowMs)
        const eventEntries = entries.filter((e) => e.event_id === ev.id)
        const totalVotes = eventEntries.reduce(
          (sum, item) => sum + (Number(item.vote_count) || 0),
          0,
        )
        return {
          ...ev,
          timing,
          entryCount: eventEntries.length,
          totalVotes,
        }
      })
      .filter((ev) => ev.status !== 'ended')
  }, [events, entries, nowMs])

  const selectedEvent = useMemo(
    () => visibleEvents.find((ev) => ev.id === selectedEventId) || null,
    [visibleEvents, selectedEventId],
  )

  const selectedEventCandidates = useMemo(() => {
    if (!selectedEvent) return []
    const sorted = entries
      .filter((e) => e.event_id === selectedEvent.id)
      .sort((a, b) => (Number(b.vote_count) || 0) - (Number(a.vote_count) || 0))

    const topVotes = sorted.length > 0 ? Number(sorted[0].vote_count) || 0 : 0

    return sorted.map((entry, idx) => {
      const votes = Number(entry.vote_count) || 0
      const proportion =
        topVotes > 0 ? Math.max(4, Math.round((votes / topVotes) * 100)) : 0
      return {
        ...entry,
        rank: idx + 1,
        proportion,
      }
    })
  }, [selectedEvent, entries])

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return selectedEventCandidates
    return selectedEventCandidates.filter((entry) =>
      (entry.participant?.name || '').toLowerCase().includes(q),
    )
  }, [selectedEventCandidates, searchQuery])

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q),
    )
  }, [products, productSearch])

  function scrollToId(id) {
    setTimeout(() => {
      document
        .getElementById(id)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  function handleSectionTabChange(nextTab) {
    setSectionTab(nextTab)
    onSectionChange?.(nextTab)
  }

  function handleHeroStartVoting() {
    handleSectionTabChange('voting')
    scrollToId('voting-section')
  }

  function handleHeroViewProducts() {
    handleSectionTabChange('products')
    scrollToId('products-grid')
  }

  function handleUseCodeFromProducts(code) {
    setSavedVoteCode(code)
    setDirectPurchaseProduct(null)
    setSelectedEventId(null)
    handleSectionTabChange('voting')
    scrollToId('voting-section')
  }

  const mainTabs = [
    { key: 'voting', label: 'Voting', tone: 'accent' },
    { key: 'products', label: 'Produk Telkomsel', tone: 'tsel' },
  ]

  return (
    <div className="space-y-14 pb-16 md:space-y-20">
      {/* Hero Carousel 2 Slide */}
      <HeroCarousel
        onStartVoting={handleHeroStartVoting}
        onViewProducts={handleHeroViewProducts}
      />

      {/* Sekat Tab: Voting | Produk Telkomsel */}
      <section id="voting-section" className="scroll-mt-24 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SegmentedTabs
            tabs={mainTabs}
            activeKey={sectionTab}
            onChange={handleSectionTabChange}
            ariaLabel="Bagian halaman utama"
          />
        </div>

        {/* Pengingat kode suara siap pakai */}
        {savedVoteCode && sectionTab === 'voting' && (
          <GlassPanel className="flex flex-wrap items-center justify-between gap-4 border-accent/35 p-5 text-sm">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-accent"
              />
              <p className="text-ink">
                Kode suara{' '}
                <strong className="font-mono text-accent">{savedVoteCode}</strong>{' '}
                siap dipakai. Pilih event lalu tekan <strong>Vote</strong> pada
                kandidat pilihanmu, kode akan terisi otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSavedVoteCode('')}
              className="min-h-[44px] cursor-pointer px-2 text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
            >
              Sembunyikan
            </button>
          </GlassPanel>
        )}

        {/* Error Global */}
        {error && (
          <div
            role="alert"
            className="error-box flex flex-col items-start justify-between gap-4 rounded-2xl p-5 text-sm sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <div>
                <p className="font-bold">Data voting belum bisa dimuat</p>
                <p className="mt-0.5 text-sm">{error}</p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={refreshing}
              onClick={handleRefresh}
            >
              Coba lagi
            </Button>
          </div>
        )}

        {/* ==================== TAB 1: VOTING ==================== */}
        {sectionTab === 'voting' && (
          <>
            {loading ? (
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="skeleton h-6 w-32 rounded-full" />
                  <div className="skeleton h-9 w-64 rounded-xl" />
                </div>
                <CardGridSkeleton count={3} />
              </div>
            ) : !selectedEvent ? (
              /* ---------- DAFTAR EVENT (KARTU KLIK PENUH) ---------- */
              <div className="space-y-8">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <Tag tone="accent">Voting aktif</Tag>
                    <h2 className="mt-3 text-[28px] font-bold text-heading sm:text-4xl">
                      Pilih event{' '}
                      <span className="heading-serif text-[1.12em] text-accent-hi">
                        voting
                      </span>
                    </h2>
                    <p className="mt-2 max-w-xl text-base text-muted">
                      Buka salah satu event di bawah ini untuk melihat daftar
                      kandidat dan memberikan suaramu.
                    </p>
                  </div>

                  <IconButton
                    label="Muat ulang data"
                    disabled={refreshing}
                    onClick={handleRefresh}
                    className="shrink-0"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                    />
                  </IconButton>
                </div>

                {visibleEvents.length === 0 ? (
                  <GlassPanel className="p-12 text-center">
                    <p className="text-lg font-bold text-ink">
                      Belum ada event voting yang berjalan saat ini
                    </p>
                    <p className="mt-2 text-base text-muted">
                      Event yang aktif akan langsung muncul di halaman ini.
                    </p>
                  </GlassPanel>
                ) : (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {visibleEvents.map((ev) => (
                      <Card
                        key={ev.id}
                        as="button"
                        type="button"
                        interactive
                        onClick={() => {
                          setSelectedEventId(ev.id)
                          setSearchQuery('')
                        }}
                        className="group flex flex-col overflow-hidden text-left"
                      >
                        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/[0.08] bg-bg">
                          <EventCover
                            src={ev.cover_url}
                            title={ev.title}
                            className="h-full w-full"
                          />
                          <span
                            className={`absolute left-4 top-4 rounded-full px-3 py-1 text-[13px] font-semibold backdrop-blur-sm ${ev.timing.badgeClass}`}
                          >
                            {ev.timing.label}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-6">
                          <h3 className="text-xl font-bold text-heading transition-colors duration-150 group-hover:text-accent-hi">
                            {ev.title}
                          </h3>
                          <p className="mt-2 line-clamp-2 flex-1 text-base leading-relaxed text-muted">
                            {ev.description ||
                              'Dukung kandidat pilihanmu pada event voting ini.'}
                          </p>

                          {/* Bar progres sisa waktu */}
                          <div className="mt-5 space-y-2">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-medium text-muted">
                                {ev.timing.timeText}
                              </span>
                              {ev.timing.key === 'active' && ev.end_at && (
                                <span className="font-semibold text-accent">
                                  {ev.timing.progressPercent}%
                                </span>
                              )}
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-accent to-accent-hi transition-all duration-200"
                                style={{
                                  width: `${ev.timing.progressPercent}%`,
                                }}
                              />
                            </div>
                          </div>

                          <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4 text-[13px]">
                            <span className="text-muted">
                              <strong className="text-heading">
                                {ev.entryCount}
                              </strong>{' '}
                              kandidat ·{' '}
                              <strong className="text-accent">
                                {ev.totalVotes.toLocaleString('id-ID')}
                              </strong>{' '}
                              suara
                            </span>

                            <span className="inline-flex items-center gap-1 font-semibold text-accent">
                              <span>
                                {ev.timing.canVote
                                  ? 'Buka voting'
                                  : 'Lihat kandidat'}
                              </span>
                              <ArrowRight
                                aria-hidden="true"
                                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                              />
                            </span>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* ---------- DI DALAM EVENT: TANPA FILTER EVENT ---------- */
              <div className="space-y-8">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEventId(null)
                      setSearchQuery('')
                    }}
                    className="group inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-full border border-accent/40 bg-surface/95 px-5 py-2.5 text-sm font-semibold text-heading shadow-sm transition-colors duration-150 hover:border-accent hover:bg-accent/[0.12]"
                  >
                    <ArrowLeft
                      aria-hidden="true"
                      className="h-4 w-4 text-accent transition-transform duration-150 group-hover:-translate-x-0.5"
                    />
                    <span>Kembali ke daftar event</span>
                  </button>
                </div>

                {/* Header Kaca Event Terpilih */}
                <GlassPanel className="overflow-hidden">
                  <div className="grid grid-cols-1 md:grid-cols-12">
                    <div className="h-48 border-b border-white/[0.08] bg-bg md:col-span-4 md:h-auto md:border-b-0 md:border-r">
                      <EventCover
                        src={selectedEvent.cover_url}
                        title={selectedEvent.title}
                      />
                    </div>
                    <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-8">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`rounded-full px-3 py-1 text-[13px] font-bold ${selectedEvent.timing.badgeClass}`}
                            >
                              {selectedEvent.timing.label}
                            </span>
                            <span className="text-[13px] font-medium text-muted">
                              {selectedEvent.timing.timeText}
                            </span>
                          </div>

                          <IconButton
                            label="Muat ulang data"
                            disabled={refreshing}
                            onClick={handleRefresh}
                            className="shrink-0"
                          >
                            <RefreshCw
                              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                            />
                          </IconButton>
                        </div>

                        <h2 className="mt-4 text-[28px] font-bold text-heading sm:text-3xl">
                          {selectedEvent.title}
                        </h2>
                        <p className="mt-2 text-base leading-relaxed text-muted">
                          {selectedEvent.description ||
                            'Pilih kandidat favoritmu di bawah ini untuk memberikan suara.'}
                        </p>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-white/[0.08] pt-4 text-sm">
                        <span className="font-semibold text-heading">
                          {selectedEvent.entryCount} kandidat
                        </span>
                        <span className="font-bold text-accent">
                          {selectedEvent.totalVotes.toLocaleString('id-ID')}{' '}
                          suara
                        </span>
                      </div>
                    </div>
                  </div>
                </GlassPanel>

                {!selectedEvent.timing.canVote && (
                  <GlassPanel className="px-6 py-4 text-sm text-muted">
                    <strong className="text-ink">
                      Voting sedang tidak berjalan.
                    </strong>{' '}
                    {selectedEvent.timing.reason}
                  </GlassPanel>
                )}

                {/* Pencarian kandidat — label terlihat, tanpa placeholder */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <p className="text-sm text-muted">
                    Menampilkan{' '}
                    <strong className="text-ink">
                      {filteredCandidates.length}
                    </strong>{' '}
                    dari {selectedEventCandidates.length} kandidat
                  </p>

                  <Field label="Cari kandidat" className="w-full sm:w-80">
                    {(id) => (
                      <div className="relative">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                        />
                        <input
                          id={id}
                          type="search"
                          autoComplete="off"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className={`${INPUT_BASE_CLASS} pl-10`}
                        />
                      </div>
                    )}
                  </Field>
                </div>

                {/* Grid Kartu Kandidat Besar */}
                {filteredCandidates.length === 0 ? (
                  <GlassPanel className="p-12 text-center">
                    <p className="text-lg font-bold text-ink">
                      {selectedEventCandidates.length === 0
                        ? 'Belum ada kandidat yang ditempatkan di event ini'
                        : 'Kandidat tidak ditemukan'}
                    </p>
                    <p className="mt-2 text-base text-muted">
                      {selectedEventCandidates.length === 0
                        ? 'Panitia akan menambahkan kandidat melalui panel admin.'
                        : 'Coba ubah kata kunci pencarian nama kandidat.'}
                    </p>
                  </GlassPanel>
                ) : (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {filteredCandidates.map((entry) => {
                      const candidateName =
                        entry.participant?.name || 'Kandidat'
                      const candidateImg = entry.participant?.image_url

                      return (
                        <Card
                          key={entry.id}
                          as="article"
                          interactive
                          className="flex flex-col overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setDetailCandidateContext({
                                entry,
                                event: selectedEvent,
                              })
                            }
                            aria-label={`Lihat detail kandidat ${candidateName}`}
                            className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden border-b border-white/[0.08] bg-bg text-left"
                          >
                            <Avatar
                              src={candidateImg}
                              name={candidateName}
                              variant="block"
                              className="h-full w-full"
                              textClassName="text-5xl"
                            />
                            <div className="absolute left-3.5 top-3.5">
                              <RankPill rank={entry.rank} />
                            </div>
                          </button>

                          <div className="flex flex-1 flex-col p-5 sm:p-6">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailCandidateContext({
                                  entry,
                                  event: selectedEvent,
                                })
                              }
                              className="cursor-pointer text-left"
                            >
                              <h3 className="line-clamp-2 text-lg font-bold text-heading transition-colors duration-150 hover:text-accent">
                                {candidateName}
                              </h3>
                            </button>

                            <div className="mt-4 space-y-2">
                              <div className="flex items-center justify-between text-[13px]">
                                <span className="text-muted">Jumlah suara</span>
                                <span className="text-base font-bold text-accent">
                                  {(
                                    Number(entry.vote_count) || 0
                                  ).toLocaleString('id-ID')}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-accent to-accent-hi transition-all duration-200"
                                  style={{ width: `${entry.proportion}%` }}
                                />
                              </div>
                            </div>

                            <div className="mt-6 flex items-center gap-2.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  setDetailCandidateContext({
                                    entry,
                                    event: selectedEvent,
                                  })
                                }
                              >
                                Detail
                              </Button>

                              <Button
                                variant="primary"
                                size="sm"
                                withArrow={selectedEvent.timing.canVote}
                                disabled={!selectedEvent.timing.canVote}
                                onClick={() =>
                                  setActiveVoteContext({
                                    entry,
                                    event: selectedEvent,
                                  })
                                }
                                className="flex-1"
                              >
                                {selectedEvent.timing.canVote
                                  ? 'Vote'
                                  : 'Belum dibuka'}
                              </Button>
                            </div>
                          </div>
                        </Card>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ==================== TAB 2: PRODUK TELKOMSEL (NAVY + AKSEN MERAH TEREDAM) ==================== */}
        {sectionTab === 'products' && (
          <div id="products-grid" className="scroll-mt-24 space-y-8">
            <GlassPanel className="relative overflow-hidden p-7 sm:p-8">
              {/* Glow merah lembut di bagian atas sebagai penanda (maksimal 14%) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/2 h-56 w-2/3 -translate-x-1/2 rounded-full bg-tsel/[0.14] blur-3xl"
              />
              <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <Tag tone="tsel">Sponsor resmi</Tag>
                  <h2 className="mt-3 text-[28px] font-bold text-heading sm:text-4xl">
                    Produk{' '}
                    <span className="heading-serif text-[1.12em] text-tsel-soft">
                      Telkomsel
                    </span>
                  </h2>
                  <p className="mt-2 max-w-xl text-base text-muted">
                    Beli langsung tanpa keranjang dan dapatkan bonus kode suara
                    yang berlaku di event mana pun.
                  </p>
                </div>

                <div className="flex w-full items-end gap-3 lg:w-auto">
                  <Field
                    label="Cari produk Telkomsel"
                    className="flex-1 lg:w-72"
                  >
                    {(id) => (
                      <div className="relative">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                        />
                        <input
                          id={id}
                          type="search"
                          autoComplete="off"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          className={`${INPUT_BASE_CLASS} pl-10`}
                        />
                      </div>
                    )}
                  </Field>

                  <IconButton
                    label="Muat ulang produk"
                    disabled={refreshing}
                    onClick={handleRefresh}
                    className="shrink-0"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                    />
                  </IconButton>
                </div>
              </div>
            </GlassPanel>

            {loading ? (
              <CardGridSkeleton
                count={4}
                colsClass="sm:grid-cols-2 lg:grid-cols-4"
              />
            ) : productsError ? (
              <div
                role="alert"
                className="error-box flex flex-col items-start justify-between gap-4 rounded-2xl p-5 text-sm sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <span>{productsError}</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={refreshing}
                  onClick={handleRefresh}
                >
                  Coba lagi
                </Button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <GlassPanel className="p-12 text-center">
                <p className="text-lg font-bold text-heading">
                  {products.length === 0
                    ? 'Belum ada produk Telkomsel yang tersedia'
                    : 'Produk tidak ditemukan'}
                </p>
                <p className="mt-2 text-base text-muted">
                  {products.length === 0
                    ? 'Admin dapat menambahkan produk Telkomsel melalui panel admin.'
                    : 'Coba ubah kata kunci pencarian produk.'}
                </p>
              </GlassPanel>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {filteredProducts.map((product) => {
                  const stock = Number(product.stock) || 0
                  const bonus = Number(product.bonus_votes) || 0
                  const isOutOfStock = stock <= 0

                  return (
                    <Card
                      key={product.id}
                      as="article"
                      interactive={!isOutOfStock}
                      className="flex flex-col overflow-hidden"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/[0.08] bg-bg">
                        <ProductImage
                          src={product.image_url}
                          alt={product.name}
                          className={`h-full w-full ${
                            isOutOfStock ? 'opacity-50 grayscale' : ''
                          }`}
                        />
                        <span className="badge-tsel-bonus absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-[13px] font-semibold backdrop-blur-sm">
                          +{bonus} suara
                        </span>
                        <span className="absolute bottom-3.5 right-3.5 rounded-full border border-white/[0.08] bg-bg/85 px-2.5 py-0.5 text-[13px] font-medium text-ink backdrop-blur-sm">
                          {isOutOfStock ? 'Stok habis' : `Stok ${stock}`}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col p-5 sm:p-6">
                        <h3 className="line-clamp-1 text-lg font-bold text-heading">
                          {product.name}
                        </h3>
                        <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">
                          {product.description ||
                            'Produk resmi Telkomsel dengan bonus kode suara.'}
                        </p>

                        <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/[0.08] pt-4">
                          <div>
                            <span className="block text-[13px] text-muted">
                              Harga
                            </span>
                            <span className="text-lg font-bold text-heading">
                              {formatRupiah(product.price)}
                            </span>
                          </div>

                          <Button
                            variant="tsel"
                            size="sm"
                            withArrow={!isOutOfStock}
                            disabled={isOutOfStock}
                            onClick={() => setDirectPurchaseProduct(product)}
                          >
                            {isOutOfStock ? 'Stok habis' : 'Beli'}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modal Beli Langsung Produk Telkomsel */}
      {directPurchaseProduct && (
        <DirectProductCheckoutModal
          product={directPurchaseProduct}
          onClose={() => setDirectPurchaseProduct(null)}
          onPurchased={(code) => {
            setSavedVoteCode(code)
            handleRefresh()
            onDataChanged?.()
          }}
          onUseCodeForVoting={handleUseCodeFromProducts}
        />
      )}

      {/* Modal Detail Kandidat */}
      {detailCandidateContext && (
        <CandidateDetailModal
          entry={detailCandidateContext.entry}
          event={detailCandidateContext.event}
          otherParticipations={entries
            .filter(
              (item) =>
                String(item.participant_id) ===
                  String(detailCandidateContext.entry.participant_id) &&
                item.event_id !== detailCandidateContext.event.id,
            )
            .map((item) => {
              const ev = visibleEvents.find((v) => v.id === item.event_id)
              if (!ev) return null
              return {
                entryId: item.id,
                eventId: ev.id,
                eventTitle: ev.title,
                votes: Number(item.vote_count) || 0,
              }
            })
            .filter(Boolean)}
          onClose={() => setDetailCandidateContext(null)}
          onStartVote={() => {
            const ctx = detailCandidateContext
            setDetailCandidateContext(null)
            setActiveVoteContext(ctx)
          }}
          onJumpToEvent={(targetEventId) => {
            setDetailCandidateContext(null)
            setSelectedEventId(targetEventId)
            setSearchQuery('')
          }}
        />
      )}

      {/* Popup Vote pada Kartu Kandidat */}
      {activeVoteContext && (
        <VoteCandidateModal
          entry={activeVoteContext.entry}
          event={activeVoteContext.event}
          initialCode={savedVoteCode}
          onClose={() => setActiveVoteContext(null)}
          onCodeGenerated={(code) => setSavedVoteCode(code)}
          onDataUpdated={() => {
            handleRefresh()
            onDataChanged?.()
          }}
          onGoToProducts={() => {
            setActiveVoteContext(null)
            handleSectionTabChange('products')
            scrollToId('products-grid')
          }}
        />
      )}
    </div>
  )
}
