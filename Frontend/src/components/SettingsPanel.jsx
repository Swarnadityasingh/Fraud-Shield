import { API_URL } from '../services/api'
import { useEffect, useRef, useState } from 'react'
import { GoogleLogin } from '@react-oauth/google'
import {
  UserRound,
  ShieldCheck,
  BrainCircuit,
  Fingerprint,
  Info,
  RefreshCw,
  CheckCircle,
  XCircle,
  Camera,
  Link2,
} from 'lucide-react'

import './SettingsPanel.css'

function SettingsSection({ icon: Icon, title, description, children }) {
  return (
    <section className="settings-section">
      <div className="settings-section-heading">
        <div className="settings-section-icon">
          <Icon size={19} />
        </div>

        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>

      {children}
    </section>
  )
}

function SettingsField({
  label,
  value,
  onChange,
  type = 'text',
  min,
  max,
  readOnly = false,
}) {
  return (
    <label className="settings-field">
      <span>{label}</span>
      <input
        type={type}
        readOnly={readOnly}
        value={value ?? ''}
        min={min}
        max={max}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      />
    </label>
  )
}

function SettingsToggle({ label, description, checked, onChange }) {
  return (
    <label className="settings-toggle">
      <span className="settings-toggle-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>

      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
      />

      <span className="settings-switch" aria-hidden="true" />
    </label>
  )
}

export default function SettingsPanel({
  settings,
  onChange,
  currentUser,
  accessToken,
  onCurrentUserChange,
  modelStatus,
  onRefreshModel,
  onToast,
}) {
  const profileInputRef = useRef(null)
  const [accountBusy, setAccountBusy] = useState(false)
  const [profilePictureFailed, setProfilePictureFailed] = useState(false)
  const initialSettingsRef = useRef(JSON.stringify(settings))
  const [hasPreferenceChanges, setHasPreferenceChanges] = useState(false)

  useEffect(() => {
    setProfilePictureFailed(false)
  }, [currentUser?.profile_picture])

  function update(key, value) {
    const nextSettings = {
      ...settings,
      [key]: value,
    }

    onChange(nextSettings)

    setHasPreferenceChanges(
      JSON.stringify(nextSettings) !== initialSettingsRef.current
    )
  }

  const statusText = modelStatus.loading
    ? 'Checking backend connection...'
    : modelStatus.error
      ? modelStatus.error
      : modelStatus.modelConnected
        ? 'Backend online · ML model loaded'
        : modelStatus.online
          ? 'Backend online · ML model not loaded'
          : 'Backend unavailable'

  const accountName =
    currentUser?.full_name || settings.profileName || 'FraudShield user'
  const accountEmail =
    currentUser?.email || settings.email || 'No email available'
  const accountInitials = accountName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
  const authProviders = Array.isArray(currentUser?.auth_providers)
    ? currentUser.auth_providers
    : [
        currentUser?.auth_provider ||
          (currentUser?.profile_picture ? 'google' : 'password'),
      ]
  const isGoogleAccount = authProviders.includes('google')
  const hasPasswordSignIn = authProviders.includes('password')

  async function updateAccount(endpoint, options) {
    const response = await fetch(`${API_URL}/auth/${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...options.headers,
      },
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new Error(data.detail || 'Account update failed.')
    }

    if (data.user) {
      onCurrentUserChange(data.user)
    }

    return data
  }

  async function handleProfilePicture(event) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('Use a JPG, PNG, or WebP image.', 'error')
      return
    }

    if (file.size > 2_500_000) {
      onToast('Profile image must be smaller than 2.5 MB.', 'error')
      return
    }

    setAccountBusy(true)

    try {
      const imageData = await new Promise((resolve, reject) => {
        const reader = new FileReader()

        reader.onload = () => resolve(reader.result)
        reader.onerror = () =>
          reject(new Error('Could not read the selected image.'))

        reader.readAsDataURL(file)
      })

      const data = await updateAccount('profile-picture', {
        method: 'PUT',
        body: JSON.stringify({ image_data: imageData }),
      })

      setProfilePictureFailed(false)
      onToast(
        data.message || 'Profile picture updated successfully.',
        'success'
      )
    } catch (error) {
      onToast(error.message || 'Could not update profile picture.', 'error')
    } finally {
      setAccountBusy(false)
    }
  }

  async function handleGoogleLink(credentialResponse) {
    if (!credentialResponse?.credential) {
      onToast('Google did not provide a valid credential.', 'error')
      return
    }

    setAccountBusy(true)

    try {
      const data = await updateAccount('google/link', {
        method: 'POST',
        body: JSON.stringify({
          credential: credentialResponse.credential,
        }),
      })

      setProfilePictureFailed(false)
      onToast(
        data.message || 'Google account connected successfully.',
        'success'
      )
    } catch (error) {
      onToast(error.message || 'Could not connect Google account.', 'error')
    } finally {
      setAccountBusy(false)
    }
  }

  return (
    <div className="settings-panel" id="settings">
      <SettingsSection
        icon={Fingerprint}
        title="Account & Sign-In"
        description="Your authenticated FraudShield account and sign-in details."
      >
        <div className="settings-account-card">
          <div className="settings-account-identity">
            <div className="settings-avatar-control">
              {currentUser?.profile_picture && !profilePictureFailed ? (
                <img
                  className="settings-account-avatar"
                  src={currentUser.profile_picture}
                  alt={`${accountName} profile`}
                  referrerPolicy="no-referrer"
                  onError={() => setProfilePictureFailed(true)}
                />
              ) : (
                <span
                  className="settings-account-avatar settings-account-initials"
                  aria-label={`${accountName} profile initials`}
                >
                  {accountInitials}
                </span>
              )}
              <button
                type="button"
                className="settings-avatar-button"
                onClick={() => profileInputRef.current?.click()}
                disabled={accountBusy}
                aria-label="Change profile picture"
              >
                <Camera size={14} />
              </button>
              <input
                ref={profileInputRef}
                className="settings-avatar-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleProfilePicture}
              />
            </div>

            <div className="settings-account-copy">
              <strong>{accountName}</strong>
              <span>{accountEmail}</span>

              <div className="settings-account-badges">
                <span
                  className={`settings-provider-badge ${
                    isGoogleAccount ? 'is-google' : ''
                  }`}
                >
                  {isGoogleAccount && <b aria-hidden="true">G</b>}
                  {isGoogleAccount && hasPasswordSignIn
                    ? 'Google + email sign-in'
                    : isGoogleAccount
                      ? 'Signed in with Google'
                      : 'Email & password'}
                </span>

                <span
                  className={`settings-verification-badge ${
                    currentUser?.is_email_verified ? 'is-verified' : ''
                  }`}
                >
                  <CheckCircle size={13} aria-hidden="true" />
                  {currentUser?.is_email_verified
                    ? 'Email verified'
                    : 'Verification pending'}
                </span>
              </div>
            </div>
          </div>

          <div className="settings-account-summary">
            <span>Sign-in method</span>
            <strong>
              {isGoogleAccount && hasPasswordSignIn
                ? 'Google OAuth + password'
                : isGoogleAccount
                  ? 'Google OAuth'
                  : 'Email and password'}
            </strong>
            <small>
              {isGoogleAccount
                ? 'Google is connected to this FraudShield account'
                : 'Connect Google to enable either sign-in method'}
            </small>
          </div>
        </div>

        <div className="settings-account-actions">
          <button
            type="button"
            className="settings-picture-action"
            onClick={() => profileInputRef.current?.click()}
            disabled={accountBusy}
          >
            <Camera size={15} />
            Change profile picture
          </button>

          {!isGoogleAccount && (
            <div className="settings-google-link">
              <span>
                <Link2 size={15} /> Connect the matching Google account
              </span>
              <GoogleLogin
                onSuccess={handleGoogleLink}
                onError={() =>
                  onToast('Google connection was cancelled or failed.', 'error')
                }
                text="continue_with"
                shape="pill"
                size="medium"
              />
            </div>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        icon={UserRound}
        title="General Preferences"
        description="Your FraudShield demo workspace information."
      >
        <div className="settings-fields-grid">
          <SettingsField
            label="Display name"
            value={accountName}
            readOnly
          />

          <SettingsField
            label="Email address"
            type="email"
            value={accountEmail}
            readOnly
          />
        </div>

        <p className="settings-helper">
          Account identity details are managed through your sign-in provider and
          cannot be edited here.
        </p>
      </SettingsSection>

      <SettingsSection
        icon={ShieldCheck}
        title="Risk & Alerts"
        description="Review model risk bands and choose your alerts."
      >
        <p className="settings-helper">
          The API assigns Low below 30%, Medium from 30% to below 70%, and High
          at 70% or above.
        </p>
        <div className="settings-toggle-list">
          <SettingsToggle
            label="High-Risk Alerts"
            description="Show an alert when a transaction is classified as high risk."
            checked={settings.notifyHighRisk}
            onChange={(value) => update('notifyHighRisk', value)}
          />

          <SettingsToggle
            label="Suspected-Fraud Alerts"
            description="Show an alert when the model predicts a fraudulent transaction."
            checked={settings.notifyFraud}
            onChange={(value) => update('notifyFraud', value)}
          />
        </div>

        <p className="settings-helper">
          Alert preferences control in-workspace notifications after
          predictions. They do not send emails or push notifications.
        </p>
      </SettingsSection>

      <SettingsSection
        icon={BrainCircuit}
        title="System & Model"
        description="Monitor backend connectivity and review the configured model."
      >
        <div className="settings-model-status">
          <div className="settings-model-copy">
            {modelStatus.modelConnected ? (
              <CheckCircle size={21} className="model-connected-icon" />
            ) : (
              <XCircle size={21} className="model-disconnected-icon" />
            )}

            <div>
              <span className="settings-model-label">Model Status</span>
              <strong>{statusText}</strong>
              <small>Health check endpoint: /health</small>
            </div>
          </div>

          <button
            type="button"
            className="settings-refresh-button"
            onClick={onRefreshModel}
            disabled={modelStatus.loading}
          >
            <RefreshCw
              size={15}
              className={modelStatus.loading ? 'settings-spinning' : ''}
            />
            Refresh status
          </button>
        </div>

        <div className="settings-system-grid">
          <div>
            <span>Model Type</span>
            <strong>Random Forest</strong>
          </div>

          <div>
            <span>Dataset</span>
            <strong>IEEE-CIS and Give Me Some Credit</strong>
          </div>

          <div>
            <span>Input Features</span>
            <strong>431 transaction fields or 10 credit fields</strong>
          </div>

          <div>
            <span>Evaluation</span>
            <strong>Separate labelled evaluation datasets</strong>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        icon={Info}
        title="Platform Information"
        description="Technical stack and project information."
      >
        <div className="settings-about-list">
          <div>
            <span>Frontend</span>
            <strong>React, Vite, Tailwind CSS</strong>
          </div>
          <div>
            <span>Backend</span>
            <strong>Python, FastAPI</strong>
          </div>
          <div>
            <span>Machine Learning</span>
            <strong>scikit-learn</strong>
          </div>
          <div>
            <span>Project Version</span>
            <strong>1.0.0</strong>
          </div>
        </div>

        <div className="settings-disclaimer">
          FraudShield is an educational prototype. The fraud score estimates
          transaction risk, while the credit score estimates serious delinquency
          within two years. Predictions are experimental and must not be treated
          as proof of fraud or used as the sole basis for financial decisions.
        </div>
      </SettingsSection>

      <p className="settings-autosave-note" role="status">
        {hasPreferenceChanges
          ? 'Your preference changes are saved automatically.'
          : 'Your preference changes will be saved automatically.'}
      </p>
    </div>
  )
}