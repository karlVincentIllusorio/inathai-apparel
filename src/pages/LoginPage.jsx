import { useState } from 'react'
import { Link } from 'react-router-dom'
import './LoginPage.css'

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!form.email || !form.password) {
      setError('Enter your email and password to log in.')
      return
    }
    setError('')
    // TODO: authApi.login(form) -> store JWT -> redirect
    console.log('login', form)
  }

  return (
    <main className="login">
      <section className="login__brand" aria-hidden="true">
        <span className="login__wordmark">INATHAI</span>
        <p className="login__tagline">Jerseys, pants and gloves built for the track and the daily ride.</p>
      </section>

      <section className="login__panel">
        <form className="login__form" onSubmit={handleSubmit} noValidate>
          <h1>Welcome back, rider</h1>
          <p className="login__sub">Log in to see your orders and saved addresses.</p>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email"
              placeholder="you@example.com" value={form.email} onChange={handleChange} />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password"
              placeholder="Your password" value={form.password} onChange={handleChange} />
          </div>

          <Link className="login__forgot" to="/password-recovery">Forgot your password?</Link>

          <button className="btn btn--block" type="submit">Log in</button>

          <p className="login__switch">
            New here? <Link to="/register">Create an account</Link>
          </p>
        </form>
      </section>
    </main>
  )
}