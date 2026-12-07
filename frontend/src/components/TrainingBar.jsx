import { dailyStreak } from '../lib/daily'

// Mode switcher above the board: free play (filters + optional rating
// matching), today's daily puzzle, and the mistake-review queue.
export default function TrainingBar({
  mode,
  onModeChange,
  stats,
  dueCount,
  dailyResult,
  matchRating,
  onMatchRatingChange,
  target,
  targetTheme,
}) {
  const streak = dailyStreak(stats.daily)

  return (
    <div className="training-bar">
      <div className="training-modes" role="tablist" aria-label="Training mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'free'}
          className={`training-mode${mode === 'free' ? ' active' : ''}`}
          onClick={() => onModeChange('free')}
        >
          Free play
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'daily'}
          className={`training-mode${mode === 'daily' ? ' active' : ''}`}
          onClick={() => onModeChange('daily')}
        >
          Daily puzzle
          {dailyResult === 'solved' && <span className="training-badge good">✓</span>}
          {dailyResult === 'failed' && <span className="training-badge">done</span>}
          {streak > 0 && <span className="training-badge">{streak}d streak</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'review'}
          className={`training-mode${mode === 'review' ? ' active' : ''}`}
          onClick={() => onModeChange('review')}
        >
          Review mistakes
          {dueCount > 0 && <span className="training-badge warn">{dueCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'rush'}
          className={`training-mode${mode === 'rush' ? ' active' : ''}`}
          onClick={() => onModeChange('rush')}
        >
          Puzzle Rush
          {stats.rushBest > 0 && <span className="training-badge">best {stats.rushBest}</span>}
        </button>
      </div>

      {mode === 'free' && (
        <label className="training-option">
          <input type="checkbox" checked={matchRating} onChange={(e) => onMatchRatingChange(e.target.checked)} />
          Match my {targetTheme ? `${targetTheme} ` : ''}rating ({target})
        </label>
      )}
    </div>
  )
}
