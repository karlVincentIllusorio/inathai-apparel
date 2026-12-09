import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Ban,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Phone,
  RefreshCw,
  RotateCcw,
  Ruler,
  Search,
  ShieldAlert,
  Store,
  Users,
  X,
} from 'lucide-react'
import { appointmentsApi, timeSlotsApi } from '../api/client'
import { useAuth } from '../context/AuthContext'
import DeniedBanner from '../components/DeniedBanner'
import Modal from '../components/Modal'
import Pagination from '../components/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import {
  formatManilaDate,
  formatManilaDateTime,
  formatTimeRange,
  parseManilaDate,
} from '../utils/format'
import '../features/ops/ops.css'

const PAGE_SIZE = 10
const SLOTS_PAGE_SIZE = 12
const CUTOFF_MS = 2 * 60 * 60 * 1000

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
    const parsed = parseManilaDate(`${raw.slotDate}T${raw.startTime || '00:00:00'}`)
    if (parsed) isPast = parsed.getTime() < Date.now()
  }

  const isAvailable =
    raw?.isAvailable !== undefined
      ? Boolean(raw.isAvailable)
      : !isClosed && !isPast && remainingCapacity > 0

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
  }
}

function normalizeAppointment(raw) {
  const appointmentId = raw?.appointmentId ?? raw?.id
  const slotDate = raw?.slotDate ?? raw?.slot?.slotDate ?? ''
  const startTime = raw?.startTime ?? raw?.slot?.startTime ?? ''
  const endTime = raw?.endTime ?? raw?.slot?.endTime ?? ''
  const status = raw?.status || 'Scheduled'

  let withinCutoff = Boolean(raw?.withinCutoff ?? raw?.isWithinCutoff ?? false)
  if (
    raw?.withinCutoff === undefined &&
    raw?.isWithinCutoff === undefined &&
    status === 'Scheduled' &&
    slotDate
  ) {
    const startDt = parseManilaDate(`${slotDate}T${startTime || '00:00:00'}`)
    if (startDt) {
      const diff = startDt.getTime() - Date.now()
      withinCutoff = diff < CUTOFF_MS
    }
  }

  const customerNoShowCount = Number(
    raw?.customerNoShowCount ?? raw?.noShowCount ?? raw?.userNoShowCount ?? 0
  )

  return {
    ...raw,
    appointmentId,
    userId: raw?.userId ?? raw?.customerId,
    customerName: raw?.customerName || raw?.userName || `Customer #${raw?.userId ?? ''}`,
    customerEmail: raw?.customerEmail || raw?.userEmail || '',
    customerContactNumber:
      raw?.customerContactNumber || raw?.contactNumber || raw?.userContactNumber || '',
    customerNoShowCount,
    customerBookingRestricted: Boolean(
      raw?.customerBookingRestricted ??
        raw?.isCustomerBookingRestricted ??
        customerNoShowCount >= 3
    ),
    slotId: raw?.slotId ?? raw?.slot?.slotId,
    slotDate,
    startTime,
    endTime,
    purpose: raw?.purpose || 'Fitting',
    status,
    withinCutoff,
    createdAt: raw?.createdAt,
    updatedAt: raw?.updatedAt,
  }
}

function normalizePage(data, mapper, fallbackPage, fallbackSize) {
  if (Array.isArray(data)) {
    return {
      content: data.map(mapper),
      page: fallbackPage,
      size: fallbackSize,
      totalElements: data.length,
      totalPages: 1,
    }
  }
  return {
    content: Array.isArray(data?.content) ? data.content.map(mapper) : [],
    page: Number(data?.page ?? fallbackPage),
    size: Number(data?.size ?? fallbackSize),
    totalElements: Number(data?.totalElements ?? 0),
    totalPages: Math.max(1, Number(data?.totalPages ?? 1)),
  }
}

function getSlotBadge(slot) {
  if (slot.isPast) return { status: 'Expired', label: 'Past' }
  if (slot.isClosed) return { status: 'Closed', label: 'Closed' }
  if (slot.remainingCapacity <= 0) return { status: 'Closed', label: 'Full' }
  return { status: 'Open', label: 'Open' }
}

export function AppointmentsPage() {
  const { isManager } = useAuth()
  return isManager ? <ManagerAppointmentsView /> : <CustomerAppointmentsView />
}

/* ==========================================================================
   CUSTOMER VIEW — Book In-Store Visit + My Appointments
   ========================================================================== */

function CustomerAppointmentsView() {
  const { user, refreshProfile } = useAuth()
  const [activeTab, setActiveTab] = useState('book') // 'book' | 'mine'

  // Silently sync profile standing (noShowCount / isBookingRestricted) on mount
  useEffect(() => {
    refreshProfile().catch(() => {
      // Keep cached user if refresh fails silently
    })
  }, [refreshProfile])

  const noShowCount = Number(user?.noShowCount ?? 0)
  const maxNoShows = Number(user?.maxNoShows ?? 3)
  const isBookingRestricted = Boolean(
    user?.isBookingRestricted ?? user?.bookingRestricted ?? noShowCount >= maxNoShows
  )

  // --- Tab 1: Book Slot state ---
  const [purpose, setPurpose] = useState('Fitting')
  const [slotDateFilter, setSlotDateFilter] = useState('')
  const [showUnavailableSlots, setShowUnavailableSlots] = useState(false)
  const [slotsPage, setSlotsPage] = useState(0)
  const [slotsData, setSlotsData] = useState({
    content: [],
    page: 0,
    size: SLOTS_PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [slotsLoading, setSlotsLoading] = useState(true)
  const [slotsError, setSlotsError] = useState(null)
  const [bookingSlotId, setBookingSlotId] = useState(null)
  const [bookDenied, setBookDenied] = useState(null)
  const [bookNotice, setBookNotice] = useState('')

  // --- Tab 2: My Appointments state ---
  const [search, setSearch] = useState('')
  const [purposeFilter, setPurposeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [apptDateFilter, setApptDateFilter] = useState('')
  const [apptPage, setApptPage] = useState(0)
  const [apptsData, setApptsData] = useState({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [apptsLoading, setApptsLoading] = useState(true)
  const [apptsError, setApptsError] = useState(null)
  const [apptDenied, setApptDenied] = useState(null)
  const [apptNotice, setApptNotice] = useState('')

  // --- Reschedule Modal state ---
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleShowAll, setRescheduleShowAll] = useState(false)
  const [rescheduleSlots, setRescheduleSlots] = useState([])
  const [rescheduleSlotsLoading, setRescheduleSlotsLoading] = useState(false)
  const [selectedNewSlotId, setSelectedNewSlotId] = useState(null)
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false)
  const [rescheduleError, setRescheduleError] = useState(null)

  // --- Cancel Confirmation Modal state ---
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelSubmitting, setCancelSubmitting] = useState(false)
  const [cancelError, setCancelError] = useState(null)

  const [slotsReloadKey, setSlotsReloadKey] = useState(0)
  const [apptsReloadKey, setApptsReloadKey] = useState(0)

  const reloadAvailableSlots = useCallback(() => {
    setSlotsLoading(true)
    setSlotsReloadKey((k) => k + 1)
  }, [])

  const reloadMyAppointments = useCallback(() => {
    setApptsLoading(true)
    setApptsReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    const params = {
      page: slotsPage,
      pageSize: SLOTS_PAGE_SIZE,
      includePast: false,
    }
    if (slotDateFilter) params.date = slotDateFilter
    if (!showUnavailableSlots) params.onlyAvailable = true

    timeSlotsApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setSlotsData(normalizePage(data, normalizeSlot, slotsPage, SLOTS_PAGE_SIZE))
          setSlotsError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setSlotsError(err)
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [slotsPage, slotDateFilter, showUnavailableSlots, slotsReloadKey])

  useEffect(() => {
    let cancelled = false
    const params = {
      page: apptPage,
      pageSize: PAGE_SIZE,
    }
    if (search.trim()) params.search = search.trim()
    if (purposeFilter) params.purpose = purposeFilter
    if (statusFilter) params.status = statusFilter
    if (apptDateFilter) params.date = apptDateFilter

    appointmentsApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setApptsData(normalizePage(data, normalizeAppointment, apptPage, PAGE_SIZE))
          setApptsError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setApptsError(err)
      })
      .finally(() => {
        if (!cancelled) setApptsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [apptPage, search, purposeFilter, statusFilter, apptDateFilter, apptsReloadKey])

  useEffect(() => {
    if (!rescheduleTarget) return undefined
    let cancelled = false
    const params = {
      page: 0,
      pageSize: 40,
      includePast: false,
    }
    if (rescheduleDate) params.date = rescheduleDate
    if (!rescheduleShowAll) params.onlyAvailable = true

    timeSlotsApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          const list = Array.isArray(data) ? data : Array.isArray(data?.content) ? data.content : []
          setRescheduleSlots(list.map(normalizeSlot))
        }
      })
      .catch(() => {
        if (!cancelled) setRescheduleSlots([])
      })
      .finally(() => {
        if (!cancelled) setRescheduleSlotsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [rescheduleTarget, rescheduleDate, rescheduleShowAll])

  const handleBookSlot = async (slot) => {
    setBookingSlotId(slot.slotId)
    setBookDenied(null)
    setBookNotice('')
    try {
      await appointmentsApi.create({
        slotId: slot.slotId,
        purpose,
      })
      setBookNotice(
        `${purpose} appointment booked for ${formatManilaDate(slot.slotDate)} (${formatTimeRange(
          slot.startTime,
          slot.endTime
        )}) at InaThai Cebu City.`
      )
      reloadAvailableSlots()
      reloadMyAppointments()
    } catch (err) {
      setBookDenied(err)
    } finally {
      setBookingSlotId(null)
    }
  }

  const openRescheduleModal = (appt) => {
    setRescheduleSlotsLoading(true)
    setRescheduleTarget(appt)
    setRescheduleDate('')
    setRescheduleShowAll(false)
    setSelectedNewSlotId(null)
    setRescheduleError(null)
  }

  const handleRescheduleConfirm = async () => {
    if (!rescheduleTarget || !selectedNewSlotId) return
    setRescheduleSubmitting(true)
    setRescheduleError(null)
    try {
      const updated = await appointmentsApi.reschedule(
        rescheduleTarget.appointmentId,
        selectedNewSlotId
      )
      const norm = normalizeAppointment(updated)
      setRescheduleTarget(null)
      setApptDenied(null)
      setApptNotice(
        `Appointment rescheduled to ${formatManilaDate(norm.slotDate)} (${formatTimeRange(
          norm.startTime,
          norm.endTime
        )}).`
      )
      reloadMyAppointments()
      reloadAvailableSlots()
    } catch (err) {
      setRescheduleError(err)
    } finally {
      setRescheduleSubmitting(false)
    }
  }

  const openCancelModal = (appt) => {
    setCancelTarget(appt)
    setCancelError(null)
  }

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return
    setCancelSubmitting(true)
    setCancelError(null)
    try {
      await appointmentsApi.cancel(cancelTarget.appointmentId)
      const cancelledDate = formatManilaDate(cancelTarget.slotDate)
      const cancelledTime = formatTimeRange(cancelTarget.startTime, cancelTarget.endTime)
      setCancelTarget(null)
      setApptDenied(null)
      setApptNotice(
        `Cancelled ${cancelTarget.purpose} appointment for ${cancelledDate} (${cancelledTime}). Your slot capacity has been released.`
      )
      reloadMyAppointments()
      reloadAvailableSlots()
    } catch (err) {
      setCancelError(err)
    } finally {
      setCancelSubmitting(false)
    }
  }

  const resetApptFilters = () => {
    setSearch('')
    setPurposeFilter('')
    setStatusFilter('')
    setApptDateFilter('')
    setApptPage(0)
  }

  const hasApptFilters = Boolean(search || purposeFilter || statusFilter || apptDateFilter)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Cebu City Store Visits</span>
          <h1 className="page-title">In-Store Appointments</h1>
          <p className="page-subtitle">
            Reserve a fitting session or pickup window at InaThai Apparel, Cebu City.
          </p>
        </div>

        <div className="page-actions">
          <span
            className={`noshow-badge ${
              isBookingRestricted
                ? 'noshow-badge--danger'
                : noShowCount >= maxNoShows - 1
                  ? 'noshow-badge--warn'
                  : ''
            }`}
          >
            No-Shows: {noShowCount} / {maxNoShows}
          </span>
        </div>
      </header>

      {/* Prominent Booking Restricted Banner (3+ No-Shows) */}
      {isBookingRestricted ? (
        <div className="denied-banner" role="alert" aria-live="assertive">
          <div className="denied-banner__icon" aria-hidden="true">
            <ShieldAlert size={24} />
          </div>
          <div className="denied-banner__body">
            <div className="denied-banner__header">
              <span className="denied-stamp">BOOKING RESTRICTED</span>
              <span className="denied-code">NO_SHOW_LIMIT_REACHED</span>
            </div>
            <p className="denied-banner__message">
              Your account has <span className="tabular">{noShowCount}</span> recorded No-Shows
              (maximum allowed is <span className="tabular">{maxNoShows}</span>). New appointment
              bookings are blocked by store policy.
            </p>
            <p className="denied-banner__guidance">
              Please contact InaThai Apparel Cebu City Store Management to review your standing. You
              may still view your existing appointments below (attempting to book will return a
              server DENIED response).
            </p>
          </div>
        </div>
      ) : noShowCount === maxNoShows - 1 ? (
        <div className="alert-banner alert-banner--warning" role="status">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>
            <strong>Standing Warning:</strong> You have{' '}
            <span className="tabular">{noShowCount}</span> of{' '}
            <span className="tabular">{maxNoShows}</span> allowed No-Shows. One more No-Show will
            restrict your account from booking future store visits. Cancel at least 2 hours before
            your slot if plans change.
          </span>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="ops-tabs" role="tablist" aria-label="Appointment sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'book'}
          className={`ops-tab ${activeTab === 'book' ? 'ops-tab--active' : ''}`}
          onClick={() => setActiveTab('book')}
        >
          <CalendarPlus size={16} aria-hidden="true" />
          <span>Book In-Store Visit</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mine'}
          className={`ops-tab ${activeTab === 'mine' ? 'ops-tab--active' : ''}`}
          onClick={() => setActiveTab('mine')}
        >
          <CalendarCheck size={16} aria-hidden="true" />
          <span>My Appointments</span>
          <span className="ops-tab__count">{apptsData.totalElements}</span>
        </button>
      </div>

      {/* TAB 1: BOOK IN-STORE VISIT */}
      {activeTab === 'book' ? (
        <div className="stack-lg" role="tabpanel">
          {bookDenied ? (
            <DeniedBanner error={bookDenied} onDismiss={() => setBookDenied(null)} />
          ) : null}

          {bookNotice ? (
            <div className="alert-banner alert-banner--success ops-notice-banner" role="status">
              <div className="ops-notice-banner__content">
                <CheckCircle2
                  size={18}
                  style={{ flexShrink: 0, marginTop: 2 }}
                  aria-hidden="true"
                />
                <div className="stack-xs">
                  <span>{bookNotice}</span>
                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setActiveTab('mine')}
                    >
                      View My Appointments →
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="ops-notice-close"
                onClick={() => setBookNotice('')}
                aria-label="Dismiss message"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Step 1: Select Purpose */}
          <section className="stack-sm" aria-labelledby="select-purpose-heading">
            <h2 id="select-purpose-heading" className="section-title">
              1. Select Visit Purpose
            </h2>
            <div className="purpose-grid">
              <button
                type="button"
                className={`purpose-card purpose-card--fitting ${
                  purpose === 'Fitting' ? 'purpose-card--active' : ''
                }`}
                aria-pressed={purpose === 'Fitting'}
                onClick={() => setPurpose('Fitting')}
              >
                <span className="purpose-card__icon" aria-hidden="true">
                  <Ruler size={22} />
                </span>
                <div>
                  <div className="purpose-card__title">In-Store Fitting</div>
                  <p className="purpose-card__desc">
                    Try on motorcycle jerseys, riding pants, or jackets for sizing in Cebu City.
                  </p>
                </div>
              </button>

              <button
                type="button"
                className={`purpose-card purpose-card--pickup ${
                  purpose === 'Pickup' ? 'purpose-card--active' : ''
                }`}
                aria-pressed={purpose === 'Pickup'}
                onClick={() => setPurpose('Pickup')}
              >
                <span className="purpose-card__icon" aria-hidden="true">
                  <Store size={22} />
                </span>
                <div>
                  <div className="purpose-card__title">Order Pickup</div>
                  <p className="purpose-card__desc">
                    Collect your placed Collector order or confirmed waitlist drop in person.
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Step 2: Filter & Pick Store Slot */}
          <section className="stack-md" aria-labelledby="pick-slot-heading">
            <div className="cluster-between">
              <h2 id="pick-slot-heading" className="section-title">
                2. Choose Available Time Slot
              </h2>
              <StatusChip status={purpose} />
            </div>

            <div className="filter-bar" style={{ marginBottom: 0 }}>
              <div className="filter-group">
                <label htmlFor="book-slot-date" className="filter-label">
                  Filter by Date (PHT)
                </label>
                <input
                  id="book-slot-date"
                  type="date"
                  className="form-input"
                  value={slotDateFilter}
                  onChange={(e) => {
                    setSlotDateFilter(e.target.value)
                    setSlotsPage(0)
                  }}
                />
              </div>

              <label
                htmlFor="book-show-unavailable"
                className={`ops-checkbox-pill ${
                  showUnavailableSlots ? 'ops-checkbox-pill--checked' : ''
                }`}
              >
                <input
                  id="book-show-unavailable"
                  type="checkbox"
                  checked={showUnavailableSlots}
                  onChange={(e) => {
                    setShowUnavailableSlots(e.target.checked)
                    setSlotsPage(0)
                  }}
                />
                <span>Show full / closed slots</span>
              </label>

              {slotDateFilter ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setSlotDateFilter('')
                    setSlotsPage(0)
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>All Dates</span>
                </button>
              ) : null}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={reloadAvailableSlots}
                disabled={slotsLoading}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>

            {slotsLoading && slotsData.content.length === 0 ? (
              <LoadingState label="Loading upcoming Cebu City store time slots..." />
            ) : slotsError ? (
              <ErrorState
                error={slotsError}
                title="Could not load time slots"
                onRetry={reloadAvailableSlots}
              />
            ) : slotsData.content.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No open slots found"
                description={
                  slotDateFilter
                    ? 'There are no open time slots for that date. Try clearing the date filter or showing full/closed slots.'
                    : 'No upcoming open time slots are currently scheduled. Check back soon or toggle full/closed slots.'
                }
                action={
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setSlotDateFilter('')
                      setShowUnavailableSlots(true)
                      setSlotsPage(0)
                    }}
                  >
                    Show All Upcoming Slots
                  </button>
                }
              />
            ) : (
              <>
                <div className="ops-slot-grid">
                  {slotsData.content.map((slot) => {
                    const badge = getSlotBadge(slot)
                    const isOpen = !slot.isClosed && !slot.isPast && slot.remainingCapacity > 0
                    const fillPct =
                      slot.maxCapacity > 0
                        ? Math.min(100, Math.round((slot.bookedCount / slot.maxCapacity) * 100))
                        : 0
                    const isBooking = bookingSlotId === slot.slotId

                    return (
                      <article
                        key={slot.slotId}
                        className={`slot-card ops-slot-card ${
                          !isOpen
                            ? 'slot-card--closed'
                            : purpose === 'Fitting'
                              ? 'slot-card--magenta'
                              : ''
                        }`.trim()}
                      >
                        <div className="stack-sm">
                          <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
                            <div>
                              <div className="ops-slot-date">
                                {formatManilaDate(slot.slotDate)}
                              </div>
                              <div className="ops-slot-time">
                                {formatTimeRange(slot.startTime, slot.endTime)}
                              </div>
                            </div>
                            <StatusChip status={badge.status} label={badge.label} />
                          </div>

                          <div className="capacity-meter">
                            <div className="capacity-meter__header tabular">
                              <span className="text-secondary">
                                <Users
                                  size={13}
                                  style={{ verticalAlign: '-2px', marginRight: 5 }}
                                  aria-hidden="true"
                                />
                                {slot.bookedCount} / {slot.maxCapacity} filled
                              </span>
                              <span
                                className={`font-bold ${isOpen ? 'text-yellow' : 'text-red'}`}
                              >
                                {slot.remainingCapacity}{' '}
                                {slot.remainingCapacity === 1 ? 'spot' : 'spots'} left
                              </span>
                            </div>
                            <div className="capacity-meter__track">
                              <div
                                className={`capacity-meter__fill ${
                                  !isOpen
                                    ? 'capacity-meter__fill--full'
                                    : fillPct >= 75
                                      ? 'capacity-meter__fill--warn'
                                      : 'capacity-meter__fill--good'
                                }`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          className={`btn btn-block ${
                            isOpen && !isBookingRestricted
                              ? purpose === 'Fitting'
                                ? 'btn-magenta'
                                : 'btn-primary'
                              : 'btn-secondary'
                          }`}
                          disabled={bookingSlotId !== null}
                          onClick={() => handleBookSlot(slot)}
                        >
                          <CalendarPlus size={16} aria-hidden="true" />
                          <span>
                            {isBooking
                              ? 'Booking...'
                              : isOpen
                                ? `Book ${purpose} Slot`
                                : `Book Slot (${badge.label})`}
                          </span>
                        </button>
                      </article>
                    )
                  })}
                </div>

                <Pagination
                  page={slotsData.page}
                  totalPages={slotsData.totalPages}
                  totalElements={slotsData.totalElements}
                  pageSize={slotsData.size}
                  onPageChange={setSlotsPage}
                />
              </>
            )}
          </section>
        </div>
      ) : (
        /* TAB 2: MY APPOINTMENTS */
        <div className="stack-md" role="tabpanel">
          {apptDenied ? (
            <DeniedBanner error={apptDenied} onDismiss={() => setApptDenied(null)} />
          ) : null}

          {apptNotice ? (
            <div className="alert-banner alert-banner--success ops-notice-banner" role="status">
              <div className="ops-notice-banner__content">
                <CheckCircle2
                  size={18}
                  style={{ flexShrink: 0, marginTop: 2 }}
                  aria-hidden="true"
                />
                <span>{apptNotice}</span>
              </div>
              <button
                type="button"
                className="ops-notice-close"
                onClick={() => setApptNotice('')}
                aria-label="Dismiss message"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Filters */}
          <section className="filter-bar" aria-label="Filter my appointments">
            <div className="filter-group filter-group--search">
              <label htmlFor="my-appt-search" className="filter-label">
                Search
              </label>
              <input
                id="my-appt-search"
                type="search"
                className="form-input"
                placeholder="Search purpose or notes..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setApptPage(0)
                }}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="my-appt-purpose" className="filter-label">
                Purpose
              </label>
              <select
                id="my-appt-purpose"
                className="form-select"
                value={purposeFilter}
                onChange={(e) => {
                  setPurposeFilter(e.target.value)
                  setApptPage(0)
                }}
              >
                <option value="">All Purposes</option>
                <option value="Fitting">Fitting</option>
                <option value="Pickup">Pickup</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="my-appt-status" className="filter-label">
                Status
              </label>
              <select
                id="my-appt-status"
                className="form-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setApptPage(0)
                }}
              >
                <option value="">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
                <option value="No-Show">No-Show</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="my-appt-date" className="filter-label">
                Slot Date
              </label>
              <input
                id="my-appt-date"
                type="date"
                className="form-input"
                value={apptDateFilter}
                onChange={(e) => {
                  setApptDateFilter(e.target.value)
                  setApptPage(0)
                }}
              />
            </div>

            {hasApptFilters ? (
              <button type="button" className="btn btn-secondary" onClick={resetApptFilters}>
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </section>

          {apptsLoading && apptsData.content.length === 0 ? (
            <LoadingState label="Loading your appointments..." />
          ) : apptsError ? (
            <ErrorState
              error={apptsError}
              title="Could not load appointments"
              onRetry={reloadMyAppointments}
            />
          ) : apptsData.content.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="No appointments found"
              description={
                hasApptFilters
                  ? 'No appointments match your current filter criteria.'
                  : 'You have not booked any store visits yet.'
              }
              action={
                hasApptFilters ? (
                  <button type="button" className="btn btn-secondary" onClick={resetApptFilters}>
                    Clear Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setActiveTab('book')}
                  >
                    <CalendarPlus size={16} aria-hidden="true" />
                    <span>Book Store Visit</span>
                  </button>
                )
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="ops-desktop-table table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date (PHT)</th>
                      <th>Time Window</th>
                      <th>Purpose</th>
                      <th>Status</th>
                      <th className="num">Booked At (PHT)</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apptsData.content.map((appt) => {
                      const isScheduled = appt.status === 'Scheduled'
                      return (
                        <tr key={appt.appointmentId}>
                          <td className="font-semibold tabular">
                            {formatManilaDate(appt.slotDate)}
                          </td>
                          <td className="font-display font-bold tabular">
                            {formatTimeRange(appt.startTime, appt.endTime)}
                          </td>
                          <td>
                            <StatusChip status={appt.purpose} />
                          </td>
                          <td>
                            <div className="cluster" style={{ gap: 6 }}>
                              <StatusChip status={appt.status} />
                              {isScheduled && appt.withinCutoff ? (
                                <span className="cutoff-badge">
                                  <Clock size={12} aria-hidden="true" />
                                  <span>Within 2-hr Cutoff</span>
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="num text-sm text-muted">
                            {formatManilaDateTime(appt.createdAt)}
                          </td>
                          <td>
                            {isScheduled ? (
                              <div className="ops-action-row">
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => openRescheduleModal(appt)}
                                >
                                  Reschedule
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => openCancelModal(appt)}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">No actions available</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="ops-mobile-cards">
                {apptsData.content.map((appt) => {
                  const isScheduled = appt.status === 'Scheduled'
                  return (
                    <article
                      key={appt.appointmentId}
                      className={`slot-card ops-mobile-card ${
                        appt.purpose === 'Fitting' ? 'slot-card--magenta' : ''
                      }`.trim()}
                    >
                      <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <div className="ops-slot-date">{formatManilaDate(appt.slotDate)}</div>
                          <div className="ops-slot-time">
                            {formatTimeRange(appt.startTime, appt.endTime)}
                          </div>
                        </div>
                        <StatusChip status={appt.status} />
                      </div>

                      <div className="cluster" style={{ gap: 6 }}>
                        <StatusChip status={appt.purpose} />
                        {isScheduled && appt.withinCutoff ? (
                          <span className="cutoff-badge">
                            <Clock size={12} aria-hidden="true" />
                            <span>Within 2-hr Cutoff</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="text-xs text-muted tabular">
                        Booked {formatManilaDateTime(appt.createdAt)}
                      </div>

                      {isScheduled ? (
                        <div
                          className="ops-action-row"
                          style={{ paddingTop: 10, borderTop: '1px solid var(--border-line)' }}
                        >
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => openRescheduleModal(appt)}
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => openCancelModal(appt)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : null}
                    </article>
                  )
                })}
              </div>

              <Pagination
                page={apptsData.page}
                totalPages={apptsData.totalPages}
                totalElements={apptsData.totalElements}
                pageSize={apptsData.size}
                onPageChange={setApptPage}
              />
            </>
          )}
        </div>
      )}

      {/* Reschedule Appointment Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => !rescheduleSubmitting && setRescheduleTarget(null)}
        title="Reschedule Appointment"
        subtitle={
          rescheduleTarget
            ? `Current: ${formatManilaDate(rescheduleTarget.slotDate)} · ${formatTimeRange(
                rescheduleTarget.startTime,
                rescheduleTarget.endTime
              )} (${rescheduleTarget.purpose})`
            : ''
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={rescheduleSubmitting}
              onClick={() => setRescheduleTarget(null)}
            >
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!selectedNewSlotId || rescheduleSubmitting}
              onClick={handleRescheduleConfirm}
            >
              <span>{rescheduleSubmitting ? 'Rescheduling...' : 'Confirm Reschedule'}</span>
            </button>
          </>
        }
      >
        {rescheduleTarget ? (
          <div className="stack-md">
            {rescheduleError ? (
              <DeniedBanner
                error={rescheduleError}
                onDismiss={() => setRescheduleError(null)}
              />
            ) : null}

            {rescheduleTarget.withinCutoff ? (
              <div className="alert-banner alert-banner--warning" role="status">
                <Clock size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>
                  <strong>Within 2-Hour Cutoff:</strong> This appointment starts in under 2 hours.
                  Rescheduling is blocked under InaThai policy; submitting below will return a
                  server DENIED response.
                </span>
              </div>
            ) : null}

            <div className="cluster" style={{ alignItems: 'flex-end' }}>
              <div className="filter-group" style={{ flex: '1 1 180px' }}>
                <label htmlFor="resched-date" className="filter-label">
                  Filter Date
                </label>
                <input
                  id="resched-date"
                  type="date"
                  className="form-input"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                />
              </div>
              <label
                htmlFor="resched-show-all"
                className={`ops-checkbox-pill ${
                  rescheduleShowAll ? 'ops-checkbox-pill--checked' : ''
                }`}
              >
                <input
                  id="resched-show-all"
                  type="checkbox"
                  checked={rescheduleShowAll}
                  onChange={(e) => setRescheduleShowAll(e.target.checked)}
                />
                <span>Include full/closed</span>
              </label>
            </div>

            {rescheduleSlotsLoading ? (
              <LoadingState compact label="Loading available time slots..." />
            ) : rescheduleSlots.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarClock}
                title="No alternate slots found"
                description="Try clearing the date filter or toggling full/closed slots."
              />
            ) : (
              <div className="reschedule-slot-list" role="radiogroup" aria-label="Select new time slot">
                {rescheduleSlots.map((slot) => {
                  const isCurrent = slot.slotId === rescheduleTarget.slotId
                  const badge = getSlotBadge(slot)
                  const selected = selectedNewSlotId === slot.slotId
                  return (
                    <button
                      key={slot.slotId}
                      type="button"
                      className={`reschedule-slot-option ${
                        selected ? 'reschedule-slot-option--selected' : ''
                      }`}
                      disabled={isCurrent}
                      onClick={() => setSelectedNewSlotId(slot.slotId)}
                    >
                      <div className="stack-xs">
                        <div className="font-semibold tabular">
                          {formatManilaDate(slot.slotDate)} ·{' '}
                          {formatTimeRange(slot.startTime, slot.endTime)}
                        </div>
                        <div className="text-xs text-muted tabular">
                          {isCurrent
                            ? 'Current booked slot'
                            : `${slot.remainingCapacity} of ${slot.maxCapacity} spots left`}
                        </div>
                      </div>
                      <StatusChip
                        status={isCurrent ? 'Scheduled' : badge.status}
                        label={isCurrent ? 'Current' : badge.label}
                      />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Cancel Appointment Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !cancelSubmitting && setCancelTarget(null)}
        title="Cancel Appointment"
        subtitle={
          cancelTarget
            ? `${cancelTarget.purpose} · ${formatManilaDate(
                cancelTarget.slotDate
              )} (${formatTimeRange(cancelTarget.startTime, cancelTarget.endTime)})`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={cancelSubmitting}
              onClick={() => setCancelTarget(null)}
            >
              Keep Booking
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={cancelSubmitting}
              onClick={handleCancelConfirm}
            >
              <Ban size={15} aria-hidden="true" />
              <span>{cancelSubmitting ? 'Cancelling...' : 'Confirm Cancel'}</span>
            </button>
          </>
        }
      >
        {cancelTarget ? (
          <div className="stack-md">
            {cancelError ? (
              <DeniedBanner error={cancelError} onDismiss={() => setCancelError(null)} />
            ) : null}

            {cancelTarget.withinCutoff ? (
              <div className="alert-banner alert-banner--warning" role="status">
                <Clock size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>
                  <strong>Within 2-Hour Cutoff:</strong> Cancellations are only permitted at least
                  2 hours before the appointment start time. Confirming below will verify server
                  DENIED enforcement.
                </span>
              </div>
            ) : (
              <p className="text-secondary">
                Are you sure you want to cancel this store visit? Cancelling now releases your spot
                immediately so another rider can book it.
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

/* ==========================================================================
   STORE MANAGER VIEW — Search All Appointments & Update Attendance Status
   ========================================================================== */

function ManagerAppointmentsView() {
  const [search, setSearch] = useState('')
  const [purposeFilter, setPurposeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(0)

  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [actionError, setActionError] = useState(null)
  const [notice, setNotice] = useState('')
  const [updatingId, setUpdatingId] = useState(null)

  // Confirmation modal for No-Show / Cancel
  const [statusConfirm, setStatusConfirm] = useState(null) // { appointment, targetStatus }
  const [modalError, setModalError] = useState(null)
  const [modalSaving, setModalSaving] = useState(false)

  const [reloadKey, setReloadKey] = useState(0)
  const reloadAppointments = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    const params = {
      page,
      pageSize: PAGE_SIZE,
    }
    if (search.trim()) params.search = search.trim()
    if (purposeFilter) params.purpose = purposeFilter
    if (statusFilter) params.status = statusFilter
    if (dateFilter) params.date = dateFilter

    appointmentsApi
      .list(params)
      .then((data) => {
        if (!cancelled) {
          setPageData(normalizePage(data, normalizeAppointment, page, PAGE_SIZE))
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
  }, [page, search, purposeFilter, statusFilter, dateFilter, reloadKey])

  const handleDirectComplete = async (appt) => {
    setUpdatingId(appt.appointmentId)
    setActionError(null)
    setNotice('')
    try {
      await appointmentsApi.updateStatus(appt.appointmentId, 'Completed')
      setNotice(
        `Marked ${appt.customerName}'s ${appt.purpose} visit (${formatManilaDate(
          appt.slotDate
        )}) as Completed.`
      )
      reloadAppointments()
    } catch (err) {
      setActionError(err)
    } finally {
      setUpdatingId(null)
    }
  }

  const openStatusConfirm = (appointment, targetStatus) => {
    setStatusConfirm({ appointment, targetStatus })
    setModalError(null)
  }

  const handleConfirmStatusUpdate = async () => {
    if (!statusConfirm) return
    const { appointment, targetStatus } = statusConfirm
    setModalSaving(true)
    setModalError(null)
    try {
      await appointmentsApi.updateStatus(appointment.appointmentId, targetStatus)
      const triggeredRestriction =
        targetStatus === 'No-Show' && appointment.customerNoShowCount + 1 >= 3
      setStatusConfirm(null)
      setActionError(null)
      setNotice(
        triggeredRestriction
          ? `Marked ${appointment.customerName} as No-Show (${
              appointment.customerNoShowCount + 1
            } total). Account is now BOOKING RESTRICTED.`
          : `Updated ${appointment.customerName}'s appointment status to ${targetStatus}.`
      )
      reloadAppointments()
    } catch (err) {
      setModalError(err)
    } finally {
      setModalSaving(false)
    }
  }

  const resetFilters = () => {
    setSearch('')
    setPurposeFilter('')
    setStatusFilter('')
    setDateFilter('')
    setPage(0)
  }

  const hasFilters = Boolean(search || purposeFilter || statusFilter || dateFilter)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Module 2 · Store Visit Queue</span>
          <h1 className="page-title">Customer Appointments</h1>
          <p className="page-subtitle">
            Search all Cebu City fitting and pickup bookings, update attendance status, and monitor
            No-Show standing.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadAppointments}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link to="/manager/time-slots" className="btn btn-primary">
            <CalendarClock size={16} aria-hidden="true" />
            <span>Manage Time Slots</span>
          </Link>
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

      {/* Filters */}
      <section className="filter-bar" aria-label="Filter all customer appointments">
        <div className="filter-group filter-group--search">
          <label htmlFor="mgr-appt-search" className="filter-label">
            Customer Name
          </label>
          <div className="input-with-addon">
            <input
              id="mgr-appt-search"
              type="search"
              className="form-input"
              placeholder="Search customer name or contact..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
            />
            <span className="input-addon-btn" aria-hidden="true" style={{ pointerEvents: 'none' }}>
              <Search size={16} />
            </span>
          </div>
        </div>

        <div className="filter-group">
          <label htmlFor="mgr-appt-purpose" className="filter-label">
            Purpose
          </label>
          <select
            id="mgr-appt-purpose"
            className="form-select"
            value={purposeFilter}
            onChange={(e) => {
              setPurposeFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Purposes</option>
            <option value="Fitting">Fitting</option>
            <option value="Pickup">Pickup</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="mgr-appt-status" className="filter-label">
            Status
          </label>
          <select
            id="mgr-appt-status"
            className="form-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Statuses</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
            <option value="No-Show">No-Show</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="mgr-appt-date" className="filter-label">
            Slot Date (PHT)
          </label>
          <input
            id="mgr-appt-date"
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

      {loading && pageData.content.length === 0 ? (
        <LoadingState label="Loading customer appointments..." />
      ) : loadError ? (
        <ErrorState
          error={loadError}
          title="Could not load appointments"
          onRetry={reloadAppointments}
        />
      ) : pageData.content.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No appointments match filters"
          description={
            hasFilters
              ? 'Try widening your customer search, status, or date filter.'
              : 'Customer fitting and pickup appointments will appear here once booked.'
          }
          action={
            hasFilters ? (
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                Clear Filters
              </button>
            ) : null
          }
        />
      ) : (
        <>
          {/* Desktop Sticky Table */}
          <div className="ops-desktop-table table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>No-Show Standing</th>
                  <th>Purpose</th>
                  <th>Slot Date &amp; Time (PHT)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageData.content.map((appt) => {
                  const isScheduled = appt.status === 'Scheduled'
                  const isRestricted =
                    appt.customerBookingRestricted || appt.customerNoShowCount >= 3
                  const isBusy = updatingId === appt.appointmentId
                  return (
                    <tr key={appt.appointmentId}>
                      <td>
                        <div className="font-semibold">{appt.customerName}</div>
                        {appt.customerEmail ? (
                          <div className="text-xs text-muted">{appt.customerEmail}</div>
                        ) : null}
                      </td>
                      <td className="tabular text-sm text-secondary">
                        {appt.customerContactNumber || '—'}
                      </td>
                      <td>
                        <span
                          className={`noshow-badge ${
                            isRestricted
                              ? 'noshow-badge--danger'
                              : appt.customerNoShowCount === 2
                                ? 'noshow-badge--warn'
                                : ''
                          }`}
                        >
                          {isRestricted ? <ShieldAlert size={12} aria-hidden="true" /> : null}
                          <span>
                            {appt.customerNoShowCount} No-Show
                            {appt.customerNoShowCount === 1 ? '' : 's'}
                            {isRestricted ? ' · Restricted' : ''}
                          </span>
                        </span>
                      </td>
                      <td>
                        <StatusChip status={appt.purpose} />
                      </td>
                      <td className="tabular">
                        <div className="font-semibold">{formatManilaDate(appt.slotDate)}</div>
                        <div className="text-xs text-muted">
                          {formatTimeRange(appt.startTime, appt.endTime)}
                        </div>
                      </td>
                      <td>
                        <StatusChip status={appt.status} />
                      </td>
                      <td>
                        {isScheduled ? (
                          <div className="ops-action-row">
                            <button
                              type="button"
                              className="btn btn-outline-yellow btn-sm"
                              disabled={isBusy}
                              onClick={() => handleDirectComplete(appt)}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>{isBusy ? 'Saving...' : 'Complete'}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={isBusy}
                              onClick={() => openStatusConfirm(appt, 'No-Show')}
                            >
                              <AlertTriangle size={14} aria-hidden="true" />
                              <span>No-Show</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={isBusy}
                              onClick={() => openStatusConfirm(appt, 'Cancelled')}
                            >
                              <Ban size={14} aria-hidden="true" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted tabular">
                            Updated {formatManilaDateTime(appt.updatedAt || appt.createdAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="ops-mobile-cards">
            {pageData.content.map((appt) => {
              const isScheduled = appt.status === 'Scheduled'
              const isRestricted =
                appt.customerBookingRestricted || appt.customerNoShowCount >= 3
              const isBusy = updatingId === appt.appointmentId
              return (
                <article
                  key={appt.appointmentId}
                  className={`slot-card ops-mobile-card ${
                    isRestricted ? 'slot-card--closed' : 'slot-card--magenta'
                  }`}
                >
                  <div className="cluster-between" style={{ alignItems: 'flex-start' }}>
                    <div className="stack-xs">
                      <div className="font-semibold">{appt.customerName}</div>
                      {appt.customerContactNumber ? (
                        <div className="text-xs text-muted tabular">
                          <Phone
                            size={12}
                            style={{ verticalAlign: '-2px', marginRight: 4 }}
                            aria-hidden="true"
                          />
                          {appt.customerContactNumber}
                        </div>
                      ) : null}
                    </div>
                    <StatusChip status={appt.status} />
                  </div>

                  <div className="cluster" style={{ gap: 6 }}>
                    <StatusChip status={appt.purpose} />
                    <span
                      className={`noshow-badge ${
                        isRestricted
                          ? 'noshow-badge--danger'
                          : appt.customerNoShowCount === 2
                            ? 'noshow-badge--warn'
                            : ''
                      }`}
                    >
                      {appt.customerNoShowCount} No-Shows{isRestricted ? ' · Restricted' : ''}
                    </span>
                  </div>

                  <div className="tabular text-sm text-secondary">
                    {formatManilaDate(appt.slotDate)} ·{' '}
                    <strong>{formatTimeRange(appt.startTime, appt.endTime)}</strong>
                  </div>

                  {isScheduled ? (
                    <div
                      className="ops-action-row"
                      style={{ paddingTop: 10, borderTop: '1px solid var(--border-line)' }}
                    >
                      <button
                        type="button"
                        className="btn btn-outline-yellow"
                        disabled={isBusy}
                        onClick={() => handleDirectComplete(appt)}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>{isBusy ? 'Saving...' : 'Complete'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={isBusy}
                        onClick={() => openStatusConfirm(appt, 'No-Show')}
                      >
                        <AlertTriangle size={15} aria-hidden="true" />
                        <span>No-Show</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={isBusy}
                        onClick={() => openStatusConfirm(appt, 'Cancelled')}
                      >
                        <span>Cancel</span>
                      </button>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>

          <Pagination
            page={pageData.page}
            totalPages={pageData.totalPages}
            totalElements={pageData.totalElements}
            pageSize={pageData.size}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Confirm No-Show / Cancel Modal */}
      <Modal
        open={Boolean(statusConfirm)}
        onClose={() => !modalSaving && setStatusConfirm(null)}
        title={
          statusConfirm?.targetStatus === 'No-Show'
            ? 'Mark Appointment as No-Show'
            : 'Cancel Customer Appointment'
        }
        subtitle={
          statusConfirm
            ? `${statusConfirm.appointment.customerName} · ${formatManilaDate(
                statusConfirm.appointment.slotDate
              )} (${formatTimeRange(
                statusConfirm.appointment.startTime,
                statusConfirm.appointment.endTime
              )})`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={modalSaving}
              onClick={() => setStatusConfirm(null)}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={modalSaving}
              onClick={handleConfirmStatusUpdate}
            >
              <span>
                {modalSaving
                  ? 'Updating...'
                  : statusConfirm?.targetStatus === 'No-Show'
                    ? 'Confirm No-Show'
                    : 'Confirm Cancel'}
              </span>
            </button>
          </>
        }
      >
        {statusConfirm ? (
          <div className="stack-md">
            {modalError ? (
              <DeniedBanner error={modalError} onDismiss={() => setModalError(null)} />
            ) : null}

            {statusConfirm.targetStatus === 'No-Show' ? (
              <>
                <div className="surface-card stack-xs" style={{ padding: 14 }}>
                  <div className="ops-meta-row">
                    <span className="text-muted">Current No-Shows</span>
                    <strong className="tabular">
                      {statusConfirm.appointment.customerNoShowCount}
                    </strong>
                  </div>
                  <div className="ops-meta-row">
                    <span className="text-muted">After This Update</span>
                    <strong
                      className={`tabular ${
                        statusConfirm.appointment.customerNoShowCount + 1 >= 3
                          ? 'text-red'
                          : 'text-yellow'
                      }`}
                    >
                      {statusConfirm.appointment.customerNoShowCount + 1} / 3
                    </strong>
                  </div>
                </div>

                {statusConfirm.appointment.customerNoShowCount + 1 >= 3 ? (
                  <div className="denied-banner" role="alert">
                    <div className="denied-banner__icon" aria-hidden="true">
                      <ShieldAlert size={20} />
                    </div>
                    <div className="denied-banner__body">
                      <div className="denied-banner__header">
                        <span className="denied-stamp">RESTRICTION TRIGGER</span>
                      </div>
                      <p className="denied-banner__message">
                        This marks {statusConfirm.appointment.customerName}&apos;s{' '}
                        <span className="tabular">
                          #{statusConfirm.appointment.customerNoShowCount + 1}
                        </span>{' '}
                        No-Show and will immediately restrict their account from booking future
                        appointments.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-secondary text-sm">
                    Recording a No-Show counts toward the 3 No-Show booking restriction threshold.
                  </p>
                )}
              </>
            ) : (
              <p className="text-secondary">
                Cancelling this appointment frees up the customer&apos;s reserved spot in the time
                slot immediately.
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AppointmentsPage
