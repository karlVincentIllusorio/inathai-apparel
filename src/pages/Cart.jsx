import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext";
import { formatPrice } from "../utils/format";
import "./Cart.css";

export default function Cart() {
  const { cart, subtotal, setQty, removeItem } = useShop();

  if (!cart.length) {
    return (
      <main className="container page">
        <div className="empty">
          <h1>Your cart is empty</h1>
          <p>Add some gear and it will show up here.</p>
          <Link className="btn" to="/">
            Browse the shop
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="container page">
      <div className="page__head">
        <h1>Your cart</h1>
        <p className="subhead">
          {cart.length} {cart.length === 1 ? "item" : "items"}
        </p>
      </div>

      <div className="cart">
        <ul className="cart__list">
          {cart.map((i) => (
            <li className="cart__item" key={`${i.id}-${i.size}`}>
              <div className="cart__thumb">
                {i.image && <img src={i.image} alt="" />}
              </div>
              <div>
                <h3>{i.name}</h3>
                <p className="cart__meta">
                  Size: {i.size} &middot; {formatPrice(i.price)}
                </p>
                <div className="cart__row">
                  <div
                    className="qty"
                    role="group"
                    aria-label={`Quantity for ${i.name}`}
                  >
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setQty(i.id, i.size, i.qty - 1)}
                    >
                      &minus;
                    </button>
                    <span>{i.qty}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQty(i.id, i.size, i.qty + 1)}
                    >
                      +
                    </button>
                  </div>
                  <strong>{formatPrice(i.price * i.qty)}</strong>
                  <button
                    className="cart__remove"
                    type="button"
                    onClick={() => removeItem(i.id, i.size)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="summary">
          <h2>Summary</h2>
          <div className="summary__row">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <p className="subhead">Shipping is calculated at checkout</p>
          <Link className="btn btn--block" to="/checkout">
            Checkout
          </Link>
          <Link className="btn btn--ghost btn--block" to="/">
            Keep shopping
          </Link>
        </aside>
      </div>
    </main>
  );
}
