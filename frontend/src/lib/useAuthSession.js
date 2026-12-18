import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// A password reset link is handled as soon as the Supabase client loads, long
// before the app renders (the puzzles load first), so listen for it from here.
let recovering = false
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') recovering = true
})

// Single shared subscription to Supabase's auth state, used by both the
// compact header widget and the full sign-in form in the Stats tab, so we
// don't end up with two independent listeners drifting out of sync.
export function useAuthSession() {
  const [session, setSession] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [recovery, setRecovery] = useState(recovering)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoaded(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(newSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  function endRecovery() {
    recovering = false
    setRecovery(false)
  }

  return { session, loaded, recovery, endRecovery }
}
