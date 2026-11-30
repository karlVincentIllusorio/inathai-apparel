export function SizeTag({ size, active = false, onClick, className = '' }) {
  const label = size || 'OS'
  const classes = [
    'size-tag',
    onClick ? 'size-tag--button' : '',
    active ? 'size-tag--active' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-pressed={active}
      >
        <span className="size-tag__label">{label}</span>
      </button>
    )
  }

  return (
    <span className={classes}>
      <span className="size-tag__label">{label}</span>
    </span>
  )
}

export default SizeTag
