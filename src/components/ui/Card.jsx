export default function Card({
  as = 'div',
  interactive = false,
  className = '',
  children,
  ...props
}) {
  const Component = as
  const hoverClass = interactive
    ? 'cursor-pointer transition-all duration-150 hover:border-white/[0.14] hover:shadow-card-hover'
    : ''

  return (
    <Component
      className={`glass-panel rounded-2xl sm:rounded-3xl ${hoverClass} ${className}`}
      {...props}
    >
      {children}
    </Component>
  )
}
