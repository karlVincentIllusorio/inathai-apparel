import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  CalendarCheck,
  CalendarClock,
  CreditCard,
  ListOrdered,
  Package,
  ReceiptText,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import { dashboardApi } from '../api/client'
import CurrencyValue from '../components/CurrencyValue'
import SizeTag from '../components/SizeTag'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { formatManilaDate, formatManilaDateTime, formatTimeRange } from '../utils/format'

const QUICK_PORTALS = [
  { to: '/manager/inventory', label: 'Inventory', Icon: Package },
  { to: '/manager/orders', label: 'Orders', Icon: ReceiptText },
  { to: '/manager/payments', label: 'Payments', Icon: CreditCard },
  { to: '/manager/time-slots', label: 'Time Slots', Icon: CalendarClock },
  { to: '/manager/appointments', label: 'Appointments', Icon: CalendarCheck },
  { to: '/manager/waitlist', label: 'Waitlist & Batches', Icon: ListOrdered },
]

export function ManagerDashboardPage() {
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await dashboardApi.getSummary()
      setSummary(data)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    dashboardApi
      .getSummary()
      .then((data) => {
        if (!cancelled) setSummary(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (loading && !summary) {
    return <LoadingState label="Loading InaThai store operations dashboard..." />
  }

  if (error && !summary) {
    return (
      <ErrorState
        error={error}
        title="Could not load dashboard metrics"
        onRetry={loadSummary}
      />
    )
  }

  // Resiliently normalize summary fields from backend DTO
  const totalRevenuePaid = Number(
    summary?.totalRevenuePaid ?? summary?.paidRevenue ?? summary?.revenuePaid ?? 0
  )
  const activeProductsCount = Number(
    summary?.activeProducts ?? summary?.activeProductCount ?? summary?.inStockProducts ?? 0
  )
  const totalProductsCount = Number(
    summary?.totalProducts ?? summary?.productCount ?? activeProductsCount
  )
  const outOfStockCount = Number(
    summary?.outOfStockProducts ?? summary?.outOfStockCount ?? 0
  )
  const placedOrdersCount = Number(
    summary?.placedOrders ?? summary?.activeOrders ?? summary?.totalOrders ?? 0
  )
  const pendingPaymentsCount = Number(
    summary?.pendingPayments ?? summary?.pendingPaymentCount ?? 0
  )
  const paidPaymentsCount = Number(
    summary?.paidPayments ?? summary?.paidPaymentCount ?? 0
  )
  const scheduledAppointmentsCount = Number(
    summary?.scheduledAppointments ?? summary?.upcomingAppointmentCount ?? 0
  )
  const restrictedCustomersCount = Number(
    summary?.restrictedCustomers ?? summary?.restrictedCustomerCount ?? 0
  )
  const noShowCount = Number(summary?.noShowAppointments ?? summary?.totalNoShows ?? 0)
  const activeWaitlistCount = Number(
    summary?.waitingWaitlistEntries ??
      summary?.activeWaitlistEntries ??
      summary?.waitlistWaitingCount ??
      0
  )
  const notifiedWaitlistCount = Number(
    summary?.notifiedWaitlistEntries ?? summary?.waitlistNotifiedCount ?? 0
  )
  const totalBatchesCount = Number(
    summary?.waitlistBatches ?? summary?.totalBatches ?? summary?.batchCount ?? 0
  )

  const lowStockProducts = Array.isArray(summary?.lowStockProducts)
    ? summary.lowStockProducts
    : []
  const recentOrders = Array.isArray(summary?.recentOrders) ? summary.recentOrders : []
  const recentMovements = Array.isArray(summary?.recentMovements)
    ? summary.recentMovements
    : Array.isArray(summary?.recentStockMovements)
      ? summary.recentStockMovements
      : []
  const upcomingAppointments = Array.isArray(summary?.upcomingAppointments)
    ? summary.upcomingAppointments
    : []

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Cebu City Store Command Center</span>
          <h1 className="page-title">Operations Dashboard</h1>
          <p className="page-subtitle">
            Live snapshot of InaThai Apparel inventory, order revenue, payments, appointments, and waitlist drops.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={loadSummary}
            disabled={loading}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <Link to="/manager/inventory" className="btn btn-primary btn-sm">
            <Package size={15} aria-hidden="true" />
            <span>Manage Inventory</span>
          </Link>
        </div>
      </header>

      {/* KPI Grid */}
      <section className="kpi-grid" aria-label="Key store metrics">
        <article className="kpi-card kpi-card--yellow">
          <div className="kpi-label">
            <span>Paid Revenue</span>
            <TrendingUp size={16} className="text-yellow" aria-hidden="true" />
          </div>
          <div className="kpi-value">
            <CurrencyValue amount={totalRevenuePaid} />
          </div>
          <div className="kpi-meta tabular">
            {paidPaymentsCount} paid · {pendingPaymentsCount} pending
          </div>
        </article>

        <article className="kpi-card kpi-card--green">
          <div className="kpi-label">
            <span>Catalog &amp; Stock</span>
            <Package size={16} className="text-green" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">
            {activeProductsCount}
            <span className="text-muted text-sm" style={{ marginLeft: 6 }}>
              / {totalProductsCount} SKUs
            </span>
          </div>
          <div className="kpi-meta tabular">
            {outOfStockCount} out of stock · {lowStockProducts.length} low-stock alerts
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <span>Orders Active</span>
            <ReceiptText size={16} className="text-secondary" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">{placedOrdersCount}</div>
          <div className="kpi-meta tabular">
            {pendingPaymentsCount} awaiting payment clearance
          </div>
        </article>

        <article className="kpi-card kpi-card--magenta">
          <div className="kpi-label">
            <span>Appointments</span>
            <CalendarCheck size={16} className="text-magenta" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">{scheduledAppointmentsCount}</div>
          <div className="kpi-meta tabular">
            {noShowCount} no-shows · {restrictedCustomersCount} restricted riders
          </div>
        </article>

        <article className="kpi-card kpi-card--red">
          <div className="kpi-label">
            <span>Waitlist Queue</span>
            <ListOrdered size={16} className="text-red" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">{activeWaitlistCount}</div>
          <div className="kpi-meta tabular">
            {notifiedWaitlistCount} notified · {totalBatchesCount} batches triggered
          </div>
        </article>
      </section>

      {/* Quick-Jump Manager Portals */}
      <section aria-label="Quick portal navigation">
        <div className="section-header">
          <h2 className="section-title">Manager Portals</h2>
        </div>
        <div className="quick-portal-grid">
          {QUICK_PORTALS.map(({ to, label, Icon }) => (
            <Link key={to} to={to} className="quick-portal-card">
              <span className="quick-portal-card__left">
                <Icon size={18} className="text-yellow" aria-hidden="true" />
                <span>{label}</span>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Low Stock Alerts + Upcoming Appointments */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="surface-card surface-card--red stack-md" aria-label="Low stock alerts">
          <div className="section-header" style={{ marginBottom: 0 }}>
            <h2 className="section-title">
              <AlertTriangle size={18} className="text-red" aria-hidden="true" />
              <span>Low-Stock &amp; Out-of-Stock Alerts</span>
            </h2>
            <Link to="/manager/inventory" className="text-sm font-semibold">
              Restock →
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <EmptyState
              compact
              icon={Package}
              title="Stock levels healthy"
              description="No active products are currently at or below low-stock threshold."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Size</th>
                    <th className="num">Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockProducts.map((item) => (
                    <tr key={item.productId ?? item.id ?? item.name}>
                      <td className="font-semibold">{item.name}</td>
                      <td>
                        <SizeTag size={item.size} />
                      </td>
                      <td className="num font-bold">{item.stockQuantity ?? 0}</td>
                      <td>
                        <StatusChip status={item.availabilityStatus || (item.stockQuantity > 0 ? 'In Stock' : 'Out of Stock')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="surface-card surface-card--magenta stack-md" aria-label="Upcoming appointments">
          <div className="section-header" style={{ marginBottom: 0 }}>
            <h2 className="section-title">
              <CalendarCheck size={18} className="text-magenta" aria-hidden="true" />
              <span>Upcoming Store Visits</span>
            </h2>
            <Link to="/manager/appointments" className="text-sm font-semibold">
              Manage →
            </Link>
          </div>

          {upcomingAppointments.length === 0 ? (
            <EmptyState
              compact
              icon={CalendarClock}
              title="No upcoming appointments"
              description="Scheduled fittings and pickups will appear here."
            />
          ) : (
            <div className="stack-sm">
              {upcomingAppointments.map((appt) => (
                <div
                  key={appt.appointmentId ?? appt.id}
                  className="slot-card slot-card--magenta"
                >
                  <div className="cluster-between">
                    <div className="stack-xs">
                      <span className="font-semibold">
                        {appt.customerName || appt.userName || `Customer #${appt.userId}`}
                      </span>
                      <span className="text-sm text-muted tabular">
                        {formatManilaDate(appt.slotDate)} ·{' '}
                        {formatTimeRange(appt.startTime, appt.endTime)}
                      </span>
                    </div>
                    <div className="cluster" style={{ gap: 6 }}>
                      <StatusChip status={appt.purpose} />
                      <StatusChip status={appt.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders */}
      <section className="surface-card stack-md" aria-label="Recent orders">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <h2 className="section-title">
            <ReceiptText size={18} className="text-yellow" aria-hidden="true" />
            <span>Recent Orders</span>
          </h2>
          <Link to="/manager/orders" className="text-sm font-semibold">
            View All Orders →
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <EmptyState
            compact
            icon={ReceiptText}
            title="No orders yet"
            description="Customer orders will populate here as soon as checkout activity starts."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Fulfillment</th>
                  <th className="num">Total</th>
                  <th>Order Status</th>
                  <th>Payment</th>
                  <th className="num">Created (PHT)</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.orderId ?? order.id ?? order.orderNumber}>
                    <td className="font-semibold tabular">{order.orderNumber}</td>
                    <td>{order.customerName || order.userName || `User #${order.userId}`}</td>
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
                      {order.paymentStatus ? (
                        <StatusChip status={order.paymentStatus} />
                      ) : (
                        <span className="text-muted text-sm">Unpaid</span>
                      )}
                    </td>
                    <td className="num text-sm text-muted">
                      {formatManilaDateTime(order.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Stock Movements */}
      <section className="surface-card stack-md" aria-label="Recent stock movements">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <h2 className="section-title">
            <ArrowUpDown size={18} className="text-yellow" aria-hidden="true" />
            <span>Recent Stock Movements</span>
          </h2>
          <Link to="/manager/inventory" className="text-sm font-semibold">
            Stock Ledger →
          </Link>
        </div>

        {recentMovements.length === 0 ? (
          <EmptyState
            compact
            icon={ArrowUpDown}
            title="No stock movements logged"
            description="Stock In, Sale, and Adjustment entries will appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Type</th>
                  <th className="num">Qty Change</th>
                  <th>Remarks</th>
                  <th className="num">Date (PHT)</th>
                </tr>
              </thead>
              <tbody>
                {recentMovements.map((mv) => {
                  const qty = Number(mv.quantityChange ?? 0)
                  return (
                    <tr key={mv.movementId ?? mv.id}>
                      <td className="font-semibold">
                        {mv.productName || `Product #${mv.productId}`}
                      </td>
                      <td>
                        <StatusChip status={mv.movementType} />
                      </td>
                      <td
                        className={`num font-bold ${qty > 0 ? 'text-green' : qty < 0 ? 'text-red' : ''}`}
                      >
                        {qty > 0 ? `+${qty}` : qty}
                      </td>
                      <td className="text-secondary text-sm">{mv.remarks || '—'}</td>
                      <td className="num text-sm text-muted">
                        {formatManilaDateTime(mv.movementDate)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default ManagerDashboardPage
