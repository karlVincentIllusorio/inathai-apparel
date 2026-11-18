import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import "./PasswordRecovery.css";

export default function PasswordRecovery() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email))
      return setError("Enter a valid email address.");
    setError("");
    // TODO: call the Spring Boot endpoint that emails the reset link
    setSent(true);
  };

  return (
    <AuthLayout>
      {sent ? (
        <div className="auth__form" role="status">
          <h1>Check your inbox</h1>
          <p className="recovery__text">
            If an account exists for <strong>{email}</strong>, we sent a link to
            reset your password.
          </p>
          <button
            className="btn btn--ghost"
            type="button"
            onClick={() => setSent(false)}
          >
            Use a different email
          </button>
          <Link to="/login">Back to log in</Link>
        </div>
      ) : (
        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          <div>
            <h1>Reset your password</h1>
            <p className="subhead recovery__sub">
              We will send you a reset link
            </p>
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <button className="btn btn--block" type="submit">
            Send reset link
          </button>
          <Link to="/login">Back to log in</Link>
        </form>
      )}
    </AuthLayout>
  );
}
