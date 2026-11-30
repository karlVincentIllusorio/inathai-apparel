import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, Eye, EyeOff, KeyRound, LogIn } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import DeniedBanner from '../components/DeniedBanner'
import Emblem from '../components/Emblem'
import StatusChip from '../components/StatusChip'

const DEMO_ACCOUNTS = [
  {
    name: 'Josh Soco',
    roleLabel: 'StoreManager',
    email: 'josh.soco@inathai.ph',
    password: 'Password123!',
    note: 'Full store manager dashboard, inventory, payments, slots & waitlist batches',
  },
  {
    name: 'Marco Reyes',
    roleLabel: 'Customer',
    email: 'marco.reyes@gmail.com',
    password: 'Password123!',
    note: 'Active rider with orders, appointments & notified waitlist claim',
  },
  {
    name: 'Carlo Mendoza',
    roleLabel: 'Restricted',
    email: 'carlo.mendoza@gmail.com',
    password: 'Password123!',
    note: 'Customer with 3 No-Shows (appointment booking restricted demo)',
  },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState(null)
  const [showDemo, setShowDemo] = useState(false)

  const validate = (nextEmail = email, nextPassword = password) => {
    const errors = {}
    if (!nextEmail.trim()) {
      errors.email = 'Email address is required.'
    } else if (!EMAIL_RE.test(nextEmail.trim())) {
      errors.email = 'Enter a valid email address.'
    }
    if (!nextPassword) {
      errors.password = 'Password is required.'
    }
    return errors
  }

  const fieldErrors = validate()
  const visibleErrors = {
    email: touched.email ? fieldErrors.email : '',
    password: touched.password ? fieldErrors.password : '',
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTouched({ email: true, password: true })
    setApiError(null)

    const currentErrors = validate()
    if (Object.keys(currentErrors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      const res = await login({ email: email.trim(), password })
      const role = String(res?.user?.role || '').toLowerCase()
      const defaultDest = role.includes('manager') ? '/manager/dashboard' : '/catalog'
      const fromPath = location.state?.from?.pathname
      const safeFrom =
        fromPath &&
        !['/login', '/register', '/recover-password'].includes(fromPath) &&
        (role.includes('manager')
          ? fromPath.startsWith('/manager') || fromPath === '/profile'
          : !fromPath.startsWith('/manager'))
          ? fromPath
          : defaultDest
      navigate(safeFrom, { replace: true })
    } catch (err) {
      setApiError(err)
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (account) => {
    setEmail(account.email)
    setPassword(account.password)
    setTouched({})
    setApiError(null)
  }

  return (
    <div className="auth-shell">
      <div className="auth-frame">
        <section className="auth-card" aria-labelledby="login-heading">
          <div className="auth-header">
            <Emblem size="md" subtitle="CEBU MOTORCYCLE APPAREL" />
            <div>
              <h1 id="login-heading" className="page-title" style={{ fontSize: '1.625rem' }}>
                Rider &amp; Store Sign In
              </h1>
              <p className="page-subtitle" style={{ marginTop: 4 }}>
                Access your InaThai Apparel gear catalog, orders, fittings, and store operations.
              </p>
            </div>
          </div>

          {apiError ? (
            <div style={{ marginBottom: 18 }}>
              <DeniedBanner error={apiError} onDismiss={() => setApiError(null)} />
            </div>
          ) : null}

          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="login-email" className="form-label">
                <span>
                  Email Address<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                className={`form-input ${visibleErrors.email ? 'form-input--error' : ''}`}
                placeholder="rider@inathai.ph"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (apiError) setApiError(null)
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                aria-invalid={Boolean(visibleErrors.email)}
                aria-describedby={visibleErrors.email ? 'login-email-error' : undefined}
              />
              {visibleErrors.email ? (
                <span id="login-email-error" className="field-error" role="alert">
                  {visibleErrors.email}
                </span>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="login-password" className="form-label">
                <span>
                  Password<span className="form-label-required">*</span>
                </span>
                <Link to="/recover-password" className="text-sm">
                  Forgot password?
                </Link>
              </label>
              <div className="input-with-addon">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`form-input ${visibleErrors.password ? 'form-input--error' : ''}`}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (apiError) setApiError(null)
                  }}
                  onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                  aria-invalid={Boolean(visibleErrors.password)}
                  aria-describedby={visibleErrors.password ? 'login-password-error' : undefined}
                />
                <button
                  type="button"
                  className="input-addon-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              {visibleErrors.password ? (
                <span id="login-password-error" className="field-error" role="alert">
                  {visibleErrors.password}
                </span>
              ) : null}
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
            >
              <LogIn size={18} aria-hidden="true" />
              <span>{submitting ? 'Signing In...' : 'Sign In to InaThai'}</span>
            </button>
          </form>

          {/* Collapsible Demo Credentials Reference */}
          <div className="demo-credentials">
            <button
              type="button"
              className="demo-credentials__toggle"
              onClick={() => setShowDemo((prev) => !prev)}
              aria-expanded={showDemo}
            >
              <span className="cluster" style={{ gap: 8 }}>
                <KeyRound size={15} aria-hidden="true" />
                <span>Demo Accounts (Password123!)</span>
              </span>
              {showDemo ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </button>

            {showDemo ? (
              <div className="demo-credentials__list">
                {DEMO_ACCOUNTS.map((acct) => (
                  <div key={acct.email} className="demo-cred-item">
                    <div className="demo-cred-meta">
                      <div className="cluster" style={{ gap: 6 }}>
                        <span className="demo-cred-name">{acct.name}</span>
                        <StatusChip status={acct.roleLabel} />
                      </div>
                      <span className="demo-cred-email">{acct.email}</span>
                      <span className="text-xs text-muted">{acct.note}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline-yellow btn-sm"
                      onClick={() => fillDemo(acct)}
                    >
                      Use
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="auth-footer">
            <p>
              New to InaThai Apparel?{' '}
              <Link to="/register" className="font-semibold">
                Create a Customer Account
              </Link>
            </p>
            <p className="text-sm">
              Locked out?{' '}
              <Link to="/recover-password">Recover password via contact number</Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

export default LoginPage
