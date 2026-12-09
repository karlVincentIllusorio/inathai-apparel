import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, UserPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import DeniedBanner from '../components/DeniedBanner'
import Emblem from '../components/Emblem'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^(09\d{9}|\+639\d{9}|[\d+\-\s()]{7,20})$/

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '',
    email: '',
    contactNumber: '',
    password: '',
    address: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState(null)

  const validate = (values = form) => {
    const errors = {}
    if (!values.name.trim()) {
      errors.name = 'Full name is required.'
    } else if (values.name.trim().length < 2) {
      errors.name = 'Enter at least 2 characters.'
    } else if (values.name.trim().length > 100) {
      errors.name = 'Name must be 100 characters or fewer.'
    }

    if (!values.email.trim()) {
      errors.email = 'Email address is required.'
    } else if (!EMAIL_RE.test(values.email.trim())) {
      errors.email = 'Enter a valid email address.'
    }

    if (!values.contactNumber.trim()) {
      errors.contactNumber = 'Contact number is required.'
    } else if (!PHONE_RE.test(values.contactNumber.trim())) {
      errors.contactNumber = 'Enter a valid PH mobile number (e.g. 09171234567).'
    }

    if (!values.password) {
      errors.password = 'Password is required.'
    } else if (values.password.length < 8) {
      errors.password = 'Password must be at least 8 characters.'
    }

    return errors
  }

  const allErrors = validate()
  const fieldErrorFor = (key) =>
    (touched[key] && allErrors[key]) || apiError?.fieldErrors?.[key] || ''

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }))
    if (apiError) setApiError(null)
  }

  const handleBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTouched({
      name: true,
      email: true,
      contactNumber: true,
      password: true,
      address: true,
    })
    setApiError(null)

    const currentErrors = validate()
    if (Object.keys(currentErrors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        contactNumber: form.contactNumber.trim(),
        password: form.password,
        address: form.address.trim() || null,
      })
      navigate('/catalog', { replace: true })
    } catch (err) {
      setApiError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-frame" style={{ maxWidth: 520 }}>
        <section className="auth-card" aria-labelledby="register-heading">
          <div className="auth-header">
            <Emblem size="md" subtitle="CUSTOMER REGISTRATION" />
            <div>
              <h1 id="register-heading" className="page-title" style={{ fontSize: '1.625rem' }}>
                Create Rider Account
              </h1>
              <p className="page-subtitle" style={{ marginTop: 4 }}>
                Order Cebu moto jerseys, schedule Cebu City shop fittings, and join limited-drop waitlists.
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
              <label htmlFor="reg-name" className="form-label">
                <span>
                  Full Name<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="reg-name"
                name="name"
                type="text"
                autoComplete="name"
                className={`form-input ${fieldErrorFor('name') ? 'form-input--error' : ''}`}
                placeholder="e.g. Marco Reyes"
                value={form.name}
                onChange={handleChange('name')}
                onBlur={handleBlur('name')}
                aria-invalid={Boolean(fieldErrorFor('name'))}
                aria-describedby={fieldErrorFor('name') ? 'reg-name-error' : undefined}
              />
              {fieldErrorFor('name') ? (
                <span id="reg-name-error" className="field-error" role="alert">
                  {fieldErrorFor('name')}
                </span>
              ) : null}
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="reg-email" className="form-label">
                  <span>
                    Email Address<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  className={`form-input ${fieldErrorFor('email') ? 'form-input--error' : ''}`}
                  placeholder="you@gmail.com"
                  value={form.email}
                  onChange={handleChange('email')}
                  onBlur={handleBlur('email')}
                  aria-invalid={Boolean(fieldErrorFor('email'))}
                  aria-describedby={fieldErrorFor('email') ? 'reg-email-error' : undefined}
                />
                {fieldErrorFor('email') ? (
                  <span id="reg-email-error" className="field-error" role="alert">
                    {fieldErrorFor('email')}
                  </span>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="reg-contact" className="form-label">
                  <span>
                    Contact Number<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="reg-contact"
                  name="contactNumber"
                  type="tel"
                  autoComplete="tel"
                  className={`form-input ${fieldErrorFor('contactNumber') ? 'form-input--error' : ''}`}
                  placeholder="09171234567"
                  value={form.contactNumber}
                  onChange={handleChange('contactNumber')}
                  onBlur={handleBlur('contactNumber')}
                  aria-invalid={Boolean(fieldErrorFor('contactNumber'))}
                  aria-describedby={fieldErrorFor('contactNumber') ? 'reg-contact-error' : 'reg-contact-hint'}
                />
                {fieldErrorFor('contactNumber') ? (
                  <span id="reg-contact-error" className="field-error" role="alert">
                    {fieldErrorFor('contactNumber')}
                  </span>
                ) : (
                  <span id="reg-contact-hint" className="field-hint">
                    Used for delivery riders &amp; password recovery.
                  </span>
                )}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="reg-password" className="form-label">
                <span>
                  Password<span className="form-label-required">*</span>
                </span>
              </label>
              <div className="input-with-addon">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={`form-input ${fieldErrorFor('password') ? 'form-input--error' : ''}`}
                  placeholder="Minimum 8 characters"
                  value={form.password}
                  onChange={handleChange('password')}
                  onBlur={handleBlur('password')}
                  aria-invalid={Boolean(fieldErrorFor('password'))}
                  aria-describedby={fieldErrorFor('password') ? 'reg-password-error' : 'reg-password-hint'}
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
              {fieldErrorFor('password') ? (
                <span id="reg-password-error" className="field-error" role="alert">
                  {fieldErrorFor('password')}
                </span>
              ) : (
                <span id="reg-password-hint" className="field-hint">
                  Use at least 8 characters.
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="reg-address" className="form-label">
                <span>Delivery Address (Optional)</span>
              </label>
              <textarea
                id="reg-address"
                name="address"
                rows={2}
                className="form-textarea"
                placeholder="Street, Barangay, Cebu City (needed for Rider delivery)"
                value={form.address}
                onChange={handleChange('address')}
                onBlur={handleBlur('address')}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
            >
              <UserPlus size={18} aria-hidden="true" />
              <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
            </button>
          </form>

          <div className="auth-footer">
            <p>
              Already registered?{' '}
              <Link to="/login" className="font-semibold">
                Sign in instead
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

export default RegisterPage
