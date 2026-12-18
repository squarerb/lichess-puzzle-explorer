import { STORAGE_KEY } from './stats'

const WELCOMED_KEY = 'squarerb:welcomed'

// Someone who has never played here, isn't signed in and didn't follow a link
// to a page.
export function isNewVisitor() {
  if (window.location.hash === '#/hello') return true
  if (window.location.hash.length > 1) return false
  try {
    const signedIn = Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
    return !signedIn && !localStorage.getItem(WELCOMED_KEY) && !localStorage.getItem(STORAGE_KEY)
  } catch {
    return false
  }
}

export function setWelcomed() {
  try {
    localStorage.setItem(WELCOMED_KEY, '1')
  } catch {
    // localStorage unavailable — they'll see the first puzzle again, harmless
  }
}
