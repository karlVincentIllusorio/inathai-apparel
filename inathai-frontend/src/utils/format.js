const MANILA_TIMEZONE = 'Asia/Manila'
const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/
const ISO_DATETIME_NO_TZ_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/**
 * Parses backend date/datetime strings consistently in Asia/Manila time.
 * Offset-less ISO datetimes from Spring Boot LocalDateTime are treated as +08:00.
 */
export function parseManilaDate(value) {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }

  const raw = String(value).trim()
  if (!raw) return null

  if (ISO_DATE_ONLY_RE.test(raw)) {
    const d = new Date(`${raw}T00:00:00+08:00`)
    return Number.isNaN(d.getTime()) ? null : d
  }

  if (ISO_DATETIME_NO_TZ_RE.test(raw)) {
    const normalized = raw.replace(' ', 'T')
    const d = new Date(`${normalized}+08:00`)
    return Number.isNaN(d.getTime()) ? null : d
  }

  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Splits a Peso currency amount into its symbol and formatted numeric digits.
 */
export function formatPesoParts(amount) {
  const numeric = Number(amount)
  const safe = Number.isFinite(numeric) ? numeric : 0
  const negative = safe < 0
  const absFormatted = Math.abs(safe).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return {
    symbol: '₱',
    number: absFormatted,
    negative,
  }
}

/**
 * Formats an amount as Philippine Peso, e.g. "₱1,850.00".
 */
export function formatPeso(amount) {
  const { symbol, number, negative } = formatPesoParts(amount)
  return `${negative ? '-' : ''}${symbol}${number}`
}

/**
 * Formats a date in Asia/Manila timezone, e.g. "Nov 28, 2026".
 */
export function formatManilaDate(value) {
  const date = parseManilaDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: MANILA_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

/**
 * Formats a timestamp in Asia/Manila timezone, e.g. "Nov 28, 2026, 3:45 PM PHT".
 */
export function formatManilaDateTime(value) {
  const date = parseManilaDate(value)
  if (!date) return '—'
  const formatted = new Intl.DateTimeFormat('en-PH', {
    timeZone: MANILA_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  return `${formatted} PHT`
}

function formatSingleTime(timeStr) {
  if (!timeStr) return ''
  const parts = String(timeStr).trim().split(':')
  if (parts.length < 2) return String(timeStr)
  const hour24 = Number(parts[0])
  const minute = Number(parts[1])
  if (!Number.isFinite(hour24) || !Number.isFinite(minute)) return String(timeStr)
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`
}

/**
 * Formats a start & end time (e.g. "09:00:00", "11:00:00") into "9:00 AM – 11:00 AM".
 */
export function formatTimeRange(startTime, endTime) {
  if (!startTime && !endTime) return '—'
  const start = formatSingleTime(startTime)
  const end = formatSingleTime(endTime)
  if (start && end) return `${start} – ${end}`
  return start || end
}

/**
 * Formats a countdown until claim expiration in Asia/Manila time.
 * Returns { expired, label, hours, minutes, seconds, remainingMs }.
 */
export function formatCountdown(expiresAt, nowMs = Date.now()) {
  const target = parseManilaDate(expiresAt)
  if (!target) {
    return {
      expired: true,
      label: '—',
      hours: 0,
      minutes: 0,
      seconds: 0,
      remainingMs: 0,
    }
  }

  const remainingMs = target.getTime() - nowMs
  if (remainingMs <= 0) {
    return {
      expired: true,
      label: 'Expired',
      hours: 0,
      minutes: 0,
      seconds: 0,
      remainingMs: 0,
    }
  }

  const totalSeconds = Math.floor(remainingMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  let label
  if (hours >= 1) {
    label = `${hours}h ${String(minutes).padStart(2, '0')}m left`
  } else if (minutes >= 1) {
    label = `${minutes}m ${String(seconds).padStart(2, '0')}s left`
  } else {
    label = `${seconds}s left`
  }

  return {
    expired: false,
    label,
    hours,
    minutes,
    seconds,
    remainingMs,
  }
}
