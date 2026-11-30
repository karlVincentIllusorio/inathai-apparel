import { ShieldAlert, X } from 'lucide-react'

export function DeniedBanner({
  error,
  code,
  message,
  guidance,
  fieldErrors,
  onDismiss,
  className = '',
}) {
  const resolvedCode = code ?? error?.code ?? ''
  const resolvedMessage =
    message ??
    (typeof error === 'string' ? error : error?.message) ??
    ''
  const resolvedGuidance = guidance ?? error?.guidance ?? ''
  const resolvedFields = fieldErrors ?? error?.fieldErrors ?? null

  if (!resolvedMessage && !resolvedCode) {
    return null
  }

  const fieldEntries =
    resolvedFields && typeof resolvedFields === 'object'
      ? Object.entries(resolvedFields).filter(([, val]) => Boolean(val))
      : []

  return (
    <div className={`denied-banner ${className}`.trim()} role="alert" aria-live="assertive">
      <div className="denied-banner__icon" aria-hidden="true">
        <ShieldAlert size={22} strokeWidth={2.2} />
      </div>

      <div className="denied-banner__body">
        <div className="denied-banner__header">
          <span className="denied-stamp">DENIED</span>
          {resolvedCode ? <span className="denied-code">{resolvedCode}</span> : null}
        </div>

        <p className="denied-banner__message">{resolvedMessage}</p>

        {resolvedGuidance ? (
          <p className="denied-banner__guidance">{resolvedGuidance}</p>
        ) : null}

        {fieldEntries.length > 0 ? (
          <ul className="denied-banner__fields">
            {fieldEntries.map(([field, errText]) => (
              <li key={field}>
                <strong>{field}:</strong> {errText}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {onDismiss ? (
        <button
          type="button"
          className="denied-banner__dismiss"
          onClick={onDismiss}
          aria-label="Dismiss alert"
        >
          <X size={18} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

export default DeniedBanner
