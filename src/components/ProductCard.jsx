import { useState } from "react";
import { useShop } from "../context/ShopContext";
import { formatPrice } from "../utils/format";
import "./ProductCard.css";

export default function ProductCard({ product }) {
  const { addToCart, toggleWishlist, wishlist } = useShop();
  const [size, setSize] = useState(product.sizes[0]);
  const [added, setAdded] = useState(false);
  const liked = wishlist.includes(product.id);

  const handleAdd = () => {
    addToCart(product, size);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article className="pcard">
      <div className="pcard__media">
        {product.image ? (
          <img src={product.image} alt={product.name} loading="lazy" />
        ) : (
          <div className="pcard__ph">{product.category}</div>
        )}
        <button
          className="pcard__heart"
          type="button"
          aria-pressed={liked}
          aria-label={
            liked
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          onClick={() => toggleWishlist(product.id)}
        >
          {liked ? "♥" : "♡"}
        </button>
      </div>

      <div className="pcard__body">
        <h3 className="pcard__name">{product.name}</h3>
        <p className="pcard__price">{formatPrice(product.price)}</p>

        <div className="pcard__sizes" role="group" aria-label="Choose size">
          {product.sizes.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              aria-pressed={size === s}
              onClick={() => setSize(s)}
            >
              {s}
            </button>
          ))}
        </div>

        <button className="btn btn--block" type="button" onClick={handleAdd}>
          {added ? "Added!" : "Add to cart"}
        </button>
      </div>
    </article>
  );
}
