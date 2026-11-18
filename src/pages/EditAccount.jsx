import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import "./EditAccount.css";

export default function EditAccount() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.email ?? "",
    phone: user.phone ?? "",
    street: user.street ?? "",
    barangay: user.barangay ?? "",
    city: user.city ?? "",
    province: user.province ?? "",
    zip: user.zip ?? "",
    currentPassword: "",
    newPassword: "",
  });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const handleChange = (e) => {
    setSaved(false);
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.firstName || !form.lastName || !form.email) {
      setSaved(false);
      return setError("First name, last name and email are required.");
    }
    const result = updateProfile(form);
    if (!result.ok) {
      setSaved(false);
      return setError(result.error);
    }
    setError("");
    setSaved(true);
    setForm({ ...form, currentPassword: "", newPassword: "" });
  };

  const initials =
    `${form.firstName[0] ?? ""}${form.lastName[0] ?? ""}`.toUpperCase();

  return (
    <main className="container page account">
      <header className="account__head">
        <span className="account__avatar" aria-hidden="true">
          {initials}
        </span>
        <div>
          <h1>Edit account</h1>
          <p className="subhead account__sub">{user.email}</p>
        </div>
      </header>

      <form className="account__form" onSubmit={handleSubmit} noValidate>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="form-ok" role="status">
            Changes saved.
          </p>
        )}

        <fieldset className="account__box">
          <legend>Personal details</legend>
          <div className="field">
            <label htmlFor="firstName">First name</label>
            <input
              id="firstName"
              name="firstName"
              value={form.firstName}
              onChange={handleChange}
            />
          </div>
          <div className="field">
            <label htmlFor="lastName">Last name</label>
            <input
              id="lastName"
              name="lastName"
              value={form.lastName}
              onChange={handleChange}
            />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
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
              value={form.phone}
              onChange={handleChange}
            />
          </div>
        </fieldset>

        <fieldset className="account__box">
          <legend>Delivery address</legend>
          <div className="field account__wide">
            <label htmlFor="street">House no. and street</label>
            <input
              id="street"
              name="street"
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

        <fieldset className="account__box">
          <legend>Change password</legend>
          <div className="field">
            <label htmlFor="currentPassword">Current password</label>
            <input
              id="currentPassword"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={form.currentPassword}
              onChange={handleChange}
            />
          </div>
          <div className="field">
            <label htmlFor="newPassword">New password</label>
            <input
              id="newPassword"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={handleChange}
            />
            <span className="field__hint">
              Leave blank to keep your current password.
            </span>
          </div>
        </fieldset>

        <button className="btn account__save" type="submit">
          Save changes
        </button>
      </form>
    </main>
  );
}
