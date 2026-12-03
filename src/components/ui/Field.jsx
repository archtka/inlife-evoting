import { useId } from 'react'
import { AlertCircle } from 'lucide-react'

export const INPUT_BASE_CLASS =
  'w-full min-h-[46px] rounded-xl border border-input-line bg-bg/85 px-4 py-2.5 text-base text-ink transition-colors duration-150 hover:border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50'

export const INPUT_TSEL_CLASS = INPUT_BASE_CLASS

export default function Field({
  id,
  label,
  required = false,
  error = '',
  helper = '',
  rightSlot = null,
  children,
  className = '',
}) {
  const autoId = useId()
  const fieldId = id || autoId

  return (
    <div className={`space-y-2 ${className}`}>
      {(label || rightSlot) && (
        <div className="flex items-center justify-between gap-3">
          {label && (
            <label
              htmlFor={fieldId}
              className="block text-sm font-medium text-ink"
            >
              {label}
              {required && (
                <span
                  aria-hidden="true"
                  className="ml-1 font-bold text-danger"
                >
                  *
                </span>
              )}
            </label>
          )}
          {rightSlot}
        </div>
      )}

      {typeof children === 'function' ? children(fieldId) : children}

      {helper && !error && (
        <p className="text-[13px] leading-relaxed text-muted">{helper}</p>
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
