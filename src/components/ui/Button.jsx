import { ArrowRight } from 'lucide-react'

const VARIANT_CLASSES = {
  primary:
    'bg-gradient-to-b from-accent-hi to-accent text-bg font-bold shadow-btn-primary hover:brightness-105 hover:shadow-btn-primary-hover',
  secondary:
    'border border-white/[0.08] bg-white/[0.05] text-ink font-semibold hover:border-white/[0.14] hover:bg-white/[0.09]',
  tsel: 'bg-gradient-to-b from-tsel to-tsel-hi text-white font-bold shadow-btn-tsel hover:brightness-105 hover:shadow-btn-tsel-hover',
  danger:
    'border border-danger/30 bg-danger/10 text-danger-soft font-semibold hover:border-danger/45 hover:bg-danger/15',
  ghost:
    'bg-transparent text-muted font-semibold hover:bg-white/[0.06] hover:text-ink',
}

const SIZE_CLASSES = {
  sm: 'min-h-[44px] px-4 py-2 text-sm',
  md: 'min-h-[46px] px-6 py-2.5 text-[15px]',
  lg: 'min-h-[48px] px-7 py-3 text-base',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  withArrow = false,
  className = '',
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md

  return (
    <button
      type={type}
      className={`group inline-flex cursor-pointer items-center justify-center gap-2 rounded-full transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      <span>{children}</span>
      {withArrow && (
        <ArrowRight
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
        />
      )}
    </button>
  )
}
