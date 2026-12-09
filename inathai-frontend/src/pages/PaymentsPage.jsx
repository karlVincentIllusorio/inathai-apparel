import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  CreditCard,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react'
import { paymentsApi } from '../api/client'
import CurrencyValue from '../components/CurrencyValue'
import DeniedBanner from '../components/DeniedBanner'
import Modal from '../components/Modal'
import Pagination from '../components/Pagination'
import ReceiptModal from '../components/ReceiptModal'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { useAuth } from '../context/AuthContext'
import { formatManilaDateTime } from '../utils/format'
import '../features/commerce/commerce.css'

const PAGE_SIZE = 10

function normalizePaymentRow(raw) {
  const order = raw?.order || {}
  return {
    paymentId: raw?.paymentId ?? raw?.id,
    orderId: raw?.orderId ?? order.orderId ?? null,
    orderNumber: raw?.orderNumber ?? order.orderNumber ?? `ORD-${raw?.orderId ?? '—'}`,
    orderStatus: raw?.orderStatus ?? order.status ?? 'Placed',
    customerName: raw?.customerName ?? raw?.userName ?? order.customerName ?? 'Customer',
    customerEmail: raw?.customerEmail ?? raw?.userEmail ?? '',
    paymentMethod: raw?.paymentMethod || '—',
    paymentAmount: Number(raw?.paymentAmount ?? raw?.amount ?? 0),
    status: raw?.status || 'Pending',
    paidAt: raw?.paidAt ?? null,
    createdAt: raw?.createdAt ?? null,
    receiptId: raw?.receiptId ?? null,
    receiptNumber: raw?.receiptNumber ?? null,
  }
}

export function PaymentsPage() {
  const { isManager } = useAuth()

  // Filters & pagination
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(0)

  // Data state
  const [payments, setPayments] = useState([])
  const [pageMeta, setPageMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  // Action state
  const [updatingId, setUpdatingId] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [actionSuccess, setActionSuccess] = useState(null)

  // Confirm Mark Failed modal
  const [failTarget, setFailTarget] = useState(null)

  // Receipt modal target
  const [receiptTarget, setReceiptTarget] = useState(null)

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 250)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const loadPayments = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    setReloadTick((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    paymentsApi
      .list({
        search: search || undefined,
        paymentMethod: methodFilter || undefined,
        status: statusFilter || undefined,
        date: dateFilter || undefined,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((data) => {
        if (cancelled) return
        const content = Array.isArray(data)
          ? data
          : Array.isArray(data?.content)
            ? data.content
            : []
        setPayments(content.map(normalizePaymentRow))
        setPageMeta({
          page: Number(data?.page ?? page),
          size: Number(data?.size ?? PAGE_SIZE),
          totalElements: Number(data?.totalElements ?? content.length),
          totalPages: Math.max(1, Number(data?.totalPages ?? 1)),
        })
        setLoadError(null)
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
  }, [search, methodFilter, statusFilter, dateFilter, page, reloadTick])

  const handleUpdatePaymentStatus = async (payment, nextStatus) => {
    setUpdatingId(payment.paymentId)
    setActionError(null)
    setActionSuccess(null)
    try {
      const updated = await paymentsApi.updateStatus(payment.paymentId, nextStatus)
      setFailTarget(null)
      await loadPayments()

      if (nextStatus === 'Paid') {
        setActionSuccess({
          message: `Verified ${payment.paymentMethod} payment for ${payment.orderNumber} as Paid. Official receipt issued.`,
          paymentId: updated?.paymentId ?? payment.paymentId,
          orderId: payment.orderId,
        })
      } else {
        setActionSuccess({
          message: `Marked ${payment.paymentMethod} payment for ${payment.orderNumber} as Failed. Customer may retry payment while order stays Placed.`,
          paymentId: null,
          orderId: null,
        })
      }
    } catch (err) {
      setFailTarget(null)
      setActionError(err)
    } finally {
      setUpdatingId(null)
    }
  }

  const hasFilters = Boolean(search || methodFilter || statusFilter || dateFilter)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">
            {isManager ? 'Store Manager · Cebu City' : 'Payment History'}
          </span>
          <h1 className="page-title">Payments &amp; Receipts</h1>
          <p className="page-subtitle">
            {isManager
              ? 'Verify pending Cash, GCash, and Bank Transfer payments and print official InaThai Apparel receipts.'
              : 'Review your payment records and open printable official receipts.'}
          </p>
        </div>

        <div className="page-actions">
          <Link to={isManager ? '/manager/orders' : '/orders'} className="btn btn-secondary">
            <ReceiptText size={17} aria-hidden="true" />
            <span>{isManager ? 'View All Orders' : 'My Orders'}</span>
          </Link>
        </div>
      </header>

      {actionError ? (
        <DeniedBanner error={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      {actionSuccess ? (
        <div className="alert-banner alert-banner--success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div className="cluster-between" style={{ flex: 1 }}>
            <span>{actionSuccess.message}</span>
            <div className="cluster" style={{ gap: 8 }}>
              {actionSuccess.paymentId ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setReceiptTarget({
                      paymentId: actionSuccess.paymentId,
                      orderId: actionSuccess.orderId,
                    })
                  }
                >
                  <Printer size={14} aria-hidden="true" />
                  <span>Print Receipt</span>
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setActionSuccess(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Filter Bar */}
      <section className="filter-bar" aria-label="Filter payments">
        <div className="filter-group filter-group--search">
          <label htmlFor="pay-search" className="filter-label">
            Search Order # or Customer
          </label>
          <div className="input-with-addon">
            <input
              id="pay-search"
              type="search"
              className="form-input"
              placeholder="ORD-..., Marco Reyes..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <span className="input-addon-btn" aria-hidden="true" style={{ pointerEvents: 'none' }}>
              <Search size={17} />
            </span>
          </div>
        </div>

        <div className="filter-group">
          <label htmlFor="pay-method" className="filter-label">
            Payment Method
          </label>
          <select
            id="pay-method"
            className="form-select"
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Methods</option>
            <option value="Cash">Cash</option>
            <option value="GCash">GCash</option>
            <option value="Bank Transfer">Bank Transfer</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="pay-status" className="filter-label">
            Payment Status
          </label>
          <select
            id="pay-status"
            className="form-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="pay-date" className="filter-label">
            Date
          </label>
          <input
            id="pay-date"
            type="date"
            className="form-input tabular"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value)
              setPage(0)
            }}
          />
        </div>

        {hasFilters ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSearchInput('')
              setSearch('')
              setMethodFilter('')
              setStatusFilter('')
              setDateFilter('')
              setPage(0)
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : null}
      </section>

      {/* Payments Content */}
      {loading && payments.length === 0 ? (
        <LoadingState label="Loading payment transactions..." />
      ) : loadError && payments.length === 0 ? (
        <ErrorState error={loadError} title="Could not load payments" onRetry={loadPayments} />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No payment records found"
          description="Try clearing your filters or check back once customers submit payments."
          action={
            hasFilters ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setSearchInput('')
                  setSearch('')
                  setMethodFilter('')
                  setStatusFilter('')
                  setDateFilter('')
                  setPage(0)
                }}
              >
                Clear Filters
              </button>
            ) : null
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="table-wrap commerce-desktop-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th className="num">Paid / Logged (PHT)</th>
                  <th>Receipt #</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => {
                  const stLower = String(payment.status).toLowerCase()
                  const isPaid = stLower === 'paid'
                  const isPending = stLower === 'pending'
                  const canVerify =
                    isManager && isPending && String(payment.orderStatus).toLowerCase() === 'placed'

                  return (
                    <tr key={payment.paymentId}>
                      <td>
                        <div className="font-semibold tabular">{payment.orderNumber}</div>
                        {String(payment.orderStatus).toLowerCase() === 'cancelled' ? (
                          <span className="text-xs text-red">Order Cancelled</span>
                        ) : null}
                      </td>
                      <td>
                        <div className="font-semibold">{payment.customerName}</div>
                        {payment.customerEmail ? (
                          <div className="text-xs text-muted">{payment.customerEmail}</div>
                        ) : null}
                      </td>
                      <td>{payment.paymentMethod}</td>
                      <td className="num font-semibold">
                        <CurrencyValue amount={payment.paymentAmount} />
                      </td>
                      <td>
                        <StatusChip status={payment.status} />
                      </td>
                      <td className="num text-sm text-muted">
                        {formatManilaDateTime(payment.paidAt || payment.createdAt)}
                      </td>
                      <td className="tabular text-sm">
                        {payment.receiptNumber ? (
                          <span className="text-yellow font-semibold">{payment.receiptNumber}</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="num">
                        <div className="table-actions">
                          {canVerify ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                disabled={updatingId === payment.paymentId}
                                onClick={() => handleUpdatePaymentStatus(payment, 'Paid')}
                              >
                                <CheckCircle2 size={14} aria-hidden="true" />
                                <span>
                                  {updatingId === payment.paymentId ? 'Verifying...' : 'Verify Paid'}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={updatingId === payment.paymentId}
                                onClick={() => setFailTarget(payment)}
                              >
                                <XCircle size={14} aria-hidden="true" />
                                <span>Mark Failed</span>
                              </button>
                            </>
                          ) : null}

                          {isPaid ? (
                            <button
                              type="button"
                              className="btn btn-outline-yellow btn-sm"
                              onClick={() =>
                                setReceiptTarget({
                                  paymentId: payment.paymentId,
                                  orderId: payment.orderId,
                                })
                              }
                            >
                              <Printer size={14} aria-hidden="true" />
                              <span>View &amp; Print Receipt</span>
                            </button>
                          ) : null}

                          {!canVerify && !isPaid ? (
                            <span className="text-xs text-muted">No actions</span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (<768px) */}
          <div className="commerce-mobile-list">
            {payments.map((payment) => {
              const stLower = String(payment.status).toLowerCase()
              const isPaid = stLower === 'paid'
              const isPending = stLower === 'pending'
              const canVerify =
                isManager && isPending && String(payment.orderStatus).toLowerCase() === 'placed'

              return (
                <article key={payment.paymentId} className="commerce-mobile-card">
                  <div className="cluster-between">
                    <span className="font-display font-bold tabular">{payment.orderNumber}</span>
                    <StatusChip status={payment.status} />
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Customer</span>
                    <span className="font-semibold">{payment.customerName}</span>
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Method</span>
                    <span>{payment.paymentMethod}</span>
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Amount</span>
                    <span className="font-bold text-yellow">
                      <CurrencyValue amount={payment.paymentAmount} />
                    </span>
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">{isPaid ? 'Paid At' : 'Logged At'}</span>
                    <span className="text-xs text-muted tabular">
                      {formatManilaDateTime(payment.paidAt || payment.createdAt)}
                    </span>
                  </div>

                  {payment.receiptNumber ? (
                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Receipt #</span>
                      <span className="font-semibold text-yellow tabular">
                        {payment.receiptNumber}
                      </span>
                    </div>
                  ) : null}

                  {canVerify || isPaid ? (
                    <div className="commerce-mobile-card__actions">
                      {canVerify ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-success"
                            disabled={updatingId === payment.paymentId}
                            onClick={() => handleUpdatePaymentStatus(payment, 'Paid')}
                          >
                            <CheckCircle2 size={16} aria-hidden="true" />
                            <span>Verify Paid</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={updatingId === payment.paymentId}
                            onClick={() => setFailTarget(payment)}
                          >
                            <XCircle size={16} aria-hidden="true" />
                            <span>Mark Failed</span>
                          </button>
                        </>
                      ) : null}

                      {isPaid ? (
                        <button
                          type="button"
                          className="btn btn-outline-yellow"
                          onClick={() =>
                            setReceiptTarget({
                              paymentId: payment.paymentId,
                              orderId: payment.orderId,
                            })
                          }
                        >
                          <Printer size={16} aria-hidden="true" />
                          <span>View &amp; Print Receipt</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>

          <Pagination
            page={pageMeta.page}
            totalPages={pageMeta.totalPages}
            totalElements={pageMeta.totalElements}
            size={pageMeta.size}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Mark Failed Confirmation Modal */}
      <Modal
        open={Boolean(failTarget)}
        onClose={() => !updatingId && setFailTarget(null)}
        title="Mark Payment Failed"
        subtitle={failTarget ? `Order ${failTarget.orderNumber} · ${failTarget.paymentMethod}` : ''}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={Boolean(updatingId)}
              onClick={() => setFailTarget(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={Boolean(updatingId)}
              onClick={() => failTarget && handleUpdatePaymentStatus(failTarget, 'Failed')}
            >
              <XCircle size={16} aria-hidden="true" />
              <span>{updatingId ? 'Updating...' : 'Confirm Mark Failed'}</span>
            </button>
          </>
        }
      >
        <div className="stack-sm">
          <p className="text-secondary">
            Mark <strong>{failTarget?.paymentMethod}</strong> payment of{' '}
            <strong className="text-yellow">
              <CurrencyValue amount={failTarget?.paymentAmount ?? 0} />
            </strong>{' '}
            for order <strong className="tabular">{failTarget?.orderNumber}</strong> as{' '}
            <strong>Failed</strong>?
          </p>
          <p className="text-sm text-muted">
            No receipt will be issued. The customer will be able to submit a new payment attempt while the order remains Placed.
          </p>
        </div>
      </Modal>

      {/* Printable Receipt Modal */}
      <ReceiptModal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        paymentId={receiptTarget?.paymentId}
        orderId={receiptTarget?.orderId}
      />
    </div>
  )
}

export default PaymentsPage
