import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import IconButton from './IconButton'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

export default function Modal({
  title,
  subtitle = '',
  onClose,
  disableClose = false,
  tone = 'accent', // 'accent' | 'tsel'
  maxWidthClass = 'max-w-[540px]',
  footer = null,
  children,
}) {
  const titleId = useId()
  const dialogRef = useRef(null)
  const previousFocusRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const disableCloseRef = useRef(disableClose)

  useEffect(() => {
    onCloseRef.current = onClose
    disableCloseRef.current = disableClose
  }, [onClose, disableClose])

  useEffect(() => {
    previousFocusRef.current = document.activeElement
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const container = dialogRef.current
    if (container) {
      const firstFocusable = container.querySelector(FOCUSABLE_SELECTOR)
      if (firstFocusable instanceof HTMLElement) {
        firstFocusable.focus()
      } else {
        container.focus()
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape' && !disableCloseRef.current) {
        e.preventDefault()
        onCloseRef.current?.()
        return
      }

      if (e.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll(FOCUSABLE_SELECTOR),
        ).filter((el) => el instanceof HTMLElement && el.offsetParent !== null)

        if (focusables.length === 0) return

        const first = focusables[0]
        const last = focusables[focusables.length - 1]

        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            document.activeElement === container
          ) {
            e.preventDefault()
            last.focus()
          }
        } else if (document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = originalOverflow
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus()
      }
    }
  }, [])

  const shadowClass =
    tone === 'tsel' ? 'shadow-modal-tsel' : 'shadow-modal-accent'

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="modal-backdrop fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget && !disableClose) onClose?.()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`modal-surface relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl text-ink sm:rounded-3xl ${shadowClass} ${maxWidthClass}`}
      >
        {/* Pegangan bottom sheet untuk ponsel */}
        <div
          aria-hidden="true"
          className="flex justify-center pt-3 pb-1 sm:hidden"
        >
          <span className="h-1.5 w-11 rounded-full bg-white/15" />
        </div>

        {/* Header tetap terlihat */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] px-7 py-5 sm:px-8 sm:py-6">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[22px] font-bold leading-snug text-heading sm:text-2xl"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-sm text-muted">{subtitle}</p>
            )}
          </div>

          <IconButton
            label="Tutup dialog"
            disabled={disableClose}
            onClick={onClose}
            className="shrink-0"
          >
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        {/* Isi bergulir di dalam panel */}
        <div className="flex-1 overflow-y-auto px-7 py-6 sm:px-8 sm:py-7">
          {children}
        </div>

        {/* Area aksi bawah (opsional, tetap terlihat) */}
        {footer && (
          <div className="shrink-0 border-t border-white/[0.08] bg-surface/95 px-7 py-5 sm:px-8">
            {footer}
          </div>
        )}
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
