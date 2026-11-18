import { Link } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import { useShop } from "../context/ShopContext";
import { products } from "../utils/products";
import "./Wishlist.css";

export default function Wishlist() {
  const { wishlist } = useShop();
  const saved = products.filter((p) => wishlist.includes(p.id));

  return (
    <main className="container page">
      <div className="page__head">
        <h1>Wishlist</h1>
        <p className="subhead">
          {saved.length} saved {saved.length === 1 ? "item" : "items"}
        </p>
      </div>

      {saved.length ? (
        <div className="product-grid">
          {saved.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <div className="empty wishlist__empty">
          <h2>Nothing saved yet</h2>
          <p>Tap the heart on any product to save it here.</p>
          <Link className="btn" to="/">
            Browse the shop
          </Link>
        </div>
      )}
    </main>
  );
}
