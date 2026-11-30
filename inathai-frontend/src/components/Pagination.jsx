import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * Pagination bar supporting 0-based Spring Boot PageResponse (default) or 1-based numbering.
 * Accepts either `size` (Spring PageResponse) or `pageSize`.
 */
export function Pagination({
  page = 0,
  totalPages = 1,
  totalElements,
  pageSize,
  size,
  onPageChange,
  zeroIndexed = true,
}) {
  const effectivePageSize = pageSize ?? size
  const safeTotalPages = Math.max(1, Number(totalPages) || 1)
  const currentDisplayPage = zeroIndexed ? Number(page) + 1 : Number(page) || 1
  const clampedPage = Math.min(Math.max(1, currentDisplayPage), safeTotalPages)

  if (safeTotalPages <= 1 && !Number.isFinite(Number(totalElements))) {
    return null
  }

  const emitPage = (displayPage) => {
    if (!onPageChange) return
    const nextValue = zeroIndexed ? displayPage - 1 : displayPage
    onPageChange(nextValue)
  }

  const pages = []
  const start = Math.max(1, clampedPage - 2)
  const end = Math.min(safeTotalPages, clampedPage + 2)
  for (let p = start; p <= end; p += 1) {
    pages.push(p)
  }

  const hasCount = Number.isFinite(Number(totalElements))
  const totalCount = hasCount ? Number(totalElements) : 0
  const rangeStart =
    hasCount && effectivePageSize ? (clampedPage - 1) * effectivePageSize + 1 : null
  const rangeEnd =
    hasCount && effectivePageSize
      ? Math.min(clampedPage * effectivePageSize, totalCount)
      : null

  return (
    <nav className="pagination" aria-label="Pagination">
      <div className="pagination__info">
        {hasCount ? (
          totalCount === 0 ? (
            '0 records'
          ) : rangeStart && rangeEnd ? (
            <>
              Showing <strong>{rangeStart}</strong>–<strong>{rangeEnd}</strong> of{' '}
              <strong>{totalCount}</strong>
            </>
          ) : (
            <>
              <strong>{totalCount}</strong> total records · Page{' '}
              <strong>{clampedPage}</strong> of <strong>{safeTotalPages}</strong>
            </>
          )
        ) : (
          <>
            Page <strong>{clampedPage}</strong> of <strong>{safeTotalPages}</strong>
          </>
        )}
      </div>

      {safeTotalPages > 1 ? (
        <div className="pagination__controls">
          <button
            type="button"
            className="pagination__btn"
            disabled={clampedPage <= 1}
            onClick={() => emitPage(clampedPage - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Prev</span>
          </button>

          {start > 1 ? (
            <>
              <button
                type="button"
                className="pagination__btn"
                onClick={() => emitPage(1)}
              >
                1
              </button>
              {start > 2 ? <span className="text-muted">…</span> : null}
            </>
          ) : null}

          {pages.map((p) => (
            <button
              key={p}
              type="button"
              className={`pagination__btn ${p === clampedPage ? 'pagination__btn--active' : ''}`}
              aria-current={p === clampedPage ? 'page' : undefined}
              onClick={() => emitPage(p)}
            >
              {p}
            </button>
          ))}

          {end < safeTotalPages ? (
            <>
              {end < safeTotalPages - 1 ? <span className="text-muted">…</span> : null}
              <button
                type="button"
                className="pagination__btn"
                onClick={() => emitPage(safeTotalPages)}
              >
                {safeTotalPages}
              </button>
            </>
          ) : null}

          <button
            type="button"
            className="pagination__btn"
            disabled={clampedPage >= safeTotalPages}
            onClick={() => emitPage(clampedPage + 1)}
            aria-label="Next page"
          >
            <span>Next</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </nav>
  )
}

export default Pagination
