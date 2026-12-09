import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban,
  Banknote,
  Bike,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit3,
  Eye,
  MapPin,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  XCircle,
} from 'lucide-react'
import { ordersApi, paymentsApi } from '../api/client'
import CurrencyValue from '../components/CurrencyValue'
import DeniedBanner from '../components/DeniedBanner'
import Modal from '../components/Modal'
import Pagination from '../components/Pagination'
import ReceiptModal from '../components/ReceiptModal'
import SizeTag from '../components/SizeTag'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { useAuth } from '../context/AuthContext'
import { formatManilaDateTime } from '../utils/format'
import '../features/commerce/commerce.css'

const PAGE_SIZE = 10
const PHONE_RE = /^(09\d{9}|\+639\d{9}|[\d+\-\s()]{7,20})$/

const PAYMENT_METHODS = [
  { value: 'Cash', label: 'Cash', Icon: Banknote },
  { value: 'GCash', label: 'GCash', Icon: Smartphone },
  { value: 'Bank Transfer', label: 'Bank Transfer', Icon: Building2 },
]

function normalizePayment(raw) {
  return {
    paymentId: raw?.paymentId ?? raw?.id,
    orderId: raw?.orderId ?? null,
    paymentMethod: raw?.paymentMethod || '—',
    paymentAmount: Number(raw?.paymentAmount ?? raw?.amount ?? 0),
    status: raw?.status || 'Pending',
    paidAt: raw?.paidAt ?? null,
    createdAt: raw?.createdAt ?? null,
    receiptId: raw?.receiptId ?? null,
    receiptNumber: raw?.receiptNumber ?? null,
  }
}

function normalizeOrder(raw) {
  const payments = Array.isArray(raw?.payments) ? raw.payments.map(normalizePayment) : []
  const paidPayment = payments.find((p) => String(p.status).toLowerCase() === 'paid') || null
  const derivedPaymentStatus =
    raw?.paymentStatus ||
    (paidPayment
      ? 'Paid'
      : payments.length > 0
        ? payments[0].status
        : 'Unpaid')

  const items = Array.isArray(raw?.items)
    ? raw.items.map((item, idx) => ({
        key: item.orderItemId ?? item.productId ?? idx,
        productId: item.productId,
        productName: item.productName ?? item.name ?? `Product #${item.productId ?? idx + 1}`,
        size: item.productSize ?? item.size ?? 'OS',
        quantity: Number(item.quantity ?? 1),
        unitPrice: Number(item.unitPrice ?? item.price ?? 0),
        subtotal: Number(item.subtotal ?? Number(item.unitPrice ?? 0) * Number(item.quantity ?? 1)),
      }))
    : []

  return {
    orderId: raw?.orderId ?? raw?.id,
    orderNumber: raw?.orderNumber || `ORD-${raw?.orderId ?? raw?.id ?? ''}`,
    userId: raw?.userId ?? raw?.customer?.userId ?? null,
    customerName: raw?.customerName ?? raw?.userName ?? raw?.customer?.name ?? 'Customer',
    customerEmail: raw?.customerEmail ?? raw?.userEmail ?? raw?.customer?.email ?? '',
    fulfillmentType: raw?.fulfillmentType || 'Collector',
    contactNumber: raw?.contactNumber || '—',
    deliveryAddress: raw?.deliveryAddress || '',
    totalAmount: Number(raw?.totalAmount ?? 0),
    status: raw?.status || 'Placed',
    paymentStatus: derivedPaymentStatus,
    paidPaymentId: raw?.paidPaymentId ?? paidPayment?.paymentId ?? null,
    receiptNumber: raw?.receiptNumber ?? paidPayment?.receiptNumber ?? null,
    items,
    payments,
    createdAt: raw?.createdAt ?? null,
    updatedAt: raw?.updatedAt ?? null,
  }
}

export function OrdersPage() {
  const { isManager, isCustomer } = useAuth()

  // Filters & pagination
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(0)

  // List state
  const [orders, setOrders] = useState([])
  const [pageMeta, setPageMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  // Page feedback
  const [pageNotice, setPageNotice] = useState('')
  const [pageError, setPageError] = useState(null)

  // Detail modal state
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState(null)
  const [detailNotice, setDetailNotice] = useState('')

  // Edit unpaid order state (inside detail modal)
  const [editMode, setEditMode] = useState(false)
  const [editForm, setEditForm] = useState({
    fulfillmentType: 'Collector',
    contactNumber: '',
    deliveryAddress: '',
  })
  const [editTouched, setEditTouched] = useState({})
  const [editSaving, setEditSaving] = useState(false)

  // Cancel confirmation state
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  // Manager verify/fail payment state
  const [updatingPaymentId, setUpdatingPaymentId] = useState(null)

  // Make / Retry Payment modal state
  const [payModalOrder, setPayModalOrder] = useState(null)
  const [payMethod, setPayMethod] = useState('GCash')
  const [payAmount, setPayAmount] = useState('')
  const [simOutcome, setSimOutcome] = useState('Paid')
  const [paySubmitting, setPaySubmitting] = useState(false)
  const [payError, setPayError] = useState(null)

  // Receipt modal state
  const [receiptTarget, setReceiptTarget] = useState(null)

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 250)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const loadOrders = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    setReloadTick((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    ordersApi
      .list({
        search: search || undefined,
        status: statusFilter || undefined,
        paymentStatus: paymentStatusFilter || undefined,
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
        setOrders(content.map(normalizeOrder))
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
  }, [search, statusFilter, paymentStatusFilter, dateFilter, page, reloadTick])

  const openOrderDetail = useCallback(async (orderSummary) => {
    const id = orderSummary?.orderId ?? orderSummary?.id
    if (!id) return
    setSelectedOrder(normalizeOrder(orderSummary))
    setDetailLoading(true)
    setDetailError(null)
    setDetailNotice('')
    setEditMode(false)
    setCancelConfirmOpen(false)
    try {
      const fresh = await ordersApi.getById(id)
      const normalized = normalizeOrder(fresh)
      setSelectedOrder(normalized)
      setEditForm({
        fulfillmentType: normalized.fulfillmentType,
        contactNumber: normalized.contactNumber === '—' ? '' : normalized.contactNumber,
        deliveryAddress: normalized.deliveryAddress || '',
      })
    } catch (err) {
      setDetailError(err)
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const refreshOrderDetail = useCallback(async (orderId) => {
    try {
      const fresh = await ordersApi.getById(orderId)
      const normalized = normalizeOrder(fresh)
      setSelectedOrder(normalized)
      setEditForm({
        fulfillmentType: normalized.fulfillmentType,
        contactNumber: normalized.contactNumber === '—' ? '' : normalized.contactNumber,
        deliveryAddress: normalized.deliveryAddress || '',
      })
      return normalized
    } catch (err) {
      setDetailError(err)
      return null
    }
  }, [])

  const openPaymentModal = (order) => {
    setPayModalOrder(order)
    setPayMethod('GCash')
    setPayAmount(Number(order.totalAmount ?? 0).toFixed(2))
    setSimOutcome('Paid')
    setPayError(null)
  }

  const validateEditOrder = () => {
    const errors = {}
    if (!editForm.contactNumber.trim()) {
      errors.contactNumber = 'Contact number is required.'
    } else if (!PHONE_RE.test(editForm.contactNumber.trim())) {
      errors.contactNumber = 'Enter a valid Philippine mobile or phone number.'
    }
    if (editForm.fulfillmentType === 'Rider' && !editForm.deliveryAddress.trim()) {
      errors.deliveryAddress = 'Delivery address is required for Rider delivery.'
    }
    return errors
  }

  const editFieldErrors = validateEditOrder()

  const handleSaveOrderEdit = async (event) => {
    event.preventDefault()
    if (!selectedOrder) return
    setEditTouched({ contactNumber: true, deliveryAddress: true })
    setDetailError(null)
    setDetailNotice('')

    if (Object.keys(editFieldErrors).length > 0) return

    setEditSaving(true)
    try {
      const updated = await ordersApi.update(selectedOrder.orderId, {
        fulfillmentType: editForm.fulfillmentType,
        contactNumber: editForm.contactNumber.trim(),
        deliveryAddress:
          editForm.fulfillmentType === 'Rider' ? editForm.deliveryAddress.trim() : null,
      })
      const normalized = normalizeOrder(updated)
      setSelectedOrder(normalized)
      setEditMode(false)
      setDetailNotice('Order fulfillment and contact details updated.')
      await loadOrders()
    } catch (err) {
      setDetailError(err)
    } finally {
      setEditSaving(false)
    }
  }

  const handleCancelOrder = async () => {
    if (!selectedOrder) return
    setCancelling(true)
    setDetailError(null)
    setDetailNotice('')
    try {
      await ordersApi.cancel(selectedOrder.orderId)
      setCancelConfirmOpen(false)
      const msg = `Order ${selectedOrder.orderNumber} cancelled. Reserved inventory has been automatically restored to Cebu City stock.`
      setDetailNotice(msg)
      setPageNotice(msg)
      await Promise.all([refreshOrderDetail(selectedOrder.orderId), loadOrders()])
    } catch (err) {
      setCancelConfirmOpen(false)
      setDetailError(err)
    } finally {
      setCancelling(false)
    }
  }

  const handleSubmitPayment = async (event) => {
    event.preventDefault()
    if (!payModalOrder) return
    setPayError(null)

    const numericAmount = Number(payAmount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPayError({
        code: 'INVALID_PAYMENT_AMOUNT',
        message: 'Enter a valid payment amount greater than zero.',
        guidance: `Order total is ₱${Number(payModalOrder.totalAmount ?? 0).toFixed(2)}.`,
      })
      return
    }

    setPaySubmitting(true)
    try {
      const payload = {
        orderId: payModalOrder.orderId,
        paymentMethod: payMethod,
        paymentAmount: numericAmount,
      }
      if (payMethod !== 'Cash') {
        payload.simulatedOutcome = simOutcome
      }
      const createdPayment = await paymentsApi.create(payload)
      const statusLower = String(createdPayment?.status || '').toLowerCase()

      setPayModalOrder(null)
      await Promise.all([
        loadOrders(),
        selectedOrder && selectedOrder.orderId === payModalOrder.orderId
          ? refreshOrderDetail(payModalOrder.orderId)
          : Promise.resolve(),
      ])

      if (statusLower === 'paid') {
        const msg = `Payment verified (${payMethod}) for Order ${payModalOrder.orderNumber}. Official receipt issued.`
        setPageNotice(msg)
        setDetailNotice(msg)
        setReceiptTarget({
          paymentId: createdPayment.paymentId ?? createdPayment.id,
          orderId: payModalOrder.orderId,
        })
      } else if (statusLower === 'pending') {
        const msg = `${payMethod} payment submitted as Pending for Order ${payModalOrder.orderNumber}. Store Manager will verify shortly.`
        setPageNotice(msg)
        setDetailNotice(msg)
      } else {
        const msg = `${payMethod} payment attempt marked Failed for Order ${payModalOrder.orderNumber}. You can retry payment anytime while the order is Placed.`
        setDetailNotice(msg)
        setPageNotice(msg)
      }
    } catch (err) {
      setPayError(err)
    } finally {
      setPaySubmitting(false)
    }
  }

  const handleManagerPaymentStatus = async (payment, nextStatus) => {
    if (!selectedOrder) return
    setUpdatingPaymentId(payment.paymentId)
    setDetailError(null)
    setDetailNotice('')
    try {
      const updated = await paymentsApi.updateStatus(payment.paymentId, nextStatus)
      await Promise.all([refreshOrderDetail(selectedOrder.orderId), loadOrders()])
      if (nextStatus === 'Paid') {
        const msg = `Payment #${payment.paymentId} verified as Paid. Official receipt generated.`
        setDetailNotice(msg)
        setPageNotice(msg)
        if (updated?.paymentId || payment.paymentId) {
          setReceiptTarget({
            paymentId: updated?.paymentId ?? payment.paymentId,
            orderId: selectedOrder.orderId,
          })
        }
      } else {
        const msg = `Payment #${payment.paymentId} marked as ${nextStatus}.`
        setDetailNotice(msg)
        setPageNotice(msg)
      }
    } catch (err) {
      setDetailError(err)
    } finally {
      setUpdatingPaymentId(null)
    }
  }

  const hasFilters = Boolean(search || statusFilter || paymentStatusFilter || dateFilter)
  const selectedIsPlaced = selectedOrder?.status === 'Placed'
  const selectedIsPaid = String(selectedOrder?.paymentStatus || '').toLowerCase() === 'paid'

  const payTotal = Number(payModalOrder?.totalAmount ?? 0)
  const payNumInput = Number(payAmount)
  const payAmountMismatch =
    payAmount !== '' && Number.isFinite(payNumInput) && Math.abs(payNumInput - payTotal) > 0.005

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">
            {isManager ? 'Store Manager · Cebu City' : 'Customer Orders'}
          </span>
          <h1 className="page-title">{isManager ? 'All Store Orders' : 'My Orders'}</h1>
          <p className="page-subtitle">
            {isManager
              ? 'Inspect customer orders, verify pending payments, cancel unpaid orders, and print official receipts.'
              : 'Track your InaThai Apparel orders, update or cancel unpaid orders, make payments, and print receipts.'}
          </p>
        </div>

        <div className="page-actions">
          {isCustomer ? (
            <Link to="/catalog" className="btn btn-primary">
              <ShoppingBag size={17} aria-hidden="true" />
              <span>Shop Gear</span>
            </Link>
          ) : (
            <Link to="/manager/payments" className="btn btn-secondary">
              <CreditCard size={17} aria-hidden="true" />
              <span>Payments Portal</span>
            </Link>
          )}
        </div>
      </header>

      {pageError ? (
        <DeniedBanner error={pageError} onDismiss={() => setPageError(null)} />
      ) : null}

      {pageNotice ? (
        <div className="alert-banner alert-banner--success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div className="cluster-between" style={{ flex: 1 }}>
            <span>{pageNotice}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setPageNotice('')}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* Filter Bar */}
      <section className="filter-bar" aria-label="Filter orders">
        <div className="filter-group filter-group--search">
          <label htmlFor="ord-search" className="filter-label">
            {isManager ? 'Search Order # or Customer' : 'Search Order #'}
          </label>
          <div className="input-with-addon">
            <input
              id="ord-search"
              type="search"
              className="form-input"
              placeholder={isManager ? 'ORD-..., Marco Reyes...' : 'ORD-2026-...'}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <span className="input-addon-btn" aria-hidden="true" style={{ pointerEvents: 'none' }}>
              <Search size={17} />
            </span>
          </div>
        </div>

        <div className="filter-group">
          <label htmlFor="ord-status" className="filter-label">
            Order Status
          </label>
          <select
            id="ord-status"
            className="form-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Order Statuses</option>
            <option value="Placed">Placed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="ord-payment-status" className="filter-label">
            Payment Status
          </label>
          <select
            id="ord-payment-status"
            className="form-select"
            value={paymentStatusFilter}
            onChange={(e) => {
              setPaymentStatusFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Payment Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Unpaid">Unpaid</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="ord-date" className="filter-label">
            Order Date
          </label>
          <input
            id="ord-date"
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
              setStatusFilter('')
              setPaymentStatusFilter('')
              setDateFilter('')
              setPage(0)
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : null}
      </section>

      {/* Orders Listing */}
      {loading && orders.length === 0 ? (
        <LoadingState label="Loading InaThai orders..." />
      ) : loadError && orders.length === 0 ? (
        <ErrorState error={loadError} title="Could not load orders" onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No orders found"
          description={
            hasFilters
              ? 'Try clearing or adjusting your search and status filters.'
              : isCustomer
                ? 'You have not placed any InaThai Apparel orders yet.'
                : 'No customer orders have been placed yet.'
          }
          action={
            isCustomer && !hasFilters ? (
              <Link to="/catalog" className="btn btn-primary">
                <ShoppingBag size={17} aria-hidden="true" />
                <span>Browse Catalog</span>
              </Link>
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
                  {isManager ? <th>Customer</th> : null}
                  <th>Fulfillment</th>
                  <th className="num">Total</th>
                  <th>Order Status</th>
                  <th>Payment</th>
                  <th className="num">Created (PHT)</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const isPaid = String(order.paymentStatus).toLowerCase() === 'paid'
                  const canCustomerPay = isCustomer && order.status === 'Placed' && !isPaid

                  return (
                    <tr key={order.orderId}>
                      <td className="font-semibold tabular">{order.orderNumber}</td>
                      {isManager ? (
                        <td>
                          <div className="font-semibold">{order.customerName}</div>
                          <div className="text-xs text-muted tabular">{order.contactNumber}</div>
                        </td>
                      ) : null}
                      <td>
                        <StatusChip status={order.fulfillmentType} />
                      </td>
                      <td className="num font-semibold">
                        <CurrencyValue amount={order.totalAmount} />
                      </td>
                      <td>
                        <StatusChip status={order.status} />
                      </td>
                      <td>
                        <StatusChip status={order.paymentStatus || 'Unpaid'} />
                      </td>
                      <td className="num text-sm text-muted">
                        {formatManilaDateTime(order.createdAt)}
                      </td>
                      <td className="num">
                        <div className="table-actions">
                          {canCustomerPay ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openPaymentModal(order)}
                            >
                              <CreditCard size={14} aria-hidden="true" />
                              <span>Pay</span>
                            </button>
                          ) : null}
                          {isPaid ? (
                            <button
                              type="button"
                              className="btn btn-outline-yellow btn-sm"
                              onClick={() =>
                                setReceiptTarget({
                                  paymentId: order.paidPaymentId,
                                  orderId: order.orderId,
                                })
                              }
                            >
                              <Printer size={14} aria-hidden="true" />
                              <span>Receipt</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openOrderDetail(order)}
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>Details</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout (<768px, zero horizontal overflow) */}
          <div className="commerce-mobile-list">
            {orders.map((order) => {
              const isPaid = String(order.paymentStatus).toLowerCase() === 'paid'
              const canCustomerPay = isCustomer && order.status === 'Placed' && !isPaid

              return (
                <article key={order.orderId} className="commerce-mobile-card">
                  <div className="cluster-between">
                    <span className="font-display font-bold tabular">{order.orderNumber}</span>
                    <StatusChip status={order.status} />
                  </div>

                  {isManager ? (
                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Customer</span>
                      <span className="font-semibold">{order.customerName}</span>
                    </div>
                  ) : null}

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Fulfillment</span>
                    <StatusChip status={order.fulfillmentType} />
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Payment</span>
                    <StatusChip status={order.paymentStatus || 'Unpaid'} />
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Total Amount</span>
                    <span className="font-bold text-yellow">
                      <CurrencyValue amount={order.totalAmount} />
                    </span>
                  </div>

                  <div className="commerce-mobile-card__row">
                    <span className="text-muted">Created</span>
                    <span className="text-xs text-muted tabular">
                      {formatManilaDateTime(order.createdAt)}
                    </span>
                  </div>

                  <div className="commerce-mobile-card__actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => openOrderDetail(order)}
                    >
                      <Eye size={16} aria-hidden="true" />
                      <span>Details</span>
                    </button>
                    {canCustomerPay ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openPaymentModal(order)}
                      >
                        <CreditCard size={16} aria-hidden="true" />
                        <span>Pay Now</span>
                      </button>
                    ) : null}
                    {isPaid ? (
                      <button
                        type="button"
                        className="btn btn-outline-yellow"
                        onClick={() =>
                          setReceiptTarget({
                            paymentId: order.paidPaymentId,
                            orderId: order.orderId,
                          })
                        }
                      >
                        <Printer size={16} aria-hidden="true" />
                        <span>Receipt</span>
                      </button>
                    ) : null}
                  </div>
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

      {/* ================================================================
          ORDER DETAIL MODAL
          ================================================================ */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => {
          if (!editSaving && !cancelling) {
            setSelectedOrder(null)
            setEditMode(false)
            setCancelConfirmOpen(false)
          }
        }}
        title={selectedOrder ? `Order ${selectedOrder.orderNumber}` : 'Order Details'}
        subtitle={
          selectedOrder
            ? `Placed ${formatManilaDateTime(selectedOrder.createdAt)}`
            : ''
        }
        size="lg"
        footer={
          selectedOrder ? (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSelectedOrder(null)
                  setEditMode(false)
                  setCancelConfirmOpen(false)
                }}
              >
                Close
              </button>

              {selectedIsPaid ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    setReceiptTarget({
                      paymentId: selectedOrder.paidPaymentId,
                      orderId: selectedOrder.orderId,
                    })
                  }
                >
                  <Printer size={17} aria-hidden="true" />
                  <span>View &amp; Print Receipt</span>
                </button>
              ) : null}

              {isCustomer && selectedIsPlaced && !selectedIsPaid ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openPaymentModal(selectedOrder)}
                >
                  <CreditCard size={17} aria-hidden="true" />
                  <span>
                    {selectedOrder.payments.length > 0 ? 'Make / Retry Payment' : 'Make Payment'}
                  </span>
                </button>
              ) : null}
            </>
          ) : null
        }
      >
        {detailLoading && !selectedOrder ? (
          <LoadingState label="Loading order details..." compact />
        ) : selectedOrder ? (
          <div className="stack-md">
            {detailError ? (
              <DeniedBanner error={detailError} onDismiss={() => setDetailError(null)} />
            ) : null}

            {detailNotice ? (
              <div className="alert-banner alert-banner--success" role="status">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>{detailNotice}</span>
              </div>
            ) : null}

            {/* Top Status & Quick Action Bar */}
            <div className="cluster-between">
              <div className="cluster" style={{ gap: 8 }}>
                <StatusChip status={selectedOrder.status} />
                <StatusChip status={selectedOrder.paymentStatus || 'Unpaid'} />
                <StatusChip status={selectedOrder.fulfillmentType} />
              </div>

              {selectedIsPlaced && !selectedIsPaid ? (
                <div className="cluster" style={{ gap: 8 }}>
                  {isCustomer && !editMode ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setEditMode(true)
                        setEditTouched({})
                        setDetailError(null)
                      }}
                    >
                      <Edit3 size={15} aria-hidden="true" />
                      <span>Edit Order Details</span>
                    </button>
                  ) : null}

                  {!cancelConfirmOpen ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setCancelConfirmOpen(true)}
                    >
                      <Ban size={15} aria-hidden="true" />
                      <span>Cancel Unpaid Order</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Inline Cancel Confirmation */}
            {cancelConfirmOpen ? (
              <div className="surface-card surface-card--red stack-sm">
                <p className="font-semibold">
                  Cancel Order <span className="tabular">{selectedOrder.orderNumber}</span>?
                </p>
                <p className="text-sm text-secondary">
                  Cancelling this unpaid order will mark any pending payments as Cancelled and immediately restore reserved units back to store inventory via an Adjustment stock movement.
                </p>
                <div className="cluster" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={cancelling}
                    onClick={() => setCancelConfirmOpen(false)}
                  >
                    Keep Order
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={cancelling}
                    onClick={handleCancelOrder}
                  >
                    <Ban size={15} aria-hidden="true" />
                    <span>{cancelling ? 'Cancelling...' : 'Confirm Cancel Order'}</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Customer Edit Unpaid Order Form */}
            {editMode && isCustomer && selectedIsPlaced && !selectedIsPaid ? (
              <form
                className="surface-card surface-card--yellow form-grid"
                onSubmit={handleSaveOrderEdit}
                noValidate
              >
                <h3 className="section-title">Update Unpaid Order Details</h3>

                <div className="form-field">
                  <span className="form-label">Fulfillment Method</span>
                  <div className="fulfillment-grid" role="radiogroup" aria-label="Edit fulfillment">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={editForm.fulfillmentType === 'Collector'}
                      className={`fulfillment-option ${
                        editForm.fulfillmentType === 'Collector'
                          ? 'fulfillment-option--selected'
                          : ''
                      }`}
                      onClick={() =>
                        setEditForm((prev) => ({ ...prev, fulfillmentType: 'Collector' }))
                      }
                    >
                      <span className="fulfillment-option__title">
                        <MapPin size={16} aria-hidden="true" />
                        <span>Collector</span>
                      </span>
                      <span className="fulfillment-option__desc">In-Store Pickup (Cebu City)</span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={editForm.fulfillmentType === 'Rider'}
                      className={`fulfillment-option ${
                        editForm.fulfillmentType === 'Rider' ? 'fulfillment-option--selected' : ''
                      }`}
                      onClick={() =>
                        setEditForm((prev) => ({ ...prev, fulfillmentType: 'Rider' }))
                      }
                    >
                      <span className="fulfillment-option__title">
                        <Bike size={16} aria-hidden="true" />
                        <span>Rider</span>
                      </span>
                      <span className="fulfillment-option__desc">Cebu Delivery</span>
                    </button>
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="edit-ord-contact" className="form-label">
                    <span>
                      Contact Number<span className="form-label-required">*</span>
                    </span>
                  </label>
                  <input
                    id="edit-ord-contact"
                    type="tel"
                    className={`form-input tabular ${
                      editTouched.contactNumber && editFieldErrors.contactNumber
                        ? 'form-input--error'
                        : ''
                    }`}
                    value={editForm.contactNumber}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, contactNumber: e.target.value }))
                    }
                    onBlur={() => setEditTouched((prev) => ({ ...prev, contactNumber: true }))}
                  />
                  {editTouched.contactNumber && editFieldErrors.contactNumber ? (
                    <span className="field-error" role="alert">
                      {editFieldErrors.contactNumber}
                    </span>
                  ) : null}
                </div>

                {editForm.fulfillmentType === 'Rider' ? (
                  <div className="form-field">
                    <label htmlFor="edit-ord-address" className="form-label">
                      <span>
                        Delivery Address<span className="form-label-required">*</span>
                      </span>
                    </label>
                    <textarea
                      id="edit-ord-address"
                      rows={2}
                      className={`form-textarea ${
                        editTouched.deliveryAddress && editFieldErrors.deliveryAddress
                          ? 'form-textarea--error'
                          : ''
                      }`}
                      value={editForm.deliveryAddress}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, deliveryAddress: e.target.value }))
                      }
                      onBlur={() => setEditTouched((prev) => ({ ...prev, deliveryAddress: true }))}
                    />
                    {editTouched.deliveryAddress && editFieldErrors.deliveryAddress ? (
                      <span className="field-error" role="alert">
                        {editFieldErrors.deliveryAddress}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <div className="cluster" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={editSaving}
                    onClick={() => setEditMode(false)}
                  >
                    Cancel Edit
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={editSaving}>
                    {editSaving ? 'Saving...' : 'Save Order Details'}
                  </button>
                </div>
              </form>
            ) : (
              /* Read-only Metadata Grid */
              <div className="detail-kv-grid">
                <div className="detail-kv">
                  <span className="detail-kv__label">Customer</span>
                  <span className="detail-kv__value">
                    {selectedOrder.customerName}
                    {selectedOrder.customerEmail ? (
                      <span className="text-xs text-muted" style={{ display: 'block', fontWeight: 400 }}>
                        {selectedOrder.customerEmail}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="detail-kv">
                  <span className="detail-kv__label">Contact Number</span>
                  <span className="detail-kv__value tabular">{selectedOrder.contactNumber}</span>
                </div>
                <div className="detail-kv">
                  <span className="detail-kv__label">Fulfillment</span>
                  <span className="detail-kv__value">
                    {selectedOrder.fulfillmentType === 'Rider'
                      ? 'Rider (Cebu Delivery)'
                      : 'Collector (In-Store Pickup — Cebu City)'}
                  </span>
                </div>
                <div className="detail-kv">
                  <span className="detail-kv__label">Order Total</span>
                  <span className="detail-kv__value text-yellow">
                    <CurrencyValue amount={selectedOrder.totalAmount} />
                  </span>
                </div>
                {selectedOrder.fulfillmentType === 'Rider' ? (
                  <div className="detail-kv" style={{ gridColumn: '1 / -1' }}>
                    <span className="detail-kv__label">Delivery Address</span>
                    <span className="detail-kv__value">
                      {selectedOrder.deliveryAddress || '—'}
                    </span>
                  </div>
                ) : null}
              </div>
            )}

            {/* Items Breakdown */}
            <div className="stack-xs">
              <h3 className="section-title">Order Items</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Size</th>
                      <th className="num">Qty</th>
                      <th className="num">Unit Price</th>
                      <th className="num">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrder.items.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-muted text-sm">
                          {detailLoading ? 'Loading line items...' : 'No line items available.'}
                        </td>
                      </tr>
                    ) : (
                      selectedOrder.items.map((item) => (
                        <tr key={item.key}>
                          <td className="font-semibold">{item.productName}</td>
                          <td>
                            <SizeTag size={item.size} />
                          </td>
                          <td className="num tabular">{item.quantity}</td>
                          <td className="num">
                            <CurrencyValue amount={item.unitPrice} />
                          </td>
                          <td className="num font-semibold">
                            <CurrencyValue amount={item.subtotal} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payments History */}
            <div className="stack-xs">
              <h3 className="section-title">Payments History</h3>
              {selectedOrder.payments.length === 0 ? (
                <div className="surface-card text-sm text-muted">
                  No payment attempts submitted yet for this order.
                </div>
              ) : (
                <div className="stack-sm">
                  {selectedOrder.payments.map((payment) => {
                    const stLower = String(payment.status).toLowerCase()
                    const isPayPending = stLower === 'pending'
                    const isPayPaid = stLower === 'paid'

                    return (
                      <div key={payment.paymentId} className="slot-card">
                        <div className="cluster-between">
                          <div className="stack-xs">
                            <div className="cluster" style={{ gap: 8 }}>
                              <span className="font-semibold">{payment.paymentMethod}</span>
                              <StatusChip status={payment.status} />
                              {payment.receiptNumber ? (
                                <span className="text-xs text-yellow tabular font-semibold">
                                  {payment.receiptNumber}
                                </span>
                              ) : null}
                            </div>
                            <span className="text-xs text-muted tabular">
                              {isPayPaid && payment.paidAt
                                ? `Paid: ${formatManilaDateTime(payment.paidAt)}`
                                : `Submitted: ${formatManilaDateTime(payment.createdAt)}`}
                            </span>
                          </div>

                          <div className="cluster" style={{ gap: 8 }}>
                            <span className="font-display font-bold">
                              <CurrencyValue amount={payment.paymentAmount} />
                            </span>

                            {isPayPaid ? (
                              <button
                                type="button"
                                className="btn btn-outline-yellow btn-sm"
                                onClick={() =>
                                  setReceiptTarget({
                                    paymentId: payment.paymentId,
                                    orderId: selectedOrder.orderId,
                                  })
                                }
                              >
                                <Printer size={14} aria-hidden="true" />
                                <span>Receipt</span>
                              </button>
                            ) : null}

                            {isManager && isPayPending && selectedIsPlaced ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-success btn-sm"
                                  disabled={updatingPaymentId === payment.paymentId}
                                  onClick={() => handleManagerPaymentStatus(payment, 'Paid')}
                                >
                                  <CheckCircle2 size={14} aria-hidden="true" />
                                  <span>Verify Paid</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  disabled={updatingPaymentId === payment.paymentId}
                                  onClick={() => handleManagerPaymentStatus(payment, 'Failed')}
                                >
                                  <XCircle size={14} aria-hidden="true" />
                                  <span>Mark Failed</span>
                                </button>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ================================================================
          MAKE / RETRY PAYMENT MODAL (Customer)
          ================================================================ */}
      <Modal
        open={Boolean(payModalOrder)}
        onClose={() => !paySubmitting && setPayModalOrder(null)}
        title="Make Payment"
        subtitle={
          payModalOrder
            ? `Order ${payModalOrder.orderNumber} · Exact Total Due`
            : ''
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={paySubmitting}
              onClick={() => setPayModalOrder(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="order-payment-form"
              className="btn btn-primary"
              disabled={paySubmitting}
            >
              <CreditCard size={17} aria-hidden="true" />
              <span>{paySubmitting ? 'Processing...' : `Submit ${payMethod} Payment`}</span>
            </button>
          </>
        }
      >
        <form id="order-payment-form" className="form-grid" onSubmit={handleSubmitPayment} noValidate>
          {payError ? (
            <DeniedBanner error={payError} onDismiss={() => setPayError(null)} />
          ) : null}

          <div className="form-field">
            <span className="form-label">Payment Method</span>
            <div className="payment-method-grid" role="radiogroup" aria-label="Payment method">
              {PAYMENT_METHODS.map(({ value, label, Icon }) => {
                const active = payMethod === value
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`payment-method-btn ${active ? 'payment-method-btn--selected' : ''}`}
                    onClick={() => setPayMethod(value)}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="ord-pay-amount" className="form-label">
              <span>
                Payment Amount (₱)<span className="form-label-required">*</span>
              </span>
              <span className="text-xs text-muted tabular">
                Order Total: <CurrencyValue amount={payTotal} />
              </span>
            </label>
            <input
              id="ord-pay-amount"
              type="number"
              step="0.01"
              className={`form-input tabular ${payAmountMismatch ? 'form-input--error' : ''}`}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
            {payAmountMismatch ? (
              <span className="field-error">
                Amount does not match exact order total — submitting will demonstrate server payment-mismatch DENIED enforcement.
              </span>
            ) : (
              <span className="field-hint">
                Exact full payment is required; partial or overpayments are denied.
              </span>
            )}
          </div>

          {payMethod !== 'Cash' ? (
            <div className="sim-gateway-box">
              <div className="sim-gateway-box__label">
                <label htmlFor="ord-sim-outcome">Gateway Simulation (Testing)</label>
                <span>{payMethod}</span>
              </div>
              <select
                id="ord-sim-outcome"
                className="form-select"
                value={simOutcome}
                onChange={(e) => setSimOutcome(e.target.value)}
              >
                <option value="Paid">Instant Paid (Opens Printable Receipt)</option>
                <option value="Pending">Pending Verification (Manager Confirms)</option>
                <option value="Failed">Simulate Failed (Test Retry Flow)</option>
              </select>
            </div>
          ) : (
            <p className="field-hint">
              Cash payments are logged as <strong>Pending</strong> until verified by Cebu City Store Management.
            </p>
          )}
        </form>
      </Modal>

      {/* ================================================================
          PRINTABLE RECEIPT MODAL
          ================================================================ */}
      <ReceiptModal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        paymentId={receiptTarget?.paymentId}
        orderId={receiptTarget?.orderId}
      />
    </div>
  )
}

export default OrdersPage
