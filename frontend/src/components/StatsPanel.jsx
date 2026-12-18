import { useRef, useState } from 'react'
import { exportStats, importStats, resetStats } from '../lib/stats'
import AuthPanel from './AuthPanel'
import GlobalStats from './GlobalStats'
import RatingChart from './RatingChart'
import BreakdownStats from './BreakdownStats'
import { themeDescription } from '../lib/themeGlossary'
import { openingName } from '../lib/puzzleData'
import { dailyStreak } from '../lib/daily'
import { themeLabel } from '../lib/topics'
import { formatDueIn, nextReviewDue } from '../lib/review'

export default function StatsPanel({ stats, setStats, session, syncFailed, dueCount, onPracticeTheme, onPracticeOpening, onStartReview }) {
  const fileInputRef = useRef(null)
  const [importError, setImportError] = useState('')

  const accuracy = stats.solved + stats.failed > 0 ? Math.round((stats.solved / (stats.solved + stats.failed)) * 100) : 0

  const reviewTotal = Object.keys(stats.review ?? {}).length
  const nextDue = nextReviewDue(stats.review)

  const recentHistory = stats.history.slice(0, 30)

  async function handleImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const updated = await importStats(file)
      setStats(updated)
      setImportError('')
    } catch {
      setImportError('Could not read that file — is it a squarerb stats export?')
    }
    e.target.value = ''
  }

  return (
    <div className="stats-layout">
      <div className="stats-main">
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value">{stats.rating}</div>
            <div className="stat-label">Rating</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{dailyStreak(stats.daily)}</div>
            <div className="stat-label">Daily streak</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.solved}</div>
            <div className="stat-label">Solved</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.failed}</div>
            <div className="stat-label">Missed</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{accuracy}%</div>
            <div className="stat-label">Accuracy</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.hintsUsed || 0}</div>
            <div className="stat-label">Hints used</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.fastestSolveMs != null ? `${(stats.fastestSolveMs / 1000).toFixed(1)}s` : '—'}</div>
            <div className="stat-label">Fastest solve</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.rushBest || '—'}</div>
            <div className="stat-label">Rush best</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.currentStreak}</div>
            <div className="stat-label">Current streak</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.bestStreak}</div>
            <div className="stat-label">Best streak</div>
          </div>
        </div>

        <RatingChart stats={stats} />

        {reviewTotal > 0 && (
          <div className="focus-card review-card">
            <div>
              <div className="focus-card-label">Mistakes to review</div>
              <div className="focus-card-theme">
                {dueCount > 0
                  ? `${dueCount} due now · ${reviewTotal} in the queue`
                  : `${reviewTotal} in the queue · next due in ${formatDueIn(nextDue)}`}
              </div>
            </div>
            <button className="btn" type="button" onClick={onStartReview} disabled={dueCount === 0}>
              Start review
            </button>
          </div>
        )}

        <h2 className="filter-section-label">Recent form</h2>
        <div className="streak-tray" role="img" aria-label={`Last ${recentHistory.length} puzzles, ${recentHistory.filter((h) => h.result === 'solved').length} solved`}>
          {recentHistory.length === 0 && <span style={{ color: 'var(--ivory-dim)' }}>No puzzles solved yet.</span>}
          {recentHistory
            .slice()
            .reverse()
            .map((h, i) => (
              <div key={i} className={`streak-pip ${h.result === 'solved' ? 'solved' : 'failed'}`} title={`${h.id} · ${h.rating}`} />
            ))}
        </div>

        <div style={{ marginTop: 24 }}>
          <BreakdownStats
            title="By idea"
            label={themeLabel}
            counts={stats.byTheme}
            ratings={stats.themeRatings}
            overallRating={stats.rating}
            describe={themeDescription}
            onPractice={onPracticeTheme}
          />
        </div>

        <div style={{ marginTop: 24 }}>
          <BreakdownStats
            title="By opening"
            counts={stats.byOpening}
            overallRating={stats.rating}
            label={openingName}
            onPractice={onPracticeOpening}
          />
        </div>

        <div className="btn-row" style={{ marginTop: 24 }}>
          <button className="btn btn-secondary" onClick={exportStats} type="button">
            Export stats
          </button>
          <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} type="button">
            Import stats
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              const message = session
                ? 'Reset all your stats, on this device and in your account? This cannot be undone.'
                : 'Reset all your stats on this device? This cannot be undone.'
              if (confirm(message)) setStats(resetStats())
            }}
            type="button"
          >
            Reset
          </button>
          <input ref={fileInputRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={handleImport} />
        </div>
        {importError && <div style={{ color: 'var(--ember-bright)', marginTop: 8, fontSize: '0.85rem' }}>{importError}</div>}

        <p style={{ color: 'var(--ivory-dim)', fontSize: '0.8rem', marginTop: 20, maxWidth: 480 }}>
          {session && syncFailed
            ? "Couldn't reach your account, so recent progress is saved on this device only. It will sync when the connection is back."
            : session
            ? "Your stats sync automatically to your account. Export/Import here are just for a manual backup, if you'd like one."
            : 'Stats are stored in this browser only (no account, no server). Use export/import to move them to another device or back them up.'}
        </p>
      </div>

      <aside className="stats-sidebar">
        <AuthPanel session={session} />
        <GlobalStats />
      </aside>
    </div>
  )
}
