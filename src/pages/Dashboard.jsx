import { useMemo, useState } from "react";
import ProductCard from "../components/ProductCard";
import { products, categories } from "../utils/products";
import "./Dashboard.css";

export default function Dashboard() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("newest");

  const list = useMemo(() => {
    let result = products.filter(
      (p) =>
        (category === "All" || p.category === category) &&
        p.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    if (sort === "low") result = [...result].sort((a, b) => a.price - b.price);
    if (sort === "high") result = [...result].sort((a, b) => b.price - a.price);
    return result;
  }, [query, category, sort]);

  return (
    <main>
      <section className="hero">
        <div className="container hero__inner">
          <h1>Ride hard. Look sharp.</h1>
          <p className="subhead">Gear for riders and racers in Cebu</p>
          <a className="btn" href="#shop">
            Shop now
          </a>
        </div>
      </section>

      <section id="shop" className="container page dash">
        <div className="dash__tools">
          <div className="field dash__search">
            <label htmlFor="search">Search</label>
            <input
              id="search"
              type="search"
              placeholder="Search jerseys, gloves, pants"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="field dash__sort">
            <label htmlFor="sort">Sort by</label>
            <select
              id="sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="newest">Featured</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select>
          </div>
        </div>

        <div className="dash__cats" role="group" aria-label="Categories">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              className="chip"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        {list.length ? (
          <div className="product-grid">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <h2>No products found</h2>
            <p>Try a different search or category.</p>
            <button
              className="btn btn--ghost"
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
