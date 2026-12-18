import { useEffect, useState } from 'react'
import { fetchGlobalStats } from '../lib/globalStats'

export default function GlobalStats() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    fetchGlobalStats()
      .then(setStats)
      .catch(() => setError(true))
  }, [])

  if (error) return null // fail quietly — this is a nice-to-have, not core functionality
  if (!stats) return null

  const accounts = Number(stats.total_accounts) || 0
  const solved = Number(stats.total_solved) || 0
  const missed = Number(stats.total_failed) || 0
  const attempts = solved + missed
  const solveRate = attempts > 0 ? Math.round((solved / attempts) * 100) : null
  const perPlayer = (n) => (accounts > 0 ? (n / accounts).toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—')

  const details = [
    ['Players', accounts.toLocaleString()],
    ['Total attempts', attempts.toLocaleString()],
    ['Solved', solved.toLocaleString()],
    ['Missed', missed.toLocaleString()],
    ['Solve rate', solveRate != null ? `${solveRate}%` : '—'],
    ['Solved per player', perPlayer(solved)],
    ['Attempts per player', perPlayer(attempts)],
  ]

  return (
    <section className="global-stats" aria-label="Community totals">
      <div className="filter-section-label">Community</div>
      <div className="global-stats-headline">
        <span className="global-stats-total">{solved.toLocaleString()}</span>
        <span>{solved === 1 ? 'puzzle' : 'puzzles'} solved together</span>
      </div>

      <dl className="global-stats-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
