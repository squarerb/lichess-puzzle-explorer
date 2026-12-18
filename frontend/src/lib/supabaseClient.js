import { createClient } from '@supabase/supabase-js'

// Safe to have these values here — the anon key is meant to be public.
// Actual access control happens at the database level via the Row Level
// Security policies set up on the `user_stats` table, not by hiding this key.
const SUPABASE_URL = 'https://ynigawtnwzjkcqobcatk.supabase.co'
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InluaWdhd3Rud3pqa2Nxb2JjYXRrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4MjI0ODAsImV4cCI6MjEwMDM5ODQ4MH0.M_wcib0cHoC8RtxytUxzhcgE_5hAXYdv_1fNfIKmjXQ'

// An expired or already used email link comes back with an error in the URL.
// Read it before the client below starts handling the URL itself.
export const emailLinkFailed = new URLSearchParams(window.location.hash.slice(1)).has('error_code')
if (emailLinkFailed) window.history.replaceState(null, '', window.location.pathname + window.location.search)

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: window.localStorage,
  },
})
