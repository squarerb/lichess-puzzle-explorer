import { getAllPuzzles, getThemeCounts } from '../lib/puzzleData'
import variantCounts from '../data/variantCounts.json'
import { loadHillSolved } from '../lib/hill'
import { loadRacingSolved } from '../lib/racing'
import { TOPICS, themeLabel } from '../lib/topics'

export default function Topics({ stats }) {
  const counts = getThemeCounts()
  const hillSolved = loadHillSolved().size
  const racingSolved = loadRacingSolved().size
  return (
    <>
      <div className="page-head">
        <h1>Ideas</h1>
        <p>Pick one to practise. You'll get puzzles close to your rating.</p>
      </div>
      {TOPICS.map((group) => (
        <section key={group.title} className="topic-group">
          <h2>{group.title}</h2>
          <div className="topic-grid">
            {group.items.map(({ theme, icon, text }) => {
              const solved = stats.byTheme[theme]?.solved ?? 0
              return (
                <a key={theme} className="topic-card" href={`#/play/${theme}`}>
                  <span className="topic-icon" aria-hidden="true">
                    {icon}
                    {'\uFE0E'}
                  </span>
                  <h3>{themeLabel(theme)}</h3>
                  <p>{text}</p>
                  <p className="topic-count">
                    {solved > 0 && <strong>{solved.toLocaleString()} solved, </strong>}
                    {(counts.get(theme) ?? 0).toLocaleString()} puzzles
                  </p>
                </a>
              )
            })}
          </div>
        </section>
      ))}
      <section className="topic-group">
        <h2>Something different</h2>
        <div className="topic-grid">
          <a className="topic-card" href="#/hill">
            <span className="topic-icon" aria-hidden="true">
              ♚{'\uFE0E'}
            </span>
            <h3>King of the Hill</h3>
            <p>A different kind of chess. March your king to the centre to win.</p>
            <p className="topic-count">
              {hillSolved > 0 && <strong>{hillSolved.toLocaleString()} solved, </strong>}
              {variantCounts.hill.toLocaleString()} puzzles, no rating
            </p>
          </a>
          <a className="topic-card" href="#/racing">
            <span className="topic-icon" aria-hidden="true">
              ♔{'\uFE0E'}
            </span>
            <h3>Racing Kings</h3>
            <p>Be the first to get your king to the far side. No checks allowed.</p>
            <p className="topic-count">
              {racingSolved > 0 && <strong>{racingSolved.toLocaleString()} solved, </strong>}
              {variantCounts.racing.toLocaleString()} puzzles, no rating
            </p>
          </a>
        </div>
      </section>
      <div className="callout">
        <div>
          <h2>Looking for something else?</h2>
          <p>Search and filter all {getAllPuzzles().length.toLocaleString()} puzzles by rating, opening or any idea.</p>
        </div>
        <a className="btn btn-secondary" href="#/browse">
          Browse puzzles
        </a>
      </div>
    </>
  )
}
