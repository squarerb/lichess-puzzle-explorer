import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// Shown after someone opens the link in a password reset email. The link has
// already signed them in, so all that's left is choosing the new password.
export default function NewPassword({ onDone }) {
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setStatus('')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setStatus(error.name === 'AuthRetryableFetchError' ? "Can't reach the account server right now. Please try again." : error.message)
      setLoading(false)
      return
    }
    // Anyone who was signed in with the old password shouldn't stay signed in.
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
    setLoading(false)
    setSaved(true)
  }

  if (saved) {
    return (
      <div className="auth-panel">
        <p className="auth-note" role="status">
          Your password has been changed and you're signed in. Other devices will need the new one.
        </p>
        <button className="btn auth-submit" style={{ marginTop: 14 }} onClick={onDone} type="button">
          Done
        </button>
      </div>
    )
  }

  return (
    <form className="auth-panel auth-form" onSubmit={handleSubmit}>
      <label className="auth-field">
        <span className="auth-field-label">New password</span>
        <input
          type="password"
          autoComplete="new-password"
          placeholder="At least 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
        />
      </label>
      <button className="btn auth-submit" type="submit" disabled={loading}>
        {loading ? '…' : 'Save password'}
      </button>
      {status && <div className="auth-status" role="status">{status}</div>}
    </form>
  )
}
