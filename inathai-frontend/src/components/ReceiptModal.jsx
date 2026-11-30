import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Printer, ReceiptText } from 'lucide-react'
import { receiptsApi } from '../api/client'
import CurrencyValue from './CurrencyValue'
import DeniedBanner from './DeniedBanner'
import Emblem from './Emblem'
import Modal from './Modal'
import SizeTag from './SizeTag'
import { ErrorState, LoadingState } from './StateBlocks'
import { formatManilaDateTime } from '../utils/format'
import '../features/commerce/commerce.css'

function normalizeReceipt(raw) {
  if (!raw || typeof raw !== 'object') return null
  const order = raw.order || {}
  const payment = raw.payment || {}
  const customer = raw.customer || order.customer || {}

  const itemsSource = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(order.items)
      ? order.items
      : []

  const items = itemsSource.map((item, idx) => {
    const qty = Number(item.quantity ?? 1)
    const unitPrice = Number(item.unitPrice ?? item.price ?? 0)
    const subtotal =
      item.subtotal !== undefined && item.subtotal !== null
        ? Number(item.subtotal)
        : unitPrice * qty

    return {
      key: item.orderItemId ?? item.productId ?? idx,
      name: item.productName ?? item.name ?? `Product #${item.productId ?? idx + 1}`,
      size: item.productSize ?? item.size ?? 'OS',
      quantity: qty,
      unitPrice,
      subtotal,
    }
  })

  return {
    receiptId: raw.receiptId ?? raw.id ?? null,
    receiptNumber: raw.receiptNumber ?? 'RCP-PENDING',
    issuedAt: raw.issuedAt ?? raw.createdAt ?? payment.paidAt ?? null,
    paymentId: raw.paymentId ?? payment.paymentId ?? null,
    paymentMethod: raw.paymentMethod ?? payment.paymentMethod ?? '—',
    paymentAmount: Number(
      raw.paymentAmount ?? payment.paymentAmount ?? raw.totalAmount ?? order.totalAmount ?? 0
    ),
    paymentStatus: raw.paymentStatus ?? payment.status ?? 'Paid',
    paidAt: raw.paidAt ?? payment.paidAt ?? raw.issuedAt ?? null,
    orderId: raw.orderId ?? order.orderId ?? null,
    orderNumber: raw.orderNumber ?? order.orderNumber ?? '—',
    orderStatus: raw.orderStatus ?? order.status ?? 'Placed',
    fulfillmentType: raw.fulfillmentType ?? order.fulfillmentType ?? 'Collector',
    contactNumber: raw.contactNumber ?? order.contactNumber ?? customer.contactNumber ?? '—',
    deliveryAddress: raw.deliveryAddress ?? order.deliveryAddress ?? null,
    totalAmount: Number(raw.totalAmount ?? order.totalAmount ?? raw.paymentAmount ?? 0),
    customerName: raw.customerName ?? order.customerName ?? customer.name ?? 'InaThai Customer',
    customerEmail: raw.customerEmail ?? order.customerEmail ?? customer.email ?? '',
    items,
  }
}

export function ReceiptModal({ open, isOpen, onClose, paymentId, orderId, initialReceipt = null }) {
  const visible = Boolean(open ?? isOpen)
  const [fetchState, setFetchState] = useState({ key: '', receipt: null, error: null })
  const [reloadTick, setReloadTick] = useState(0)

  const requestKey = paymentId
    ? `p:${paymentId}:${reloadTick}`
    : orderId
      ? `o:${orderId}:${reloadTick}`
      : ''
  const needsFetch = visible && Boolean(requestKey)

  useEffect(() => {
    if (!needsFetch) return undefined
    let cancelled = false
    const req = paymentId
      ? receiptsApi.getByPayment(paymentId)
      : receiptsApi.getByOrder(orderId)

    req
      .then((data) => {
        if (!cancelled) {
          setFetchState({ key: requestKey, receipt: normalizeReceipt(data), error: null })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchState({ key: requestKey, receipt: null, error: err })
        }
      })

    return () => {
      cancelled = true
    }
  }, [needsFetch, paymentId, orderId, requestKey])

  const isMatched = Boolean(requestKey) && fetchState.key === requestKey
  const loading = needsFetch && !isMatched
  const error = isMatched ? fetchState.error : null
  const receipt = requestKey
    ? isMatched
      ? fetchState.receipt
      : null
    : normalizeReceipt(initialReceipt)

  const fetchReceipt = useCallback(() => {
    setReloadTick((n) => n + 1)
  }, [])

  const handlePrint = () => {
    window.print()
  }

  return (
    <Modal
      open={visible}
      onClose={onClose}
      title="Official Payment Receipt"
      subtitle={
        receipt
          ? `Receipt ${receipt.receiptNumber} · Order ${receipt.orderNumber}`
          : 'InaThai Apparel — Banilad, Cebu City'
      }
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePrint}
            disabled={loading || !receipt}
          >
            <Printer size={17} aria-hidden="true" />
            <span>Print Receipt</span>
          </button>
        </>
      }
    >
      {loading ? (
        <LoadingState label="Generating official payment receipt..." compact />
      ) : error ? (
        error.isDenied ? (
          <div className="stack-md">
            <DeniedBanner error={error} />
          </div>
        ) : (
          <ErrorState
            error={error}
            title="Could not load payment receipt"
            onRetry={fetchReceipt}
            compact
          />
        )
      ) : !receipt ? (
        <ErrorState
          title="Receipt unavailable"
          message="No verified payment receipt was found for this record."
          compact
        />
      ) : (
        <article className="printable-receipt" aria-label="Official Payment Receipt">
          {/* Header with Brand Emblem & Verified Paid Stamp */}
          <header className="receipt-header">
            <div className="receipt-store-block">
              <Emblem size="md" subtitle="CEBU MOTORCYCLE APPAREL" />
              <p className="receipt-store-address">
                Banilad, Cebu City, Philippines · Official Store &amp; Online Dispatch
              </p>
            </div>

            <div className="stack-xs" style={{ alignItems: 'flex-end' }}>
              <span className="receipt-stamp">
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>VERIFIED PAID</span>
              </span>
              <span className="text-xs text-muted tabular">
                <ReceiptText
                  size={12}
                  style={{ verticalAlign: '-1px', marginRight: 4 }}
                  aria-hidden="true"
                />
                {receipt.receiptNumber}
              </span>
            </div>
          </header>

          {/* Receipt & Customer Metadata */}
          <section className="receipt-meta-grid" aria-label="Receipt metadata">
            <div className="detail-kv">
              <span className="detail-kv__label">Receipt Number</span>
              <span className="detail-kv__value tabular">{receipt.receiptNumber}</span>
            </div>
            <div className="detail-kv">
              <span className="detail-kv__label">Order Number</span>
              <span className="detail-kv__value tabular">{receipt.orderNumber}</span>
            </div>
            <div className="detail-kv">
              <span className="detail-kv__label">Customer</span>
              <span className="detail-kv__value">
                {receipt.customerName}
                {receipt.customerEmail ? (
                  <span className="text-xs text-muted" style={{ display: 'block', fontWeight: 400 }}>
                    {receipt.customerEmail}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="detail-kv">
              <span className="detail-kv__label">Contact Number</span>
              <span className="detail-kv__value tabular">{receipt.contactNumber}</span>
            </div>
            <div className="detail-kv">
              <span className="detail-kv__label">Fulfillment Method</span>
              <span className="detail-kv__value">
                {receipt.fulfillmentType === 'Rider'
                  ? 'Rider (Cebu Delivery)'
                  : 'Collector (In-Store Pickup — Banilad)'}
              </span>
            </div>
            <div className="detail-kv">
              <span className="detail-kv__label">Payment Method</span>
              <span className="detail-kv__value">{receipt.paymentMethod}</span>
            </div>
            {receipt.fulfillmentType === 'Rider' && receipt.deliveryAddress ? (
              <div className="detail-kv" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-kv__label">Delivery Address</span>
                <span className="detail-kv__value">{receipt.deliveryAddress}</span>
              </div>
            ) : null}
            <div className="detail-kv">
              <span className="detail-kv__label">Paid Timestamp (Asia/Manila)</span>
              <span className="detail-kv__value tabular">
                {formatManilaDateTime(receipt.paidAt)}
              </span>
            </div>
            <div className="detail-kv">
              <span className="detail-kv__label">Receipt Issued (Asia/Manila)</span>
              <span className="detail-kv__value tabular">
                {formatManilaDateTime(receipt.issuedAt)}
              </span>
            </div>
          </section>

          {/* Itemized Breakdown */}
          <table className="receipt-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Size</th>
                <th className="num">Qty</th>
                <th className="num">Unit Price</th>
                <th className="num">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-muted text-sm">
                    Order items summarized under total verified payment.
                  </td>
                </tr>
              ) : (
                receipt.items.map((item) => (
                  <tr key={item.key}>
                    <td className="font-semibold">{item.name}</td>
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

          {/* Total Verified Paid */}
          <div className="receipt-total-row">
            <span>TOTAL PAID ({receipt.paymentMethod})</span>
            <CurrencyValue amount={receipt.paymentAmount} />
          </div>

          <footer className="receipt-footer">
            <span>
              Status: <strong>{receipt.paymentStatus}</strong> · Verified by InaThai Apparel Commerce System.
            </span>
            <span>
              Present this receipt (printed or digital) when claiming Collector pickup orders at Banilad, Cebu City.
            </span>
          </footer>
        </article>
      )}
    </Modal>
  )
}

export default ReceiptModal
