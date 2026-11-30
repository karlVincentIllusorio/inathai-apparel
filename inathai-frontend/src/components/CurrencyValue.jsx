import { formatPesoParts } from '../utils/format'

export function CurrencyValue({ amount, signed = false, className = '' }) {
  const { symbol, number, negative } = formatPesoParts(amount)
  const prefix = negative ? '-' : signed && Number(amount) > 0 ? '+' : ''

  return (
    <span className={`currency-value tabular ${className}`.trim()}>
      {prefix ? <span>{prefix}</span> : null}
      <span className="currency-symbol" aria-hidden="true">
        {symbol}
      </span>
      <span className="sr-only">PHP </span>
      <span>{number}</span>
    </span>
  )
}

export default CurrencyValue
