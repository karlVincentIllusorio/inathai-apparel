import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import "./RegisterPage.css";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirm: "",
    agree: false,
  });
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.firstName || !form.lastName || !form.email || !form.phone)
      return setError("Fill in all the fields.");
    if (form.password.length < 8)
      return setError("Use at least 8 characters for your password.");
    if (form.password !== form.confirm)
      return setError("Your passwords do not match.");
    if (!form.agree)
      return setError("Accept the terms to create your account.");
    const result = register(form);
    if (!result.ok) return setError(result.error);
    navigate("/", { replace: true });
  };

  return (
    <AuthLayout>
      <form className="auth__form register" onSubmit={handleSubmit} noValidate>
        <div className="register__full">
          <h1>Join the pit crew</h1>
          <p className="subhead register__sub">Let&rsquo;s get you geared up</p>
        </div>

        {error && (
          <p className="form-error register__full" role="alert">
            {error}
          </p>
        )}

        <div className="field">
          <label htmlFor="firstName">First name</label>
          <input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            placeholder="Enter your first name"
            value={form.firstName}
            onChange={handleChange}
          />
        </div>
        <div className="field">
          <label htmlFor="lastName">Last name</label>
          <input
            id="lastName"
            name="lastName"
            autoComplete="family-name"
            placeholder="Enter your last name"
            value={form.lastName}
            onChange={handleChange}
          />
        </div>
        <div className="field register__full">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email address"
            value={form.email}
            onChange={handleChange}
          />
        </div>
        <div className="field register__full">
          <label htmlFor="phone">Mobile number</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="09XX XXX XXXX"
            value={form.phone}
            onChange={handleChange}
          />
          <span className="field__hint">Couriers use this to reach you.</span>
        </div>
        <div className="field register__full">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={form.password}
            onChange={handleChange}
          />
        </div>
        <div className="field register__full">
          <label htmlFor="confirm">Confirm password</label>
          <input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={form.confirm}
            onChange={handleChange}
          />
        </div>

        <label className="register__check register__full">
          <input
            type="checkbox"
            name="agree"
            checked={form.agree}
            onChange={handleChange}
          />
          <span>I agree to the terms and privacy policy.</span>
        </label>

        <button className="btn btn--block register__full" type="submit">
          Create account
        </button>
        <p className="auth__switch register__full">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
