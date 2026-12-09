import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BellPlus,
  CheckCircle2,
  ListOrdered,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
} from 'lucide-react'
import { productsApi, waitlistApi } from '../api/client'
import CurrencyValue from '../components/CurrencyValue'
import DeniedBanner from '../components/DeniedBanner'
import Pagination from '../components/Pagination'
import SizeTag from '../components/SizeTag'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { useCart } from '../context/CartContext'
import '../features/commerce/commerce.css'

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'OS']
const PAGE_SIZE = 9

function normalizeProduct(raw) {
  const stockQuantity = Number(raw?.stockQuantity ?? 0)
  const availabilityStatus =
    raw?.availabilityStatus || (stockQuantity > 0 ? 'In Stock' : 'Out of Stock')
  return {
    productId: raw?.productId ?? raw?.id,
    name: raw?.name || 'InaThai Apparel Item',
    size: raw?.size || 'OS',
    price: Number(raw?.price ?? 0),
    stockQuantity,
    availabilityStatus,
    isActive: raw?.isActive ?? raw?.active ?? true,
    activeWaitlistCount: Number(
      raw?.activeWaitlistCount ?? raw?.waitlistCount ?? raw?.waitingCount ?? 0
    ),
    maxWaitlistCapacity: Number(raw?.maxWaitlistCapacity ?? raw?.waitlistCapacity ?? 5),
  }
}

export function CatalogPage() {
  const cart = useCart()

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [sizeFilter, setSizeFilter] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState('')
  const [page, setPage] = useState(0)

  const [products, setProducts] = useState([])
  const [pageMeta, setPageMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [qtyMap, setQtyMap] = useState({})
  const [joiningId, setJoiningId] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [actionSuccess, setActionSuccess] = useState(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadProducts = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    setReloadTick((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    productsApi
      .list({
        search: search || undefined,
        size: sizeFilter || undefined,
        availability: availabilityFilter || undefined,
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
        setProducts(content.map(normalizeProduct))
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
  }, [search, sizeFilter, availabilityFilter, page, reloadTick])

  const handleResetFilters = () => {
    setSearchInput('')
    setSearch('')
    setSizeFilter('')
    setAvailabilityFilter('')
    setPage(0)
  }

  const getSelectedQty = (productId, maxAllowed) => {
    const stored = Number(qtyMap[productId] ?? 1)
    if (maxAllowed <= 0) return 1
    return Math.min(Math.max(1, stored), maxAllowed)
  }

  const adjustQty = (productId, delta, maxAllowed) => {
    setQtyMap((prev) => {
      const current = Number(prev[productId] ?? 1)
      const next = Math.min(Math.max(1, current + delta), Math.max(1, maxAllowed))
      return { ...prev, [productId]: next }
    })
  }

  const handleAddToCart = (product) => {
    const inCart = cart.getItemQty(product.productId)
    const remainingStock = Math.max(0, product.stockQuantity - inCart)
    if (remainingStock <= 0) {
      setActionError({
        code: 'CART_STOCK_LIMIT',
        message: `You already have all ${product.stockQuantity} available unit(s) of ${product.name} (${product.size}) in your cart.`,
        guidance: 'Proceed to Checkout or adjust quantities in your cart.',
      })
      return
    }
    const qtyToAdd = getSelectedQty(product.productId, remainingStock)
    cart.add(product, qtyToAdd)
    setQtyMap((prev) => ({ ...prev, [product.productId]: 1 }))
    setActionError(null)
    setActionSuccess({
      type: 'cart',
      message: `Added ${qtyToAdd} × ${product.name} (${product.size}) to your cart.`,
    })
  }

  const handleJoinWaitlist = async (product) => {
    setJoiningId(product.productId)
    setActionError(null)
    setActionSuccess(null)
    try {
      const entry = await waitlistApi.join(product.productId)
      const pos = entry?.queuePosition
      setActionSuccess({
        type: 'waitlist',
        message: pos
          ? `Joined waitlist for ${product.name} (${product.size}) at FIFO Queue Position #${pos}.`
          : `Joined waitlist for ${product.name} (${product.size}).`,
      })
      await loadProducts()
    } catch (err) {
      setActionError(err)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setJoiningId(null)
    }
  }

  const hasActiveFilters = Boolean(search || sizeFilter || availabilityFilter)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Cebu Motorcycle Apparel</span>
          <h1 className="page-title">Gear Catalog</h1>
          <p className="page-subtitle">
            Browse live Cebu City store stock for jerseys, riding shirts, and limited InaThai drops.
          </p>
        </div>

        <div className="page-actions">
          <Link to="/waitlist" className="btn btn-secondary">
            <ListOrdered size={17} aria-hidden="true" />
            <span>My Waitlist</span>
          </Link>
          <Link to="/checkout" className="btn btn-primary">
            <ShoppingCart size={17} aria-hidden="true" />
            <span>
              Checkout
              {cart.itemCount > 0 ? (
                <>
                  {' '}
                  (<span className="tabular">{cart.itemCount}</span> ·{' '}
                  <CurrencyValue amount={cart.total} />)
                </>
              ) : null}
            </span>
          </Link>
        </div>
      </header>

      {/* Action Feedback Banners */}
      {actionError ? (
        <DeniedBanner error={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      {actionSuccess ? (
        <div className="alert-banner alert-banner--success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div className="cluster-between" style={{ flex: 1 }}>
            <span>{actionSuccess.message}</span>
            <div className="cluster" style={{ gap: 8 }}>
              {actionSuccess.type === 'cart' ? (
                <Link to="/checkout" className="btn btn-primary btn-sm">
                  Go to Checkout
                </Link>
              ) : (
                <Link to="/waitlist" className="btn btn-primary btn-sm">
                  View My Waitlist
                </Link>
              )}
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

      {/* Search & Filters */}
      <section className="filter-bar" aria-label="Filter catalog products">
        <div className="filter-group filter-group--search">
          <label htmlFor="catalog-search" className="filter-label">
            Search Product
          </label>
          <div className="input-with-addon">
            <input
              id="catalog-search"
              type="search"
              className="form-input"
              placeholder="Search jerseys, hoodies, gloves..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <span className="input-addon-btn" aria-hidden="true" style={{ pointerEvents: 'none' }}>
              <Search size={17} />
            </span>
          </div>
        </div>

        <div className="filter-group">
          <label htmlFor="catalog-size" className="filter-label">
            Size
          </label>
          <select
            id="catalog-size"
            className="form-select"
            value={sizeFilter}
            onChange={(e) => {
              setSizeFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Sizes</option>
            {SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="catalog-availability" className="filter-label">
            Availability
          </label>
          <select
            id="catalog-availability"
            className="form-select"
            value={availabilityFilter}
            onChange={(e) => {
              setAvailabilityFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All Availability</option>
            <option value="In Stock">In Stock</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>
        </div>

        {hasActiveFilters ? (
          <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : null}
      </section>

      {/* Catalog Content */}
      {loading && products.length === 0 ? (
        <LoadingState label="Loading InaThai Apparel catalog..." />
      ) : loadError && products.length === 0 ? (
        <ErrorState
          error={loadError}
          title="Could not load catalog"
          onRetry={loadProducts}
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No gear matches your filters"
          description="Try clearing your search or selecting a different size or availability status."
          action={
            hasActiveFilters ? (
              <button type="button" className="btn btn-primary" onClick={handleResetFilters}>
                Clear Filters
              </button>
            ) : null
          }
        />
      ) : (
        <>
          <section className="catalog-grid" aria-label="Product listing">
            {products.map((product) => {
              const isInStock =
                product.availabilityStatus === 'In Stock' && product.stockQuantity > 0
              const inCartQty = cart.getItemQty(product.productId)
              const remainingToAdd = Math.max(0, product.stockQuantity - inCartQty)
              const selectedQty = getSelectedQty(product.productId, remainingToAdd)
              const isQueueFull = product.activeWaitlistCount >= product.maxWaitlistCapacity
              const meterPct = Math.min(
                100,
                Math.round(
                  (product.activeWaitlistCount / Math.max(1, product.maxWaitlistCapacity)) * 100
                )
              )

              return (
                <article
                  key={product.productId}
                  className={`product-card ${isInStock ? '' : 'product-card--oos'}`}
                >
                  <div className="stack-sm">
                    <div className="product-card__top">
                      <SizeTag size={product.size} />
                      <StatusChip status={isInStock ? 'In Stock' : 'Out of Stock'} />
                    </div>

                    <h2 className="product-card__title">{product.name}</h2>

                    <div className="product-card__price-row">
                      <div className="product-card__price">
                        <CurrencyValue amount={product.price} />
                      </div>
                      <span
                        className={`product-card__stock ${
                          !isInStock
                            ? 'text-red'
                            : product.stockQuantity <= 5
                              ? 'text-yellow'
                              : 'text-secondary'
                        }`}
                      >
                        {isInStock
                          ? `${product.stockQuantity} in stock`
                          : '0 units available'}
                      </span>
                    </div>

                    {inCartQty > 0 ? (
                      <div className="cluster-between" style={{ paddingTop: 2 }}>
                        <span className="product-card__cart-pill">
                          <ShoppingCart size={13} aria-hidden="true" />
                          <span>In cart: {inCartQty}</span>
                        </span>
                        <Link to="/checkout" className="text-xs font-semibold">
                          View Cart →
                        </Link>
                      </div>
                    ) : null}
                  </div>

                  {isInStock ? (
                    <div className="product-card__actions">
                      <div className="qty-stepper" aria-label={`Quantity for ${product.name}`}>
                        <button
                          type="button"
                          className="qty-stepper__btn"
                          onClick={() => adjustQty(product.productId, -1, remainingToAdd)}
                          disabled={remainingToAdd <= 0 || selectedQty <= 1}
                          aria-label={`Decrease quantity for ${product.name}`}
                        >
                          <Minus size={16} aria-hidden="true" />
                        </button>
                        <span className="qty-stepper__value">{selectedQty}</span>
                        <button
                          type="button"
                          className="qty-stepper__btn"
                          onClick={() => adjustQty(product.productId, 1, remainingToAdd)}
                          disabled={remainingToAdd <= 0 || selectedQty >= remainingToAdd}
                          aria-label={`Increase quantity for ${product.name}`}
                        >
                          <Plus size={16} aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleAddToCart(product)}
                        disabled={remainingToAdd <= 0}
                      >
                        <ShoppingCart size={17} aria-hidden="true" />
                        <span>{remainingToAdd <= 0 ? 'Max In Cart' : 'Add to Cart'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="stack-sm">
                      <div className="waitlist-meter">
                        <div className="waitlist-meter__header">
                          <span className="text-muted">Waitlist Queue</span>
                          <span
                            className={`font-bold tabular ${isQueueFull ? 'text-red' : 'text-magenta'}`}
                          >
                            {product.activeWaitlistCount} / {product.maxWaitlistCapacity}{' '}
                            {isQueueFull ? '(Full)' : 'occupied'}
                          </span>
                        </div>
                        <div className="waitlist-meter__track" aria-hidden="true">
                          <div
                            className={`waitlist-meter__fill ${isQueueFull ? 'waitlist-meter__fill--full' : ''}`}
                            style={{ width: `${meterPct}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-magenta btn-block"
                        onClick={() => handleJoinWaitlist(product)}
                        disabled={joiningId === product.productId}
                      >
                        <BellPlus size={17} aria-hidden="true" />
                        <span>
                          {joiningId === product.productId
                            ? 'Joining Waitlist...'
                            : isQueueFull
                              ? 'Join Waitlist (Queue Full)'
                              : 'Join Waitlist'}
                        </span>
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </section>

          <Pagination
            page={pageMeta.page}
            totalPages={pageMeta.totalPages}
            totalElements={pageMeta.totalElements}
            size={pageMeta.size}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </>
      )}
    </div>
  )
}

export default CatalogPage
