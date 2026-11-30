import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const CART_STORAGE_KEY = 'inathai_cart'
const CartContext = createContext(null)

function readStoredCart() {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => readStoredCart())

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Ignore storage errors
    }
  }, [items])

  const add = useCallback((product, qty = 1) => {
    const productId = product?.productId ?? product?.id
    if (!productId) return
    const delta = Math.max(1, Number(qty) || 1)
    const maxStock = Number(product?.stockQuantity)

    setItems((prev) => {
      const existing = prev.find((item) => item.productId === productId)
      if (existing) {
        const nextQty = existing.quantity + delta
        const clampedQty =
          Number.isFinite(maxStock) && maxStock > 0 ? Math.min(nextQty, maxStock) : nextQty
        return prev.map((item) =>
          item.productId === productId
            ? {
                ...item,
                name: product.name ?? item.name,
                size: product.size ?? item.size,
                price: Number(product.price ?? item.price) || 0,
                stockQuantity: Number.isFinite(maxStock) ? maxStock : item.stockQuantity,
                quantity: clampedQty,
              }
            : item
        )
      }

      const initialQty =
        Number.isFinite(maxStock) && maxStock > 0 ? Math.min(delta, maxStock) : delta
      return [
        ...prev,
        {
          productId,
          name: product.name || 'InaThai Apparel Item',
          size: product.size || 'OS',
          price: Number(product.price) || 0,
          stockQuantity: Number.isFinite(maxStock) ? maxStock : null,
          quantity: initialQty,
        },
      ]
    })
  }, [])

  const updateQty = useCallback((productId, qty) => {
    const numeric = Number(qty)
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setItems((prev) => prev.filter((item) => item.productId !== productId))
      return
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item
        const maxStock = Number(item.stockQuantity)
        const clamped =
          Number.isFinite(maxStock) && maxStock > 0
            ? Math.min(Math.floor(numeric), maxStock)
            : Math.floor(numeric)
        return { ...item, quantity: Math.max(1, clamped) }
      })
    )
  }, [])

  const remove = useCallback((productId) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId))
  }, [])

  const clear = useCallback(() => {
    setItems([])
  }, [])

  const getItemQty = useCallback(
    (productId) => {
      const found = items.find((item) => item.productId === productId)
      return found ? found.quantity : 0
    },
    [items]
  )

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    [items]
  )

  const total = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
        0
      ),
    [items]
  )

  const value = useMemo(
    () => ({
      items,
      add,
      addItem: add,
      updateQty,
      remove,
      removeItem: remove,
      clear,
      getItemQty,
      itemCount,
      total,
    }),
    [items, add, updateQty, remove, clear, getItemQty, itemCount, total]
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) {
    throw new Error('useCart must be used inside <CartProvider>')
  }
  return ctx
}
