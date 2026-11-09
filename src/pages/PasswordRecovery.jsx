import { useState } from 'react'
import { Link } from 'react-router-dom'
import './PasswordRecovery.css'

export default function PasswordRecovery() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.')
      return
    }
    setError('')
    // TODO: authApi.requestPasswordReset(email)
    setSent(true)
  }

  return (
    <main className="recovery">
      <div className="recovery__box">
        {sent ? (
          <div className="recovery__sent" role="status">
            <h1>Check your inbox</h1>
            <p>
              If an account exists for <strong>{email}</strong>, we sent a link to reset your password.
              It expires in 30 minutes.
            </p>
            <button className="btn btn--ghost" type="button" onClick={() => setSent(false)}>
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <h1>Reset your password</h1>
            <p className="recovery__sub">Enter the email you registered with and we will send you a reset link.</p>

            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" placeholder="you@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            <button className="btn btn--block" type="submit">Send reset link</button>
          </form>
        )}

        <Link className="recovery__back" to="/login">Back to log in</Link>
      </div>
    </main>
  )
}