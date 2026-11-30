import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  Bike,
  Building2,
  CheckCircle2,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { ordersApi, paymentsApi } from '../api/client'
import CurrencyValue from '../components/CurrencyValue'
import DeniedBanner from '../components/DeniedBanner'
import ReceiptModal from '../components/ReceiptModal'
import SizeTag from '../components/SizeTag'
import { EmptyState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { formatManilaDateTime } from '../utils/format'
import '../features/commerce/commerce.css'

const PHONE_RE = /^(09\d{9}|\+639\d{9}|[\d+\-\s()]{7,20})$/

const PAYMENT_METHODS = [
  { value: 'Cash', label: 'Cash', Icon: Banknote },
  { value: 'GCash', label: 'GCash', Icon: Smartphone },
  { value: 'Bank Transfer', label: 'Bank Transfer', Icon: Building2 },
]

export function CheckoutPage() {
  const { user } = useAuth()
  const cart = useCart()

  const [fulfillmentType, setFulfillmentType] = useState('Collector')
  const [contactDraft, setContactDraft] = useState(null)
  const [addressDraft, setAddressDraft] = useState(null)
  const [touched, setTouched] = useState({})

  const contactNumber = contactDraft ?? user?.contactNumber ?? ''
  const deliveryAddress = addressDraft ?? user?.address ?? ''

  const [placing, setPlacing] = useState(false)
  const [orderError, setOrderError] = useState(null)
  const [placedOrder, setPlacedOrder] = useState(null)

  // Immediate payment state after order creation
  const [paymentMethod, setPaymentMethod] = useState('GCash')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [simulatedOutcome, setSimulatedOutcome] = useState('Paid')
  const [paying, setPaying] = useState(false)
  const [paymentError, setPaymentError] = useState(null)
  const [paymentResult, setPaymentResult] = useState(null)
  const [receiptOpen, setReceiptOpen] = useState(false)

  const validateCheckout = () => {
    const errors = {}
    if (!contactNumber.trim()) {
      errors.contactNumber = 'Contact number is required for order updates.'
    } else if (!PHONE_RE.test(contactNumber.trim())) {
      errors.contactNumber = 'Enter a valid Philippine mobile or phone number.'
    }

    if (fulfillmentType === 'Rider' && !deliveryAddress.trim()) {
      errors.deliveryAddress = 'Delivery address is required when choosing Rider delivery.'
    }
    return errors
  }

  const fieldErrors = validateCheckout()
  const errorFor = (key) =>
    (touched[key] && fieldErrors[key]) || orderError?.fieldErrors?.[key] || ''

  const handlePlaceOrder = async (event) => {
    event.preventDefault()
    setTouched({ contactNumber: true, deliveryAddress: true })
    setOrderError(null)

    const currentErrors = validateCheckout()
    if (Object.keys(currentErrors).length > 0) return
    if (cart.items.length === 0) return

    setPlacing(true)
    try {
      const created = await ordersApi.create({
        fulfillmentType,
        contactNumber: contactNumber.trim(),
        deliveryAddress: fulfillmentType === 'Rider' ? deliveryAddress.trim() : null,
        items: cart.items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
        })),
      })
      cart.clear()
      setPlacedOrder(created)
      const totalAmt = Number(created?.totalAmount ?? 0)
      setPaymentAmount(totalAmt.toFixed(2))
      setPaymentMethod('GCash')
      setSimulatedOutcome('Paid')
      setPaymentError(null)
      setPaymentResult(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setOrderError(err)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setPlacing(false)
    }
  }

  const handleSubmitPayment = async (event) => {
    event.preventDefault()
    if (!placedOrder) return
    setPaymentError(null)

    const parsedAmount = Number(paymentAmount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setPaymentError({
        code: 'INVALID_PAYMENT_AMOUNT',
        message: 'Enter a valid payment amount greater than zero.',
        guidance: `Order total is ₱${Number(placedOrder.totalAmount ?? 0).toFixed(2)}.`,
      })
      return
    }

    setPaying(true)
    try {
      const payload = {
        orderId: placedOrder.orderId ?? placedOrder.id,
        paymentMethod,
        paymentAmount: parsedAmount,
      }
      if (paymentMethod !== 'Cash') {
        payload.simulatedOutcome = simulatedOutcome
      }
      const res = await paymentsApi.create(payload)
      setPaymentResult(res)
      if (String(res?.status || '').toLowerCase() === 'paid') {
        setReceiptOpen(true)
      }
    } catch (err) {
      setPaymentError(err)
    } finally {
      setPaying(false)
    }
  }

  // Post-order confirmation & immediate payment screen
  if (placedOrder) {
    const orderTotal = Number(placedOrder.totalAmount ?? 0)
    const numericPayInput = Number(paymentAmount)
    const amountMismatch =
      paymentAmount !== '' &&
      Number.isFinite(numericPayInput) &&
      Math.abs(numericPayInput - orderTotal) > 0.005
    const paymentStatusLower = String(paymentResult?.status || '').toLowerCase()
    const isPaid = paymentStatusLower === 'paid'
    const isPending = paymentStatusLower === 'pending'
    const orderItems = Array.isArray(placedOrder.items) ? placedOrder.items : []

    return (
      <div className="stack-lg">
        <header className="page-header">
          <div className="page-title-group">
            <span className="page-kicker">Order Confirmed</span>
            <h1 className="page-title">Order {placedOrder.orderNumber}</h1>
            <p className="page-subtitle">
              Your stock has been reserved. Complete payment now or manage this order anytime in My Orders.
            </p>
          </div>
          <div className="page-actions">
            <Link to="/orders" className="btn btn-secondary">
              <ReceiptText size={17} aria-hidden="true" />
              <span>Go to My Orders</span>
            </Link>
            <Link to="/catalog" className="btn btn-outline-yellow">
              <ShoppingBag size={17} aria-hidden="true" />
              <span>Continue Shopping</span>
            </Link>
          </div>
        </header>

        <div className="alert-banner alert-banner--success" role="status">
          <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div className="stack-xs">
            <span className="font-semibold">
              Order <span className="tabular">{placedOrder.orderNumber}</span> placed on{' '}
              <span className="tabular">{formatManilaDateTime(placedOrder.createdAt)}</span>.
            </span>
            <span className="text-sm">
              Inventory was deducted immediately. Unpaid orders can still be updated or cancelled from My Orders.
            </span>
          </div>
        </div>

        <div className="checkout-layout">
          {/* Left: Placed Order Summary */}
          <section className="surface-card surface-card--yellow stack-md">
            <div className="cluster-between">
              <h2 className="section-title">Order Summary</h2>
              <div className="cluster" style={{ gap: 6 }}>
                <StatusChip status={placedOrder.fulfillmentType} />
                <StatusChip status={placedOrder.status || 'Placed'} />
              </div>
            </div>

            <div className="detail-kv-grid">
              <div className="detail-kv">
                <span className="detail-kv__label">Order Number</span>
                <span className="detail-kv__value tabular">{placedOrder.orderNumber}</span>
              </div>
              <div className="detail-kv">
                <span className="detail-kv__label">Contact Number</span>
                <span className="detail-kv__value tabular">{placedOrder.contactNumber}</span>
              </div>
              <div className="detail-kv" style={{ gridColumn: '1 / -1' }}>
                <span className="detail-kv__label">Fulfillment</span>
                <span className="detail-kv__value">
                  {placedOrder.fulfillmentType === 'Rider'
                    ? `Rider Delivery — ${placedOrder.deliveryAddress}`
                    : 'Collector — In-Store Pickup (Banilad, Cebu City)'}
                </span>
              </div>
            </div>

            {orderItems.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Size</th>
                      <th className="num">Qty</th>
                      <th className="num">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderItems.map((item, idx) => (
                      <tr key={item.orderItemId ?? item.productId ?? idx}>
                        <td className="font-semibold">{item.productName || item.name}</td>
                        <td>
                          <SizeTag size={item.productSize || item.size} />
                        </td>
                        <td className="num tabular">{item.quantity}</td>
                        <td className="num font-semibold">
                          <CurrencyValue amount={item.subtotal} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="cluster-between" style={{ paddingTop: 8, borderTop: '1px solid var(--border-line)' }}>
              <span className="font-display font-bold" style={{ fontSize: '1.0625rem' }}>
                TOTAL AMOUNT DUE
              </span>
              <span className="font-display font-bold text-yellow" style={{ fontSize: '1.5rem' }}>
                <CurrencyValue amount={orderTotal} />
              </span>
            </div>
          </section>

          {/* Right: Immediate Make Payment Card */}
          <section className="surface-card surface-card--magenta stack-md">
            <div className="cluster-between">
              <h2 className="section-title">
                <CreditCard size={18} className="text-magenta" aria-hidden="true" />
                <span>Make Payment</span>
              </h2>
              {paymentResult ? <StatusChip status={paymentResult.status} /> : null}
            </div>

            {paymentError ? (
              <DeniedBanner error={paymentError} onDismiss={() => setPaymentError(null)} />
            ) : null}

            {isPaid ? (
              <div className="stack-md">
                <div className="alert-banner alert-banner--success" role="status">
                  <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <div className="stack-xs">
                    <span className="font-semibold">
                      Payment verified via {paymentResult.paymentMethod}!
                    </span>
                    <span className="text-sm">
                      Amount Paid: <CurrencyValue amount={paymentResult.paymentAmount} />
                      {paymentResult.receiptNumber ? (
                        <>
                          {' '}
                          · Receipt <strong className="tabular">{paymentResult.receiptNumber}</strong>
                        </>
                      ) : null}
                    </span>
                  </div>
                </div>

                <div className="cluster">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setReceiptOpen(true)}
                  >
                    <ReceiptText size={17} aria-hidden="true" />
                    <span>View &amp; Print Receipt</span>
                  </button>
                  <Link to="/orders" className="btn btn-secondary">
                    Go to My Orders
                  </Link>
                </div>
              </div>
            ) : isPending ? (
              <div className="stack-md">
                <div className="alert-banner alert-banner--warning" role="status">
                  <div className="stack-xs">
                    <span className="font-semibold">
                      Payment recorded as Pending ({paymentResult.paymentMethod}).
                    </span>
                    <span className="text-sm">
                      Banilad Store Management will verify your payment and issue your official receipt.
                    </span>
                  </div>
                </div>
                <Link to="/orders" className="btn btn-primary btn-block">
                  Track Status in My Orders
                </Link>
              </div>
            ) : (
              <form className="form-grid" onSubmit={handleSubmitPayment} noValidate>
                {paymentStatusLower === 'failed' ? (
                  <div className="alert-banner alert-banner--magenta" role="alert">
                    <span>
                      Last payment attempt failed ({paymentResult.paymentMethod}). You can retry below with the same or another method.
                    </span>
                  </div>
                ) : null}

                <div className="form-field">
                  <span className="form-label">Select Payment Method</span>
                  <div className="payment-method-grid" role="radiogroup" aria-label="Payment method">
                    {PAYMENT_METHODS.map(({ value, label, Icon }) => {
                      const active = paymentMethod === value
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`payment-method-btn ${active ? 'payment-method-btn--selected' : ''}`}
                          onClick={() => setPaymentMethod(value)}
                        >
                          <Icon size={20} aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="checkout-pay-amount" className="form-label">
                    <span>
                      Payment Amount (₱)<span className="form-label-required">*</span>
                    </span>
                    <span className="text-xs text-muted tabular">
                      Exact Total: <CurrencyValue amount={orderTotal} />
                    </span>
                  </label>
                  <input
                    id="checkout-pay-amount"
                    type="number"
                    step="0.01"
                    className={`form-input tabular ${amountMismatch ? 'form-input--error' : ''}`}
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                  />
                  {amountMismatch ? (
                    <span className="field-error">
                      Amount differs from exact order total — submitting will trigger server payment mismatch validation.
                    </span>
                  ) : (
                    <span className="field-hint">
                      Must match the exact order total. Partial or excess payments are denied.
                    </span>
                  )}
                </div>

                {paymentMethod !== 'Cash' ? (
                  <div className="sim-gateway-box">
                    <div className="sim-gateway-box__label">
                      <label htmlFor="checkout-sim-outcome">
                        Gateway Simulation (Testing)
                      </label>
                      <span>{paymentMethod}</span>
                    </div>
                    <select
                      id="checkout-sim-outcome"
                      className="form-select"
                      value={simulatedOutcome}
                      onChange={(e) => setSimulatedOutcome(e.target.value)}
                    >
                      <option value="Paid">Instant Paid (Issues Receipt Immediately)</option>
                      <option value="Pending">Pending Verification (Requires Manager Approval)</option>
                      <option value="Failed">Simulate Failed (Test Payment Retry)</option>
                    </select>
                  </div>
                ) : (
                  <p className="field-hint">
                    Cash payments are recorded as <strong>Pending</strong> until confirmed at the Banilad store counter or upon rider handover.
                  </p>
                )}

                <div className="stack-sm">
                  <button type="submit" className="btn btn-primary btn-block" disabled={paying}>
                    <CreditCard size={17} aria-hidden="true" />
                    <span>
                      {paying
                        ? 'Processing Payment...'
                        : `Submit ${paymentMethod} Payment`}
                    </span>
                  </button>
                  <Link to="/orders" className="btn btn-ghost btn-block">
                    Pay Later in My Orders
                  </Link>
                </div>
              </form>
            )}
          </section>
        </div>

        <ReceiptModal
          open={receiptOpen}
          onClose={() => setReceiptOpen(false)}
          paymentId={paymentResult?.paymentId ?? paymentResult?.id}
          orderId={placedOrder.orderId ?? placedOrder.id}
        />
      </div>
    )
  }

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Customer Checkout</span>
          <h1 className="page-title">Cart &amp; Checkout</h1>
          <p className="page-subtitle">
            Review your InaThai Apparel items and select Collector pickup or Rider Cebu delivery.
          </p>
        </div>

        <div className="page-actions">
          <Link to="/catalog" className="btn btn-secondary">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Catalog</span>
          </Link>
        </div>
      </header>

      {orderError ? (
        <DeniedBanner error={orderError} onDismiss={() => setOrderError(null)} />
      ) : null}

      {cart.items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          description="Add in-stock jerseys or riding gear from the InaThai Apparel catalog to place an order."
          action={
            <Link to="/catalog" className="btn btn-primary">
              <ShoppingBag size={17} aria-hidden="true" />
              <span>Browse Gear Catalog</span>
            </Link>
          }
        />
      ) : (
        <form className="checkout-layout" onSubmit={handlePlaceOrder} noValidate>
          {/* Left Column: Cart Items + Fulfillment & Contact Details */}
          <div className="stack-lg">
            {/* Cart Items Card */}
            <section className="surface-card stack-md" aria-label="Cart items">
              <div className="cluster-between">
                <h2 className="section-title">
                  <ShoppingCart size={18} className="text-yellow" aria-hidden="true" />
                  <span>
                    Selected Gear (<span className="tabular">{cart.itemCount}</span>)
                  </span>
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => cart.clear()}
                >
                  Clear Cart
                </button>
              </div>

              <div>
                {cart.items.map((item) => {
                  const maxStock = Number(item.stockQuantity)
                  const atMax = Number.isFinite(maxStock) && maxStock > 0 && item.quantity >= maxStock
                  const subtotal = (Number(item.price) || 0) * (Number(item.quantity) || 0)

                  return (
                    <div key={item.productId} className="cart-item-row">
                      <div className="cart-item-info">
                        <div className="cluster" style={{ gap: 8 }}>
                          <SizeTag size={item.size} />
                          <span className="font-semibold">{item.name}</span>
                        </div>
                        <div className="text-sm text-muted">
                          Unit: <CurrencyValue amount={item.price} />
                          {Number.isFinite(maxStock) && maxStock > 0 ? (
                            <span className="tabular"> · Stock cap: {maxStock}</span>
                          ) : null}
                        </div>
                      </div>

                      <div className="cart-item-controls">
                        <div className="qty-stepper" aria-label={`Quantity for ${item.name}`}>
                          <button
                            type="button"
                            className="qty-stepper__btn"
                            onClick={() => cart.updateQty(item.productId, item.quantity - 1)}
                            aria-label={`Decrease quantity for ${item.name}`}
                          >
                            <Minus size={16} aria-hidden="true" />
                          </button>
                          <span className="qty-stepper__value">{item.quantity}</span>
                          <button
                            type="button"
                            className="qty-stepper__btn"
                            onClick={() => cart.updateQty(item.productId, item.quantity + 1)}
                            disabled={atMax}
                            aria-label={`Increase quantity for ${item.name}`}
                          >
                            <Plus size={16} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="cart-item-subtotal">
                          <CurrencyValue amount={subtotal} />
                        </div>

                        <button
                          type="button"
                          className="btn btn-danger btn-icon"
                          onClick={() => cart.remove(item.productId)}
                          aria-label={`Remove ${item.name} from cart`}
                        >
                          <Trash2 size={17} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Fulfillment & Delivery Details */}
            <section className="surface-card surface-card--yellow stack-md" aria-label="Fulfillment details">
              <h2 className="section-title">Fulfillment &amp; Contact</h2>

              <div className="form-field">
                <span className="form-label">Choose Fulfillment Method</span>
                <div className="fulfillment-grid" role="radiogroup" aria-label="Fulfillment method">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fulfillmentType === 'Collector'}
                    className={`fulfillment-option ${
                      fulfillmentType === 'Collector' ? 'fulfillment-option--selected' : ''
                    }`}
                    onClick={() => setFulfillmentType('Collector')}
                  >
                    <span className="fulfillment-option__title">
                      <MapPin size={18} aria-hidden="true" />
                      <span>Collector</span>
                    </span>
                    <span className="fulfillment-option__desc">
                      In-Store Pickup — InaThai Apparel Banilad, Cebu City. No delivery address needed.
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={fulfillmentType === 'Rider'}
                    className={`fulfillment-option ${
                      fulfillmentType === 'Rider' ? 'fulfillment-option--selected' : ''
                    }`}
                    onClick={() => setFulfillmentType('Rider')}
                  >
                    <span className="fulfillment-option__title">
                      <Bike size={18} aria-hidden="true" />
                      <span>Rider</span>
                    </span>
                    <span className="fulfillment-option__desc">
                      Cebu Motorcycle Rider Delivery directly to your street address.
                    </span>
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="checkout-contact" className="form-label">
                  <span>
                    Contact Number<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="checkout-contact"
                  type="tel"
                  className={`form-input tabular ${errorFor('contactNumber') ? 'form-input--error' : ''}`}
                  placeholder="09171234567"
                  value={contactNumber}
                  onChange={(e) => setContactDraft(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, contactNumber: true }))}
                  aria-invalid={Boolean(errorFor('contactNumber'))}
                  aria-describedby={errorFor('contactNumber') ? 'checkout-contact-err' : undefined}
                />
                {errorFor('contactNumber') ? (
                  <span id="checkout-contact-err" className="field-error" role="alert">
                    {errorFor('contactNumber')}
                  </span>
                ) : (
                  <span className="field-hint">
                    Used by our Banilad store crew or Cebu rider for dispatch coordination.
                  </span>
                )}
              </div>

              {fulfillmentType === 'Rider' ? (
                <div className="form-field">
                  <label htmlFor="checkout-address" className="form-label">
                    <span>
                      Cebu Delivery Address<span className="form-label-required">*</span>
                    </span>
                  </label>
                  <textarea
                    id="checkout-address"
                    rows={3}
                    className={`form-textarea ${errorFor('deliveryAddress') ? 'form-textarea--error' : ''}`}
                    placeholder="House/Bldg, Street, Barangay, City, Landmark (Cebu)"
                    value={deliveryAddress}
                    onChange={(e) => setAddressDraft(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, deliveryAddress: true }))}
                    aria-invalid={Boolean(errorFor('deliveryAddress'))}
                    aria-describedby={errorFor('deliveryAddress') ? 'checkout-address-err' : undefined}
                  />
                  {errorFor('deliveryAddress') ? (
                    <span id="checkout-address-err" className="field-error" role="alert">
                      {errorFor('deliveryAddress')}
                    </span>
                  ) : (
                    <span className="field-hint">
                      Required for Rider fulfillment. Include nearby landmark for faster drop-off.
                    </span>
                  )}
                </div>
              ) : null}
            </section>
          </div>

          {/* Right Column: Order Summary & Place Order CTA */}
          <aside className="surface-card surface-card--magenta checkout-summary-sticky stack-md">
            <h2 className="section-title">Order Summary</h2>

            <div className="stack-xs">
              {cart.items.map((item) => (
                <div key={item.productId} className="cluster-between text-sm">
                  <span className="text-secondary">
                    <span className="tabular font-semibold">{item.quantity}×</span> {item.name} ({item.size})
                  </span>
                  <span className="font-semibold">
                    <CurrencyValue amount={Number(item.price) * Number(item.quantity)} />
                  </span>
                </div>
              ))}
            </div>

            <div
              className="stack-xs"
              style={{ paddingTop: 12, borderTop: '1px solid var(--border-line)' }}
            >
              <div className="cluster-between text-sm">
                <span className="text-muted">Fulfillment</span>
                <StatusChip status={fulfillmentType} />
              </div>
              <div className="cluster-between" style={{ paddingTop: 6 }}>
                <span className="font-display font-bold" style={{ fontSize: '1.0625rem' }}>
                  TOTAL AMOUNT
                </span>
                <span
                  className="font-display font-bold text-yellow"
                  style={{ fontSize: '1.625rem' }}
                >
                  <CurrencyValue amount={cart.total} />
                </span>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={placing}>
              <ShoppingBag size={18} aria-hidden="true" />
              <span>{placing ? 'Placing Order...' : 'Place Order'}</span>
            </button>

            <p className="text-xs text-muted">
              Placing your order reserves live inventory immediately. You can submit Cash, GCash, or Bank Transfer payment right on the next step.
            </p>
          </aside>
        </form>
      )}
    </div>
  )
}

export default CheckoutPage
