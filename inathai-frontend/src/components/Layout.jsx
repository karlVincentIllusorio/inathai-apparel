import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  CalendarCheck,
  CalendarClock,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  User,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import Emblem from './Emblem'
import StatusChip from './StatusChip'

const CUSTOMER_DESKTOP_LINKS = [
  { to: '/catalog', label: 'Catalog', Icon: ShoppingBag },
  { to: '/checkout', label: 'Checkout', Icon: ShoppingCart, showCartBadge: true },
  { to: '/orders', label: 'Orders', Icon: ReceiptText },
  { to: '/appointments', label: 'Appointments', Icon: CalendarCheck },
  { to: '/waitlist', label: 'Waitlist', Icon: ListOrdered },
  { to: '/profile', label: 'Profile', Icon: User },
]

const CUSTOMER_MOBILE_LINKS = [
  { to: '/catalog', label: 'Catalog', Icon: ShoppingBag },
  { to: '/orders', label: 'Orders', Icon: ReceiptText },
  { to: '/appointments', label: 'Visits', Icon: CalendarCheck },
  { to: '/waitlist', label: 'Waitlist', Icon: ListOrdered },
  { to: '/profile', label: 'Profile', Icon: User },
]

const MANAGER_SIDEBAR_LINKS = [
  { to: '/manager/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/manager/inventory', label: 'Inventory', Icon: Package },
  { to: '/manager/orders', label: 'Orders', Icon: ReceiptText },
  { to: '/manager/payments', label: 'Payments', Icon: CreditCard },
  { to: '/manager/time-slots', label: 'Time Slots', Icon: CalendarClock },
  { to: '/manager/appointments', label: 'Appointments', Icon: CalendarCheck },
  { to: '/manager/waitlist', label: 'Waitlist & Batches', Icon: ListOrdered },
  { to: '/profile', label: 'Profile', Icon: User },
]

const MANAGER_MOBILE_BOTTOM_LINKS = [
  { to: '/manager/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/manager/inventory', label: 'Inventory', Icon: Package },
  { to: '/manager/orders', label: 'Orders', Icon: ReceiptText },
  { to: '/manager/time-slots', label: 'Slots', Icon: CalendarClock },
  { to: '/manager/waitlist', label: 'Batches', Icon: ListOrdered },
]

const MANAGER_MOBILE_MORE_LINKS = [
  { to: '/manager/payments', label: 'Payments & Receipts', Icon: CreditCard },
  { to: '/manager/appointments', label: 'Store Appointments', Icon: CalendarCheck },
  { to: '/profile', label: 'Account Profile', Icon: User },
]

export function Layout({ children }) {
  const { user, isManager, logout } = useAuth()
  const { itemCount, clear: clearCart } = useCart()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleLogout = async () => {
    setMobileMenuOpen(false)
    clearCart()
    await logout()
    navigate('/login', { replace: true })
  }

  const content = children || <Outlet />

  if (isManager) {
    return (
      <div className="manager-shell">
        {/* Desktop 240px Charcoal Left Sidebar */}
        <aside className="manager-sidebar" aria-label="Store Manager Navigation">
          <div className="manager-sidebar__brand">
            <Link to="/manager/dashboard" aria-label="InaThai Apparel Manager Dashboard">
              <Emblem size="sm" subtitle="CEBU OPS PORTAL" />
            </Link>
            <div>
              <StatusChip status="StoreManager" />
            </div>
          </div>

          <nav className="manager-sidebar__nav">
            {MANAGER_SIDEBAR_LINKS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="manager-sidebar__footer">
            <div className="manager-user-meta">
              <span className="manager-user-name">{user?.name || 'Store Manager'}</span>
              <span className="manager-user-email">{user?.email || ''}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm btn-block"
              onClick={handleLogout}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Mobile Top Header (< 768px) */}
        <header className="mobile-top-header">
          <Link to="/manager/dashboard" onClick={() => setMobileMenuOpen(false)}>
            <Emblem size="sm" subtitle="MANAGER" />
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle manager quick menu"
          >
            {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            <span>More</span>
          </button>
        </header>

        {mobileMenuOpen ? (
          <nav className="mobile-drawer" aria-label="Manager secondary navigation">
            {MANAGER_MOBILE_MORE_LINKS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `mobile-drawer__link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
            <button
              type="button"
              className="btn btn-danger btn-block"
              onClick={handleLogout}
            >
              <LogOut size={18} aria-hidden="true" />
              <span>Logout ({user?.name || 'Manager'})</span>
            </button>
          </nav>
        ) : null}

        {/* Main Viewport */}
        <main className="manager-main">
          <div className="page-container">{content}</div>
        </main>

        {/* Mobile Fixed Bottom Nav (< 768px) */}
        <nav className="mobile-bottom-nav" aria-label="Manager bottom navigation">
          {MANAGER_MOBILE_BOTTOM_LINKS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    )
  }

  /* Customer Layout */
  return (
    <div className="app-shell">
      {/* Desktop Topbar */}
      <header className="customer-topbar">
        <div className="topbar-inner">
          <Link to="/catalog" aria-label="InaThai Apparel Catalog">
            <Emblem size="sm" subtitle="CEBU MOTO GEAR" />
          </Link>

          <nav className="topbar-nav" aria-label="Customer Navigation">
            {CUSTOMER_DESKTOP_LINKS.map(({ to, label, Icon, showCartBadge }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `topbar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
                {showCartBadge && itemCount > 0 ? (
                  <span className="cart-badge" aria-label={`${itemCount} items in cart`}>
                    {itemCount}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          <div className="topbar-user">
            <span className="topbar-user-name" title={user?.name || ''}>
              {user?.name || 'Rider'}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Top Header (< 768px) */}
      <header className="mobile-top-header">
        <Link to="/catalog">
          <Emblem size="sm" subtitle="CEBU MOTO GEAR" />
        </Link>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleLogout}
          aria-label="Logout"
        >
          <LogOut size={16} aria-hidden="true" />
          <span>Logout</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="customer-main">
        <div className="page-container">{content}</div>
      </main>

      {/* Sticky Cart Chip for Mobile Customer */}
      <Link
        to="/checkout"
        className="mobile-cart-fab"
        aria-label={`Checkout cart (${itemCount} items)`}
      >
        <ShoppingCart size={18} aria-hidden="true" />
        <span>Cart</span>
        <span className="cart-badge">{itemCount}</span>
      </Link>

      {/* Mobile Fixed Bottom Nav (< 768px) */}
      <nav className="mobile-bottom-nav" aria-label="Customer bottom navigation">
        {CUSTOMER_MOBILE_LINKS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default Layout
