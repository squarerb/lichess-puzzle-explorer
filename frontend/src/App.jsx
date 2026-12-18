import { useEffect, useMemo, useState } from 'react'
import FilterPanel from './components/FilterPanel'
import PuzzleList from './components/PuzzleList'
import PuzzleBoard from './components/PuzzleBoard'
import StatsPanel from './components/StatsPanel'
import BackgroundPieces from './components/BackgroundPieces'
import AuthStatus from './components/AuthStatus'
import AuthPanel from './components/AuthPanel'
import NewPassword from './components/NewPassword'
import Modal from './components/Modal'
import ThemeToggle from './components/ThemeToggle'
import SoundToggle from './components/SoundToggle'
import WelcomeBanner from './components/WelcomeBanner'
import TrainingBar from './components/TrainingBar'
import PuzzleRush from './components/PuzzleRush'
import { getAllPuzzles, filterPuzzles, pickRandom, pickNearRating, getPuzzleById } from './lib/puzzleData'
import { dateKey, getDailyPuzzle } from './lib/daily'
import { dueReviewIds, nextReviewDue, formatDueIn } from './lib/review'
import { loadStats, setSyncUser, syncNow } from './lib/stats'
import { useAuthSession } from './lib/useAuthSession'
import { emailLinkFailed } from './lib/supabaseClient'
import { getInitialTheme, applyTheme } from './lib/theme'
import meta from './data/meta.json'

const TABS = ['Browse', 'Solve', 'Stats']
const MATCH_RATING_KEY = 'squarerb:match-rating'
// Puzzles seen this recently are skipped by "Next puzzle" when possible.
const RECENT_SKIP = 50

function loadMatchRating() {
  try {
    return localStorage.getItem(MATCH_RATING_KEY) !== 'false'
  } catch {
    return true
  }
}

// Free-play pick: avoid the current and recently seen puzzles, and stay near
// the player's rating when that option is on.
// The rating to aim at: the theme's own rating when exactly one theme is
// being practised and has one, otherwise the overall rating.
function targetRating(stats, filters) {
  if (filters?.themes?.length === 1) return stats.themeRatings?.[filters.themes[0]] ?? stats.rating
  return stats.rating
}

function pickFreePuzzle(pool, stats, currentId, matchRating, target = stats.rating) {
  const recent = new Set(stats.history.slice(0, RECENT_SKIP).map((h) => h.id))
  if (currentId) recent.add(currentId)
  let candidates = pool.filter((p) => !recent.has(p.id))
  if (candidates.length === 0) candidates = pool.filter((p) => p.id !== currentId)
  if (candidates.length === 0) candidates = pool
  return matchRating ? pickNearRating(candidates, target) : pickRandom(candidates)
}

function firstDueReview(stats, excludeId) {
  const id = dueReviewIds(stats.review).find((x) => x !== excludeId && getPuzzleById(x))
  return id ? getPuzzleById(id) : null
}

export default function App() {
  const [tab, setTab] = useState('Browse')
  const [theme, setTheme] = useState(getInitialTheme)
  const [filters, setFilters] = useState({
    themes: [],
    minRating: meta.ratingRange[0],
    maxRating: meta.ratingRange[1],
    search: '',
    opening: '',
  })
  const allPuzzles = useMemo(() => getAllPuzzles(), [])
  const [stats, setStats] = useState(loadStats)
  const [matchRating, setMatchRating] = useState(loadMatchRating)
  const [activePuzzle, setActivePuzzle] = useState(() => pickFreePuzzle(allPuzzles, stats, null, matchRating))
  const [mode, setMode] = useState('free') // free | daily | review
  const filtered = useMemo(() => filterPuzzles(allPuzzles, filters), [allPuzzles, filters])
  const { session, recovery, endRecovery } = useAuthSession()
  const userId = session?.user.id ?? null
  const [syncFailed, setSyncFailed] = useState(false)
  const [signInOpen, setSignInOpen] = useState(emailLinkFailed)
  const [linkFailed, setLinkFailed] = useState(emailLinkFailed)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // Close the sign-in popup automatically once sign-in actually succeeds.
  useEffect(() => {
    if (session) setSignInOpen(false)
  }, [session])

  // Cloud sync lives in this top-level component, which stays mounted the
  // whole time. Keyed on the user id, because the session object is replaced
  // on every token refresh.
  useEffect(() => {
    setSyncFailed(false)
    if (!userId) {
      setSyncUser(null)
      return
    }
    setSyncUser(userId, ({ ok, stats: synced }) => {
      setSyncFailed(!ok)
      setStats(synced)
    })
    syncNow()
    window.addEventListener('online', syncNow)
    return () => {
      window.removeEventListener('online', syncNow)
      setSyncUser(null)
    }
  }, [userId])

  // Review items fall due over time, so re-check every 30s while open.
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  // Ignore ids no longer in the dataset (e.g. after a data rebuild).
  const dueCount = useMemo(() => dueReviewIds(stats.review, now).filter((id) => getPuzzleById(id)).length, [stats.review, now])
  const today = dateKey(new Date(now))
  const dailyPuzzle = useMemo(() => getDailyPuzzle(today), [today])

  function closeSignIn() {
    setSignInOpen(false)
    setLinkFailed(false)
  }

  function updateMatchRating(value) {
    setMatchRating(value)
    try {
      localStorage.setItem(MATCH_RATING_KEY, String(value))
    } catch {
      // localStorage unavailable — the setting just won't persist
    }
  }

  function openPuzzle(p) {
    setMode('free')
    setActivePuzzle(p)
    setTab('Solve')
  }

  function changeMode(next) {
    const fresh = loadStats()
    setStats(fresh)
    setMode(next)
    if (next === 'daily') setActivePuzzle(dailyPuzzle)
    else if (next === 'review') setActivePuzzle(firstDueReview(fresh))
    else if (next === 'free')
      setActivePuzzle(
        pickFreePuzzle(filtered.length > 0 ? filtered : allPuzzles, fresh, null, matchRating, targetRating(fresh, filters))
      )
  }

  function nextPuzzle() {
    const fresh = loadStats()
    setStats(fresh)
    if (mode === 'review') {
      setActivePuzzle(firstDueReview(fresh, activePuzzle?.id))
      return
    }
    // After the daily puzzle, carry on in free play.
    if (mode === 'daily') setMode('free')
    const pool = filtered.length > 0 ? filtered : allPuzzles
    setActivePuzzle(pickFreePuzzle(pool, fresh, activePuzzle?.id, matchRating, targetRating(fresh, filters)))
  }

  // "Practice" from the Stats page: filter to that theme or opening and
  // start solving, aimed at the player's rating for it.
  function practice({ theme = null, opening = '' }) {
    const newFilters = {
      themes: theme ? [theme] : [],
      search: '',
      opening,
      minRating: meta.ratingRange[0],
      maxRating: meta.ratingRange[1],
    }
    setFilters(newFilters)
    const pool = filterPuzzles(allPuzzles, newFilters)
    const fresh = loadStats()
    setStats(fresh)
    setMode('free')
    setActivePuzzle(
      pickFreePuzzle(pool.length > 0 ? pool : allPuzzles, fresh, activePuzzle?.id, matchRating, targetRating(fresh, newFilters))
    )
    setTab('Solve')
  }

  function startReview() {
    setTab('Solve')
    changeMode('review')
  }

  const reviewDone = mode === 'review' && !activePuzzle
  const nextDue = nextReviewDue(stats.review)

  return (
    <div className="app">
      <BackgroundPieces />
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">squarerb</span>
          <span className="brand-tag">Lichess Puzzle Explorer</span>
        </div>
        <div className="header-right">
          <nav className="nav-tabs">
            {TABS.map((t) => (
              <button
                key={t}
                className={`nav-tab${tab === t ? ' active' : ''}`}
                onClick={() => {
                  setTab(t)
                  if (t === 'Stats') setStats(loadStats())
                }}
                type="button"
              >
                {t}
              </button>
            ))}
          </nav>
          <AuthStatus session={session} onSignInClick={() => setSignInOpen(true)} />
          <SoundToggle />
          <ThemeToggle theme={theme} onToggle={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} />
        </div>
      </header>

      <Modal open={signInOpen} onClose={closeSignIn} title="Sign in">
        <AuthPanel session={session} linkFailed={linkFailed} />
      </Modal>

      <Modal open={recovery} onClose={endRecovery} title="Choose a new password">
        <NewPassword onDone={endRecovery} />
      </Modal>

      <div className="app-body">
        {tab === 'Browse' && (
          <>
            <WelcomeBanner />
            <FilterPanel filters={filters} setFilters={setFilters} resultCount={filtered.length} />
            <PuzzleList puzzles={filtered} onSelect={openPuzzle} />
          </>
        )}

        {tab === 'Solve' && (
          <div style={{ gridColumn: '1 / -1' }}>
            <TrainingBar
              mode={mode}
              onModeChange={changeMode}
              stats={stats}
              dueCount={dueCount}
              dailyResult={stats.daily?.[today]}
              matchRating={matchRating}
              onMatchRatingChange={updateMatchRating}
              target={targetRating(stats, filters)}
              targetTheme={filters.themes.length === 1 && stats.themeRatings?.[filters.themes[0]] != null ? filters.themes[0] : null}
            />
            {mode === 'rush' ? (
              <PuzzleRush stats={stats} onStatsChange={setStats} onOpenPuzzle={openPuzzle} />
            ) : reviewDone ? (
              <div className="empty-state">
                <div className="empty-state-title">All caught up</div>
                <div>
                  {nextDue
                    ? `No missed puzzles are due right now. The next one comes back in ${formatDueIn(nextDue)}.`
                    : 'Puzzles you miss come back here for review, spaced out over the following days.'}
                </div>
                <button className="btn" style={{ marginTop: 16 }} onClick={() => changeMode('free')} type="button">
                  Back to free play
                </button>
              </div>
            ) : (
              <PuzzleBoard
                puzzle={activePuzzle}
                onNext={nextPuzzle}
                onSelectPuzzle={openPuzzle}
                onResult={setStats}
                nextLabel={mode === 'review' ? (dueCount > 0 ? `Next review (${dueCount})` : 'Finish review') : 'Next puzzle'}
              />
            )}
          </div>
        )}

        {tab === 'Stats' && (
          <div style={{ gridColumn: '1 / -1' }}>
            <StatsPanel
              stats={stats}
              setStats={setStats}
              session={session}
              syncFailed={syncFailed}
              dueCount={dueCount}
              onPracticeTheme={(theme) => practice({ theme })}
              onPracticeOpening={(opening) => practice({ opening })}
              onStartReview={startReview}
            />
          </div>
        )}
      </div>
    </div>
  )
}
