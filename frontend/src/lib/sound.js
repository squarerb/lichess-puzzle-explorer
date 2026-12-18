// Short sounds made with the Web Audio API, so there are no files to download.

const SOUND_KEY = 'squarerb:sound'

let enabled = true
try {
  enabled = localStorage.getItem(SOUND_KEY) !== 'off'
} catch {
  // localStorage unavailable — sound stays on for this session
}

export function isSoundOn() {
  return enabled
}

export function setSoundOn(on) {
  enabled = on
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
  } catch {
    // localStorage unavailable — the setting just won't persist
  }
}

let ctx = null

function tone(type, freq, start, length, volume, endFreq = freq) {
  const t = ctx.currentTime + start
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + length)
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length)
}

const SOUNDS = {
  // A dull knock, like a piece landing on a wooden board.
  move: () => tone('triangle', 260, 0, 0.09, 0.35, 110),
  capture: () => {
    tone('triangle', 340, 0, 0.06, 0.35, 150)
    tone('triangle', 220, 0.045, 0.1, 0.4, 90)
  },
  wrong: () => tone('sawtooth', 170, 0, 0.22, 0.12, 95),
  solved: () => {
    tone('sine', 523, 0.06, 0.16, 0.18)
    tone('sine', 784, 0.17, 0.3, 0.18)
  },
}

export function playSound(name) {
  if (!enabled) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    SOUNDS[name]()
  } catch {
    // Sound isn't available here — the app works the same without it
  }
}
