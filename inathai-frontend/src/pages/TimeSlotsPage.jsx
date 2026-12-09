import { useCallback, useEffect, useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  LayoutGrid,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Table2,
  Unlock,
  Users,
  X,
} from 'lucide-react'
import { timeSlotsApi } from '../api/client'
import DeniedBanner from '../components/DeniedBanner'
import Modal from '../components/Modal'
import Pagination from '../components/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { formatManilaDate, formatTimeRange, parseManilaDate } from '../utils/format'
import '../features/ops/ops.css'

const PAGE_SIZE = 12

function getManilaDateIso(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 86400000)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(target)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return `${map.year}-${map.month}-${map.day}`
}

function normalizeSlot(raw) {
  const slotId = raw?.slotId ?? raw?.id
  const maxCapacity = Number(raw?.maxCapacity ?? 0)
  const bookedCount = Number(
    raw?.bookedCount ?? raw?.scheduledCount ?? raw?.bookedAppointments ?? 0
  )
  const remainingCapacity =
    raw?.remainingCapacity !== undefined && raw?.remainingCapacity !== null
      ? Number(raw.remainingCapacity)
      : Math.max(0, maxCapacity - bookedCount)
  const isClosed = Boolean(raw?.isClosed ?? raw?.closed ?? false)

  let isPast = Boolean(raw?.isPast ?? raw?.past ?? false)
  if (raw?.isPast === undefined && raw?.past === undefined && raw?.slotDate) {
    const timePart = raw?.startTime || '00:00:00'
    const parsed = parseManilaDate(`${raw.slotDate}T${timePart}`)
    if (parsed) {
      isPast = parsed.getTime() < Date.now()
    }
  }

  const isAvailable =
    raw?.isAvailable !== undefined
      ? Boolean(raw.isAvailable)
      : !isClosed && !isPast && remainingCapacity > 0

  const createdByName =
    raw?.createdByName ||
    (typeof raw?.createdBy === 'object' ? raw?.createdBy?.name : raw?.createdBy) ||
    'Store Manager'

  return {
    ...raw,
    slotId,
    slotDate: raw?.slotDate || '',
    startTime: raw?.startTime || '',
    endTime: raw?.endTime || '',
    maxCapacity,
    bookedCount,
    remainingCapacity,
    isClosed,
    isPast,
    isAvailable,
    createdByName,
  }
}

function normalizePage(data, fallbackPage) {
  if (Array.isArray(data)) {
    return {
      content: data.map(normalizeSlot),
      page: fallbackPage,
      size: PAGE_SIZE,
      totalElements: data.length,
      totalPages: 1,
    }
  }
  return {
    content: Array.isArray(data?.content) ? data.content.map(normalizeSlot) : [],
    page: Number(data?.page ?? fallbackPage),
    size: Number(data?.size ?? PAGE_SIZE),
    totalElements: Number(data?.totalElements ?? 0),
    totalPages: Math.max(1, Number(data?.totalPages ?? 1)),
  }
}

function getSlotStatusInfo(slot) {
  if (slot.isPast) {
    return { status: 'Expired', label: 'Past', cardClass: 'slot-card--closed ops-slot-card--past' }
  }
  if (slot.isClosed) {
    return { status: 'Closed', label: 'Closed', cardClass: 'slot-card--closed' }
  }
  if (slot.remainingCapacity <= 0) {
    return { status: 'Closed', label: 'Full', cardClass: 'ops-slot-card--full' }
  }
  if (slot.remainingCapacity <= 1) {
    return { status: 'Open', label: 'Open · Last Spot', cardClass: 'slot-card--magenta' }
  }
  return { status: 'Open', label: 'Open', cardClass: '' }
}

function getCapacityBarVariant(slot) {
  if (slot.isClosed || slot.isPast || slot.remainingCapacity <= 0) return 'capacity-meter__fill--full'
  const ratio = slot.maxCapacity > 0 ? slot.bookedCount / slot.maxCapacity : 0
  if (ratio >= 0.75) return 'capacity-meter__fill--warn'
  return 'capacity-meter__fill--good'
}

export function TimeSlotsPage() {
  // Filters & view state
  const [dateFilter, setDateFilter] = useState('')
  const [includePast, setIncludePast] = useState(false)
  const [availabilityFilter, setAvailabilityFilter] = useState('all') // 'all' | 'available' | 'unavailable'
  const [page, setPage] = useState(0)
  const [viewMode, setViewMode] = useState('cards') // 'cards' | 'table'

  // Data state
  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  // Feedback banners
  const [actionError, setActionError] = useState(null)
  const [notice, setNotice] = useState('')
  const [togglingId, setTogglingId] = useState(null)

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    slotDate: getManilaDateIso(1),
    startTime: '10:00',
    endTime: '12:00',
    maxCapacity: '3',
  })
  const [createTouched, setCreateTouched] = useState({})
  const [createSaving, setCreateSaving] = useState(false)
  const [createError, setCreateError] = useState(null)

  // Edit capacity modal state
  const [editSlot, setEditSlot] = useState(null)
  const [editForm, setEditForm] = useState({ maxCapacity: '1', isClosed: false })
  const [editTouched, setEditTouched] = useState({})
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState(null)

  const [reloadKey, setReloadKey] = useState(0)
  const triggerReload = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    const params = {
      page,
      pageSize: PAGE_SIZE,
      includePast,
    }
    if (dateFilter) params.date = dateFilter
    if (availabilityFilter === 'available') params.onlyAvailable = true

    timeSlotsApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setPageData(normalizePage(data, page))
          setLoadError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [page, includePast, dateFilter, availabilityFilter, reloadKey])

  const displayedSlots =
    availabilityFilter === 'unavailable'
      ? pageData.content.filter((s) => s.isClosed || s.isPast || s.remainingCapacity <= 0)
      : pageData.content

  // Summary counts for visible page
  const openCount = pageData.content.filter(
    (s) => !s.isClosed && !s.isPast && s.remainingCapacity > 0
  ).length
  const totalSeatsLeft = pageData.content.reduce(
    (sum, s) => sum + (!s.isClosed && !s.isPast ? s.remainingCapacity : 0),
    0
  )
  const totalBooked = pageData.content.reduce((sum, s) => sum + s.bookedCount, 0)

  // Create form validation
  const todayIso = getManilaDateIso(0)
  const validateCreate = (values = createForm) => {
    const requiredErrors = {}
    const ruleWarnings = {}

    if (!values.slotDate) {
      requiredErrors.slotDate = 'Slot date is required.'
    } else if (values.slotDate < todayIso) {
      ruleWarnings.slotDate =
        'Selected date is in the past. Submitting will be rejected by server policy.'
    }

    if (!values.startTime) {
      requiredErrors.startTime = 'Start time is required.'
    }
    if (!values.endTime) {
      requiredErrors.endTime = 'End time is required.'
    }
    if (values.startTime && values.endTime && values.endTime <= values.startTime) {
      ruleWarnings.endTime =
        'End time must be later than start time. Submitting will be rejected by server policy.'
    }

    const cap = Number(values.maxCapacity)
    if (values.maxCapacity === '' || !Number.isFinite(cap)) {
      requiredErrors.maxCapacity = 'Max capacity is required.'
    } else if (!Number.isInteger(cap) || cap < 1) {
      ruleWarnings.maxCapacity =
        'Max capacity must be a whole number of at least 1. Submitting will be rejected by server policy.'
    }

    return { requiredErrors, ruleWarnings }
  }

  const createValidation = validateCreate()

  const openCreateModal = () => {
    setCreateForm({
      slotDate: dateFilter || getManilaDateIso(1),
      startTime: '10:00',
      endTime: '12:00',
      maxCapacity: '3',
    })
    setCreateTouched({})
    setCreateError(null)
    setCreateOpen(true)
  }

  const handleCreateSubmit = async (event) => {
    event.preventDefault()
    setCreateTouched({ slotDate: true, startTime: true, endTime: true, maxCapacity: true })
    setCreateError(null)

    const { requiredErrors } = validateCreate()
    if (Object.keys(requiredErrors).length > 0) return

    setCreateSaving(true)
    try {
      const startTime =
        createForm.startTime.length === 5 ? `${createForm.startTime}:00` : createForm.startTime
      const endTime =
        createForm.endTime.length === 5 ? `${createForm.endTime}:00` : createForm.endTime

      const created = await timeSlotsApi.create({
        slotDate: createForm.slotDate,
        startTime,
        endTime,
        maxCapacity: Number(createForm.maxCapacity),
      })
      const norm = normalizeSlot(created)
      setCreateOpen(false)
      setActionError(null)
      setNotice(
        `Created time slot for ${formatManilaDate(norm.slotDate)} (${formatTimeRange(
          norm.startTime,
          norm.endTime
        )}) with capacity ${norm.maxCapacity}.`
      )
      setPage(0)
      triggerReload()
    } catch (err) {
      setCreateError(err)
    } finally {
      setCreateSaving(false)
    }
  }

  const openEditModal = (slot) => {
    setEditSlot(slot)
    setEditForm({
      maxCapacity: String(slot.maxCapacity),
      isClosed: Boolean(slot.isClosed),
    })
    setEditTouched({})
    setEditError(null)
  }

  const validateEdit = (values = editForm) => {
    const requiredErrors = {}
    const ruleWarnings = {}
    const cap = Number(values.maxCapacity)

    if (values.maxCapacity === '' || !Number.isFinite(cap)) {
      requiredErrors.maxCapacity = 'Max capacity is required.'
    } else if (!Number.isInteger(cap) || cap < 1) {
      ruleWarnings.maxCapacity = 'Max capacity must be at least 1.'
    } else if (editSlot && cap < editSlot.bookedCount) {
      ruleWarnings.maxCapacity = `Lowering capacity below ${editSlot.bookedCount} active scheduled booking(s) violates store policy and will be denied by the server.`
    }

    return { requiredErrors, ruleWarnings }
  }

  const editValidation = validateEdit()

  const handleEditSubmit = async (event) => {
    event.preventDefault()
    if (!editSlot) return
    setEditTouched({ maxCapacity: true })
    setEditError(null)

    const { requiredErrors } = validateEdit()
    if (Object.keys(requiredErrors).length > 0) return

    setEditSaving(true)
    try {
      const updated = await timeSlotsApi.update(editSlot.slotId, {
        maxCapacity: Number(editForm.maxCapacity),
        isClosed: Boolean(editForm.isClosed),
      })
      const norm = normalizeSlot(updated)
      setEditSlot(null)
      setActionError(null)
      setNotice(
        `Updated slot ${formatManilaDate(norm.slotDate)} (${formatTimeRange(
          norm.startTime,
          norm.endTime
        )}): capacity ${norm.maxCapacity}, status ${norm.isClosed ? 'Closed' : 'Open'}.`
      )
      triggerReload()
    } catch (err) {
      setEditError(err)
    } finally {
      setEditSaving(false)
    }
  }

  const handleToggleClose = async (slot) => {
    setTogglingId(slot.slotId)
    setActionError(null)
    setNotice('')
    try {
      const updated = await timeSlotsApi.toggleClose(slot.slotId)
      const norm = normalizeSlot(updated)
      setNotice(
        `${formatManilaDate(norm.slotDate)} (${formatTimeRange(
          norm.startTime,
          norm.endTime
        )}) is now ${norm.isClosed ? 'Closed to new bookings' : 'Open for bookings'}.`
      )
      triggerReload()
    } catch (err) {
      setActionError(err)
    } finally {
      setTogglingId(null)
    }
  }

  const handleClearFilters = () => {
    setDateFilter('')
    setIncludePast(false)
    setAvailabilityFilter('all')
    setPage(0)
  }

  const hasActiveFilters = Boolean(dateFilter || includePast || availabilityFilter !== 'all')

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Module 2 · Store Schedule</span>
          <h1 className="page-title">Store Time Slots</h1>
          <p className="page-subtitle">
            Manage Cebu City in-store fitting and pickup windows, seat capacities, and slot availability.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={triggerReload}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={17} aria-hidden="true" />
            <span>Create Time Slot</span>
          </button>
        </div>
      </header>

      {/* Live Quick Metrics */}
      <section className="ops-stats-strip" aria-label="Time slots summary">
        <div className="ops-stat-pill">
          <span className="ops-stat-pill__label">Matching Slots</span>
          <span className="ops-stat-pill__value">{pageData.totalElements}</span>
        </div>
        <div className="ops-stat-pill">
          <span className="ops-stat-pill__label">Open on Page</span>
          <span className="ops-stat-pill__value text-green">{openCount}</span>
        </div>
        <div className="ops-stat-pill">
          <span className="ops-stat-pill__label">Scheduled Bookings</span>
          <span className="ops-stat-pill__value text-magenta">{totalBooked}</span>
        </div>
        <div className="ops-stat-pill">
          <span className="ops-stat-pill__label">Remaining Seats</span>
          <span className="ops-stat-pill__value text-yellow">{totalSeatsLeft}</span>
        </div>
      </section>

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

      {/* Filter Bar */}
      <section className="filter-bar" aria-label="Filter store time slots">
        <div className="filter-group">
          <label htmlFor="ts-filter-date" className="filter-label">
            Slot Date (PHT)
          </label>
          <input
            id="ts-filter-date"
            type="date"
            className="form-input"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value)
              setPage(0)
            }}
          />
        </div>

        <div className="filter-group">
          <label htmlFor="ts-filter-availability" className="filter-label">
            Availability
          </label>
          <select
            id="ts-filter-availability"
            className="form-select"
            value={availabilityFilter}
            onChange={(e) => {
              setAvailabilityFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="all">All Slots</option>
            <option value="available">Open &amp; Available Only</option>
            <option value="unavailable">Closed / Full / Past</option>
          </select>
        </div>

        <label
          htmlFor="ts-filter-past"
          className={`ops-checkbox-pill ${includePast ? 'ops-checkbox-pill--checked' : ''}`}
        >
          <input
            id="ts-filter-past"
            type="checkbox"
            checked={includePast}
            onChange={(e) => {
              setIncludePast(e.target.checked)
              setPage(0)
            }}
          />
          <span>Include Past Slots</span>
        </label>

        {hasActiveFilters ? (
          <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
            <RotateCcw size={15} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : null}

        <div className="ops-view-toggle" role="group" aria-label="Display layout">
          <button
            type="button"
            className={`ops-view-toggle__btn ${viewMode === 'cards' ? 'ops-view-toggle__btn--active' : ''}`}
            onClick={() => setViewMode('cards')}
            aria-pressed={viewMode === 'cards'}
          >
            <LayoutGrid size={15} aria-hidden="true" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            className={`ops-view-toggle__btn ${viewMode === 'table' ? 'ops-view-toggle__btn--active' : ''}`}
            onClick={() => setViewMode('table')}
            aria-pressed={viewMode === 'table'}
          >
            <Table2 size={15} aria-hidden="true" />
            <span>Table</span>
          </button>
        </div>
      </section>

      {/* Main Content */}
      {loading && pageData.content.length === 0 ? (
        <LoadingState label="Loading Cebu City store time slots..." />
      ) : loadError ? (
        <ErrorState
          error={loadError}
          title="Could not load time slots"
          onRetry={triggerReload}
        />
      ) : displayedSlots.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No store time slots found"
          description={
            hasActiveFilters
              ? 'No time slots match your current date or availability filter.'
              : 'Create your first fitting and pickup window for the Cebu City store.'
          }
          action={
            hasActiveFilters ? (
              <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
                Clear Filters
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                <Plus size={16} aria-hidden="true" />
                <span>Create Time Slot</span>
              </button>
            )
          }
        />
      ) : (
        <>
          {viewMode === 'table' ? (
            <>
              <div className="ops-desktop-table table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date (PHT)</th>
                      <th>Time Window</th>
                      <th>Capacity Usage</th>
                      <th className="num">Left</th>
                      <th>Status</th>
                      <th>Created By</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedSlots.map((slot) => {
                      const statusInfo = getSlotStatusInfo(slot)
                      const fillPct =
                        slot.maxCapacity > 0
                          ? Math.min(100, Math.round((slot.bookedCount / slot.maxCapacity) * 100))
                          : 0
                      const isBusy = togglingId === slot.slotId
                      return (
                        <tr key={slot.slotId}>
                          <td className="font-semibold tabular">
                            {formatManilaDate(slot.slotDate)}
                          </td>
                          <td className="font-display font-bold tabular">
                            {formatTimeRange(slot.startTime, slot.endTime)}
                          </td>
                          <td style={{ minWidth: 180 }}>
                            <div className="capacity-meter">
                              <div className="capacity-meter__header tabular">
                                <span>
                                  {slot.bookedCount} / {slot.maxCapacity} booked
                                </span>
                                <span className="text-muted">{fillPct}%</span>
                              </div>
                              <div className="capacity-meter__track">
                                <div
                                  className={`capacity-meter__fill ${getCapacityBarVariant(slot)}`}
                                  style={{ width: `${fillPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="num font-bold tabular">
                            <span
                              className={
                                slot.remainingCapacity > 0 && !slot.isClosed && !slot.isPast
                                  ? 'text-yellow'
                                  : 'text-red'
                              }
                            >
                              {slot.remainingCapacity}
                            </span>
                          </td>
                          <td>
                            <StatusChip status={statusInfo.status} label={statusInfo.label} />
                          </td>
                          <td className="text-secondary text-sm">{slot.createdByName}</td>
                          <td>
                            <div className="ops-action-row">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEditModal(slot)}
                              >
                                <Edit3 size={14} aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                className={`btn btn-sm ${
                                  slot.isClosed ? 'btn-outline-yellow' : 'btn-danger'
                                }`}
                                disabled={isBusy}
                                onClick={() => handleToggleClose(slot)}
                              >
                                {slot.isClosed ? (
                                  <>
                                    <Unlock size={14} aria-hidden="true" />
                                    <span>{isBusy ? 'Saving...' : 'Reopen'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock size={14} aria-hidden="true" />
                                    <span>{isBusy ? 'Saving...' : 'Close'}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Phone fallback when table view was chosen on desktop then resized */}
              <div className="ops-mobile-cards">
                {displayedSlots.map((slot) => (
                  <TimeSlotCard
                    key={slot.slotId}
                    slot={slot}
                    isBusy={togglingId === slot.slotId}
                    onEdit={openEditModal}
                    onToggleClose={handleToggleClose}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="ops-slot-grid">
              {displayedSlots.map((slot) => (
                <TimeSlotCard
                  key={slot.slotId}
                  slot={slot}
                  isBusy={togglingId === slot.slotId}
                  onEdit={openEditModal}
                  onToggleClose={handleToggleClose}
                />
              ))}
            </div>
          )}

          <Pagination
            page={pageData.page}
            totalPages={pageData.totalPages}
            totalElements={pageData.totalElements}
            pageSize={pageData.size}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Create Time Slot Modal */}
      <Modal
        open={createOpen}
        onClose={() => !createSaving && setCreateOpen(false)}
        title="Create Store Time Slot"
        subtitle="Add a new Cebu City fitting and pickup appointment window (Asia/Manila time)."
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={createSaving}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-slot-form"
              className="btn btn-primary"
              disabled={createSaving}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{createSaving ? 'Creating...' : 'Create Slot'}</span>
            </button>
          </>
        }
      >
        <div className="stack-md">
          {createError ? (
            <DeniedBanner error={createError} onDismiss={() => setCreateError(null)} />
          ) : null}

          <form
            id="create-slot-form"
            className="form-grid"
            onSubmit={handleCreateSubmit}
            noValidate
          >
            <div className="form-field">
              <label htmlFor="create-slot-date" className="form-label">
                <span>
                  Slot Date (Asia/Manila)<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="create-slot-date"
                type="date"
                className={`form-input ${
                  (createTouched.slotDate &&
                    (createValidation.requiredErrors.slotDate ||
                      createValidation.ruleWarnings.slotDate)) ||
                  createError?.fieldErrors?.slotDate
                    ? 'form-input--error'
                    : ''
                }`}
                value={createForm.slotDate}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, slotDate: e.target.value }))
                }
                onBlur={() => setCreateTouched((prev) => ({ ...prev, slotDate: true }))}
              />
              {createTouched.slotDate && createValidation.requiredErrors.slotDate ? (
                <span className="field-error" role="alert">
                  {createValidation.requiredErrors.slotDate}
                </span>
              ) : createValidation.ruleWarnings.slotDate ? (
                <span className="field-error" role="alert">
                  {createValidation.ruleWarnings.slotDate}
                </span>
              ) : createError?.fieldErrors?.slotDate ? (
                <span className="field-error" role="alert">
                  {createError.fieldErrors.slotDate}
                </span>
              ) : null}
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="create-slot-start" className="form-label">
                  <span>
                    Start Time<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="create-slot-start"
                  type="time"
                  className={`form-input ${
                    (createTouched.startTime && createValidation.requiredErrors.startTime) ||
                    createError?.fieldErrors?.startTime
                      ? 'form-input--error'
                      : ''
                  }`}
                  value={createForm.startTime}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, startTime: e.target.value }))
                  }
                  onBlur={() => setCreateTouched((prev) => ({ ...prev, startTime: true }))}
                />
                {createTouched.startTime && createValidation.requiredErrors.startTime ? (
                  <span className="field-error" role="alert">
                    {createValidation.requiredErrors.startTime}
                  </span>
                ) : createError?.fieldErrors?.startTime ? (
                  <span className="field-error" role="alert">
                    {createError.fieldErrors.startTime}
                  </span>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="create-slot-end" className="form-label">
                  <span>
                    End Time<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="create-slot-end"
                  type="time"
                  className={`form-input ${
                    (createTouched.endTime &&
                      (createValidation.requiredErrors.endTime ||
                        createValidation.ruleWarnings.endTime)) ||
                    createError?.fieldErrors?.endTime
                      ? 'form-input--error'
                      : ''
                  }`}
                  value={createForm.endTime}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, endTime: e.target.value }))
                  }
                  onBlur={() => setCreateTouched((prev) => ({ ...prev, endTime: true }))}
                />
                {createTouched.endTime && createValidation.requiredErrors.endTime ? (
                  <span className="field-error" role="alert">
                    {createValidation.requiredErrors.endTime}
                  </span>
                ) : createValidation.ruleWarnings.endTime ? (
                  <span className="field-error" role="alert">
                    {createValidation.ruleWarnings.endTime}
                  </span>
                ) : createError?.fieldErrors?.endTime ? (
                  <span className="field-error" role="alert">
                    {createError.fieldErrors.endTime}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="create-slot-capacity" className="form-label">
                <span>
                  Maximum Capacity (Customers)<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="create-slot-capacity"
                type="number"
                min="1"
                step="1"
                className={`form-input tabular ${
                  (createTouched.maxCapacity &&
                    (createValidation.requiredErrors.maxCapacity ||
                      createValidation.ruleWarnings.maxCapacity)) ||
                  createError?.fieldErrors?.maxCapacity
                    ? 'form-input--error'
                    : ''
                }`}
                value={createForm.maxCapacity}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, maxCapacity: e.target.value }))
                }
                onBlur={() => setCreateTouched((prev) => ({ ...prev, maxCapacity: true }))}
              />
              {createTouched.maxCapacity && createValidation.requiredErrors.maxCapacity ? (
                <span className="field-error" role="alert">
                  {createValidation.requiredErrors.maxCapacity}
                </span>
              ) : createValidation.ruleWarnings.maxCapacity ? (
                <span className="field-error" role="alert">
                  {createValidation.ruleWarnings.maxCapacity}
                </span>
              ) : createError?.fieldErrors?.maxCapacity ? (
                <span className="field-error" role="alert">
                  {createError.fieldErrors.maxCapacity}
                </span>
              ) : (
                <span className="field-hint">
                  Number of customers allowed to book fittings or pickups in this window (min 1).
                </span>
              )}
            </div>
          </form>
        </div>
      </Modal>

      {/* Edit Capacity Modal */}
      <Modal
        open={Boolean(editSlot)}
        onClose={() => !editSaving && setEditSlot(null)}
        title="Edit Time Slot Capacity"
        subtitle={
          editSlot
            ? `${formatManilaDate(editSlot.slotDate)} · ${formatTimeRange(
                editSlot.startTime,
                editSlot.endTime
              )}`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={editSaving}
              onClick={() => setEditSlot(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-slot-form"
              className="btn btn-primary"
              disabled={editSaving}
            >
              <span>{editSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </>
        }
      >
        {editSlot ? (
          <div className="stack-md">
            {editError ? (
              <DeniedBanner error={editError} onDismiss={() => setEditError(null)} />
            ) : null}

            <div className="surface-card stack-xs" style={{ padding: 14 }}>
              <div className="ops-meta-row">
                <span className="text-muted">Active Scheduled Bookings</span>
                <strong className="tabular text-magenta">{editSlot.bookedCount}</strong>
              </div>
              <div className="ops-meta-row">
                <span className="text-muted">Current Capacity</span>
                <strong className="tabular">{editSlot.maxCapacity}</strong>
              </div>
              <div className="ops-meta-row">
                <span className="text-muted">Remaining Spots</span>
                <strong className="tabular text-yellow">{editSlot.remainingCapacity}</strong>
              </div>
            </div>

            <form
              id="edit-slot-form"
              className="form-grid"
              onSubmit={handleEditSubmit}
              noValidate
            >
              <div className="form-field">
                <label htmlFor="edit-slot-capacity" className="form-label">
                  <span>
                    New Maximum Capacity<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="edit-slot-capacity"
                  type="number"
                  min="1"
                  step="1"
                  className={`form-input tabular ${
                    (editTouched.maxCapacity && editValidation.requiredErrors.maxCapacity) ||
                    editValidation.ruleWarnings.maxCapacity ||
                    editError?.fieldErrors?.maxCapacity
                      ? 'form-input--error'
                      : ''
                  }`}
                  value={editForm.maxCapacity}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, maxCapacity: e.target.value }))
                  }
                  onBlur={() => setEditTouched((prev) => ({ ...prev, maxCapacity: true }))}
                />
                {editTouched.maxCapacity && editValidation.requiredErrors.maxCapacity ? (
                  <span className="field-error" role="alert">
                    {editValidation.requiredErrors.maxCapacity}
                  </span>
                ) : editValidation.ruleWarnings.maxCapacity ? (
                  <span className="field-error" role="alert">
                    {editValidation.ruleWarnings.maxCapacity}
                  </span>
                ) : editError?.fieldErrors?.maxCapacity ? (
                  <span className="field-error" role="alert">
                    {editError.fieldErrors.maxCapacity}
                  </span>
                ) : (
                  <span className="field-hint">
                    Must remain at least {Math.max(1, editSlot.bookedCount)} to cover active
                    scheduled bookings.
                  </span>
                )}
              </div>

              <label
                htmlFor="edit-slot-closed"
                className={`ops-checkbox-pill ${
                  editForm.isClosed ? 'ops-checkbox-pill--checked' : ''
                }`}
              >
                <input
                  id="edit-slot-closed"
                  type="checkbox"
                  checked={editForm.isClosed}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, isClosed: e.target.checked }))
                  }
                />
                <span>Close slot to new customer bookings</span>
              </label>
            </form>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function TimeSlotCard({ slot, isBusy, onEdit, onToggleClose }) {
  const statusInfo = getSlotStatusInfo(slot)
  const fillPct =
    slot.maxCapacity > 0
      ? Math.min(100, Math.round((slot.bookedCount / slot.maxCapacity) * 100))
      : 0

  return (
    <article className={`slot-card ops-slot-card ${statusInfo.cardClass}`.trim()}>
      <div className="stack-sm">
        <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="ops-slot-date">{formatManilaDate(slot.slotDate)}</div>
            <div className="ops-slot-time">
              {formatTimeRange(slot.startTime, slot.endTime)}
            </div>
          </div>
          <StatusChip status={statusInfo.status} label={statusInfo.label} />
        </div>

        <div className="capacity-meter">
          <div className="capacity-meter__header tabular">
            <span className="text-secondary">
              <Users
                size={13}
                style={{ verticalAlign: '-2px', marginRight: 5 }}
                aria-hidden="true"
              />
              <strong>{slot.bookedCount}</strong> / {slot.maxCapacity} booked
            </span>
            <span
              className={`font-bold ${
                slot.remainingCapacity > 0 && !slot.isClosed && !slot.isPast
                  ? 'text-yellow'
                  : 'text-red'
              }`}
            >
              {slot.remainingCapacity} left
            </span>
          </div>
          <div className="capacity-meter__track">
            <div
              className={`capacity-meter__fill ${getCapacityBarVariant(slot)}`}
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>

        <div className="text-xs text-muted">
          Created by <span className="text-secondary">{slot.createdByName}</span>
        </div>
      </div>

      <div className="ops-action-row" style={{ paddingTop: 10, borderTop: '1px solid var(--border-line)' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ flex: '1 1 auto' }}
          onClick={() => onEdit(slot)}
        >
          <Edit3 size={14} aria-hidden="true" />
          <span>Edit Capacity</span>
        </button>
        <button
          type="button"
          className={`btn btn-sm ${slot.isClosed ? 'btn-outline-yellow' : 'btn-danger'}`}
          style={{ flex: '1 1 auto' }}
          disabled={isBusy}
          onClick={() => onToggleClose(slot)}
        >
          {slot.isClosed ? (
            <>
              <Unlock size={14} aria-hidden="true" />
              <span>{isBusy ? 'Saving...' : 'Reopen'}</span>
            </>
          ) : (
            <>
              <Lock size={14} aria-hidden="true" />
              <span>{isBusy ? 'Saving...' : 'Close'}</span>
            </>
          )}
        </button>
      </div>
    </article>
  )
}

export default TimeSlotsPage
