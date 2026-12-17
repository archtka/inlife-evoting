import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowLeft, QrCode } from 'lucide-react'
import { formatRupiah } from '../lib/ballot'
import Button from './ui/Button'

const QR_SIZE = 25

function buildDummyQrModules(seedText) {
  let hash = 2166136261
  const text = seedText || 'AJAKMAIN-QRIS'
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  function nextBit(x, y) {
    let h = hash ^ Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) & 1) === 1
  }

  function isFinderCell(x, y, ox, oy) {
    const rx = x - ox
    const ry = y - oy
    if (rx < 0 || ry < 0 || rx >= 7 || ry >= 7) return null
    if (rx === 0 || ry === 0 || rx === 6 || ry === 6) return true
    if (rx >= 2 && rx <= 4 && ry >= 2 && ry <= 4) return true
    return false
  }

  function isQuietZoneOfFinder(x, y) {
    if (x <= 7 && y <= 7) return true
    if (x >= QR_SIZE - 8 && y <= 7) return true
    if (x <= 7 && y >= QR_SIZE - 8) return true
    return false
  }

  function isAlignmentCell(x, y) {
    const rx = x - 16
    const ry = y - 16
    if (rx < 0 || ry < 0 || rx >= 5 || ry >= 5) return null
    if (rx === 0 || ry === 0 || rx === 4 || ry === 4) return true
    if (rx === 2 && ry === 2) return true
    return false
  }

  const cells = []
  for (let y = 0; y < QR_SIZE; y += 1) {
    for (let x = 0; x < QR_SIZE; x += 1) {
      const f1 = isFinderCell(x, y, 0, 0)
      const f2 = isFinderCell(x, y, QR_SIZE - 7, 0)
      const f3 = isFinderCell(x, y, 0, QR_SIZE - 7)
      const align = isAlignmentCell(x, y)

      let filled
      if (f1 !== null) filled = f1
      else if (f2 !== null) filled = f2
      else if (f3 !== null) filled = f3
      else if (isQuietZoneOfFinder(x, y)) filled = false
      else if (align !== null) filled = align
      else if (x === 6 || y === 6) filled = (x + y) % 2 === 0
      else filled = nextBit(x, y)

      if (filled) cells.push({ x, y })
    }
  }
  return cells
}

function formatTimer(seconds) {
  const safe = Math.max(0, seconds)
  const mins = String(Math.floor(safe / 60)).padStart(2, '0')
  const secs = String(safe % 60).padStart(2, '0')
  return `${mins}:${secs}`
}

/**
 * Panel QRIS simulasi yang dipakai bersama di:
 * - Alur Beli suara (BuyVotesFlow.jsx)
 * - Alur Beli langsung produk Telkomsel (Home.jsx)
 */
export default function QrisDummyPanel({
  itemTitle,
  itemSubtitle = '',
  amount,
  buyerName,
  whatsapp,
  tone = 'accent', // 'accent' | 'tsel'
  submitting = false,
  error = '',
  onBack,
  onConfirm,
  showActions = true,
}) {
  const [secondsLeft, setSecondsLeft] = useState(300)
  const isExpired = secondsLeft <= 0

  useEffect(() => {
    if (secondsLeft <= 0) return undefined
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [secondsLeft])

  const qrCells = useMemo(
    () => buildDummyQrModules(`${itemTitle}|${amount}|${buyerName}|${whatsapp}`),
    [itemTitle, amount, buyerName, whatsapp],
  )

  const confirmVariant = tone === 'tsel' ? 'tsel' : 'primary'

  return (
    <div className="space-y-6">
      <button
        type="button"
        disabled={submitting}
        onClick={onBack}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.05] px-4 py-2 text-sm font-semibold text-ink transition-colors duration-150 hover:border-white/[0.14] hover:bg-white/[0.08] disabled:opacity-50"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4 text-accent" />
        <span>Ubah data pembeli</span>
      </button>

      {/* Kartu QRIS Dummy */}
      <div className="rounded-2xl border border-white/[0.08] bg-bg/75 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2">
            <QrCode aria-hidden="true" className="h-5 w-5 text-accent" />
            <span className="text-base font-bold text-heading">
              QRIS Pembayaran
            </span>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-[13px] font-medium ${
              isExpired
                ? 'border-danger/40 bg-danger/15 text-danger-soft'
                : 'border-white/[0.08] bg-white/[0.04] text-muted'
            }`}
          >
            {isExpired ? 'QRIS kedaluwarsa' : `Berlaku ${formatTimer(secondsLeft)}`}
          </span>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          <div className="rounded-2xl bg-white p-4 shadow-md">
            <div className="mb-2.5 flex items-center justify-between text-[13px] font-bold tracking-wide text-[#0B132B]">
              <span>QRIS</span>
              <span className="font-semibold text-[#3A506B]">SIMULASI</span>
            </div>
            <svg
              role="img"
              aria-label={`Kode QRIS simulasi untuk ${itemTitle}`}
              viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`}
              shapeRendering="crispEdges"
              className="h-48 w-48 sm:h-52 sm:w-52"
            >
              <rect width={QR_SIZE} height={QR_SIZE} fill="#FFFFFF" />
              {qrCells.map((cell) => (
                <rect
                  key={`${cell.x}-${cell.y}`}
                  x={cell.x}
                  y={cell.y}
                  width={1}
                  height={1}
                  fill="#0B132B"
                />
              ))}
            </svg>
            <p className="mt-2.5 text-[13px] font-semibold text-[#0B132B]">
              AjakMain — Inlife Surabaya
            </p>
          </div>

          <p className="mt-4 text-sm text-muted">Total pembayaran</p>
          <p className="mt-0.5 text-2xl font-bold text-heading">
            {formatRupiah(amount)}
          </p>
          <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
            Pindai kode QR di atas dengan aplikasi e-wallet atau mobile banking
            (simulasi), lalu tekan tombol konfirmasi di bawah.
          </p>
        </div>

        <div className="mt-5 space-y-2 border-t border-white/[0.08] pt-4 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-muted">Item</span>
            <span className="text-right font-semibold text-heading">
              {itemTitle}
              {itemSubtitle ? ` (${itemSubtitle})` : ''}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted">Pembeli</span>
            <span className="text-right font-medium text-ink">{buyerName}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted">WhatsApp</span>
            <span className="text-right font-medium text-ink">{whatsapp}</span>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="error-box flex items-start gap-2.5 rounded-xl px-4 py-3.5 text-sm"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showActions && (
        isExpired ? (
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() => setSecondsLeft(300)}
            className="w-full"
          >
            Muat ulang kode QRIS
          </Button>
        ) : (
          <Button
            variant={confirmVariant}
            withArrow
            disabled={submitting}
            onClick={onConfirm}
            className="w-full"
          >
            {submitting
              ? 'Memverifikasi pembayaran...'
              : 'Saya sudah bayar (simulasi)'}
          </Button>
        )
      )}
    </div>
  )
}
