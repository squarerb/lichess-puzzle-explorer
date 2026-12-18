import { useState } from 'react'
import { isSoundOn, playSound, setSoundOn } from '../lib/sound'

export default function SoundToggle() {
  const [on, setOn] = useState(isSoundOn)

  function toggle() {
    setSoundOn(!on)
    setOn(!on)
    playSound('move')
  }

  return (
    <button className="theme-toggle" onClick={toggle} type="button" aria-label="Sound" aria-pressed={on} title={on ? 'Sound on' : 'Sound off'}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
        {on ? <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      </svg>
    </button>
  )
}
