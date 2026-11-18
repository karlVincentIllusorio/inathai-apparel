import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import { formatPrice } from "../utils/format";
import "./Checkout.css";

const SHIPPING_FEE = 150; // SAMPLE flat rate. Replace with real courier rates later.

export default function Checkout() {
  const { user } = useAuth();
  const { cart, subtotal, clearCart } = useShop();
  const [form, setForm] = useState({
    name: user ? `${user.firstName} ${user.lastName}` : "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    street: user?.street ?? "",
    barangay: user?.barangay ?? "",
    city: user?.city ?? "Cebu City",
    province: user?.province ?? "Cebu",
    zip: user?.zip ?? "",
    method: "delivery",
    payment: "cod",
  });
  const [error, setError] = useState("");
  const [order, setOrder] = useState(null);

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });
  const shipping = form.method === "delivery" ? SHIPPING_FEE : 0;
  const total = subtotal + shipping;

  const handleSubmit = (e) => {
    e.preventDefault();
    const required = [
      "name",
      "email",
      "phone",
      ...(form.method === "delivery" ? ["street", "barangay", "city"] : []),
    ];
    if (required.some((k) => !form[k].trim()))
      return setError("Please fill in all required fields.");

    const placed = {
      number: `INA-${Date.now().toString().slice(-6)}`,
      items: cart,
      ...form,
      shipping,
      total,
      status: "Pending",
      createdAt: new Date().toISOString(),
    };
    // TODO: POST /api/orders on the Spring Boot backend
    const all = JSON.parse(localStorage.getItem("inathai_orders") || "[]");
    localStorage.setItem("inathai_orders", JSON.stringify([...all, placed]));
    clearCart();
    setOrder(placed);
  };

  if (order) {
    return (
      <main className="container page">
        <div className="empty" role="status">
          <h1>Order placed!</h1>
          <p className="subhead">Order number: {order.number}</p>
          <p>
            Thank you, {order.name}. We will contact you at {order.phone} to
            confirm your order. Total to pay:{" "}
            <strong>{formatPrice(order.total)}</strong> (
            {order.method === "pickup" ? "pay at pickup" : "cash on delivery"}).
          </p>
          <Link className="btn" to="/">
            Continue shopping
          </Link>
        </div>
      </main>
    );
  }

  if (!cart.length) {
    return (
      <main className="container page">
        <div className="empty">
          <h1>Nothing to check out</h1>
          <p>Your cart is empty.</p>
          <Link className="btn" to="/">
            Browse the shop
          </Link>
        </div>
      </main>
    );
  }

  const delivery = form.method === "delivery";

  return (
    <main className="container page">
      <div className="page__head">
        <h1>Checkout</h1>
        {!user && (
          <p className="subhead">
            Checking out as guest.{" "}
            <Link to="/login" state={{ from: "/checkout" }}>
              Log in
            </Link>
          </p>
        )}
      </div>

      <form className="checkout" onSubmit={handleSubmit} noValidate>
        <div className="checkout__main">
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <fieldset className="checkout__box">
            <legend>Contact</legend>
            <div className="field checkout__wide">
              <label htmlFor="name">Full name</label>
              <input
                id="name"
                name="name"
                autoComplete="name"
                value={form.name}
                onChange={handleChange}
              />
            </div>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={handleChange}
              />
            </div>
            <div className="field">
              <label htmlFor="phone">Mobile number</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={handleChange}
              />
            </div>
          </fieldset>

          <fieldset className="checkout__box">
            <legend>Delivery method</legend>
            <label className="choice">
              <input
                type="radio"
                name="method"
                value="delivery"
                checked={delivery}
                onChange={handleChange}
              />
              <span>
                Deliver to my address <small>{formatPrice(SHIPPING_FEE)}</small>
              </span>
            </label>
            <label className="choice">
              <input
                type="radio"
                name="method"
                value="pickup"
                checked={!delivery}
                onChange={handleChange}
              />
              <span>
                Pick up at the Cebu store{" "}
                <small>Free &middot; open daily 11AM to 8PM</small>
              </span>
            </label>
          </fieldset>

          {delivery && (
            <fieldset className="checkout__box">
              <legend>Delivery address</legend>
              <div className="field checkout__wide">
                <label htmlFor="street">House no. and street</label>
                <input
                  id="street"
                  name="street"
                  autoComplete="street-address"
                  value={form.street}
                  onChange={handleChange}
                />
              </div>
              <div className="field">
                <label htmlFor="barangay">Barangay</label>
                <input
                  id="barangay"
                  name="barangay"
                  value={form.barangay}
                  onChange={handleChange}
                />
              </div>
              <div className="field">
                <label htmlFor="city">City</label>
                <input
                  id="city"
                  name="city"
                  value={form.city}
                  onChange={handleChange}
                />
              </div>
              <div className="field">
                <label htmlFor="province">Province</label>
                <input
                  id="province"
                  name="province"
                  value={form.province}
                  onChange={handleChange}
                />
              </div>
              <div className="field">
                <label htmlFor="zip">ZIP code</label>
                <input
                  id="zip"
                  name="zip"
                  inputMode="numeric"
                  value={form.zip}
                  onChange={handleChange}
                />
              </div>
            </fieldset>
          )}

          <fieldset className="checkout__box">
            <legend>Payment</legend>
            <label className="choice">
              <input type="radio" name="payment" value="cod" checked readOnly />
              <span>{delivery ? "Cash on delivery" : "Pay at the store"}</span>
            </label>
            <label className="choice choice--off">
              <input type="radio" disabled />
              <span>
                GCash, Maya and cards <small>Coming soon</small>
              </span>
            </label>
          </fieldset>
        </div>

        <aside className="summary checkout__summary">
          <h2>Order summary</h2>
          <ul className="checkout__items">
            {cart.map((i) => (
              <li key={`${i.id}-${i.size}`}>
                <span>
                  {i.qty} &times; {i.name} ({i.size})
                </span>
                <span>{formatPrice(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="summary__row">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="summary__row">
            <span>Shipping</span>
            <span>{shipping ? formatPrice(shipping) : "Free"}</span>
          </div>
          <div className="summary__row summary__total">
            <span>Total</span>
            <span>{formatPrice(total)}</span>
          </div>
          <button className="btn btn--block" type="submit">
            Place order
          </button>
          <Link className="btn btn--ghost btn--block" to="/cart">
            Back to cart
          </Link>
        </aside>
      </form>
    </main>
  );
}
