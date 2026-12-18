import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Turnstile from './Turnstile'

const UNREACHABLE =
  "Can't reach the account server right now. Please try again later. Your progress is still saved on this device."

const PrivacyLink = () => (
  <a className="auth-link" href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noreferrer">
    Privacy
  </a>
)

export default function AuthPanel({ session }) {
  const [mode, setMode] = useState('signin') // signin | signup
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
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
      <div className="auth-title">{mode === 'signin' ? 'Sign in' : 'Create an account'}</div>
      <p className="auth-note">
        Sync your solve history and stats across devices. Without an account, your progress stays
        on this device only.
      </p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-field">
          <span className="auth-field-label">Email</span>
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="auth-field">
          <span className="auth-field-label">Password</span>
          <input
            type="password"
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </label>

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
          {loading ? '…' : mode === 'signin' ? 'Sign in' : 'Sign up'}
        </button>

        {status && <div className="auth-status">{status}</div>}

        <button
          className="auth-link"
          type="button"
          onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
        >
          {mode === 'signin' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
        </button>
        <PrivacyLink />
      </form>
    </div>
  )
}
