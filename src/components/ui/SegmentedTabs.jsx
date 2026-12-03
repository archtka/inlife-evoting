import { Check } from 'lucide-react'

export default function SegmentedTabs({
  tabs,
  activeKey,
  onChange,
  ariaLabel = 'Pilih bagian',
  className = '',
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] p-1.5 ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey
        const isTsel = tab.tone === 'tsel'

        const activeStyle = isTsel
          ? 'border border-tsel bg-tsel text-white shadow-btn-tsel'
          : 'border border-accent bg-accent/[0.12] text-heading'

        const inactiveStyle =
          'border border-white/[0.08] bg-white/[0.04] text-muted hover:border-white/[0.14] hover:text-ink'

        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors duration-150 ${
              isActive ? activeStyle : inactiveStyle
            }`}
          >
            {isActive && (
              <Check
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 ${
                  isTsel ? 'text-white' : 'text-accent'
                }`}
              />
            )}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`rounded-full px-2 py-0.5 text-[13px] font-semibold ${
                  isActive
                    ? isTsel
                      ? 'bg-white/20 text-white'
                      : 'bg-accent/20 text-accent'
                    : 'bg-white/[0.06] text-muted'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
