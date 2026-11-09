import { useState } from 'react'
import { Link } from 'react-router-dom'
import './EditAccount.css'

// Replace with data from GET /api/users/me
const initial = {
  firstName: 'Juan', lastName: 'Dela Cruz', email: 'juan@example.com', phone: '0917 123 4567',
  street: '', barangay: '', city: 'Cebu City', province: 'Cebu', zip: '6000',
  currentPassword: '', newPassword: '',
}

export default function EditAccount() {
  const [form, setForm] = useState(initial)
  const [saved, setSaved] = useState(false)

  const handleChange = (e) => {
    setSaved(false)
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    // TODO: userApi.update(form)
    setSaved(true)
  }

  const initials = `${form.firstName[0] ?? ''}${form.lastName[0] ?? ''}`

  return (
    <main className="account">
      <header className="account__head">
        <span className="account__avatar" aria-hidden="true">{initials}</span>
        <div>
          <h1>Edit account</h1>
          <p>{form.email}</p>
        </div>
      </header>

      <form className="account__form" onSubmit={handleSubmit}>
        {saved && <p className="account__saved" role="status">Changes saved.</p>}

        <fieldset className="account__section">
          <legend>Personal details</legend>
          <div className="field">
            <label htmlFor="firstName">First name</label>
            <input id="firstName" name="firstName" value={form.firstName} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="lastName">Last name</label>
            <input id="lastName" name="lastName" value={form.lastName} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" value={form.email} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="phone">Mobile number</label>
            <input id="phone" name="phone" type="tel" value={form.phone} onChange={handleChange} />
          </div>
        </fieldset>

        <fieldset className="account__section">
          <legend>Delivery address</legend>
          <div className="field account__wide">
            <label htmlFor="street">House no. and street</label>
            <input id="street" name="street" value={form.street} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="barangay">Barangay</label>
            <input id="barangay" name="barangay" value={form.barangay} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="city">City</label>
            <input id="city" name="city" value={form.city} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="province">Province</label>
            <input id="province" name="province" value={form.province} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="zip">ZIP code</label>
            <input id="zip" name="zip" inputMode="numeric" value={form.zip} onChange={handleChange} />
          </div>
        </fieldset>

        <fieldset className="account__section">
          <legend>Change password</legend>
          <div className="field">
            <label htmlFor="currentPassword">Current password</label>
            <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password"
              value={form.currentPassword} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="newPassword">New password</label>
            <input id="newPassword" name="newPassword" type="password" autoComplete="new-password"
              value={form.newPassword} onChange={handleChange} />
            <span className="field__hint">Leave blank to keep your current password.</span>
          </div>
        </fieldset>

        <div className="account__actions">
          <button className="btn" type="submit">Save changes</button>
          <Link className="btn btn--ghost account__cancel" to="/account">Cancel</Link>
        </div>
      </form>
    </main>
  )
}