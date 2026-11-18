import { Link } from "react-router-dom";
import Logo from "./Logo";
import "./AuthLayout.css";

export default function AuthLayout({ children }) {
  return (
    <main className="auth">
      <aside className="auth__brand">
        <Link to="/" aria-label="InaThai Apparel, back to shop">
          <Logo size="lg" />
        </Link>
        <Link className="auth__browse" to="/">
          Continue browsing the shop
        </Link>
      </aside>
      <section className="auth__panel">{children}</section>
    </main>
  );
}
