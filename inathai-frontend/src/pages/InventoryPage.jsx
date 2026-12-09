import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpDown,
  CheckCircle2,
  Edit3,
  Lock,
  Package,
  Plus,
  Power,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { productsApi, stockMovementsApi } from '../api/client'
import CurrencyValue from '../components/CurrencyValue'
import DeniedBanner from '../components/DeniedBanner'
import Modal from '../components/Modal'
import Pagination from '../components/Pagination'
import SizeTag from '../components/SizeTag'
import { EmptyState, ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { formatManilaDateTime } from '../utils/format'
import '../features/commerce/commerce.css'

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'OS']
const PAGE_SIZE = 10

function normalizeProduct(raw) {
  const stockQuantity = Number(raw?.stockQuantity ?? 0)
  return {
    productId: raw?.productId ?? raw?.id,
    name: raw?.name || 'Unnamed Product',
    size: raw?.size || 'OS',
    price: Number(raw?.price ?? 0),
    stockQuantity,
    availabilityStatus:
      raw?.availabilityStatus || (stockQuantity > 0 ? 'In Stock' : 'Out of Stock'),
    isActive: raw?.isActive ?? raw?.active ?? true,
    activeWaitlistCount: Number(raw?.activeWaitlistCount ?? raw?.waitlistCount ?? 0),
    createdAt: raw?.createdAt ?? null,
    updatedAt: raw?.updatedAt ?? null,
  }
}

function normalizeMovement(raw) {
  const recorder =
    typeof raw?.recordedBy === 'object' && raw?.recordedBy !== null
      ? raw.recordedBy.name || raw.recordedBy.email
      : raw?.recordedByName || raw?.recordedByUserName || raw?.recordedBy || 'Store Manager'

  return {
    movementId: raw?.movementId ?? raw?.id,
    productId: raw?.productId ?? raw?.product?.productId ?? null,
    productName: raw?.productName ?? raw?.product?.name ?? `Product #${raw?.productId ?? '—'}`,
    productSize: raw?.productSize ?? raw?.size ?? raw?.product?.size ?? '',
    movementType: raw?.movementType || 'Adjustment',
    quantityChange: Number(raw?.quantityChange ?? 0),
    movementDate: raw?.movementDate ?? raw?.createdAt ?? null,
    remarks: raw?.remarks || '',
    recordedBy: recorder,
  }
}

export function InventoryPage() {
  const [activeTab, setActiveTab] = useState('products')

  // Global page feedback
  const [bannerError, setBannerError] = useState(null)
  const [bannerSuccess, setBannerSuccess] = useState('')

  // Products tab state
  const [prodSearchInput, setProdSearchInput] = useState('')
  const [prodSearch, setProdSearch] = useState('')
  const [sizeFilter, setSizeFilter] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [prodPage, setProdPage] = useState(0)
  const [products, setProducts] = useState([])
  const [prodMeta, setProdMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [prodLoading, setProdLoading] = useState(true)
  const [prodError, setProdError] = useState(null)
  const [prodReloadTick, setProdReloadTick] = useState(0)
  const [togglingId, setTogglingId] = useState(null)

  // All products reference list (for Stock Movement product selector & filter dropdown)
  const [allProducts, setAllProducts] = useState([])
  const [refReloadTick, setRefReloadTick] = useState(0)

  // Stock Movements tab state
  const [mvProductFilter, setMvProductFilter] = useState('')
  const [mvTypeFilter, setMvTypeFilter] = useState('')
  const [mvDateFilter, setMvDateFilter] = useState('')
  const [mvSearchInput, setMvSearchInput] = useState('')
  const [mvSearch, setMvSearch] = useState('')
  const [mvPage, setMvPage] = useState(0)
  const [movements, setMovements] = useState([])
  const [mvMeta, setMvMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  })
  const [mvLoading, setMvLoading] = useState(false)
  const [mvError, setMvError] = useState(null)
  const [mvReloadTick, setMvReloadTick] = useState(0)

  // Add / Edit Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [productForm, setProductForm] = useState({
    name: '',
    size: 'L',
    price: '',
    stockQuantity: '0',
  })
  const [productTouched, setProductTouched] = useState({})
  const [productSaving, setProductSaving] = useState(false)
  const [productModalError, setProductModalError] = useState(null)

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  // Record Stock Movement modal state
  const [movementModalOpen, setMovementModalOpen] = useState(false)
  const [movementForm, setMovementForm] = useState({
    productId: '',
    movementType: 'Stock In',
    quantityChange: '',
    movementDate: '',
    remarks: '',
  })
  const [movementTouched, setMovementTouched] = useState({})
  const [movementSaving, setMovementSaving] = useState(false)
  const [movementModalError, setMovementModalError] = useState(null)

  // Debounce product search
  useEffect(() => {
    const t = window.setTimeout(() => {
      setProdSearch(prodSearchInput.trim())
      setProdPage(0)
    }, 250)
    return () => window.clearTimeout(t)
  }, [prodSearchInput])

  // Debounce movement search
  useEffect(() => {
    const t = window.setTimeout(() => {
      setMvSearch(mvSearchInput.trim())
      setMvPage(0)
    }, 250)
    return () => window.clearTimeout(t)
  }, [mvSearchInput])

  const loadAllProductsReference = useCallback(() => {
    setRefReloadTick((n) => n + 1)
  }, [])

  const loadProducts = useCallback(() => {
    setProdLoading(true)
    setProdError(null)
    setProdReloadTick((n) => n + 1)
  }, [])

  const loadMovements = useCallback(() => {
    setMvLoading(true)
    setMvError(null)
    setMvReloadTick((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    productsApi
      .list({
        search: prodSearch || undefined,
        size: sizeFilter || undefined,
        availability: availabilityFilter || undefined,
        active: activeFilter || undefined,
        page: prodPage,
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
        setProdMeta({
          page: Number(data?.page ?? prodPage),
          size: Number(data?.size ?? PAGE_SIZE),
          totalElements: Number(data?.totalElements ?? content.length),
          totalPages: Math.max(1, Number(data?.totalPages ?? 1)),
        })
        setProdError(null)
      })
      .catch((err) => {
        if (!cancelled) setProdError(err)
      })
      .finally(() => {
        if (!cancelled) setProdLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [prodSearch, sizeFilter, availabilityFilter, activeFilter, prodPage, prodReloadTick])

  useEffect(() => {
    let cancelled = false
    productsApi
      .list({ page: 0, pageSize: 100 })
      .then((data) => {
        if (cancelled) return
        const content = Array.isArray(data)
          ? data
          : Array.isArray(data?.content)
            ? data.content
            : []
        setAllProducts(content.map(normalizeProduct))
      })
      .catch(() => {
        // Non-blocking reference dropdown
      })
    return () => {
      cancelled = true
    }
  }, [refReloadTick])

  useEffect(() => {
    if (activeTab !== 'movements') return undefined
    let cancelled = false
    stockMovementsApi
      .list({
        productId: mvProductFilter || undefined,
        movementType: mvTypeFilter || undefined,
        date: mvDateFilter || undefined,
        search: mvSearch || undefined,
        page: mvPage,
        pageSize: PAGE_SIZE,
      })
      .then((data) => {
        if (cancelled) return
        const content = Array.isArray(data)
          ? data
          : Array.isArray(data?.content)
            ? data.content
            : []
        setMovements(content.map(normalizeMovement))
        setMvMeta({
          page: Number(data?.page ?? mvPage),
          size: Number(data?.size ?? PAGE_SIZE),
          totalElements: Number(data?.totalElements ?? content.length),
          totalPages: Math.max(1, Number(data?.totalPages ?? 1)),
        })
        setMvError(null)
      })
      .catch((err) => {
        if (!cancelled) setMvError(err)
      })
      .finally(() => {
        if (!cancelled) setMvLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeTab, mvProductFilter, mvTypeFilter, mvDateFilter, mvSearch, mvPage, mvReloadTick])

  // Open Add Product modal
  const openAddProductModal = () => {
    setEditingProduct(null)
    setProductForm({ name: '', size: 'L', price: '', stockQuantity: '0' })
    setProductTouched({})
    setProductModalError(null)
    setProductModalOpen(true)
  }

  // Open Edit Product modal
  const openEditProductModal = (product) => {
    setEditingProduct(product)
    setProductForm({
      name: product.name,
      size: product.size,
      price: String(product.price),
      stockQuantity: String(product.stockQuantity),
    })
    setProductTouched({})
    setProductModalError(null)
    setProductModalOpen(true)
  }

  // Open Record Stock Movement modal
  const openMovementModal = (preselectedProductId = '') => {
    const defaultId =
      preselectedProductId ||
      (allProducts.length > 0 ? String(allProducts[0].productId) : '')
    setMovementForm({
      productId: String(defaultId),
      movementType: 'Stock In',
      quantityChange: '',
      movementDate: '',
      remarks: '',
    })
    setMovementTouched({})
    setMovementModalError(null)
    setMovementModalOpen(true)
  }

  // Inline validation for Product form (warns on negative values while allowing server DENIED test)
  const productValidation = useMemo(() => {
    const blocking = {}
    const warnings = {}

    if (!productForm.name.trim()) {
      blocking.name = 'Product name is required.'
    } else if (productForm.name.trim().length < 2) {
      blocking.name = 'Product name must be at least 2 characters.'
    }

    if (!productForm.size.trim()) {
      blocking.size = 'Size is required.'
    }

    if (productForm.price === '' || Number.isNaN(Number(productForm.price))) {
      blocking.price = 'Enter a valid numeric price.'
    } else if (Number(productForm.price) <= 0) {
      warnings.price = 'Price must be greater than ₱0.00 (submitting will trigger server DENIED rule).'
    }

    if (
      productForm.stockQuantity === '' ||
      !Number.isInteger(Number(productForm.stockQuantity))
    ) {
      blocking.stockQuantity = 'Enter a whole number for stock quantity.'
    } else if (Number(productForm.stockQuantity) < 0) {
      warnings.stockQuantity =
        'Stock quantity cannot be negative (submitting will trigger server DENIED rule).'
    }

    return { blocking, warnings }
  }, [productForm])

  const handleSaveProduct = async (event) => {
    event.preventDefault()
    setProductTouched({ name: true, size: true, price: true, stockQuantity: true })
    setProductModalError(null)

    if (Object.keys(productValidation.blocking).length > 0) return

    setProductSaving(true)
    try {
      const payload = {
        name: productForm.name.trim(),
        size: productForm.size.trim(),
        price: Number(productForm.price),
        stockQuantity: Number(productForm.stockQuantity),
      }
      if (editingProduct) {
        await productsApi.update(editingProduct.productId, payload)
        setBannerSuccess(`Updated product "${payload.name}" (${payload.size}).`)
      } else {
        await productsApi.create(payload)
        setBannerSuccess(`Added new product "${payload.name}" (${payload.size}).`)
      }
      setBannerError(null)
      setProductModalOpen(false)
      await Promise.all([loadProducts(), loadAllProductsReference()])
    } catch (err) {
      setProductModalError(err)
    } finally {
      setProductSaving(false)
    }
  }

  const handleToggleActive = async (product) => {
    setTogglingId(product.productId)
    setBannerError(null)
    setBannerSuccess('')
    try {
      if (product.isActive) {
        await productsApi.deactivate(product.productId)
        setBannerSuccess(`Deactivated "${product.name}" (${product.size}). It is now hidden from customers.`)
      } else {
        await productsApi.activate(product.productId)
        setBannerSuccess(`Reactivated "${product.name}" (${product.size}).`)
      }
      await Promise.all([loadProducts(), loadAllProductsReference()])
    } catch (err) {
      setBannerError(err)
    } finally {
      setTogglingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await productsApi.remove(deleteTarget.productId)
      setBannerSuccess(`Permanently deleted "${deleteTarget.name}" (${deleteTarget.size}).`)
      setBannerError(null)
      setDeleteTarget(null)
      await Promise.all([loadProducts(), loadAllProductsReference()])
    } catch (err) {
      setDeleteError(err)
    } finally {
      setDeleting(false)
    }
  }

  // Stock movement live preview & validation
  const selectedMovementProduct = useMemo(() => {
    const idNum = Number(movementForm.productId)
    return (
      allProducts.find((p) => p.productId === idNum) ||
      products.find((p) => p.productId === idNum) ||
      null
    )
  }, [allProducts, products, movementForm.productId])

  const parsedDelta =
    movementForm.quantityChange === '' ? null : Number(movementForm.quantityChange)
  const validIntegerDelta = parsedDelta !== null && Number.isInteger(parsedDelta) && parsedDelta !== 0
  const previewResultingStock =
    selectedMovementProduct && parsedDelta !== null && Number.isInteger(parsedDelta)
      ? selectedMovementProduct.stockQuantity + parsedDelta
      : null
  const previewNegativeStock = previewResultingStock !== null && previewResultingStock < 0

  const handleRecordMovement = async (event) => {
    event.preventDefault()
    setMovementTouched({ productId: true, movementType: true, quantityChange: true })
    setMovementModalError(null)

    if (!movementForm.productId) return
    if (!validIntegerDelta) return

    setMovementSaving(true)
    try {
      const payload = {
        productId: Number(movementForm.productId),
        movementType: movementForm.movementType,
        quantityChange: Number(movementForm.quantityChange),
        remarks: movementForm.remarks.trim() || null,
      }
      if (movementForm.movementDate) {
        payload.movementDate =
          movementForm.movementDate.length === 16
            ? `${movementForm.movementDate}:00`
            : movementForm.movementDate
      }

      await stockMovementsApi.create(payload)
      const sign = payload.quantityChange > 0 ? `+${payload.quantityChange}` : payload.quantityChange
      setBannerSuccess(
        `Recorded ${payload.movementType} (${sign}) for ${selectedMovementProduct?.name || `Product #${payload.productId}`}.`
      )
      setBannerError(null)
      setMovementModalOpen(false)
      await Promise.all([
        loadProducts(),
        loadAllProductsReference(),
        activeTab === 'movements' ? loadMovements() : Promise.resolve(),
      ])
    } catch (err) {
      setMovementModalError(err)
    } finally {
      setMovementSaving(false)
    }
  }

  const hasProdFilters = Boolean(prodSearch || sizeFilter || availabilityFilter || activeFilter)
  const hasMvFilters = Boolean(mvProductFilter || mvTypeFilter || mvDateFilter || mvSearch)

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Store Manager · Cebu City</span>
          <h1 className="page-title">Inventory &amp; Stock Ledger</h1>
          <p className="page-subtitle">
            Manage InaThai Apparel SKUs, pricing, active status, and immutable stock movement audit logs.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openMovementModal()}
          >
            <ArrowUpDown size={17} aria-hidden="true" />
            <span>Record Stock Movement</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={openAddProductModal}>
            <Plus size={18} aria-hidden="true" />
            <span>Add Product</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="commerce-tabs" role="tablist" aria-label="Inventory sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'products'}
          className={`commerce-tab ${activeTab === 'products' ? 'commerce-tab--active' : ''}`}
          onClick={() => setActiveTab('products')}
        >
          <Package size={16} aria-hidden="true" />
          <span>Products</span>
          <span className="commerce-tab__count">{prodMeta.totalElements}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'movements'}
          className={`commerce-tab ${activeTab === 'movements' ? 'commerce-tab--active' : ''}`}
          onClick={() => {
            setActiveTab('movements')
            if (movements.length === 0) {
              setMvLoading(true)
            }
          }}
        >
          <ArrowUpDown size={16} aria-hidden="true" />
          <span>Stock Movements</span>
          {mvMeta.totalElements > 0 ? (
            <span className="commerce-tab__count">{mvMeta.totalElements}</span>
          ) : null}
        </button>
      </div>

      {bannerError ? (
        <DeniedBanner error={bannerError} onDismiss={() => setBannerError(null)} />
      ) : null}

      {bannerSuccess ? (
        <div className="alert-banner alert-banner--success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div className="cluster-between" style={{ flex: 1 }}>
            <span>{bannerSuccess}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setBannerSuccess('')}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* ================================================================
          PRODUCTS TAB
          ================================================================ */}
      {activeTab === 'products' ? (
        <div className="stack-md" role="tabpanel" aria-label="Products catalog management">
          <section className="filter-bar" aria-label="Filter products">
            <div className="filter-group filter-group--search">
              <label htmlFor="inv-search" className="filter-label">
                Search Product Name
              </label>
              <div className="input-with-addon">
                <input
                  id="inv-search"
                  type="search"
                  className="form-input"
                  placeholder="Search SKU or product name..."
                  value={prodSearchInput}
                  onChange={(e) => setProdSearchInput(e.target.value)}
                />
                <span className="input-addon-btn" aria-hidden="true" style={{ pointerEvents: 'none' }}>
                  <Search size={17} />
                </span>
              </div>
            </div>

            <div className="filter-group">
              <label htmlFor="inv-size" className="filter-label">
                Size
              </label>
              <select
                id="inv-size"
                className="form-select"
                value={sizeFilter}
                onChange={(e) => {
                  setSizeFilter(e.target.value)
                  setProdPage(0)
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
              <label htmlFor="inv-availability" className="filter-label">
                Availability
              </label>
              <select
                id="inv-availability"
                className="form-select"
                value={availabilityFilter}
                onChange={(e) => {
                  setAvailabilityFilter(e.target.value)
                  setProdPage(0)
                }}
              >
                <option value="">All Availability</option>
                <option value="In Stock">In Stock</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="inv-active" className="filter-label">
                Catalog Status
              </label>
              <select
                id="inv-active"
                className="form-select"
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value)
                  setProdPage(0)
                }}
              >
                <option value="">All (Active &amp; Inactive)</option>
                <option value="true">Active Only</option>
                <option value="false">Inactive Only</option>
              </select>
            </div>

            {hasProdFilters ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setProdSearchInput('')
                  setProdSearch('')
                  setSizeFilter('')
                  setAvailabilityFilter('')
                  setActiveFilter('')
                  setProdPage(0)
                }}
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </section>

          {prodLoading && products.length === 0 ? (
            <LoadingState label="Loading inventory products..." />
          ) : prodError && products.length === 0 ? (
            <ErrorState
              error={prodError}
              title="Could not load inventory"
              onRetry={loadProducts}
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No products found"
              description="No SKUs match the selected filter criteria."
              action={
                <button type="button" className="btn btn-primary" onClick={openAddProductModal}>
                  <Plus size={17} aria-hidden="true" />
                  <span>Add Product</span>
                </button>
              }
            />
          ) : (
            <>
              {/* Desktop Ruled Table */}
              <div className="table-wrap commerce-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Size</th>
                      <th className="num">Price</th>
                      <th className="num">Stock</th>
                      <th>Availability</th>
                      <th>Catalog Status</th>
                      <th className="num">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr key={product.productId}>
                        <td>
                          <div className="font-semibold">{product.name}</div>
                          <div className="text-xs text-muted tabular">SKU #{product.productId}</div>
                        </td>
                        <td>
                          <SizeTag size={product.size} />
                        </td>
                        <td className="num font-semibold">
                          <CurrencyValue amount={product.price} />
                        </td>
                        <td
                          className={`num font-bold ${
                            product.stockQuantity === 0
                              ? 'text-red'
                              : product.stockQuantity <= 5
                                ? 'text-yellow'
                                : ''
                          }`}
                        >
                          {product.stockQuantity}
                        </td>
                        <td>
                          <StatusChip status={product.availabilityStatus} />
                        </td>
                        <td>
                          <StatusChip status={product.isActive ? 'Active' : 'Inactive'} />
                        </td>
                        <td className="num">
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn btn-outline-yellow btn-sm"
                              onClick={() => openMovementModal(product.productId)}
                              title="Record stock movement"
                            >
                              <ArrowUpDown size={14} aria-hidden="true" />
                              <span>Stock</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditProductModal(product)}
                            >
                              <Edit3 size={14} aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={togglingId === product.productId}
                              onClick={() => handleToggleActive(product)}
                            >
                              <Power size={14} aria-hidden="true" />
                              <span>{product.isActive ? 'Deactivate' : 'Activate'}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => {
                                setDeleteError(null)
                                setDeleteTarget(product)
                              }}
                              aria-label={`Delete ${product.name}`}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List (<768px) */}
              <div className="commerce-mobile-list">
                {products.map((product) => (
                  <article key={product.productId} className="commerce-mobile-card">
                    <div className="cluster-between">
                      <div className="cluster" style={{ gap: 8 }}>
                        <SizeTag size={product.size} />
                        <span className="font-semibold">{product.name}</span>
                      </div>
                      <StatusChip status={product.isActive ? 'Active' : 'Inactive'} />
                    </div>

                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Price</span>
                      <span className="font-bold text-yellow">
                        <CurrencyValue amount={product.price} />
                      </span>
                    </div>

                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Stock Level</span>
                      <div className="cluster" style={{ gap: 8 }}>
                        <span className="font-bold tabular">{product.stockQuantity} units</span>
                        <StatusChip status={product.availabilityStatus} />
                      </div>
                    </div>

                    <div className="commerce-mobile-card__actions">
                      <button
                        type="button"
                        className="btn btn-outline-yellow"
                        onClick={() => openMovementModal(product.productId)}
                      >
                        <ArrowUpDown size={16} aria-hidden="true" />
                        <span>Stock</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => openEditProductModal(product)}
                      >
                        <Edit3 size={16} aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={togglingId === product.productId}
                        onClick={() => handleToggleActive(product)}
                      >
                        <Power size={16} aria-hidden="true" />
                        <span>{product.isActive ? 'Deactivate' : 'Activate'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(product)
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              <Pagination
                page={prodMeta.page}
                totalPages={prodMeta.totalPages}
                totalElements={prodMeta.totalElements}
                size={prodMeta.size}
                onPageChange={setProdPage}
              />
            </>
          )}
        </div>
      ) : (
        /* ================================================================
           STOCK MOVEMENTS TAB
           ================================================================ */
        <div className="stack-md" role="tabpanel" aria-label="Stock movement audit ledger">
          <div className="audit-immutable-bar">
            <div className="cluster" style={{ gap: 10 }}>
              <ShieldCheck size={18} className="text-yellow" aria-hidden="true" />
              <span>
                <strong>Immutable Audit Ledger:</strong> Historical stock movements cannot be edited or deleted. Record an offsetting <strong>Adjustment</strong> entry to correct inventory counts.
              </span>
            </div>
            <span className="audit-lock-badge">
              <Lock size={12} aria-hidden="true" />
              <span>Audit Locked</span>
            </span>
          </div>

          <section className="filter-bar" aria-label="Filter stock movements">
            <div className="filter-group">
              <label htmlFor="mv-product" className="filter-label">
                Product
              </label>
              <select
                id="mv-product"
                className="form-select"
                value={mvProductFilter}
                onChange={(e) => {
                  setMvProductFilter(e.target.value)
                  setMvPage(0)
                }}
              >
                <option value="">All Products</option>
                {allProducts.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.name} ({p.size})
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="mv-type" className="filter-label">
                Movement Type
              </label>
              <select
                id="mv-type"
                className="form-select"
                value={mvTypeFilter}
                onChange={(e) => {
                  setMvTypeFilter(e.target.value)
                  setMvPage(0)
                }}
              >
                <option value="">All Types</option>
                <option value="Stock In">Stock In</option>
                <option value="Sale">Sale</option>
                <option value="Adjustment">Adjustment</option>
              </select>
            </div>

            <div className="filter-group">
              <label htmlFor="mv-date" className="filter-label">
                Date
              </label>
              <input
                id="mv-date"
                type="date"
                className="form-input tabular"
                value={mvDateFilter}
                onChange={(e) => {
                  setMvDateFilter(e.target.value)
                  setMvPage(0)
                }}
              />
            </div>

            <div className="filter-group filter-group--search">
              <label htmlFor="mv-search" className="filter-label">
                Search Remarks / Product
              </label>
              <div className="input-with-addon">
                <input
                  id="mv-search"
                  type="search"
                  className="form-input"
                  placeholder="Order #, restock note, keyword..."
                  value={mvSearchInput}
                  onChange={(e) => setMvSearchInput(e.target.value)}
                />
                <span className="input-addon-btn" aria-hidden="true" style={{ pointerEvents: 'none' }}>
                  <Search size={17} />
                </span>
              </div>
            </div>

            {hasMvFilters ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setMvProductFilter('')
                  setMvTypeFilter('')
                  setMvDateFilter('')
                  setMvSearchInput('')
                  setMvSearch('')
                  setMvPage(0)
                }}
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </section>

          {mvLoading && movements.length === 0 ? (
            <LoadingState label="Loading stock movement audit ledger..." />
          ) : mvError && movements.length === 0 ? (
            <ErrorState
              error={mvError}
              title="Could not load stock movements"
              onRetry={loadMovements}
            />
          ) : movements.length === 0 ? (
            <EmptyState
              icon={ArrowUpDown}
              title="No stock movements found"
              description="Record a Stock In or Adjustment entry or adjust your filters."
              action={
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openMovementModal()}
                >
                  <Plus size={17} aria-hidden="true" />
                  <span>Record Movement</span>
                </button>
              }
            />
          ) : (
            <>
              {/* Desktop Movements Table */}
              <div className="table-wrap commerce-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Type</th>
                      <th className="num">Qty Change</th>
                      <th>Remarks</th>
                      <th>Recorded By</th>
                      <th className="num">Movement Date (PHT)</th>
                      <th className="num">Audit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((mv) => (
                      <tr key={mv.movementId}>
                        <td>
                          <div className="cluster" style={{ gap: 8 }}>
                            <span className="font-semibold">{mv.productName}</span>
                            {mv.productSize ? <SizeTag size={mv.productSize} /> : null}
                          </div>
                        </td>
                        <td>
                          <StatusChip status={mv.movementType} />
                        </td>
                        <td
                          className={`num font-bold ${
                            mv.quantityChange > 0
                              ? 'text-green'
                              : mv.quantityChange < 0
                                ? 'text-red'
                                : ''
                          }`}
                        >
                          {mv.quantityChange > 0 ? `+${mv.quantityChange}` : mv.quantityChange}
                        </td>
                        <td className="text-secondary text-sm">{mv.remarks || '—'}</td>
                        <td className="text-sm">{mv.recordedBy}</td>
                        <td className="num text-sm text-muted">
                          {formatManilaDateTime(mv.movementDate)}
                        </td>
                        <td className="num">
                          <span
                            className="audit-lock-badge"
                            title="Historical stock movements are immutable audit records"
                          >
                            <Lock size={11} aria-hidden="true" />
                            <span>Locked</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Movements Cards (<768px) */}
              <div className="commerce-mobile-list">
                {movements.map((mv) => (
                  <article key={mv.movementId} className="commerce-mobile-card">
                    <div className="cluster-between">
                      <span className="font-semibold">
                        {mv.productName} {mv.productSize ? `(${mv.productSize})` : ''}
                      </span>
                      <StatusChip status={mv.movementType} />
                    </div>
                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Quantity Change</span>
                      <span
                        className={`font-bold tabular ${
                          mv.quantityChange > 0 ? 'text-green' : 'text-red'
                        }`}
                      >
                        {mv.quantityChange > 0 ? `+${mv.quantityChange}` : mv.quantityChange}
                      </span>
                    </div>
                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Recorded By</span>
                      <span>{mv.recordedBy}</span>
                    </div>
                    <div className="commerce-mobile-card__row">
                      <span className="text-muted">Timestamp</span>
                      <span className="text-xs text-muted tabular">
                        {formatManilaDateTime(mv.movementDate)}
                      </span>
                    </div>
                    {mv.remarks ? (
                      <p className="text-sm text-secondary">{mv.remarks}</p>
                    ) : null}
                    <div className="commerce-mobile-card__row">
                      <span className="audit-lock-badge">
                        <Lock size={11} aria-hidden="true" />
                        <span>Immutable Audit Record</span>
                      </span>
                    </div>
                  </article>
                ))}
              </div>

              <Pagination
                page={mvMeta.page}
                totalPages={mvMeta.totalPages}
                totalElements={mvMeta.totalElements}
                size={mvMeta.size}
                onPageChange={setMvPage}
              />
            </>
          )}
        </div>
      )}

      {/* ================================================================
          ADD / EDIT PRODUCT MODAL
          ================================================================ */}
      <Modal
        open={productModalOpen}
        onClose={() => !productSaving && setProductModalOpen(false)}
        title={editingProduct ? 'Edit Product' : 'Add New Product'}
        subtitle={
          editingProduct
            ? `Updating SKU #${editingProduct.productId} (${editingProduct.name})`
            : 'Create a new InaThai Apparel product SKU for Cebu City inventory.'
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={productSaving}
              onClick={() => setProductModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="product-editor-form"
              className="btn btn-primary"
              disabled={productSaving}
            >
              {productSaving
                ? 'Saving...'
                : editingProduct
                  ? 'Save Changes'
                  : 'Create Product'}
            </button>
          </>
        }
      >
        <form id="product-editor-form" className="form-grid" onSubmit={handleSaveProduct} noValidate>
          {productModalError ? (
            <DeniedBanner
              error={productModalError}
              onDismiss={() => setProductModalError(null)}
            />
          ) : null}

          <div className="form-field">
            <label htmlFor="prod-name" className="form-label">
              <span>
                Product Name<span className="form-label-required">*</span>
              </span>
            </label>
            <input
              id="prod-name"
              type="text"
              className={`form-input ${
                productTouched.name && productValidation.blocking.name ? 'form-input--error' : ''
              }`}
              placeholder="e.g. InaThai Cebu Drift Racing Jersey"
              value={productForm.name}
              onChange={(e) => setProductForm((prev) => ({ ...prev, name: e.target.value }))}
              onBlur={() => setProductTouched((prev) => ({ ...prev, name: true }))}
            />
            {productTouched.name && productValidation.blocking.name ? (
              <span className="field-error" role="alert">
                {productValidation.blocking.name}
              </span>
            ) : null}
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="prod-size" className="form-label">
                <span>
                  Size<span className="form-label-required">*</span>
                </span>
              </label>
              <select
                id="prod-size"
                className="form-select"
                value={productForm.size}
                onChange={(e) => setProductForm((prev) => ({ ...prev, size: e.target.value }))}
                onBlur={() => setProductTouched((prev) => ({ ...prev, size: true }))}
              >
                {SIZES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="prod-price" className="form-label">
                <span>
                  Price (₱)<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                className={`form-input tabular ${
                  (productTouched.price && productValidation.blocking.price) ||
                  productValidation.warnings.price
                    ? 'form-input--error'
                    : ''
                }`}
                placeholder="1450.00"
                value={productForm.price}
                onChange={(e) => setProductForm((prev) => ({ ...prev, price: e.target.value }))}
                onBlur={() => setProductTouched((prev) => ({ ...prev, price: true }))}
              />
              {productTouched.price && productValidation.blocking.price ? (
                <span className="field-error" role="alert">
                  {productValidation.blocking.price}
                </span>
              ) : productValidation.warnings.price ? (
                <span className="field-error" role="alert">
                  {productValidation.warnings.price}
                </span>
              ) : null}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="prod-stock" className="form-label">
              <span>
                {editingProduct ? 'Stock Quantity' : 'Initial Stock Quantity'}
                <span className="form-label-required">*</span>
              </span>
            </label>
            <input
              id="prod-stock"
              type="number"
              step="1"
              className={`form-input tabular ${
                (productTouched.stockQuantity && productValidation.blocking.stockQuantity) ||
                productValidation.warnings.stockQuantity
                  ? 'form-input--error'
                  : ''
              }`}
              value={productForm.stockQuantity}
              onChange={(e) =>
                setProductForm((prev) => ({ ...prev, stockQuantity: e.target.value }))
              }
              onBlur={() => setProductTouched((prev) => ({ ...prev, stockQuantity: true }))}
            />
            {productTouched.stockQuantity && productValidation.blocking.stockQuantity ? (
              <span className="field-error" role="alert">
                {productValidation.blocking.stockQuantity}
              </span>
            ) : productValidation.warnings.stockQuantity ? (
              <span className="field-error" role="alert">
                {productValidation.warnings.stockQuantity}
              </span>
            ) : (
              <span className="field-hint">
                {editingProduct
                  ? 'For audited restocks or corrections, prefer Record Stock Movement.'
                  : 'Setting stock to 0 marks the SKU Out of Stock (eligible for waitlist).'}
              </span>
            )}
          </div>
        </form>
      </Modal>

      {/* ================================================================
          DELETE PRODUCT CONFIRMATION MODAL
          ================================================================ */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Product"
        subtitle={deleteTarget ? `${deleteTarget.name} (${deleteTarget.size})` : ''}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>{deleting ? 'Deleting...' : 'Confirm Delete'}</span>
            </button>
          </>
        }
      >
        <div className="stack-md">
          {deleteError ? (
            <DeniedBanner error={deleteError} onDismiss={() => setDeleteError(null)} />
          ) : null}

          <p className="text-secondary">
            Are you sure you want to permanently delete{' '}
            <strong>
              {deleteTarget?.name} ({deleteTarget?.size})
            </strong>
            ?
          </p>
          <p className="text-sm text-muted">
            Note: Products referenced by historical orders, stock movements, or waitlist records cannot be deleted and must be <strong>Deactivated</strong> instead to preserve audit integrity.
          </p>
        </div>
      </Modal>

      {/* ================================================================
          RECORD STOCK MOVEMENT MODAL
          ================================================================ */}
      <Modal
        open={movementModalOpen}
        onClose={() => !movementSaving && setMovementModalOpen(false)}
        title="Record Stock Movement"
        subtitle="Log an immutable Stock In or Adjustment entry in the inventory ledger."
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={movementSaving}
              onClick={() => setMovementModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="record-movement-form"
              className="btn btn-primary"
              disabled={movementSaving}
            >
              <ArrowUpDown size={16} aria-hidden="true" />
              <span>{movementSaving ? 'Recording...' : 'Record Movement'}</span>
            </button>
          </>
        }
      >
        <form
          id="record-movement-form"
          className="form-grid"
          onSubmit={handleRecordMovement}
          noValidate
        >
          {movementModalError ? (
            <DeniedBanner
              error={movementModalError}
              onDismiss={() => setMovementModalError(null)}
            />
          ) : null}

          <div className="form-field">
            <label htmlFor="rec-mv-product" className="form-label">
              <span>
                Product<span className="form-label-required">*</span>
              </span>
            </label>
            <select
              id="rec-mv-product"
              className={`form-select ${
                movementTouched.productId && !movementForm.productId ? 'form-select--error' : ''
              }`}
              value={movementForm.productId}
              onChange={(e) =>
                setMovementForm((prev) => ({ ...prev, productId: e.target.value }))
              }
              onBlur={() => setMovementTouched((prev) => ({ ...prev, productId: true }))}
            >
              <option value="">Select a product...</option>
              {allProducts.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {p.name} ({p.size}) — Stock: {p.stockQuantity}
                  {!p.isActive ? ' [Inactive]' : ''}
                </option>
              ))}
            </select>
            {movementTouched.productId && !movementForm.productId ? (
              <span className="field-error" role="alert">
                Select a product to adjust.
              </span>
            ) : null}
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="rec-mv-type" className="form-label">
                <span>
                  Movement Type<span className="form-label-required">*</span>
                </span>
              </label>
              <select
                id="rec-mv-type"
                className="form-select"
                value={movementForm.movementType}
                onChange={(e) =>
                  setMovementForm((prev) => ({ ...prev, movementType: e.target.value }))
                }
              >
                <option value="Stock In">Stock In (Supplier Restock)</option>
                <option value="Adjustment">Adjustment (Audit Correction)</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="rec-mv-qty" className="form-label">
                <span>
                  Quantity Change<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="rec-mv-qty"
                type="number"
                step="1"
                className={`form-input tabular ${
                  (movementTouched.quantityChange && !validIntegerDelta) || previewNegativeStock
                    ? 'form-input--error'
                    : ''
                }`}
                placeholder={movementForm.movementType === 'Stock In' ? 'e.g. 10' : 'e.g. -2 or 5'}
                value={movementForm.quantityChange}
                onChange={(e) =>
                  setMovementForm((prev) => ({ ...prev, quantityChange: e.target.value }))
                }
                onBlur={() => setMovementTouched((prev) => ({ ...prev, quantityChange: true }))}
              />
              {movementTouched.quantityChange && !validIntegerDelta ? (
                <span className="field-error" role="alert">
                  Enter a non-zero whole number.
                </span>
              ) : null}
            </div>
          </div>

          {/* Live Stock Projection Preview */}
          {selectedMovementProduct ? (
            <div
              className={`stock-preview-box ${
                previewNegativeStock ? 'stock-preview-box--invalid' : ''
              }`}
            >
              <div className="stack-xs">
                <span className="text-xs text-muted">LIVE STOCK PREVIEW</span>
                <span className="font-semibold">
                  {selectedMovementProduct.name} ({selectedMovementProduct.size})
                </span>
              </div>
              <div className="cluster tabular" style={{ gap: 10 }}>
                <span className="text-secondary">
                  Current: <strong>{selectedMovementProduct.stockQuantity}</strong>
                </span>
                <span className="text-muted">→</span>
                <span
                  className={`font-bold ${
                    previewNegativeStock
                      ? 'text-red'
                      : previewResultingStock !== null && previewResultingStock > 0
                        ? 'text-green'
                        : 'text-yellow'
                  }`}
                >
                  Result:{' '}
                  {previewResultingStock !== null
                    ? previewResultingStock
                    : selectedMovementProduct.stockQuantity}
                </span>
              </div>
              {previewNegativeStock ? (
                <p className="field-error" style={{ width: '100%' }}>
                  Resulting stock drops below 0 — submitting will be DENIED by server stock protection rules.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="form-field">
            <label htmlFor="rec-mv-date" className="form-label">
              <span>Movement Date &amp; Time (Optional — Manila Time)</span>
            </label>
            <input
              id="rec-mv-date"
              type="datetime-local"
              className="form-input tabular"
              value={movementForm.movementDate}
              onChange={(e) =>
                setMovementForm((prev) => ({ ...prev, movementDate: e.target.value }))
              }
            />
            <span className="field-hint">
              Leave blank to timestamp automatically with current Asia/Manila time.
            </span>
          </div>

          <div className="form-field">
            <label htmlFor="rec-mv-remarks" className="form-label">
              <span>Remarks (Optional)</span>
            </label>
            <textarea
              id="rec-mv-remarks"
              rows={2}
              className="form-textarea"
              placeholder="e.g. Cebu City supplier shipment #42 or physical cycle count reconciliation"
              value={movementForm.remarks}
              onChange={(e) =>
                setMovementForm((prev) => ({ ...prev, remarks: e.target.value }))
              }
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default InventoryPage
