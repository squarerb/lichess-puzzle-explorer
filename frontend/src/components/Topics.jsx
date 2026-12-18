import { getAllPuzzles, getThemeCounts } from '../lib/puzzleData'
import { TOPICS, themeLabel } from '../lib/topics'

export default function Topics({ stats }) {
  const counts = getThemeCounts()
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
            <p className="topic-count">Doesn't change your rating</p>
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
