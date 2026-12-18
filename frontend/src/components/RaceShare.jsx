import { useState } from 'react'
import { encodeRace, loadName, saveName, scoreOf } from '../lib/race'

// Makes the link that lets a friend race this run.
export default function RaceShare({ seed, course, run, title, text }) {
  const [name, setName] = useState(loadName)
  const [copied, setCopied] = useState(false)
  const canShare = typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches

  async function send() {
    saveName(name.trim())
    const url = `${window.location.origin}${import.meta.env.BASE_URL}#/race/${encodeRace({ seed, course, name, run })}`
    const solved = scoreOf(run)
    if (canShare) {
      try {
        await navigator.share({ text: `I solved ${solved} ${solved === 1 ? 'puzzle' : 'puzzles'} in 3 minutes. Can you beat me?`, url })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  return (
    <form
      className="race-share"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="race-share-row">
        <label className="sr-only" htmlFor="race-name">
          Your name, shown to your friend
        </label>
        <input
          id="race-name"
          type="text"
          maxLength={20}
          placeholder="Your name"
          autoComplete="nickname"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setCopied(false)
          }}
        />
        <button className="btn" type="submit">
          {canShare ? 'Send link' : 'Copy link'}
        </button>
      </div>
      <p className="race-share-note" role="status">
        {copied ? 'Copied. Paste it to your friend.' : ''}
      </p>
    </form>
  )
}
