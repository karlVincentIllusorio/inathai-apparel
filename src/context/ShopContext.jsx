import { createContext, useContext, useEffect, useState } from "react";

const ShopContext = createContext(null);

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

export function ShopProvider({ children }) {
  const [cart, setCart] = useState(() => read("inathai_cart", []));
  const [wishlist, setWishlist] = useState(() => read("inathai_wishlist", []));

  useEffect(
    () => localStorage.setItem("inathai_cart", JSON.stringify(cart)),
    [cart],
  );
  useEffect(
    () => localStorage.setItem("inathai_wishlist", JSON.stringify(wishlist)),
    [wishlist],
  );

  const same = (i, id, size) => i.id === id && i.size === size;

  const addToCart = (p, size) =>
    setCart((c) => {
      const found = c.find((i) => same(i, p.id, size));
      if (found)
        return c.map((i) =>
          i === found ? { ...i, qty: Math.min(i.qty + 1, 10) } : i,
        );
      return [
        ...c,
        {
          id: p.id,
          name: p.name,
          price: p.price,
          image: p.image,
          size,
          qty: 1,
        },
      ];
    });

  const setQty = (id, size, qty) =>
    setCart((c) =>
      qty < 1
        ? c.filter((i) => !same(i, id, size))
        : c.map((i) =>
            same(i, id, size) ? { ...i, qty: Math.min(qty, 10) } : i,
          ),
    );

  const removeItem = (id, size) =>
    setCart((c) => c.filter((i) => !same(i, id, size)));
  const clearCart = () => setCart([]);
  const toggleWishlist = (id) =>
    setWishlist((w) =>
      w.includes(id) ? w.filter((x) => x !== id) : [...w, id],
    );

  const cartCount = cart.reduce((n, i) => n + i.qty, 0);
  const subtotal = cart.reduce((n, i) => n + i.qty * i.price, 0);

  return (
    <ShopContext.Provider
      value={{
        cart,
        wishlist,
        cartCount,
        subtotal,
        addToCart,
        setQty,
        removeItem,
        clearCart,
        toggleWishlist,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
}

export const useShop = () => useContext(ShopContext);
