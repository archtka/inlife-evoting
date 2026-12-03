export default function GlassPanel({
  as = 'div',
  className = '',
  children,
  ...props
}) {
  const Component = as

  return (
    <Component
      className={`glass-panel rounded-3xl ${className}`}
      {...props}
    >
      {children}
    </Component>
  )
}
