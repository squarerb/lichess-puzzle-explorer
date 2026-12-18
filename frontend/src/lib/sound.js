// The moves are recordings of real pieces on a wooden board (public/sounds/README.txt).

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

// A note like a wooden xylophone bar: it starts at once and dies away quickly.
function bar(freq, start, volume) {
  const t = ctx.currentTime + start
  for (const [times, level, length] of [
    [1, 1, 0.45],
    [4, 0.25, 0.09],
  ]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = freq * times
    gain.gain.setValueAtTime(volume * level, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + length)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + length)
  }
}

// name -> decoded sound, or null if it couldn't be loaded
const files = {}

function load(name) {
  files[name] ??= fetch(`${import.meta.env.BASE_URL}sounds/${name}.wav`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
    .then((data) => ctx.decodeAudioData(data))
    .catch(() => null)
  return files[name]
}

const NAMES = ['move', 'capture']
// Later than this after the move, a sound is only confusing.
const TOO_LATE_MS = 400

async function playFile(name, speed, volume) {
  const asked = performance.now()
  const buffer = await load(name)
  if (!buffer || !enabled || performance.now() - asked > TOO_LATE_MS) return
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.playbackRate.value = speed
  gain.gain.value = volume
  source.buffer = buffer
  source.connect(gain).connect(ctx.destination)
  source.start()
}

// No two moves sound quite the same on a real board.
const vary = () => 0.96 + Math.random() * 0.08

const SOUNDS = {
  move: () => playFile('move', vary(), 0.9),
  capture: () => playFile('capture', vary(), 0.9),
  wrong: () => playFile('move', 0.55, 1), // slowed down, the same knock is a dull thud
  solved: () => {
    bar(523, 0.15, 0.22)
    bar(784, 0.27, 0.22)
  },
}

export function playSound(name) {
  if (!enabled) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    SOUNDS[name]()?.catch(() => {})
  } catch {
    // Sound isn't available here — the app works the same without it
  }
}

// Fetches the sounds ahead of the first move.
export function preloadSounds() {
  if (!enabled) return
  try {
    ctx ??= new AudioContext()
    NAMES.forEach(load)
  } catch {
    // as above
  }
}
