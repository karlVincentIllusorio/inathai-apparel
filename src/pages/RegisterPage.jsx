import { useState } from 'react'
import { Link } from 'react-router-dom'
import './RegisterPage.css'

export default function RegisterPage() {
  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', phone: '', password: '', confirm: '', agree: false,
  })
  const [error, setError] = useState('')

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm({ ...form, [name]: type === 'checkbox' ? checked : value })
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (form.password.length < 8) return setError('Use at least 8 characters for your password.')
    if (form.password !== form.confirm) return setError('Your passwords do not match.')
    if (!form.agree) return setError('Accept the terms to create your account.')
    setError('')
    // TODO: authApi.register(form)
    console.log('register', form)
  }

  return (
    <main className="register">
      <div className="register__card">
        <header className="register__head">
          <h1>Join the pit crew</h1>
          <p>Create an account to track orders and check out faster.</p>
        </header>

        <form className="register__form" onSubmit={handleSubmit} noValidate>
          {error && <p className="form-error register__full" role="alert">{error}</p>}

          <div className="field">
            <label htmlFor="firstName">First name</label>
            <input id="firstName" name="firstName" autoComplete="given-name" value={form.firstName} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="lastName">Last name</label>
            <input id="lastName" name="lastName" autoComplete="family-name" value={form.lastName} onChange={handleChange} />
          </div>

          <div className="field register__full">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com"
              value={form.email} onChange={handleChange} />
          </div>

          <div className="field register__full">
            <label htmlFor="phone">Mobile number</label>
            <input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="09XX XXX XXXX"
              value={form.phone} onChange={handleChange} />
            <span className="field__hint">Couriers use this to reach you for delivery.</span>
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="new-password"
              value={form.password} onChange={handleChange} />
          </div>
          <div className="field">
            <label htmlFor="confirm">Confirm password</label>
            <input id="confirm" name="confirm" type="password" autoComplete="new-password"
              value={form.confirm} onChange={handleChange} />
          </div>

          <label className="register__check register__full">
            <input type="checkbox" name="agree" checked={form.agree} onChange={handleChange} />
            <span>I agree to the <Link to="/terms">terms</Link> and <Link to="/privacy">privacy policy</Link>.</span>
          </label>

          <button className="btn register__full" type="submit">Create account</button>
        </form>

        <p className="register__switch">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
    </main>
  )
}