import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Mail, MapPin, Phone, Save, ShieldAlert, User } from 'lucide-react'
import { accountApi } from '../api/client'
import { useAuth } from '../context/AuthContext'
import DeniedBanner from '../components/DeniedBanner'
import { ErrorState, LoadingState } from '../components/StateBlocks'
import StatusChip from '../components/StatusChip'
import { formatManilaDate } from '../utils/format'

const PHONE_RE = /^(09\d{9}|\+639\d{9}|[\d+\-\s()]{7,20})$/

export function ProfilePage() {
  const { user, isCustomer, setUser } = useAuth()

  const [profile, setProfile] = useState(user || null)
  const [form, setForm] = useState({
    name: user?.name || '',
    contactNumber: user?.contactNumber || '',
    address: user?.address || '',
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [savedNotice, setSavedNotice] = useState('')
  const [touched, setTouched] = useState({})

  const fetchProfile = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await accountApi.getProfile()
      setProfile(data)
      setUser(data)
      setForm({
        name: data?.name || '',
        contactNumber: data?.contactNumber || '',
        address: data?.address || '',
      })
    } catch (err) {
      setLoadError(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    accountApi
      .getProfile()
      .then((data) => {
        if (cancelled) return
        setProfile(data)
        setUser(data)
        setForm({
          name: data?.name || '',
          contactNumber: data?.contactNumber || '',
          address: data?.address || '',
        })
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [setUser])

  const validate = (values = form) => {
    const errors = {}
    if (!values.name.trim()) {
      errors.name = 'Full name is required.'
    } else if (values.name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters.'
    }

    if (!values.contactNumber.trim()) {
      errors.contactNumber = 'Contact number is required.'
    } else if (!PHONE_RE.test(values.contactNumber.trim())) {
      errors.contactNumber = 'Enter a valid PH mobile or phone number.'
    }

    return errors
  }

  const allErrors = validate()
  const fieldErrorFor = (key) =>
    (touched[key] && allErrors[key]) || saveError?.fieldErrors?.[key] || ''

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTouched({ name: true, contactNumber: true, address: true })
    setSaveError(null)
    setSavedNotice('')

    const currentErrors = validate()
    if (Object.keys(currentErrors).length > 0) return

    setSaving(true)
    try {
      const updated = await accountApi.updateProfile({
        name: form.name.trim(),
        contactNumber: form.contactNumber.trim(),
        address: form.address.trim() || null,
      })
      setProfile(updated)
      setUser(updated)
      setForm({
        name: updated?.name || form.name.trim(),
        contactNumber: updated?.contactNumber || form.contactNumber.trim(),
        address: updated?.address || '',
      })
      setSavedNotice('Account profile updated successfully.')
    } catch (err) {
      setSaveError(err)
    } finally {
      setSaving(false)
    }
  }

  if (loading && !profile) {
    return <LoadingState label="Loading account profile..." />
  }

  if (loadError && !profile) {
    return <ErrorState error={loadError} title="Unable to load profile" onRetry={fetchProfile} />
  }

  const noShowCount = Number(profile?.noShowCount ?? 0)
  const maxNoShows = Number(profile?.maxNoShows ?? 3)
  const isBookingRestricted = Boolean(
    profile?.isBookingRestricted ?? profile?.bookingRestricted ?? noShowCount >= maxNoShows
  )

  return (
    <div className="stack-lg">
      <header className="page-header">
        <div className="page-title-group">
          <span className="page-kicker">Account &amp; Rider Standing</span>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">
            Manage your contact details and delivery address for Cebu pickup or rider dispatch.
          </p>
        </div>
        <div className="page-actions">
          <StatusChip status={profile?.role || 'Customer'} />
        </div>
      </header>

      {isCustomer && isBookingRestricted ? (
        <div className="denied-banner" role="alert">
          <div className="denied-banner__icon" aria-hidden="true">
            <ShieldAlert size={22} />
          </div>
          <div className="denied-banner__body">
            <div className="denied-banner__header">
              <span className="denied-stamp">BOOKING RESTRICTED</span>
              <span className="denied-code">NO_SHOW_LIMIT_REACHED</span>
            </div>
            <p className="denied-banner__message">
              Your account has <span className="tabular">{noShowCount}</span> recorded store
              appointment No-Shows (limit is <span className="tabular">{maxNoShows}</span>).
            </p>
            <p className="denied-banner__guidance">
              New store fitting and pickup appointment bookings are currently blocked. Contact InaThai
              Apparel Cebu City Store Management to review your standing.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left: Account Summary & Standing */}
        <section className="stack-md" aria-label="Account summary">
          <div className="surface-card surface-card--yellow stack-md">
            <div className="cluster-between">
              <h2 className="section-title">
                <User size={18} className="text-yellow" aria-hidden="true" />
                <span>Identity</span>
              </h2>
              <StatusChip status={profile?.role || 'Customer'} />
            </div>

            <div className="stack-sm">
              <div className="cluster" style={{ gap: 10 }}>
                <Mail size={16} className="text-muted" aria-hidden="true" />
                <div>
                  <div className="text-xs text-muted">Registered Email (Read-only)</div>
                  <div className="font-semibold">{profile?.email || '—'}</div>
                </div>
              </div>

              <div className="cluster" style={{ gap: 10 }}>
                <Phone size={16} className="text-muted" aria-hidden="true" />
                <div>
                  <div className="text-xs text-muted">Active Contact Number</div>
                  <div className="font-semibold tabular">{profile?.contactNumber || '—'}</div>
                </div>
              </div>

              <div className="cluster" style={{ gap: 10 }}>
                <MapPin size={16} className="text-muted" aria-hidden="true" />
                <div>
                  <div className="text-xs text-muted">Saved Address</div>
                  <div className="text-secondary">{profile?.address || 'No delivery address set yet.'}</div>
                </div>
              </div>

              {profile?.createdAt ? (
                <div className="text-xs text-muted" style={{ paddingTop: 8, borderTop: '1px solid var(--border-line)' }}>
                  Member since <span className="tabular">{formatManilaDate(profile.createdAt)}</span>
                </div>
              ) : null}
            </div>
          </div>

          {isCustomer ? (
            <div
              className={`surface-card ${isBookingRestricted ? 'surface-card--red' : 'surface-card--magenta'} stack-sm`}
            >
              <div className="cluster-between">
                <h2 className="section-title">
                  <AlertTriangle
                    size={18}
                    className={isBookingRestricted ? 'text-red' : 'text-magenta'}
                    aria-hidden="true"
                  />
                  <span>Appointment Standing</span>
                </h2>
                <StatusChip status={isBookingRestricted ? 'Restricted' : 'Active'} />
              </div>

              <div className="cluster-between" style={{ paddingTop: 4 }}>
                <span className="text-secondary">Recorded No-Shows</span>
                <span
                  className={`font-display font-bold tabular ${isBookingRestricted ? 'text-red' : 'text-yellow'}`}
                  style={{ fontSize: '1.5rem' }}
                >
                  {noShowCount} / {maxNoShows}
                </span>
              </div>

              <p className="text-sm text-muted">
                {isBookingRestricted
                  ? `You have reached the ${maxNoShows} No-Show threshold. Appointment scheduling is denied until cleared by the store manager.`
                  : noShowCount === maxNoShows - 1
                    ? 'Warning: 1 more No-Show will restrict your account from booking future Cebu City store appointments.'
                    : 'Keep appointments or cancel at least 2 hours before your slot to stay in good standing.'}
              </p>

              <div style={{ paddingTop: 6 }}>
                <Link to="/appointments" className="btn btn-secondary btn-sm">
                  View My Appointments
                </Link>
              </div>
            </div>
          ) : null}
        </section>

        {/* Right: Editable Profile Form */}
        <section className="surface-card" aria-labelledby="edit-profile-heading">
          <div className="section-header">
            <h2 id="edit-profile-heading" className="section-title">
              Update Contact Details
            </h2>
          </div>

          {saveError ? (
            <div style={{ marginBottom: 16 }}>
              <DeniedBanner error={saveError} onDismiss={() => setSaveError(null)} />
            </div>
          ) : null}

          {savedNotice ? (
            <div className="alert-banner alert-banner--success" role="status" style={{ marginBottom: 16 }}>
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          ) : null}

          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="prof-name" className="form-label">
                <span>
                  Full Name<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="prof-name"
                type="text"
                className={`form-input ${fieldErrorFor('name') ? 'form-input--error' : ''}`}
                value={form.name}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                  setSavedNotice('')
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                aria-invalid={Boolean(fieldErrorFor('name'))}
                aria-describedby={fieldErrorFor('name') ? 'prof-name-error' : undefined}
              />
              {fieldErrorFor('name') ? (
                <span id="prof-name-error" className="field-error" role="alert">
                  {fieldErrorFor('name')}
                </span>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="prof-contact" className="form-label">
                <span>
                  Contact Number<span className="form-label-required">*</span>
                </span>
              </label>
              <input
                id="prof-contact"
                type="tel"
                className={`form-input ${fieldErrorFor('contactNumber') ? 'form-input--error' : ''}`}
                placeholder="09171234567"
                value={form.contactNumber}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, contactNumber: e.target.value }))
                  setSavedNotice('')
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, contactNumber: true }))}
                aria-invalid={Boolean(fieldErrorFor('contactNumber'))}
                aria-describedby={fieldErrorFor('contactNumber') ? 'prof-contact-error' : undefined}
              />
              {fieldErrorFor('contactNumber') ? (
                <span id="prof-contact-error" className="field-error" role="alert">
                  {fieldErrorFor('contactNumber')}
                </span>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="prof-address" className="form-label">
                <span>Delivery Address</span>
              </label>
              <textarea
                id="prof-address"
                rows={3}
                className="form-textarea"
                placeholder="Street, Barangay, City (Cebu)"
                value={form.address}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, address: e.target.value }))
                  setSavedNotice('')
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, address: true }))}
              />
              <span className="field-hint">
                Pre-fills Rider delivery checkout orders automatically.
              </span>
            </div>

            <div className="cluster" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={17} aria-hidden="true" />
                <span>{saving ? 'Saving Changes...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}

export default ProfilePage
