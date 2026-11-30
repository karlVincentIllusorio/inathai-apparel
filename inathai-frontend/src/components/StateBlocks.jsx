import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'

export function LoadingState({ label = 'Loading InaThai data...', compact = false }) {
  return (
    <div
      className={`state-block ${compact ? 'state-block--compact' : ''}`.trim()}
      role="status"
      aria-live="polite"
    >
      <div className="spinner" aria-hidden="true" />
      <p className="text-secondary">{label}</p>
    </div>
  )
}

export function EmptyState({
  icon: CustomIcon = Inbox,
  title = 'No records found',
  description = 'Try adjusting your search or filter criteria.',
  action = null,
  compact = false,
}) {
  return (
    <div className={`state-block ${compact ? 'state-block--compact' : ''}`.trim()}>
      <div className="state-block__icon" aria-hidden="true">
        <CustomIcon size={22} />
      </div>
      <h3 className="state-block__title">{title}</h3>
      {description ? <p className="state-block__desc">{description}</p> : null}
      {action ? <div style={{ marginTop: 6 }}>{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  error,
  title = 'Could not load data',
  message,
  guidance,
  onRetry,
  compact = false,
}) {
  const displayMessage =
    message ||
    (typeof error === 'string' ? error : error?.message) ||
    'An unexpected error occurred while fetching records.'
  const displayGuidance = guidance || error?.guidance || ''

  return (
    <div
      className={`state-block ${compact ? 'state-block--compact' : ''}`.trim()}
      role="alert"
    >
      <div className="state-block__icon state-block__icon--error" aria-hidden="true">
        <AlertTriangle size={22} />
      </div>
      <h3 className="state-block__title">{title}</h3>
      <p className="state-block__desc">{displayMessage}</p>
      {displayGuidance ? <p className="text-sm text-muted">{displayGuidance}</p> : null}
      {onRetry ? (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onRetry}
          style={{ marginTop: 6 }}
        >
          <RefreshCw size={15} aria-hidden="true" />
          <span>Try Again</span>
        </button>
      ) : null}
    </div>
  )
}
