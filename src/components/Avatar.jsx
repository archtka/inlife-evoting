import { useState } from 'react'

const AVATAR_PALETTES = [
  'bg-accent/25 text-accent border border-accent/40',
  'bg-line/70 text-ink border border-line',
  'bg-accent/15 text-ink border border-accent/35',
  'bg-line/50 text-ink border border-line/80',
  'bg-accent/30 text-ink border border-accent/50',
  'bg-bg/90 text-accent border border-line',
]

function hashName(name) {
  const str = (name || '').trim().toLowerCase()
  let hash = 0
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return hash
}

function getInitials(name) {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (parts.length === 0) return '?'
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function Avatar({
  src,
  name = '',
  alt,
  variant = 'circle', // 'circle' | 'block'
  className = 'h-12 w-12',
  textClassName = 'text-base',
}) {
  const [failedSrc, setFailedSrc] = useState(null)
  const validSrc = src && src.trim() && failedSrc !== src ? src.trim() : null

  const colorClass = AVATAR_PALETTES[hashName(name) % AVATAR_PALETTES.length]
  const shapeClass = variant === 'circle' ? 'rounded-full' : ''

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={alt || name || 'Foto kandidat'}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={`object-cover ${shapeClass} ${className}`}
      />
    )
  }

  return (
    <div
      role="img"
      aria-label={alt || `Inisial ${name || 'kandidat'}`}
      className={`flex select-none items-center justify-center font-bold tracking-tight ${colorClass} ${shapeClass} ${className}`}
    >
      <span className={textClassName}>{getInitials(name)}</span>
    </div>
  )
}

export function ProductImage({
  src,
  alt = 'Gambar produk',
  className = 'h-full w-full',
}) {
  const [failedSrc, setFailedSrc] = useState(null)
  const validSrc = src && src.trim() && failedSrc !== src ? src.trim() : null

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={alt}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={`object-cover ${className}`}
      />
    )
  }

  return (
    <div
      role="img"
      aria-label={alt}
      className={`flex items-center justify-center bg-gradient-to-br from-surface to-bg px-4 text-center text-[13px] font-medium text-muted ${className}`}
    >
      Tanpa gambar
    </div>
  )
}
