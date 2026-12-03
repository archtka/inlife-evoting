export default function IconButton({
  children,
  label,
  tone = 'default', // 'default' | 'tsel' | 'danger'
  className = '',
  type = 'button',
  ...props
}) {
  const toneClass =
    tone === 'tsel'
      ? 'border-white/[0.08] bg-white/[0.04] text-ink hover:border-tsel/40 hover:bg-tsel/[0.12]'
      : tone === 'danger'
        ? 'border-danger/30 bg-danger/10 text-danger-soft hover:border-danger/45 hover:bg-danger/15'
        : 'border-white/[0.08] bg-white/[0.04] text-ink hover:border-white/[0.14] hover:bg-white/[0.08]'

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${toneClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
