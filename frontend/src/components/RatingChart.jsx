import { useEffect, useMemo, useRef, useState } from 'react'

const HEIGHT = 220
const PAD = { top: 16, right: 56, bottom: 28, left: 44 }

function niceTicks(min, max, count = 4) {
  const span = Math.max(max - min, 50)
  const rawStep = span / count
  const step = [25, 50, 100, 200, 250, 500].find((s) => s >= rawStep) ?? 500
  const start = Math.floor(min / step) * step
  const end = Math.ceil(max / step) * step
  const ticks = []
  for (let v = start; v <= end; v += step) ticks.push(v)
  return ticks
}

function formatDay(d) {
  return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// Rating over time, single series. Two views: per puzzle (from the capped
// history) and per day (from the long-term daily series).
export default function RatingChart({ stats }) {
  const recentPoints = useMemo(
    () =>
      stats.history
        .filter((h) => h.ratingAfter != null)
        .slice()
        .reverse()
        .map((h, i) => ({ x: i, r: h.ratingAfter, label: `Puzzle ${i + 1} · ${new Date(h.ts).toLocaleDateString()}` })),
    [stats.history]
  )
  const dailyPoints = useMemo(
    () =>
      (stats.ratingHistory ?? []).map((p) => ({
        x: new Date(`${p.d}T00:00:00`).getTime(),
        r: p.r,
        label: formatDay(p.d),
      })),
    [stats.ratingHistory]
  )

  const [view, setView] = useState(null)
  const activeView = view ?? (dailyPoints.length >= 2 ? 'daily' : 'recent')
  const points = activeView === 'daily' ? dailyPoints : recentPoints

  const wrapRef = useRef(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    if (!wrapRef.current) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(wrapRef.current)
    return () => ro.disconnect()
  }, [])

  const [hoverIndex, setHoverIndex] = useState(null)
  const [showTable, setShowTable] = useState(false)

  const header = (
    <div className="chart-header">
      <h2 className="filter-section-label" style={{ marginBottom: 0 }}>
        Rating over time
      </h2>
      <div className="segmented" role="group" aria-label="Chart range">
        <button type="button" className={activeView === 'recent' ? 'active' : ''} aria-pressed={activeView === 'recent'} onClick={() => setView('recent')}>
          Per puzzle
        </button>
        <button type="button" className={activeView === 'daily' ? 'active' : ''} aria-pressed={activeView === 'daily'} onClick={() => setView('daily')}>
          Per day
        </button>
      </div>
    </div>
  )

  if (points.length < 2) {
    return (
      <div className="chart-card" ref={wrapRef}>
        {header}
        <div className="chart-empty">
          {activeView === 'daily'
            ? 'Solve puzzles on at least two different days to see your daily rating trend.'
            : 'Solve a couple of puzzles (without hints) to see your rating move.'}
        </div>
      </div>
    )
  }

  const innerW = Math.max(width - PAD.left - PAD.right, 50)
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const xs = points.map((p) => p.x)
  const rs = points.map((p) => p.r)
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const ticks = niceTicks(Math.min(...rs), Math.max(...rs))
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const sx = (x) => PAD.left + (xMax === xMin ? innerW / 2 : ((x - xMin) / (xMax - xMin)) * innerW)
  const sy = (r) => PAD.top + innerH - ((r - yMin) / (yMax - yMin || 1)) * innerH
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.r).toFixed(1)}`).join(' ')
  const last = points[points.length - 1]
  const first = points[0]
  const hovered = hoverIndex != null ? points[hoverIndex] : null

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    let bestDist = Infinity
    points.forEach((p, i) => {
      const d = Math.abs(sx(p.x) - px)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    })
    setHoverIndex(best)
  }

  return (
    <div className="chart-card" ref={wrapRef}>
      {header}
      <div className="chart-plot">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Rating from ${first.r} to ${last.r}`}
          onMouseMove={onMove}
          onMouseLeave={() => setHoverIndex(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + innerW} y1={sy(t)} y2={sy(t)} className="chart-grid" />
              <text x={PAD.left - 8} y={sy(t)} className="chart-axis-label" textAnchor="end" dominantBaseline="middle">
                {t}
              </text>
            </g>
          ))}
          <text x={PAD.left} y={HEIGHT - 8} className="chart-axis-label">
            {activeView === 'daily' ? formatDay(stats.ratingHistory[0].d) : 'oldest'}
          </text>
          <text x={PAD.left + innerW} y={HEIGHT - 8} className="chart-axis-label" textAnchor="end">
            {activeView === 'daily' ? formatDay(stats.ratingHistory[stats.ratingHistory.length - 1].d) : 'latest'}
          </text>

          <path d={path} className="chart-line" />

          {/* Direct label on the latest point only */}
          <circle cx={sx(last.x)} cy={sy(last.r)} r={4} className="chart-dot" />
          <text x={sx(last.x) + 8} y={sy(last.r)} className="chart-value-label" dominantBaseline="middle">
            {last.r}
          </text>

          {hovered && (
            <g>
              <line x1={sx(hovered.x)} x2={sx(hovered.x)} y1={PAD.top} y2={PAD.top + innerH} className="chart-crosshair" />
              <circle cx={sx(hovered.x)} cy={sy(hovered.r)} r={5} className="chart-dot chart-dot-hover" />
            </g>
          )}
        </svg>
        {hovered && (
          <div
            className="chart-tooltip"
            style={{
              left: Math.min(Math.max(sx(hovered.x), 70), width - 70),
              top: Math.max(sy(hovered.r) - 52, 0),
            }}
          >
            <div className="chart-tooltip-value">{hovered.r}</div>
            <div className="chart-tooltip-label">{hovered.label}</div>
          </div>
        )}
      </div>

      <button type="button" className="auth-link" onClick={() => setShowTable((v) => !v)}>
        {showTable ? 'Hide data' : 'View as table'}
      </button>
      {showTable && (
        <div className="chart-table-wrap">
          <table className="chart-table">
            <thead>
              <tr>
                <th>{activeView === 'daily' ? 'Day' : 'Puzzle'}</th>
                <th>Rating</th>
              </tr>
            </thead>
            <tbody>
              {points
                .slice()
                .reverse()
                .map((p) => (
                  <tr key={p.x}>
                    <td>{p.label}</td>
                    <td>{p.r}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
