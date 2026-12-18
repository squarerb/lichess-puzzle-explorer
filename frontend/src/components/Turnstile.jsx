import { useEffect, useRef } from 'react'

// Safe to have in frontend code — this is the public site key, meant to be
// embedded on the page. The secret key stays in Supabase's dashboard only.
//
// Note: this must always be the REAL site key, matching whatever secret key
// is configured in Supabase's Attack Protection settings. Swapping in
// Cloudflare's published test site key for local dev doesn't work here,
// because Supabase validates tokens against one fixed secret key — a token
// from a different site key (even Cloudflare's own test one) won't match it
// and gets rejected with "invalid-input-response". Instead, make sure
// `localhost` is added as an allowed domain on this same real widget in the
// Cloudflare Turnstile dashboard.
const TURNSTILE_SITE_KEY = '0x4AAAAAAD9lK_sdLALImh8f'

let scriptLoadingPromise = null
function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve()
  if (scriptLoadingPromise) return scriptLoadingPromise
  scriptLoadingPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
    script.async = true
    script.defer = true
    script.onload = resolve
    script.onerror = () => {
      scriptLoadingPromise = null // allow another try
      script.remove()
      reject(new Error('Turnstile failed to load'))
    }
    document.head.appendChild(script)
  })
  return scriptLoadingPromise
}

export default function Turnstile({ onVerify, onExpire, onError, resetKey }) {
  const containerRef = useRef(null)
  const widgetIdRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    loadTurnstileScript().then(() => {
      if (cancelled || !containerRef.current || !window.turnstile) return
      // If a widget already exists here (e.g. re-render after reset), clear it first.
      if (widgetIdRef.current != null) {
        window.turnstile.remove(widgetIdRef.current)
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'dark',
        callback: (token) => onVerify(token),
        'expired-callback': () => onExpire?.(),
        'error-callback': () => onError?.(),
      })
    }).catch(() => {
      if (!cancelled) onError?.()
    })

    return () => {
      cancelled = true
      if (widgetIdRef.current != null && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  return <div ref={containerRef} className="turnstile-widget" />
}
