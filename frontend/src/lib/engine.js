// Stockfish, running in a worker. It's a 2 MB download, so it starts only
// when something first asks for it. See public/engine/README.txt.
const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`
const START_TIMEOUT_MS = 15000

let starting = null
let queue = Promise.resolve()

function start() {
  starting ??= new Promise((resolve, reject) => {
    const worker = new Worker(ENGINE_URL)
    const timer = setTimeout(() => reject(new Error('engine took too long to start')), START_TIMEOUT_MS)
    worker.onerror = () => reject(new Error('engine failed to load'))
    worker.onmessage = (e) => {
      if (e.data !== 'uciok') return
      clearTimeout(timer)
      resolve(worker)
    }
    worker.postMessage('uci')
  })
  // Try again next time, e.g. after a lost connection.
  starting.catch(() => {
    starting = null
  })
  return starting
}

// Reads one line of search output: { score, mate, pv }, from the point of view
// of the side to move. mate is the number of moves, negative when being mated.
export function parseInfo(line) {
  const m = /^info .*\bscore (cp|mate) (-?\d+)\b(?! (?:lower|upper)bound).* pv (.+)$/.exec(line)
  if (!m) return null
  const n = Number(m[2])
  return { score: m[1] === 'cp' ? n : null, mate: m[1] === 'mate' ? n : null, pv: m[3].trim().split(' ') }
}

// The engine's view of a position, after thinking for `ms`.
export function analyse(fen, ms) {
  const run = queue.then(start).then(
    (worker) =>
      new Promise((resolve, reject) => {
        let best = null
        const timer = setTimeout(() => {
          worker.terminate()
          starting = null
          reject(new Error('engine stopped answering'))
        }, ms + 5000)
        worker.onmessage = (e) => {
          const line = String(e.data)
          if (line.startsWith('info ')) best = parseInfo(line) ?? best
          else if (line.startsWith('bestmove')) {
            clearTimeout(timer)
            if (best) resolve(best)
            else reject(new Error('engine found nothing'))
          }
        }
        worker.postMessage(`position fen ${fen}`)
        worker.postMessage(`go movetime ${ms}`)
      })
  )
  queue = run.catch(() => {})
  return run
}
