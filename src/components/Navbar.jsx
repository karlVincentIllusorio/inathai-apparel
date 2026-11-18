import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import Logo from "./Logo";
import "./Navbar.css";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const { cartCount, wishlist } = useShop();
  const navigate = useNavigate();

  const close = () => setOpen(false);
  const handleLogout = () => {
    logout();
    close();
    navigate("/");
  };

  return (
    <header className="navbar">
      <div className="container navbar__bar">
        <Link
          to="/"
          className="navbar__logo"
          onClick={close}
          aria-label="InaThai Apparel, go to shop"
        >
          <Logo size="sm" tagline={false} />
        </Link>

        <button
          className="navbar__toggle"
          type="button"
          aria-expanded={open}
          aria-controls="nav-menu"
          onClick={() => setOpen(!open)}
        >
          <span className="sr-only">Menu</span>
          <span className="navbar__burger" />
        </button>

        <nav
          id="nav-menu"
          className={`navbar__menu ${open ? "is-open" : ""}`}
          aria-label="Main"
        >
          <NavLink to="/" end onClick={close}>
            Shop
          </NavLink>
          <NavLink to="/wishlist" onClick={close}>
            Wishlist <span className="navbar__count">{wishlist.length}</span>
          </NavLink>
          <NavLink to="/cart" onClick={close}>
            Cart <span className="navbar__count">{cartCount}</span>
          </NavLink>

          {user ? (
            <>
              <NavLink to="/account/edit" onClick={close}>
                Hi, {user.firstName}
              </NavLink>
              <button
                className="navbar__link-btn"
                type="button"
                onClick={handleLogout}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" onClick={close}>
                Log in
              </NavLink>
              <Link className="btn btn--sm" to="/register" onClick={close}>
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
