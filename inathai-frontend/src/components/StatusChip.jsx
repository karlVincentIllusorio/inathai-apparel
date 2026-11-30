import {
  ArrowDownToLine,
  BadgeCheck,
  Ban,
  BellRing,
  Bike,
  CalendarClock,
  CheckCircle2,
  Clock,
  Hourglass,
  Lock,
  MapPin,
  PackageCheck,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  User,
  XCircle,
} from 'lucide-react'

const STATUS_MAP = {
  paid: { variant: 'green', Icon: CheckCircle2, label: 'Paid' },
  completed: { variant: 'green', Icon: CheckCircle2, label: 'Completed' },
  confirmed: { variant: 'green', Icon: BadgeCheck, label: 'Confirmed' },
  'in stock': { variant: 'green', Icon: CheckCircle2, label: 'In Stock' },
  in_stock: { variant: 'green', Icon: CheckCircle2, label: 'In Stock' },
  active: { variant: 'green', Icon: CheckCircle2, label: 'Active' },
  open: { variant: 'green', Icon: CheckCircle2, label: 'Open' },
  'stock in': { variant: 'green', Icon: ArrowDownToLine, label: 'Stock In' },
  stock_in: { variant: 'green', Icon: ArrowDownToLine, label: 'Stock In' },

  pending: { variant: 'yellow', Icon: Hourglass, label: 'Pending' },
  waiting: { variant: 'yellow', Icon: Clock, label: 'Waiting' },
  adjustment: { variant: 'yellow', Icon: SlidersHorizontal, label: 'Adjustment' },
  pickup: { variant: 'yellow', Icon: Store, label: 'Pickup' },
  collector: { variant: 'yellow', Icon: MapPin, label: 'Collector' },
  storemanager: { variant: 'yellow', Icon: ShieldCheck, label: 'Store Manager' },
  'store manager': { variant: 'yellow', Icon: ShieldCheck, label: 'Store Manager' },
  store_manager: { variant: 'yellow', Icon: ShieldCheck, label: 'Store Manager' },

  placed: { variant: 'outlined', Icon: PackageCheck, label: 'Placed' },

  scheduled: { variant: 'magenta', Icon: CalendarClock, label: 'Scheduled' },
  notified: { variant: 'magenta', Icon: BellRing, label: 'Notified' },
  sale: { variant: 'magenta', Icon: ShoppingBag, label: 'Sale' },
  fitting: { variant: 'magenta', Icon: Ruler, label: 'Fitting' },
  rider: { variant: 'magenta', Icon: Bike, label: 'Rider' },
  customer: { variant: 'magenta', Icon: User, label: 'Customer' },

  failed: { variant: 'red', Icon: XCircle, label: 'Failed' },
  cancelled: { variant: 'red', Icon: Ban, label: 'Cancelled' },
  canceled: { variant: 'red', Icon: Ban, label: 'Cancelled' },
  expired: { variant: 'red', Icon: XCircle, label: 'Expired' },
  'no-show': { variant: 'red', Icon: Ban, label: 'No-Show' },
  no_show: { variant: 'red', Icon: Ban, label: 'No-Show' },
  noshow: { variant: 'red', Icon: Ban, label: 'No-Show' },
  denied: { variant: 'red', Icon: Ban, label: 'Denied' },
  inactive: { variant: 'red', Icon: Ban, label: 'Inactive' },
  closed: { variant: 'red', Icon: Lock, label: 'Closed' },
  'out of stock': { variant: 'red', Icon: XCircle, label: 'Out of Stock' },
  out_of_stock: { variant: 'red', Icon: XCircle, label: 'Out of Stock' },
  restricted: { variant: 'red', Icon: Ban, label: 'Restricted' },
}

export function StatusChip({ status, label, className = '' }) {
  const raw = status === undefined || status === null ? '' : String(status).trim()
  const key = raw.toLowerCase()
  const entry = STATUS_MAP[key] || {
    variant: 'neutral',
    Icon: PackageCheck,
    label: raw || 'Unknown',
  }

  const Icon = entry.Icon
  const displayLabel = label || entry.label || raw

  return (
    <span className={`status-chip status-chip--${entry.variant} ${className}`.trim()}>
      <Icon size={13} strokeWidth={2.25} aria-hidden="true" />
      <span>{displayLabel}</span>
    </span>
  )
}

export default StatusChip
