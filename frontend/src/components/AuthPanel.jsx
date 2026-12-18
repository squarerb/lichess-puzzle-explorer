import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Turnstile from './Turnstile'

// Off until Supabase can send email (Authentication > Emails > SMTP Settings).
// Everything else the password reset needs is in place.
const CAN_SEND_RESET_EMAILS = false

const UNREACHABLE =
  "Can't reach the account server right now. Please try again later. Your progress is still saved on this device."

const PrivacyLink = () => (
  <a className="auth-link" href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noreferrer">
    Privacy
  </a>
)

export default function AuthPanel({ session, linkFailed = false }) {
  const [mode, setMode] = useState(linkFailed && CAN_SEND_RESET_EMAILS ? 'reset' : 'signin') // signin | signup | reset
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState(
    linkFailed
      ? `That link has expired or was already used.${CAN_SEND_RESET_EMAILS ? ' Enter your email to get a new one.' : ''}`
      : ''
  )
  const [loading, setLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState(null)
  const [turnstileResetKey, setTurnstileResetKey] = useState(0)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!captchaToken) {
      setStatus('Please complete the verification check below.')
      return
    }
    setLoading(true)
    setStatus('')
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          captchaToken,
          redirectTo: window.location.origin + import.meta.env.BASE_URL,
        })
        if (error) console.warn('Password reset email failed:', error.message)
        // Worded so it doesn't reveal who has an account.
        setStatus(
          error
            ? "The reset email couldn't be sent right now. Please try again later."
            : `If there's an account for ${email}, a reset link is on its way. Check your spam folder too.`
        )
        return
      }
      const { data, error } =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
          : await supabase.auth.signUp({ email, password, options: { captchaToken } })
      if (error) {
        // supabase-js returns network failures as errors with this name.
        setStatus(error.name === 'AuthRetryableFetchError' ? UNREACHABLE : error.message)
        return
      }
      if (mode === 'signup' && !data.session) {
        setStatus('Check your email to confirm your account, then sign in.')
      }
    } catch {
      setStatus(UNREACHABLE)
    } finally {
      setLoading(false)
      // Turnstile tokens are single-use — always reset after an attempt, pass or fail.
      setCaptchaToken(null)
      setTurnstileResetKey((k) => k + 1)
    }
  }

  function switchMode(next) {
    setMode(next)
    setStatus('')
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    setStatus('')
  }

  if (session) {
    return (
      <div className="auth-panel">
        <div className="auth-signed-in-row">
          <div>
            <div className="auth-signed-in-label">Signed in</div>
            <div className="auth-email">{session.user.email}</div>
          </div>
          <button className="btn btn-secondary" onClick={handleSignOut} type="button">
            Sign out
          </button>
        </div>
        <PrivacyLink />
        {status && <div className="auth-status">{status}</div>}
      </div>
    )
  }

  return (
    <div className="auth-panel">
      <div className="auth-title">{{ signin: 'Sign in', signup: 'Create an account', reset: 'Reset your password' }[mode]}</div>
      <p className="auth-note">
        {mode === 'reset'
          ? "Enter your email and we'll send you a link to choose a new password."
          : 'Sync your solve history and stats across devices. Without an account, your progress stays on this device only.'}
      </p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-field">
          <span className="auth-field-label">Email</span>
          <input
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        {mode !== 'reset' && (
          <label className="auth-field">
            <span className="auth-field-label">Password</span>
            <input
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </label>
        )}

        <Turnstile
          onVerify={setCaptchaToken}
          onExpire={() => setCaptchaToken(null)}
          onError={() => {
            setCaptchaToken(null)
            setStatus("The verification check couldn't load. Check your connection or ad blocker, then reload the page.")
          }}
          resetKey={turnstileResetKey}
        />

        <button className="btn auth-submit" type="submit" disabled={loading || !captchaToken}>
          {loading ? '…' : { signin: 'Sign in', signup: 'Sign up', reset: 'Send reset link' }[mode]}
        </button>

        {status && <div className="auth-status" role="status">{status}</div>}

        {CAN_SEND_RESET_EMAILS && mode === 'signin' && (
          <button className="auth-link" type="button" onClick={() => switchMode('reset')}>
            Forgot your password?
          </button>
        )}
        <button className="auth-link" type="button" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
          {{ signin: "Don't have an account? Sign up", signup: 'Already have an account? Sign in', reset: 'Back to sign in' }[mode]}
        </button>
        <PrivacyLink />
      </form>
    </div>
  )
}
