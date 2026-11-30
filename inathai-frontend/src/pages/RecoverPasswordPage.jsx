import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react'
import { authApi } from '../api/client'
import DeniedBanner from '../components/DeniedBanner'
import Emblem from '../components/Emblem'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function RecoverPasswordPage() {
  const [form, setForm] = useState({
    email: '',
    contactNumber: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState(null)
  const [recoveredMessage, setRecoveredMessage] = useState('')

  const validate = (values = form) => {
    const errors = {}
    if (!values.email.trim()) {
      errors.email = 'Account email is required.'
    } else if (!EMAIL_RE.test(values.email.trim())) {
      errors.email = 'Enter a valid email address.'
    }

    if (!values.contactNumber.trim()) {
      errors.contactNumber = 'Registered contact number is required.'
    }

    if (!values.newPassword) {
      errors.newPassword = 'New password is required.'
    } else if (values.newPassword.length < 8) {
      errors.newPassword = 'New password must be at least 8 characters.'
    }

    if (!values.confirmPassword) {
      errors.confirmPassword = 'Confirm your new password.'
    } else if (values.confirmPassword !== values.newPassword) {
      errors.confirmPassword = 'Passwords do not match.'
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
      email: true,
      contactNumber: true,
      newPassword: true,
      confirmPassword: true,
    })
    setApiError(null)

    const currentErrors = validate()
    if (Object.keys(currentErrors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      const res = await authApi.recoverPassword({
        email: form.email.trim(),
        contactNumber: form.contactNumber.trim(),
        newPassword: form.newPassword,
      })
      setRecoveredMessage(
        res?.message || 'Your password has been updated. You can now sign in with your new password.'
      )
    } catch (err) {
      setApiError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-frame">
        <section className="auth-card" aria-labelledby="recover-heading">
          <div className="auth-header">
            <Emblem size="md" subtitle="ACCOUNT RECOVERY" />
            <div>
              <h1 id="recover-heading" className="page-title" style={{ fontSize: '1.625rem' }}>
                Recover Password
              </h1>
              <p className="page-subtitle" style={{ marginTop: 4 }}>
                Verify your account email and registered contact number to set a new password.
              </p>
            </div>
          </div>

          {apiError ? (
            <div style={{ marginBottom: 18 }}>
              <DeniedBanner error={apiError} onDismiss={() => setApiError(null)} />
            </div>
          ) : null}

          {recoveredMessage ? (
            <div className="stack-md">
              <div className="alert-banner alert-banner--success" role="status">
                <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <p className="font-semibold">Password Updated</p>
                  <p className="text-sm" style={{ marginTop: 4 }}>
                    {recoveredMessage}
                  </p>
                </div>
              </div>
              <Link to="/login" className="btn btn-primary btn-block">
                Proceed to Sign In
              </Link>
            </div>
          ) : (
            <form className="form-grid" onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label htmlFor="rec-email" className="form-label">
                  <span>
                    Registered Email<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="rec-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  className={`form-input ${fieldErrorFor('email') ? 'form-input--error' : ''}`}
                  placeholder="marco.reyes@gmail.com"
                  value={form.email}
                  onChange={handleChange('email')}
                  onBlur={handleBlur('email')}
                  aria-invalid={Boolean(fieldErrorFor('email'))}
                  aria-describedby={fieldErrorFor('email') ? 'rec-email-error' : undefined}
                />
                {fieldErrorFor('email') ? (
                  <span id="rec-email-error" className="field-error" role="alert">
                    {fieldErrorFor('email')}
                  </span>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="rec-contact" className="form-label">
                  <span>
                    Registered Contact Number<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="rec-contact"
                  name="contactNumber"
                  type="tel"
                  autoComplete="tel"
                  className={`form-input ${fieldErrorFor('contactNumber') ? 'form-input--error' : ''}`}
                  placeholder="09171234567"
                  value={form.contactNumber}
                  onChange={handleChange('contactNumber')}
                  onBlur={handleBlur('contactNumber')}
                  aria-invalid={Boolean(fieldErrorFor('contactNumber'))}
                  aria-describedby={fieldErrorFor('contactNumber') ? 'rec-contact-error' : undefined}
                />
                {fieldErrorFor('contactNumber') ? (
                  <span id="rec-contact-error" className="field-error" role="alert">
                    {fieldErrorFor('contactNumber')}
                  </span>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="rec-password" className="form-label">
                  <span>
                    New Password<span className="form-label-required">*</span>
                  </span>
                </label>
                <div className="input-with-addon">
                  <input
                    id="rec-password"
                    name="newPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`form-input ${fieldErrorFor('newPassword') ? 'form-input--error' : ''}`}
                    placeholder="Minimum 8 characters"
                    value={form.newPassword}
                    onChange={handleChange('newPassword')}
                    onBlur={handleBlur('newPassword')}
                    aria-invalid={Boolean(fieldErrorFor('newPassword'))}
                    aria-describedby={fieldErrorFor('newPassword') ? 'rec-password-error' : undefined}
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
                {fieldErrorFor('newPassword') ? (
                  <span id="rec-password-error" className="field-error" role="alert">
                    {fieldErrorFor('newPassword')}
                  </span>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="rec-confirm" className="form-label">
                  <span>
                    Confirm New Password<span className="form-label-required">*</span>
                  </span>
                </label>
                <input
                  id="rec-confirm"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={`form-input ${fieldErrorFor('confirmPassword') ? 'form-input--error' : ''}`}
                  placeholder="Re-enter new password"
                  value={form.confirmPassword}
                  onChange={handleChange('confirmPassword')}
                  onBlur={handleBlur('confirmPassword')}
                  aria-invalid={Boolean(fieldErrorFor('confirmPassword'))}
                  aria-describedby={fieldErrorFor('confirmPassword') ? 'rec-confirm-error' : undefined}
                />
                {fieldErrorFor('confirmPassword') ? (
                  <span id="rec-confirm-error" className="field-error" role="alert">
                    {fieldErrorFor('confirmPassword')}
                  </span>
                ) : null}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={submitting}
              >
                <KeyRound size={18} aria-hidden="true" />
                <span>{submitting ? 'Verifying & Updating...' : 'Reset Password'}</span>
              </button>
            </form>
          )}

          <div className="auth-footer">
            <Link to="/login" className="cluster" style={{ gap: 6 }}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}

export default RecoverPasswordPage
