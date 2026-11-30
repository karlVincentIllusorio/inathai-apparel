export function Emblem({
  size = 'md',
  showWordmark = true,
  subtitle = '',
  className = '',
}) {
  const dimensions =
    size === 'sm'
      ? { svg: 34, brandSize: '1rem' }
      : size === 'lg'
        ? { svg: 52, brandSize: '1.5rem' }
        : { svg: 40, brandSize: '1.15rem' }

  return (
    <span className={`inathai-emblem ${className}`.trim()}>
      <svg
        width={dimensions.svg}
        height={dimensions.svg}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
      >
        {/* Outer trapezoidal motorsport chassis */}
        <polygon
          points="10,4 60,4 54,60 4,60"
          fill="#0A0A0C"
          stroke="#E6F115"
          strokeWidth="3.2"
        />
        {/* Hot Magenta angled racing slash */}
        <polygon points="44,8 56,8 51,56 39,56" fill="#E91E8C" fillOpacity="0.92" />
        {/* Inner black cut for sharp geometry */}
        <polygon points="14,10 47,10 42,54 9,54" fill="#0A0A0C" />
        {/* Acid Yellow top chevron bar ("I" + "T" speed bar) */}
        <polygon points="17,16 47,16 45,24 15,24" fill="#E6F115" />
        {/* Crisp white geometric stem */}
        <polygon points="25,24 34,24 30,49 21,49" fill="#FFFFFF" />
        {/* Secondary magenta lower accent dash */}
        <polygon points="13,42 21,42 20,49 12,49" fill="#E91E8C" />
        {/* Acid yellow lower speed notch */}
        <polygon points="34,42 44,42 43,49 33,49" fill="#E6F115" />
      </svg>

      {showWordmark && (
        <span className="inathai-emblem__wordmark">
          <span
            className="inathai-emblem__brand"
            style={{ fontSize: dimensions.brandSize }}
          >
            INA<span className="inathai-emblem__accent">THAI</span> APPAREL
          </span>
          {subtitle ? <span className="inathai-emblem__sub">{subtitle}</span> : null}
        </span>
      )}
    </span>
  )
}

export default Emblem
