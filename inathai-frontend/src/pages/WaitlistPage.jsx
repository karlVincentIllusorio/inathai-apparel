import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BadgeCheck,
  BellRing,
  CheckCircle2,
  Clock,
  Layers,
  ListOrdered,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Timer,
  X,
  Zap,
} from 'lucide-react'
import { productsApi, waitlistApi, waitlistBatchesApi } from '../api/client'
import { useAuth } from '../context/AuthContext'
import CurrencyValue from '../components/CurrencyValue'
import DeniedBanner from '../components/DeniedBanner'
import Modal from '../components/Modal'
import Pagination from '../components/Pagination'
import SizeTag from '../components/SizeTag'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { formatCountdown, formatManilaDateTime } from '../utils/format'
import '../features/ops/ops.css'

const PAGE_SIZE = 10
const TWO_HOURS_MS = 2 * 60 * 60 * 1000

function normalizeEntry(raw) {
  return {
    ...raw,
    entryId: raw?.entryId ?? raw?.id,
    userId: raw?.userId ?? raw?.customerId,
    customerName: raw?.customerName || raw?.userName || `Customer #${raw?.userId ?? ''}`,
    customerEmail: raw?.customerEmail || raw?.userEmail || '',
    productId: raw?.productId ?? raw?.product?.productId,
    productName: raw?.productName || raw?.product?.name || `Product #${raw?.productId ?? ''}`,
    productSize: raw?.productSize || raw?.size || raw?.product?.size || 'OS',
    productPrice: raw?.productPrice ?? raw?.price ?? raw?.product?.price,
    batchId: raw?.batchId ?? raw?.batch?.batchId ?? null,
    queuePosition: Number(raw?.queuePosition ?? 0),
    status: raw?.status || 'Waiting',
    notifiedAt: raw?.notifiedAt || null,
    claimExpiresAt: raw?.claimExpiresAt || null,
    createdAt: raw?.createdAt || null,
  }
}

function normalizeBatch(raw) {
  const triggeredByName =
    raw?.triggeredByName ||
    (typeof raw?.triggeredBy === 'object' ? raw?.triggeredBy?.name : raw?.triggeredBy) ||
    'Store Manager'

  return {
    ...raw,
    batchId: raw?.batchId ?? raw?.id,
    productId: raw?.productId ?? raw?.product?.productId,
    productName: raw?.productName || raw?.product?.name || `Product #${raw?.productId ?? ''}`,
    productSize: raw?.productSize || raw?.size || raw?.product?.size || 'OS',
    allocatedUnits: Number(raw?.allocatedUnits ?? 0),
    triggeredByName,
    createdAt: raw?.createdAt || null,
    notifiedCount: Number(
      raw?.notifiedCount ?? raw?.entriesNotified ?? raw?.notifiedEntries?.length ?? 0
    ),
    confirmedCount: Number(raw?.confirmedCount ?? raw?.entriesConfirmed ?? 0),
    expiredCount: Number(raw?.expiredCount ?? raw?.entriesExpired ?? 0),
    notifiedEntries: Array.isArray(raw?.notifiedEntries) ? raw.notifiedEntries : [],
  }
}

function normalizeProduct(raw) {
  const isActive =
    raw?.isActive !== undefined
      ? Boolean(raw.isActive)
      : raw?.active !== undefined
        ? Boolean(raw.active)
        : true
  const stockQuantity = Number(raw?.stockQuantity ?? 0)
  const availabilityStatus =
    raw?.availabilityStatus || (stockQuantity > 0 ? 'In Stock' : 'Out of Stock')

  return {
    ...raw,
    productId: raw?.productId ?? raw?.id,
    name: raw?.name || `Product #${raw?.productId ?? ''}`,
    size: raw?.size || 'OS',
    price: Number(raw?.price ?? 0),
    stockQuantity,
    availabilityStatus,
    isActive,
    activeWaitlistCount: Number(
      raw?.activeWaitlistCount ?? raw?.waitlistCount ?? raw?.waitingCount ?? 0
    ),
    maxWaitlistCapacity: Number(raw?.maxWaitlistCapacity ?? raw?.waitlistCapacity ?? 5),
  }
}

function normalizePage(data, mapper, fallbackPage) {
  if (Array.isArray(data)) {
    return {
      content: data.map(mapper),
      page: fallbackPage,
      size: PAGE_SIZE,
      totalElements: data.length,
      totalPages: 1,
    }
  }
  return {
    content: Array.isArray(data?.content) ? data.content.map(mapper) : [],
    page: Number(data?.page ?? fallbackPage),
    size: Number(data?.size ?? PAGE_SIZE),
    totalElements: Number(data?.totalElements ?? 0),
    totalPages: Math.max(1, Number(data?.totalPages ?? 1)),
  }
}

function LiveClaimCountdown({ expiresAt, nowMs }) {
  const cd = formatCountdown(expiresAt, nowMs)
  const isUrgent = !cd.expired && cd.remainingMs < TWO_HOURS_MS
  const fullLabel = cd.expired
    ? 'Claim Expired'
    : `${String(cd.hours).padStart(2, '0')}h ${String(cd.minutes).padStart(2, '0')}m ${String(
        cd.seconds
      ).padStart(2, '0')}s left`

  return (
    <span
      className={`countdown-box ${
        cd.expired ? 'countdown-box--expired' : isUrgent ? 'countdown-box--urgent' : ''
      }`.trim()}
      aria-label={`Claim window: ${fullLabel}`}
    >
      <Timer size={15} aria-hidden="true" />
      <span>{fullLabel}</span>
    </span>
  )
}

export function WaitlistPage() {
  const { isManager } = useAuth()
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  return isManager ? (
    <ManagerWaitlistView nowMs={nowMs} />
  ) : (
    <CustomerWaitlistView nowMs={nowMs} />
  )
}

/* ==========================================================================
   CUSTOMER VIEW — My Waitlist Entries + Live Countdown + Join Out-of-Stock
   ========================================================================== */

function CustomerWaitlistView({ nowMs }) {
  const [activeTab, setActiveTab] = useState('mine') // 'mine' | 'join'

  // My Waitlist filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(0)

  const [entriesData, setEntriesData] = useState({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [entriesLoading, setEntriesLoading] = useState(true)
  const [entriesError, setEntriesError] = useState(null)

  // Out-of-stock products for Join Waitlist
  const [oosProducts, setOosProducts] = useState([])
  const [oosLoading, setOosLoading] = useState(true)
  const [oosError, setOosError] = useState(null)
  const [dropSearch, setDropSearch] = useState('')
  const [includeInStockDrops, setIncludeInStockDrops] = useState(false)

  // Actions state
  const [actionDenied, setActionDenied] = useState(null)
  const [notice, setNotice] = useState('')
  const [busyEntryId, setBusyEntryId] = useState(null)
  const [joiningProductId, setJoiningProductId] = useState(null)

  // Leave Waitlist Confirmation Modal
  const [leaveTarget, setLeaveTarget] = useState(null)
  const [leaveSaving, setLeaveSaving] = useState(false)
  const [leaveError, setLeaveError] = useState(null)

  const [entriesReloadKey, setEntriesReloadKey] = useState(0)
  const [dropsReloadKey, setDropsReloadKey] = useState(0)

  const reloadMyEntries = useCallback(() => {
    setEntriesLoading(true)
    setEntriesReloadKey((k) => k + 1)
  }, [])

  const reloadDrops = useCallback(() => {
    setOosLoading(true)
    setDropsReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    const params = { page, pageSize: PAGE_SIZE }
    if (search.trim()) params.search = search.trim()
    if (statusFilter) params.status = statusFilter
    if (dateFilter) params.date = dateFilter

    waitlistApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setEntriesData(normalizePage(data, normalizeEntry, page))
          setEntriesError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setEntriesError(err)
      })
      .finally(() => {
        if (!cancelled) setEntriesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [page, search, statusFilter, dateFilter, entriesReloadKey])

  useEffect(() => {
    let cancelled = false
    const params = { pageSize: 50 }
    if (!includeInStockDrops) {
      params.availability = 'Out of Stock'
    }

    productsApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          const list = Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : []
          setOosProducts(list.map(normalizeProduct))
          setOosError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setOosError(err)
      })
      .finally(() => {
        if (!cancelled) setOosLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [includeInStockDrops, dropsReloadKey])

  const activeProductEntryMap = useMemo(() => {
    const map = new Map()
    entriesData.content.forEach((entry) => {
      if (entry.status === 'Waiting' || entry.status === 'Notified') {
        map.set(entry.productId, entry)
      }
    })
    return map
  }, [entriesData.content])

  const notifiedEntriesCount = entriesData.content.filter((e) => e.status === 'Notified').length

  const filteredDrops = useMemo(() => {
    const q = dropSearch.trim().toLowerCase()
    return oosProducts.filter((p) => {
      if (!p.isActive && !includeInStockDrops) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q)
      )
    })
  }, [oosProducts, dropSearch, includeInStockDrops])

  const handleConfirmSlot = async (entry) => {
    setBusyEntryId(entry.entryId)
    setActionDenied(null)
    setNotice('')
    try {
      await waitlistApi.confirm(entry.entryId)
      setNotice(
        `Confirmed reserved restock slot for ${entry.productName} (${entry.productSize})! Your unit is secured.`
      )
      reloadMyEntries()
      reloadDrops()
    } catch (err) {
      setActionDenied(err)
    } finally {
      setBusyEntryId(null)
    }
  }

  const handleConfirmLeave = async () => {
    if (!leaveTarget) return
    setLeaveSaving(true)
    setLeaveError(null)
    try {
      await waitlistApi.leave(leaveTarget.entryId)
      const wasNotified = leaveTarget.status === 'Notified'
      const productLabel = `${leaveTarget.productName} (${leaveTarget.productSize})`
      setLeaveTarget(null)
      setActionDenied(null)
      setNotice(
        wasNotified
          ? `Left waitlist for ${productLabel}. Your reserved slot has been passed immediately to the next FIFO customer.`
          : `Left waitlist queue for ${productLabel}.`
      )
      reloadMyEntries()
      reloadDrops()
    } catch (err) {
      setLeaveError(err)
    } finally {
      setLeaveSaving(false)
    }
  }

  const handleJoinWaitlist = async (product) => {
    setJoiningProductId(product.productId)
    setActionDenied(null)
    setNotice('')
    try {
      const created = await waitlistApi.join(product.productId)
      const norm = normalizeEntry(created)
      setNotice(
        `Joined waitlist for ${product.name} (${product.size}) at FIFO queue position #${norm.queuePosition}.`
      )
      reloadMyEntries()
      reloadDrops()
    } catch (err) {
      setActionDenied(err)
    } finally {
      setJoiningProductId(null)
    }
  }

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('')
    setDateFilter('')
    setPage(0)
  }

  const hasFilters = Boolean(search || statusFilter || dateFilter)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Module 3 · Restock Drops</span>
          <h1 className="page-title">Product Waitlist</h1>
          <p className="page-subtitle">
            Monitor your FIFO queue standing, claim notified drops within 24 hours, or join sold-out
            InaThai gear queues.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              reloadMyEntries()
              reloadDrops()
            }}
            disabled={entriesLoading || oosLoading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setActiveTab('join')}
          >
            <Plus size={17} aria-hidden="true" />
            <span>Join Out-of-Stock Waitlist</span>
          </button>
        </div>
      </header>

      {/* Actionable Alert if Customer has Notified Claims */}
      {notifiedEntriesCount > 0 ? (
        <div className="alert-banner alert-banner--magenta" role="status">
          <BellRing size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>
            <strong>Restock Slot Ready!</strong> You have{' '}
            <span className="tabular">{notifiedEntriesCount}</span> notified waitlist{' '}
            {notifiedEntriesCount === 1 ? 'entry' : 'entries'} waiting for your confirmation. Confirm
            before the 24-hour timer expires or your unit automatically passes to the next rider in
            line.
          </span>
        </div>
      ) : null}

      {actionDenied ? (
        <DeniedBanner error={actionDenied} onDismiss={() => setActionDenied(null)} />
      ) : null}

      {notice ? (
        <div className="alert-banner alert-banner--success ops-notice-banner" role="status">
          <div className="ops-notice-banner__content">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            className="ops-notice-close"
            onClick={() => setNotice('')}
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="ops-tabs" role="tablist" aria-label="Waitlist sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mine'}
          className={`ops-tab ${activeTab === 'mine' ? 'ops-tab--active' : ''}`}
          onClick={() => setActiveTab('mine')}
        >
          <ListOrdered size={16} aria-hidden="true" />
          <span>My Waitlist</span>
          <span className="ops-tab__count">{entriesData.totalElements}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'join'}
          className={`ops-tab ${activeTab === 'join' ? 'ops-tab--active' : ''}`}
          onClick={() => setActiveTab('join')}
        >
          <Package size={16} aria-hidden="true" />
          <span>Join Out-of-Stock</span>
          <span className="ops-tab__count">{oosProducts.length}</span>
        </button>
      </div>

      {/* TAB 1: MY WAITLIST ENTRIES */}
      {activeTab === 'mine' ? (
        <div className="stack-md" role="tabpanel">
          <section className="filter-bar" aria-label="Filter my waitlist entries">
            <div className="filter-group filter-group--search">
              <label htmlFor="my-wl-search" className="filter-label">
                Product Name
              </label>
              <div className="input-with-addon">
                <input
                  id="my-wl-search"
                  type="search"
                  className="form-input"
                  placeholder="Search product name..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(0)
                  }}
                />
                <span
                  className="input-addon-btn"
                  aria-hidden="true"
                  style={{ pointerEvents: 'none' }}
                >
                  <Search size={16} />
                </span>
              </div>
            </div>

            <div className="filter-group">
              <label htmlFor="my-wl-status" className="filter-label">
                Status
              </label>
              <select
                id="my-wl-status"
                className="form-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All Statuses</option>
                <option value="Waiting">Waiting</option>
                <option value="Notified">Notified</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Expired">Expired</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="my-wl-date" className="filter-label">
                Joined Date (PHT)
              </label>
              <input
                id="my-wl-date"
                type="date"
                className="form-input"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value)
                  setPage(0)
                }}
              />
            </div>

            {hasFilters ? (
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </section>

          {entriesLoading && entriesData.content.length === 0 ? (
            <LoadingState label="Loading your waitlist entries..." />
          ) : entriesError ? (
            <ErrorState
              error={entriesError}
              title="Could not load your waitlist"
              onRetry={reloadMyEntries}
            />
          ) : entriesData.content.length === 0 ? (
            <EmptyState
              icon={ListOrdered}
              title="No waitlist entries found"
              description={
                hasFilters
                  ? 'No entries match your current product, status, or date filter.'
                  : 'You are not currently queued for any out-of-stock products.'
              }
              action={
                hasFilters ? (
                  <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                    Clear Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setActiveTab('join')}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>Browse Out-of-Stock Items</span>
                  </button>
                )
              }
            />
          ) : (
            <>
              <div className="stack-md">
                {entriesData.content.map((entry) => {
                  const isNotified = entry.status === 'Notified'
                  const isWaiting = entry.status === 'Waiting'
                  const isConfirmed = entry.status === 'Confirmed'
                  const isBusy = busyEntryId === entry.entryId

                  return (
                    <article
                      key={entry.entryId}
                      className={`ops-waitlist-card ${
                        isNotified
                          ? 'ops-waitlist-card--notified'
                          : isConfirmed
                            ? 'ops-waitlist-card--confirmed'
                            : ''
                      }`.trim()}
                    >
                      <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
                        <div className="cluster" style={{ gap: 12 }}>
                          <span
                            className={`queue-rank-badge ${
                              isNotified ? 'queue-rank-badge--notified' : ''
                            }`.trim()}
                            title="FIFO Queue Position"
                          >
                            <span>#{entry.queuePosition}</span>
                          </span>
                          <div className="stack-xs">
                            <div className="cluster" style={{ gap: 8 }}>
                              <h3 className="font-display">{entry.productName}</h3>
                              <SizeTag size={entry.productSize} />
                            </div>
                            <div className="text-xs text-muted tabular">
                              Joined {formatManilaDateTime(entry.createdAt)}
                              {entry.batchId ? ` · Batch #${entry.batchId}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="cluster" style={{ gap: 8 }}>
                          <StatusChip status={entry.status} />
                        </div>
                      </div>

                      {isNotified && entry.claimExpiresAt ? (
                        <div
                          className="cluster-between"
                          style={{
                            padding: '12px 14px',
                            borderRadius: 'var(--radius-input)',
                            backgroundColor: 'var(--bg-inset)',
                            border: '1px solid var(--border-line)',
                          }}
                        >
                          <div className="stack-xs">
                            <div className="text-xs text-muted uppercase">
                              24-Hour Claim Window
                            </div>
                            <div className="text-sm text-secondary tabular">
                              Notified: {formatManilaDateTime(entry.notifiedAt)} · Expires:{' '}
                              {formatManilaDateTime(entry.claimExpiresAt)}
                            </div>
                          </div>
                          <LiveClaimCountdown expiresAt={entry.claimExpiresAt} nowMs={nowMs} />
                        </div>
                      ) : entry.notifiedAt ? (
                        <div className="text-xs text-muted tabular">
                          Notified: {formatManilaDateTime(entry.notifiedAt)}
                        </div>
                      ) : null}

                      {isNotified || isWaiting ? (
                        <div
                          className="ops-action-row"
                          style={{ paddingTop: 10, borderTop: '1px solid var(--border-line)' }}
                        >
                          {isNotified ? (
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={isBusy}
                              onClick={() => handleConfirmSlot(entry)}
                            >
                              <BadgeCheck size={17} aria-hidden="true" />
                              <span>{isBusy ? 'Confirming...' : 'Confirm Reserved Slot'}</span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={isBusy}
                            onClick={() => {
                              setLeaveTarget(entry)
                              setLeaveError(null)
                            }}
                          >
                            <LogOut size={16} aria-hidden="true" />
                            <span>Leave Waitlist</span>
                          </button>
                        </div>
                      ) : null}
                    </article>
                  )
                })}
              </div>

              <Pagination
                page={entriesData.page}
                totalPages={entriesData.totalPages}
                totalElements={entriesData.totalElements}
                pageSize={entriesData.size}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      ) : (
        /* TAB 2: JOIN OUT-OF-STOCK WAITLIST */
        <div className="stack-md" role="tabpanel">
          <section className="filter-bar" aria-label="Filter out-of-stock products">
            <div className="filter-group filter-group--search">
              <label htmlFor="drop-search" className="filter-label">
                Search Gear
              </label>
              <div className="input-with-addon">
                <input
                  id="drop-search"
                  type="search"
                  className="form-input"
                  placeholder="Search jacket, jersey, size..."
                  value={dropSearch}
                  onChange={(e) => setDropSearch(e.target.value)}
                />
                <span
                  className="input-addon-btn"
                  aria-hidden="true"
                  style={{ pointerEvents: 'none' }}
                >
                  <Search size={16} />
                </span>
              </div>
            </div>

            <label
              htmlFor="drop-include-instock"
              className={`ops-checkbox-pill ${
                includeInStockDrops ? 'ops-checkbox-pill--checked' : ''
              }`}
            >
              <input
                id="drop-include-instock"
                type="checkbox"
                checked={includeInStockDrops}
                onChange={(e) => setIncludeInStockDrops(e.target.checked)}
              />
              <span>Show all items (incl. In Stock)</span>
            </label>
          </section>

          {oosLoading && oosProducts.length === 0 ? (
            <LoadingState label="Loading out-of-stock drops..." />
          ) : oosError ? (
            <ErrorState
              error={oosError}
              title="Could not load out-of-stock items"
              onRetry={reloadDrops}
            />
          ) : filteredDrops.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No out-of-stock items right now"
              description="All active InaThai products are currently in stock, or try clearing your search."
            />
          ) : (
            <div className="ops-drops-grid">
              {filteredDrops.map((product) => {
                const isFull = product.activeWaitlistCount >= product.maxWaitlistCapacity
                const isOutOfStock = product.availabilityStatus === 'Out of Stock'
                const myEntry = activeProductEntryMap.get(product.productId)
                const fillPct =
                  product.maxWaitlistCapacity > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (product.activeWaitlistCount / product.maxWaitlistCapacity) * 100
                        )
                      )
                    : 0
                const isJoining = joiningProductId === product.productId

                return (
                  <article
                    key={product.productId}
                    className={`slot-card ops-slot-card ${
                      isFull || !product.isActive ? 'slot-card--closed' : 'slot-card--magenta'
                    }`}
                  >
                    <div className="stack-sm">
                      <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
                        <div className="stack-xs">
                          <h3 className="font-display">{product.name}</h3>
                          <div className="cluster" style={{ gap: 8 }}>
                            <SizeTag size={product.size} />
                            <CurrencyValue
                              amount={product.price}
                              className="font-bold text-yellow"
                            />
                          </div>
                        </div>
                        <StatusChip
                          status={product.isActive ? product.availabilityStatus : 'Inactive'}
                        />
                      </div>

                      <div className="capacity-meter">
                        <div className="capacity-meter__header tabular">
                          <span className="text-secondary">Queue Occupancy</span>
                          <span className={`font-bold ${isFull ? 'text-red' : 'text-magenta'}`}>
                            {product.activeWaitlistCount} / {product.maxWaitlistCapacity}{' '}
                            {isFull ? '· FULL' : 'queued'}
                          </span>
                        </div>
                        <div className="capacity-meter__track">
                          <div
                            className={`capacity-meter__fill ${
                              isFull
                                ? 'capacity-meter__fill--full'
                                : fillPct >= 60
                                  ? 'capacity-meter__fill--warn'
                                  : 'capacity-meter__fill--good'
                            }`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>

                      {myEntry ? (
                        <div className="text-xs text-yellow font-semibold tabular">
                          You are already in this queue (#{myEntry.queuePosition} ·{' '}
                          {myEntry.status})
                        </div>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      className={`btn btn-block ${
                        isOutOfStock && product.isActive && !isFull && !myEntry
                          ? 'btn-primary'
                          : 'btn-secondary'
                      }`}
                      disabled={joiningProductId !== null}
                      onClick={() => handleJoinWaitlist(product)}
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>
                        {isJoining
                          ? 'Joining Queue...'
                          : myEntry
                            ? `Already #${myEntry.queuePosition} (Re-test Join)`
                            : isFull
                              ? 'Queue Full (Attempt Join)'
                              : !isOutOfStock
                                ? 'In Stock (Attempt Join)'
                                : 'Join Waitlist'}
                      </span>
                    </button>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Leave Waitlist Confirmation Modal */}
      <Modal
        open={Boolean(leaveTarget)}
        onClose={() => !leaveSaving && setLeaveTarget(null)}
        title="Leave Waitlist Queue"
        subtitle={
          leaveTarget
            ? `${leaveTarget.productName} (${leaveTarget.productSize}) · Queue #${leaveTarget.queuePosition}`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={leaveSaving}
              onClick={() => setLeaveTarget(null)}
            >
              Stay in Queue
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={leaveSaving}
              onClick={handleConfirmLeave}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>{leaveSaving ? 'Leaving...' : 'Confirm Leave'}</span>
            </button>
          </>
        }
      >
        {leaveTarget ? (
          <div className="stack-md">
            {leaveError ? (
              <DeniedBanner error={leaveError} onDismiss={() => setLeaveError(null)} />
            ) : null}

            {leaveTarget.status === 'Notified' ? (
              <div className="alert-banner alert-banner--warning" role="status">
                <AlertTriangle
                  size={18}
                  style={{ flexShrink: 0, marginTop: 2 }}
                  aria-hidden="true"
                />
                <span>
                  <strong>Immediate Reassignment:</strong> Because your slot is already{' '}
                  <strong>Notified</strong>, leaving now will forfeit your 24-hour reservation and
                  immediately pass the restock slot to the next FIFO customer in line.
                </span>
              </div>
            ) : (
              <p className="text-secondary">
                Are you sure you want to leave the FIFO waitlist for{' '}
                <strong>{leaveTarget.productName}</strong>? Remaining queued customers will shift
                up automatically.
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

/* ==========================================================================
   STORE MANAGER VIEW — Waitlist Queue + Restock Batches + Expiration Check
   ========================================================================== */

function ManagerWaitlistView({ nowMs }) {
  const [activeTab, setActiveTab] = useState('queue') // 'queue' | 'batches'

  // Products list for dropdowns & trigger batch modal
  const [products, setProducts] = useState([])
  const [productsLoading, setProductsLoading] = useState(true)

  // Queue tab filters & data
  const [qProductId, setQProductId] = useState('')
  const [qSearch, setQSearch] = useState('')
  const [qStatus, setQStatus] = useState('')
  const [qDate, setQDate] = useState('')
  const [qPage, setQPage] = useState(0)
  const [queueData, setQueueData] = useState({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [queueLoading, setQueueLoading] = useState(true)
  const [queueError, setQueueError] = useState(null)

  // Batches tab filters & data
  const [bProductId, setBProductId] = useState('')
  const [bSearch, setBSearch] = useState('')
  const [bDate, setBDate] = useState('')
  const [bPage, setBPage] = useState(0)
  const [batchesData, setBatchesData] = useState({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [batchesLoading, setBatchesLoading] = useState(true)
  const [batchesError, setBatchesError] = useState(null)

  // Global manager actions feedback
  const [actionError, setActionError] = useState(null)
  const [notice, setNotice] = useState('')
  const [batchSummary, setBatchSummary] = useState(null)
  const [runningExpirations, setRunningExpirations] = useState(false)

  // Trigger Restock Batch modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false)
  const [batchForm, setBatchForm] = useState({ productId: '', allocatedUnits: '2' })
  const [batchTouched, setBatchTouched] = useState({})
  const [batchSaving, setBatchSaving] = useState(false)
  const [batchModalError, setBatchModalError] = useState(null)

  const [productsReloadKey, setProductsReloadKey] = useState(0)
  const [queueReloadKey, setQueueReloadKey] = useState(0)
  const [batchesReloadKey, setBatchesReloadKey] = useState(0)

  const reloadProducts = useCallback(() => {
    setProductsLoading(true)
    setProductsReloadKey((k) => k + 1)
  }, [])

  const reloadQueue = useCallback(() => {
    setQueueLoading(true)
    setQueueReloadKey((k) => k + 1)
  }, [])

  const reloadBatches = useCallback(() => {
    setBatchesLoading(true)
    setBatchesReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    productsApi
      .list({ pageSize: 100 })
      .then((data) => {
        if (!cancelled) {
          const list = Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : []
          setProducts(list.map(normalizeProduct))
        }
      })
      .catch(() => {
        // Non-fatal; dropdown stays empty
      })
      .finally(() => {
        if (!cancelled) setProductsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [productsReloadKey])

  useEffect(() => {
    let cancelled = false
    const params = { page: qPage, pageSize: PAGE_SIZE }
    if (qProductId) params.productId = qProductId
    if (qSearch.trim()) params.search = qSearch.trim()
    if (qStatus) params.status = qStatus
    if (qDate) params.date = qDate

    waitlistApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setQueueData(normalizePage(data, normalizeEntry, qPage))
          setQueueError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setQueueError(err)
      })
      .finally(() => {
        if (!cancelled) setQueueLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [qPage, qProductId, qSearch, qStatus, qDate, queueReloadKey])

  useEffect(() => {
    let cancelled = false
    const params = { page: bPage, pageSize: PAGE_SIZE }
    if (bProductId) params.productId = bProductId
    if (bSearch.trim()) params.search = bSearch.trim()
    if (bDate) params.date = bDate

    waitlistBatchesApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setBatchesData(normalizePage(data, normalizeBatch, bPage))
          setBatchesError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setBatchesError(err)
      })
      .finally(() => {
        if (!cancelled) setBatchesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [bPage, bProductId, bSearch, bDate, batchesReloadKey])

  const handleProcessExpirations = async () => {
    setRunningExpirations(true)
    setActionError(null)
    setNotice('')
    setBatchSummary(null)
    try {
      const res = await waitlistApi.processExpirations()
      const expired = Number(res?.expiredCount ?? res?.expired ?? 0)
      const reassigned = Number(
        res?.reassignedCount ?? res?.reassigned ?? res?.notifiedCount ?? 0
      )
      setNotice(
        res?.message ||
          `24-hour expiration check complete: ${expired} expired ${
            expired === 1 ? 'claim' : 'claims'
          }, ${reassigned} FIFO ${reassigned === 1 ? 'slot' : 'slots'} reassigned.`
      )
      reloadQueue()
      reloadBatches()
      reloadProducts()
    } catch (err) {
      setActionError(err)
    } finally {
      setRunningExpirations(false)
    }
  }

  const openTriggerBatchModal = () => {
    const defaultProduct =
      products.find((p) => p.isActive && p.activeWaitlistCount > 0) ||
      products.find((p) => p.isActive && p.availabilityStatus === 'Out of Stock') ||
      products[0]
    setBatchForm({
      productId: defaultProduct ? String(defaultProduct.productId) : '',
      allocatedUnits: '2',
    })
    setBatchTouched({})
    setBatchModalError(null)
    setBatchModalOpen(true)
  }

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.productId) === String(batchForm.productId)) || null,
    [products, batchForm.productId]
  )

  const validateBatch = (values = batchForm) => {
    const requiredErrors = {}
    const ruleWarnings = {}
    if (!values.productId) {
      requiredErrors.productId = 'Select a product to restock.'
    }
    const units = Number(values.allocatedUnits)
    if (values.allocatedUnits === '' || !Number.isFinite(units)) {
      requiredErrors.allocatedUnits = 'Allocated units is required.'
    } else if (!Number.isInteger(units) || units < 1) {
      ruleWarnings.allocatedUnits =
        'Allocated units must be at least 1. Submitting will be denied by the server.'
    }
    if (selectedProduct && !selectedProduct.isActive) {
      ruleWarnings.productId =
        'This product is Inactive. Submitting a restock batch will be denied by server policy.'
    }
    return { requiredErrors, ruleWarnings }
  }

  const batchValidation = validateBatch()

  const handleBatchSubmit = async (event) => {
    event.preventDefault()
    setBatchTouched({ productId: true, allocatedUnits: true })
    setBatchModalError(null)

    const { requiredErrors } = validateBatch()
    if (Object.keys(requiredErrors).length > 0) return

    setBatchSaving(true)
    try {
      const res = await waitlistBatchesApi.create({
        productId: Number(batchForm.productId),
        allocatedUnits: Number(batchForm.allocatedUnits),
      })
      const batch = normalizeBatch(res)
      setBatchModalOpen(false)
      setActionError(null)
      setNotice('')
      setBatchSummary(batch)
      setQPage(0)
      setBPage(0)
      reloadQueue()
      reloadBatches()
      reloadProducts()
    } catch (err) {
      setBatchModalError(err)
    } finally {
      setBatchSaving(false)
    }
  }

  const resetQueueFilters = () => {
    setQProductId('')
    setQSearch('')
    setQStatus('')
    setQDate('')
    setQPage(0)
  }

  const resetBatchFilters = () => {
    setBProductId('')
    setBSearch('')
    setBDate('')
    setBPage(0)
  }

  const hasQueueFilters = Boolean(qProductId || qSearch || qStatus || qDate)
  const hasBatchFilters = Boolean(bProductId || bSearch || bDate)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Module 3 · FIFO Restock Operations</span>
          <h1 className="page-title">Waitlist &amp; Restock Batches</h1>
          <p className="page-subtitle">
            Monitor customer waitlist queues, trigger FIFO restock allocations, and process 24-hour
            claim expirations.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={runningExpirations}
            onClick={handleProcessExpirations}
          >
            <Clock size={16} aria-hidden="true" />
            <span>
              {runningExpirations ? 'Checking...' : 'Run 24h Expiration Check'}
            </span>
          </button>
          <button type="button" className="btn btn-primary" onClick={openTriggerBatchModal}>
            <Zap size={16} aria-hidden="true" />
            <span>Trigger Restock Batch</span>
          </button>
        </div>
      </header>

      {actionError ? (
        <DeniedBanner error={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      {notice ? (
        <div className="alert-banner alert-banner--success ops-notice-banner" role="status">
          <div className="ops-notice-banner__content">
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            className="ops-notice-close"
            onClick={() => setNotice('')}
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Triggered Batch Summary Callout */}
      {batchSummary ? (
        <div className="alert-banner alert-banner--success ops-notice-banner" role="status">
          <div className="ops-notice-banner__content">
            <Zap size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div className="stack-xs">
              <strong>
                Restock Batch #{batchSummary.batchId} Triggered — {batchSummary.productName} (
                {batchSummary.productSize})
              </strong>
              <span className="text-sm tabular">
                Allocated <strong>{batchSummary.allocatedUnits}</strong> unit(s) · Notified{' '}
                <strong>{batchSummary.notifiedCount}</strong> FIFO customer(s) with a 24-hour claim
                window.
              </span>
              {batchSummary.notifiedEntries.length > 0 ? (
                <div className="cluster" style={{ gap: 6, marginTop: 4 }}>
                  {batchSummary.notifiedEntries.map((ne, idx) => {
                    const entry = normalizeEntry(ne)
                    return (
                      <span
                        key={entry.entryId ?? idx}
                        className="status-chip status-chip--magenta tabular"
                      >
                        #{entry.queuePosition} {entry.customerName}
                      </span>
                    )
                  })}
                </div>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            className="ops-notice-close"
            onClick={() => setBatchSummary(null)}
            aria-label="Dismiss summary"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="ops-tabs" role="tablist" aria-label="Manager waitlist tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'queue'}
          className={`ops-tab ${activeTab === 'queue' ? 'ops-tab--active' : ''}`}
          onClick={() => setActiveTab('queue')}
        >
          <ListOrdered size={16} aria-hidden="true" />
          <span>Waitlist Queue</span>
          <span className="ops-tab__count">{queueData.totalElements}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'batches'}
          className={`ops-tab ${activeTab === 'batches' ? 'ops-tab--active' : ''}`}
          onClick={() => setActiveTab('batches')}
        >
          <Layers size={16} aria-hidden="true" />
          <span>Restock Batches</span>
          <span className="ops-tab__count">{batchesData.totalElements}</span>
        </button>
      </div>

      {/* TAB 1: WAITLIST QUEUE */}
      {activeTab === 'queue' ? (
        <div className="stack-md" role="tabpanel">
          <section className="filter-bar" aria-label="Filter waitlist queue">
            <div className="filter-group">
              <label htmlFor="mgr-q-product" className="filter-label">
                Product
              </label>
              <select
                id="mgr-q-product"
                className="form-select"
                value={qProductId}
                onChange={(e) => {
                  setQProductId(e.target.value)
                  setQPage(0)
                }}
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.name} ({p.size})
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group filter-group--search">
              <label htmlFor="mgr-q-search" className="filter-label">
                Customer or Product
              </label>
              <input
                id="mgr-q-search"
                type="search"
                className="form-input"
                placeholder="Search customer name, email, or product..."
                value={qSearch}
                onChange={(e) => {
                  setQSearch(e.target.value)
                  setQPage(0)
                }}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="mgr-q-status" className="filter-label">
                Status
              </label>
              <select
                id="mgr-q-status"
                className="form-select"
                value={qStatus}
                onChange={(e) => {
                  setQStatus(e.target.value)
                  setQPage(0)
                }}
              >
                <option value="">All Statuses</option>
                <option value="Waiting">Waiting</option>
                <option value="Notified">Notified</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Expired">Expired</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="mgr-q-date" className="filter-label">
                Joined Date (PHT)
              </label>
              <input
                id="mgr-q-date"
                type="date"
                className="form-input"
                value={qDate}
                onChange={(e) => {
                  setQDate(e.target.value)
                  setQPage(0)
                }}
              />
            </div>

            {hasQueueFilters ? (
              <button type="button" className="btn btn-secondary" onClick={resetQueueFilters}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={reloadQueue}
              disabled={queueLoading}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </section>

          {queueLoading && queueData.content.length === 0 ? (
            <LoadingState label="Loading FIFO waitlist queue..." />
          ) : queueError ? (
            <ErrorState
              error={queueError}
              title="Could not load waitlist queue"
              onRetry={reloadQueue}
            />
          ) : queueData.content.length === 0 ? (
            <EmptyState
              icon={ListOrdered}
              title="No waitlist entries found"
              description={
                hasQueueFilters
                  ? 'No entries match your current product, status, or search filter.'
                  : 'Customers joining out-of-stock queues will appear here in FIFO order.'
              }
              action={
                hasQueueFilters ? (
                  <button type="button" className="btn btn-secondary" onClick={resetQueueFilters}>
                    Clear Filters
                  </button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="ops-desktop-table table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Queue #</th>
                      <th>Customer</th>
                      <th>Product</th>
                      <th className="num">Batch</th>
                      <th>Status</th>
                      <th>24h Claim Timer</th>
                      <th className="num">Joined (PHT)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queueData.content.map((entry) => (
                      <tr key={entry.entryId}>
                        <td>
                          <span
                            className={`queue-rank-badge ${
                              entry.status === 'Notified' ? 'queue-rank-badge--notified' : ''
                            }`.trim()}
                          >
                            <span>#{entry.queuePosition}</span>
                          </span>
                        </td>
                        <td>
                          <div className="font-semibold">{entry.customerName}</div>
                          {entry.customerEmail ? (
                            <div className="text-xs text-muted">{entry.customerEmail}</div>
                          ) : null}
                        </td>
                        <td>
                          <div className="cluster" style={{ gap: 8 }}>
                            <span className="font-semibold">{entry.productName}</span>
                            <SizeTag size={entry.productSize} />
                          </div>
                        </td>
                        <td className="num tabular text-sm">
                          {entry.batchId ? `#${entry.batchId}` : '—'}
                        </td>
                        <td>
                          <StatusChip status={entry.status} />
                        </td>
                        <td>
                          {entry.status === 'Notified' && entry.claimExpiresAt ? (
                            <LiveClaimCountdown expiresAt={entry.claimExpiresAt} nowMs={nowMs} />
                          ) : entry.notifiedAt ? (
                            <span className="text-xs text-muted tabular">
                              Notified {formatManilaDateTime(entry.notifiedAt)}
                            </span>
                          ) : (
                            <span className="text-muted text-sm">—</span>
                          )}
                        </td>
                        <td className="num text-sm text-muted">
                          {formatManilaDateTime(entry.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ops-mobile-cards">
                {queueData.content.map((entry) => (
                  <article
                    key={entry.entryId}
                    className={`ops-waitlist-card ${
                      entry.status === 'Notified' ? 'ops-waitlist-card--notified' : ''
                    }`.trim()}
                  >
                    <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
                      <div className="cluster" style={{ gap: 10 }}>
                        <span
                          className={`queue-rank-badge ${
                            entry.status === 'Notified' ? 'queue-rank-badge--notified' : ''
                          }`.trim()}
                        >
                          <span>#{entry.queuePosition}</span>
                        </span>
                        <div>
                          <div className="font-semibold">{entry.customerName}</div>
                          {entry.customerEmail ? (
                            <div className="text-xs text-muted">{entry.customerEmail}</div>
                          ) : null}
                        </div>
                      </div>
                      <StatusChip status={entry.status} />
                    </div>

                    <div className="cluster" style={{ gap: 8 }}>
                      <span className="font-semibold">{entry.productName}</span>
                      <SizeTag size={entry.productSize} />
                      {entry.batchId ? (
                        <span className="text-xs text-muted tabular">Batch #{entry.batchId}</span>
                      ) : null}
                    </div>

                    {entry.status === 'Notified' && entry.claimExpiresAt ? (
                      <div>
                        <LiveClaimCountdown expiresAt={entry.claimExpiresAt} nowMs={nowMs} />
                      </div>
                    ) : null}

                    <div className="text-xs text-muted tabular">
                      Joined {formatManilaDateTime(entry.createdAt)}
                    </div>
                  </article>
                ))}
              </div>

              <Pagination
                page={queueData.page}
                totalPages={queueData.totalPages}
                totalElements={queueData.totalElements}
                pageSize={queueData.size}
                onPageChange={setQPage}
              />
            </>
          )}
        </div>
      ) : (
        /* TAB 2: RESTOCK BATCHES */
        <div className="stack-md" role="tabpanel">
          <section className="filter-bar" aria-label="Filter restock batches">
            <div className="filter-group">
              <label htmlFor="mgr-b-product" className="filter-label">
                Product
              </label>
              <select
                id="mgr-b-product"
                className="form-select"
                value={bProductId}
                onChange={(e) => {
                  setBProductId(e.target.value)
                  setBPage(0)
                }}
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.name} ({p.size})
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group filter-group--search">
              <label htmlFor="mgr-b-search" className="filter-label">
                Search
              </label>
              <input
                id="mgr-b-search"
                type="search"
                className="form-input"
                placeholder="Search product or manager name..."
                value={bSearch}
                onChange={(e) => {
                  setBSearch(e.target.value)
                  setBPage(0)
                }}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="mgr-b-date" className="filter-label">
                Date (PHT)
              </label>
              <input
                id="mgr-b-date"
                type="date"
                className="form-input"
                value={bDate}
                onChange={(e) => {
                  setBDate(e.target.value)
                  setBPage(0)
                }}
              />
            </div>

            {hasBatchFilters ? (
              <button type="button" className="btn btn-secondary" onClick={resetBatchFilters}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={reloadBatches}
              disabled={batchesLoading}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </section>

          {batchesLoading && batchesData.content.length === 0 ? (
            <LoadingState label="Loading restock batch history..." />
          ) : batchesError ? (
            <ErrorState
              error={batchesError}
              title="Could not load restock batches"
              onRetry={reloadBatches}
            />
          ) : batchesData.content.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No restock batches recorded"
              description={
                hasBatchFilters
                  ? 'No restock batches match your selected product or date filter.'
                  : 'Trigger a restock batch to notify waiting FIFO customers for out-of-stock gear.'
              }
              action={
                hasBatchFilters ? (
                  <button type="button" className="btn btn-secondary" onClick={resetBatchFilters}>
                    Clear Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={openTriggerBatchModal}
                  >
                    <Zap size={16} aria-hidden="true" />
                    <span>Trigger Restock Batch</span>
                  </button>
                )
              }
            />
          ) : (
            <>
              <div className="ops-desktop-table table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Batch ID</th>
                      <th>Product</th>
                      <th className="num">Allocated Units</th>
                      <th>Notified / Confirmed / Expired</th>
                      <th>Triggered By</th>
                      <th className="num">Timestamp (PHT)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchesData.content.map((batch) => (
                      <tr key={batch.batchId}>
                        <td className="font-display font-bold tabular text-yellow">
                          #{batch.batchId}
                        </td>
                        <td>
                          <div className="cluster" style={{ gap: 8 }}>
                            <span className="font-semibold">{batch.productName}</span>
                            <SizeTag size={batch.productSize} />
                          </div>
                        </td>
                        <td className="num font-bold tabular">{batch.allocatedUnits}</td>
                        <td>
                          <div className="batch-metrics">
                            <span className="batch-metric batch-metric--magenta">
                              Notified: <strong>{batch.notifiedCount}</strong>
                            </span>
                            <span className="batch-metric batch-metric--green">
                              Confirmed: <strong>{batch.confirmedCount}</strong>
                            </span>
                            <span className="batch-metric batch-metric--red">
                              Expired: <strong>{batch.expiredCount}</strong>
                            </span>
                          </div>
                        </td>
                        <td className="text-secondary">{batch.triggeredByName}</td>
                        <td className="num text-sm text-muted">
                          {formatManilaDateTime(batch.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ops-mobile-cards">
                {batchesData.content.map((batch) => (
                  <article key={batch.batchId} className="slot-card ops-mobile-card">
                    <div className="cluster-between">
                      <span className="font-display font-bold tabular text-yellow">
                        Batch #{batch.batchId}
                      </span>
                      <span className="font-bold tabular">
                        {batch.allocatedUnits} unit{batch.allocatedUnits === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="cluster" style={{ gap: 8 }}>
                      <span className="font-semibold">{batch.productName}</span>
                      <SizeTag size={batch.productSize} />
                    </div>

                    <div className="batch-metrics" style={{ flexWrap: 'wrap' }}>
                      <span className="batch-metric batch-metric--magenta">
                        Notified: <strong>{batch.notifiedCount}</strong>
                      </span>
                      <span className="batch-metric batch-metric--green">
                        Confirmed: <strong>{batch.confirmedCount}</strong>
                      </span>
                      <span className="batch-metric batch-metric--red">
                        Expired: <strong>{batch.expiredCount}</strong>
                      </span>
                    </div>

                    <div className="ops-meta-row text-xs text-muted">
                      <span>By {batch.triggeredByName}</span>
                      <span className="tabular">{formatManilaDateTime(batch.createdAt)}</span>
                    </div>
                  </article>
                ))}
              </div>

              <Pagination
                page={batchesData.page}
                totalPages={batchesData.totalPages}
                totalElements={batchesData.totalElements}
                pageSize={batchesData.size}
                onPageChange={setBPage}
              />
            </>
          )}
        </div>
      )}

      {/* Trigger Restock Batch Modal */}
      <Modal
        open={batchModalOpen}
        onClose={() => !batchSaving && setBatchModalOpen(false)}
        title="Trigger Restock Batch"
        subtitle="Allocate incoming stock units to the oldest Waiting customers in FIFO order (24-hour claim window)."
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={batchSaving}
              onClick={() => setBatchModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="trigger-batch-form"
              className="btn btn-primary"
              disabled={batchSaving || productsLoading}
            >
              <Zap size={16} aria-hidden="true" />
              <span>{batchSaving ? 'Allocating...' : 'Trigger Batch'}</span>
            </button>
          </>
        }
      >
        <div className="stack-md">
          {batchModalError ? (
            <DeniedBanner
              error={batchModalError}
              onDismiss={() => setBatchModalError(null)}
            />
          ) : null}

          <form
            id="trigger-batch-form"
            className="form-grid"
            onSubmit={handleBatchSubmit}
            noValidate
          >
            <div className="form-field">
              <label htmlFor="batch-product" className="form-label">
                <span>
                  Target Product<span className="form-label-required">*</span>
                </span>
              </label>
              <select
                id="batch-product"
                className={`form-select ${
                  (batchTouched.productId && batchValidation.requiredErrors.productId) ||
                  batchValidation.ruleWarnings.productId ||
                  batchModalError?.fieldErrors?.productId
                    ? 'form-select--error'
                    : ''
                }`}
                value={batchForm.productId}
                onChange={(e) =>
                  setBatchForm((prev) => ({ ...prev, productId: e.target.value }))
                }
                onBlur={() => setBatchTouched((prev) => ({ ...prev, productId: true }))}
              >
                <option value="">Select a product...</option>
                {products.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.isActive ? '' : '[INACTIVE] '}
                    {p.name} ({p.size}) — Stock: {p.stockQuantity} · Queue:{' '}
                    {p.activeWaitlistCount}/{p.maxWaitlistCapacity}
                  </option>
                ))}
              </select>
              {batchTouched.productId && batchValidation.requiredErrors.productId ? (
                <span className="field-error" role="alert">
                  {batchValidation.requiredErrors.productId}
                </span>
              ) : batchValidation.ruleWarnings.productId ? (
                <span className="field-error" role="alert">
                  {batchValidation.ruleWarnings.productId}
                </span>
              ) : batchModalError?.fieldErrors?.productId ? (
                <span className="field-error" role="alert">
                  {batchModalError.fieldErrors.productId}
                </span>
              ) : null}
            </div>

            {selectedProduct ? (
              <div className="surface-card stack-xs" style={{ padding: 14 }}>
                <div className="cluster-between">
                  <div className="cluster" style={{ gap: 8 }}>
                    <span className="font-semibold">{selectedProduct.name}</span>
                    <SizeTag size={selectedProduct.size} />
                  </div>
                  <StatusChip
                    status={
                      selectedProduct.isActive ? selectedProduct.availabilityStatus : 'Inactive'
                    }
                  />
                </div>
                <div className="ops-meta-row text-sm">
                  <span className="text-muted">Current Stock</span>
                  <strong className="tabular">{selectedProduct.stockQuantity}</strong>
                </div>
                <div className="ops-meta-row text-sm">
                  <span className="text-muted">Active Waitlist Queue</span>
                  <strong className="tabular text-magenta">
                    {selectedProduct.activeWaitlistCount} / {selectedProduct.maxWaitlistCapacity}
                  </strong>
                </div>
              </div>
            ) : null}

            <div className="form-field">
              <label htmlFor="batch-units" className="form-label">
                <span>
                  Allocated Units<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="batch-units"
                type="number"
                min="1"
                step="1"
                className={`form-input tabular ${
                  (batchTouched.allocatedUnits &&
                    (batchValidation.requiredErrors.allocatedUnits ||
                      batchValidation.ruleWarnings.allocatedUnits)) ||
                  batchModalError?.fieldErrors?.allocatedUnits
                    ? 'form-input--error'
                    : ''
                }`}
                value={batchForm.allocatedUnits}
                onChange={(e) =>
                  setBatchForm((prev) => ({ ...prev, allocatedUnits: e.target.value }))
                }
                onBlur={() => setBatchTouched((prev) => ({ ...prev, allocatedUnits: true }))}
              />
              {batchTouched.allocatedUnits && batchValidation.requiredErrors.allocatedUnits ? (
                <span className="field-error" role="alert">
                  {batchValidation.requiredErrors.allocatedUnits}
                </span>
              ) : batchValidation.ruleWarnings.allocatedUnits ? (
                <span className="field-error" role="alert">
                  {batchValidation.ruleWarnings.allocatedUnits}
                </span>
              ) : batchModalError?.fieldErrors?.allocatedUnits ? (
                <span className="field-error" role="alert">
                  {batchModalError.fieldErrors.allocatedUnits}
                </span>
              ) : (
                <span className="field-hint">
                  Notifies up to this many Waiting customers in strict FIFO order and starts their
                  24-hour claim countdown.
                </span>
              )}
            </div>
          </form>
        </div>
      </Modal>
    </div>
  )
}

export default WaitlistPage
