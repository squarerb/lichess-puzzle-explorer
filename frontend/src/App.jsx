import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Nav from './components/Nav'
import Week from './components/Week'
import Topics from './components/Topics'
import KingOfTheHill from './components/KingOfTheHill'
import RacingKings from './components/RacingKings'
import FilterPanel from './components/FilterPanel'
import PuzzleList from './components/PuzzleList'
import PuzzleBoard from './components/PuzzleBoard'
import PuzzleRush from './components/PuzzleRush'
import StatsPanel from './components/StatsPanel'
import AuthPanel from './components/AuthPanel'
import NewPassword from './components/NewPassword'
import Modal from './components/Modal'
import { getAllPuzzles, getPuzzlesNear, filterPuzzles, pickRandom, pickNearRating, getPuzzleById } from './lib/puzzleData'
import { dateKey, dailyStreak, getDailyPuzzle } from './lib/daily'
import { dueReviewIds, nextReviewDue, formatDueIn } from './lib/review'
import { loadStats, setSyncUser, syncNow } from './lib/stats'
import { useAuthSession } from './lib/useAuthSession'
import { emailLinkFailed } from './lib/supabaseClient'
import { getInitialTheme, applyTheme } from './lib/theme'
import { go, useKeepFocus, useRoute } from './lib/route'
import { themeLabel } from './lib/topics'
import { themeDescription } from './lib/themeGlossary'
import meta from './data/meta.json'

const MATCH_RATING_KEY = 'squarerb:match-rating'
// Puzzles seen this recently are skipped by "Next puzzle" when possible.
const RECENT_SKIP = 50

const NO_FILTERS = {
  themes: [],
  minRating: meta.ratingRange[0],
  maxRating: meta.ratingRange[1],
  search: '',
  opening: '',
}

const PAGE_TITLES = {
  daily: 'Daily puzzle',
  play: 'Play',
  ideas: 'Ideas',
  puzzles: 'Ideas',
  browse: 'Browse puzzles',
  puzzle: 'Puzzle',
  review: 'Review mistakes',
  rush: 'Puzzle Rush',
  race: 'Puzzle race',
  hill: 'King of the Hill',
  racing: 'Racing Kings',
  stats: 'Your stats',
}

function loadMatchRating() {
  try {
    return localStorage.getItem(MATCH_RATING_KEY) !== 'false'
  } catch {
    return true
  }
}

// Free-play pick: avoid the current and recently seen puzzles, and stay near
// the target rating when that option is on.
function pickFreePuzzle(pool, stats, currentId, matchRating, target) {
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

// Pages: browse (home), daily, play, play/<theme>, play/custom (whatever is set on the
// browse page), ideas, puzzle/<id>, review, rush, race/<code>, stats.
export default function App() {
  const [page = 'browse', arg] = useRoute()
  const [theme, setTheme] = useState(getInitialTheme)
  const [filters, setFilters] = useState(NO_FILTERS)
  const allPuzzles = useMemo(() => getAllPuzzles(), [])
  const [stats, setStats] = useState(loadStats)
  const [matchRating, setMatchRating] = useState(loadMatchRating)
  const [playPuzzle, setPlayPuzzle] = useState(null)
  const [reviewPuzzle, setReviewPuzzle] = useState(null)
  // Reordered only when the rating has moved by about a hundred, so the list
  // doesn't jump around after every puzzle.
  const ratingStep = Math.round(stats.rating / 100) * 100
  const ordered = useMemo(() => getPuzzlesNear(ratingStep), [ratingStep])
  const filtered = useMemo(() => filterPuzzles(ordered, filters), [ordered, filters])
  const solvedIds = useMemo(() => new Set(stats.history.filter((h) => h.result === 'solved').map((h) => h.id)), [stats.history])
  const { session, recovery, endRecovery } = useAuthSession()
  const userId = session?.user.id ?? null
  const [syncFailed, setSyncFailed] = useState(false)
  const [signInOpen, setSignInOpen] = useState(emailLinkFailed)
  const [linkFailed, setLinkFailed] = useState(emailLinkFailed)
  const mainRef = useRef(null)
  // Where "Next puzzle" leads from a single puzzle's page.
  const playFromRef = useRef('play')

  useKeepFocus()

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

  // ---- Play: one idea, the filters from Browse, or anything
  const playTheme = page === 'play' && meta.themes.includes(arg) ? arg : null
  const customTheme = page === 'play' && arg === 'custom' && filters.themes.length === 1 ? filters.themes[0] : null
  const ratedTheme = playTheme ?? customTheme
  const target = stats.themeRatings[ratedTheme] ?? stats.rating

  function pickPlayPuzzle(fresh, currentId, match = matchRating) {
    let pool = allPuzzles
    if (playTheme) pool = filterPuzzles(allPuzzles, { themes: [playTheme] })
    else if (arg === 'custom' && filtered.length > 0) pool = filtered
    return pickFreePuzzle(pool, fresh, currentId, match, fresh.themeRatings[ratedTheme] ?? fresh.rating)
  }

  // Arriving on a page. A layout effect, so the old puzzle never flashes up.
  useLayoutEffect(() => {
    const fresh = loadStats()
    setStats(fresh)
    if (page === 'play') {
      playFromRef.current = arg ? `play/${arg}` : 'play'
      setPlayPuzzle(pickPlayPuzzle(fresh, playPuzzle?.id))
    } else if (page === 'review') setReviewPuzzle(firstDueReview(fresh))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, arg])

  // Tell the browser tab and screen readers about the new page, and continue
  // from its top with Tab.
  const firstPage = useRef(true)
  useEffect(() => {
    const name = playTheme ? themeLabel(playTheme) : PAGE_TITLES[page]
    document.title = name ? `${name} | squarerb` : 'squarerb'
    if (firstPage.current) firstPage.current = false
    else mainRef.current?.focus({ preventScroll: true })
  }, [page, playTheme])

  function updateMatchRating(value) {
    setMatchRating(value)
    try {
      localStorage.setItem(MATCH_RATING_KEY, String(value))
    } catch {
      // localStorage unavailable — the setting just won't persist
    }
  }

  function closeSignIn() {
    setSignInOpen(false)
    setLinkFailed(false)
  }

  function openPuzzle(p) {
    go(`puzzle/${p.id}`)
  }

  function nextPlay() {
    const fresh = loadStats()
    setStats(fresh)
    setPlayPuzzle(pickPlayPuzzle(fresh, playPuzzle?.id))
  }

  function nextReview() {
    const fresh = loadStats()
    setStats(fresh)
    setReviewPuzzle(firstDueReview(fresh, reviewPuzzle?.id))
  }

  function practiceOpening(opening) {
    setFilters({ ...NO_FILTERS, opening })
    go('play/custom')
  }

  const nextDue = nextReviewDue(stats.review)
  const streak = dailyStreak(stats.daily)
  const dailyResult = stats.daily[today]
  const board = (puzzle, onNext, nextLabel = 'Next puzzle') => (
    <PuzzleBoard key={page} puzzle={puzzle} onNext={onNext} onSelectPuzzle={openPuzzle} onResult={setStats} nextLabel={nextLabel} autoNext={page !== 'daily'} />
  )

  const pages = {
    daily: () => (
      <>
        <div className="page-head daily-head">
          <div>
          <h1>Daily puzzle</h1>
          <p>
            {new Date(now).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}.{' '}
            {dailyResult === 'solved'
              ? `Solved${streak > 1 ? `, ${streak} days in a row` : ''}. There's a new one tomorrow.`
              : dailyResult === 'failed'
                ? "You missed it today, but you can still work it out. There's a new one tomorrow."
                : 'Everyone gets the same one.'}
          </p>
          </div>
          <Week daily={stats.daily} />
        </div>
        {board(dailyPuzzle, () => go('play'), 'Keep playing')}
      </>
    ),
    play: () => (
      <>
        <div className="page-head">
          <h1>{playTheme ? themeLabel(playTheme) : arg === 'custom' ? 'Your selection' : 'Play'}</h1>
          <p>
            {playTheme
              ? themeDescription(playTheme)
              : arg === 'custom'
                ? `Puzzles from the ${filtered.length.toLocaleString()} you picked.`
                : 'One puzzle after another, from every idea.'}
          </p>
          <label className="match-option">
            <input type="checkbox" checked={matchRating} onChange={(e) => updateMatchRating(e.target.checked)} />
            Keep them near my {ratedTheme && stats.themeRatings[ratedTheme] != null ? 'rating for this' : 'rating'} ({target})
          </label>
        </div>
        {playPuzzle && board(playPuzzle, nextPlay)}
      </>
    ),
    ideas: () => <Topics stats={stats} />,
    puzzles: () => <Topics stats={stats} />, // the old address of Ideas
    browse: () => (
      <>
        <div className="page-head">
          <h1>Browse puzzles</h1>
          <p>The ones closest to your rating come first.</p>
        </div>
        <section className="callout daily-card" aria-label="Daily puzzle">
          <div>
            <h2>Daily puzzle</h2>
            <p>
              {dailyResult === 'solved'
                ? `Solved${streak > 1 ? `, ${streak} days in a row` : ''}. There's a new one tomorrow.`
                : dailyResult === 'failed'
                  ? "You missed today's. There's a new one tomorrow."
                  : 'A new one every day, the same for everyone.'}
            </p>
          </div>
          <Week daily={stats.daily} />
          <a className={`btn${dailyResult ? ' btn-secondary' : ''}`} href="#/daily">
            {dailyResult ? 'See it again' : "Play today's puzzle"}
          </a>
        </section>
        <div className="all-layout">
          <FilterPanel filters={filters} setFilters={setFilters} resultCount={filtered.length} onClear={() => setFilters(NO_FILTERS)} />
          <PuzzleList
            puzzles={filtered}
            solvedIds={solvedIds}
            onSelect={(p) => {
              playFromRef.current = 'play/custom'
              openPuzzle(p)
            }}
          />
        </div>
      </>
    ),
    puzzle: () => {
      const puzzle = getPuzzleById(arg)
      if (!puzzle) return missing("That puzzle isn't here", 'It may have been replaced when the puzzles were last updated.')
      return (
        <>
          <div className="page-head">
            <h1>Puzzle {puzzle.id}</h1>
          </div>
          {board(puzzle, () => go(playFromRef.current))}
        </>
      )
    },
    review: () => (
      <>
        <div className="page-head">
          <h1>Review mistakes</h1>
          <p>Puzzles you missed come back here after a while, until they stick.</p>
        </div>
        {reviewPuzzle ? (
          board(reviewPuzzle, nextReview, dueCount > 0 ? `Next review (${dueCount})` : 'Finish review')
        ) : (
          <div className="empty-state">
            <h2 className="empty-state-title">All caught up</h2>
            <div>{nextDue ? `The next one comes back in ${formatDueIn(nextDue)}.` : "You haven't missed any puzzles yet."}</div>
            <a className="btn" style={{ marginTop: 16 }} href="#/play">
              Play some puzzles
            </a>
          </div>
        )}
      </>
    ),
    hill: () => <KingOfTheHill id={arg} />,
    racing: () => <RacingKings id={arg} />,
    rush: () => <PuzzleRush key="rush" stats={stats} onStatsChange={setStats} />,
    race: () => <PuzzleRush key={arg ?? 'none'} code={arg ?? 'none'} stats={stats} onStatsChange={setStats} />,
    stats: () => (
      <>
        <div className="page-head">
          <h1>Your stats</h1>
        </div>
        <StatsPanel
          stats={stats}
          setStats={setStats}
          session={session}
          syncFailed={syncFailed}
          dueCount={dueCount}
          onPracticeTheme={(t) => go(`play/${t}`)}
          onPracticeOpening={practiceOpening}
          onStartReview={() => go('review')}
        />
      </>
    ),
  }

  function missing(title, text) {
    return (
      <div className="empty-state">
        <h1 className="empty-state-title">{title}</h1>
        <div>{text}</div>
        <a className="btn" style={{ marginTop: 16 }} href="#/daily">
          Go to today's puzzle
        </a>
      </div>
    )
  }

  return (
    <div className="shell">
      <button className="skip-link" type="button" onClick={() => mainRef.current?.focus()}>
        Skip the menu
      </button>
      <Nav
        page={page}
        arg={arg}
        stats={stats}
        dueCount={dueCount}
        session={session}
        onSignIn={() => setSignInOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
      <main ref={mainRef} tabIndex={-1} className="page">
        {(pages[page] ?? (() => missing("There's no page here", 'The address may be wrong.')))()}
      </main>

      <Modal open={signInOpen} onClose={closeSignIn} title="Sign in">
        <AuthPanel session={session} linkFailed={linkFailed} />
      </Modal>
      <Modal open={recovery} onClose={endRecovery} title="Choose a new password">
        <NewPassword onDone={endRecovery} />
      </Modal>
    </div>
  )
}
