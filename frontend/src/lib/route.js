import { useEffect, useState } from 'react'

// Pages live in the part of the address after #/, so the back button and
// shared links work on GitHub Pages. Anything else after # (the tokens in
// Supabase's email links) isn't a page.
function parse() {
  const { hash } = window.location
  return hash.startsWith('#/') ? hash.slice(2).split('/').filter(Boolean).map(decodeURIComponent) : []
}

export function go(path) {
  window.location.hash = `/${path}`
}

export function useRoute() {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    function onChange() {
      setRoute(parse())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

// Pressing a button with the keyboard can remove or disable it, and then the
// next Tab starts again from the top of the page. This moves to a neighbour.
export function useKeepFocus() {
  useEffect(() => {
    function onClick(e) {
      const button = e.detail === 0 && e.target.closest?.('button') // 0: not a mouse or finger
      if (!button) return
      const parent = button.parentElement
      setTimeout(() => {
        const at = document.activeElement
        if (at && at !== document.body && !at.disabled) return
        const next = parent?.isConnected && parent.querySelector('button:not(:disabled)')
        ;(next || document.querySelector('main'))?.focus()
      }, 80)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
}
