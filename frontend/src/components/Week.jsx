import { dateKey } from '../lib/daily'

// The last seven daily puzzles, as a row of board squares.
export default function Week({ daily }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return { key: dateKey(d), letter: d.toLocaleDateString('en', { weekday: 'narrow' }) }
  })
  const count = (result) => days.filter((d) => daily[d.key] === result).length

  return (
    <div className="week" role="img" aria-label={`Last 7 daily puzzles: ${count('solved')} solved, ${count('failed')} missed`}>
      {days.map((d) => (
        <span key={d.key} data-result={daily[d.key]}>
          {d.letter}
        </span>
      ))}
    </div>
  )
}
