export default function Tag({
  children,
  tone = 'accent', // 'accent' | 'tsel' | 'neutral'
  className = '',
}) {
  const toneClass =
    tone === 'tsel'
      ? 'badge-tsel-bonus'
      : tone === 'neutral'
        ? 'border-white/[0.08] bg-white/[0.04] text-muted'
        : 'border-accent/30 bg-accent/[0.10] text-accent'

  const dotClass =
    tone === 'tsel'
      ? 'bg-tsel-soft'
      : tone === 'neutral'
        ? 'bg-muted'
        : 'bg-accent'

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[13px] font-medium ${toneClass} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${dotClass}`}
      />
      <span>{children}</span>
    </span>
  )
}
