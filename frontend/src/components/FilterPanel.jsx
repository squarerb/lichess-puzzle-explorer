import { useEffect, useRef, useState } from 'react'
import meta from '../data/meta.json'
import { getOpeningFamilies, openingName } from '../lib/puzzleData'
import { TOPICS, themeLabel } from '../lib/topics'

const DEBOUNCE_MS = 120

// Plain-language difficulty bands for people who don't think in Lichess
// puzzle rating numbers. Ranges are approximate but line up roughly with
// how Lichess itself buckets puzzle difficulty.
const DIFFICULTY_PRESETS = [
  { label: 'Beginner', min: 400, max: 1200 },
  { label: 'Medium', min: 1200, max: 1800 },
  { label: 'Hard', min: 1800, max: 2400 },
  { label: 'Expert', min: 2400, max: 3200 },
]

// The everyday ideas first, then the rest by name.
const COMMON = TOPICS.flatMap((g) => g.items.map((i) => i.theme))
const THEMES = [
  ...COMMON,
  ...meta.themes.filter((t) => !COMMON.includes(t)).sort((a, b) => themeLabel(a).localeCompare(themeLabel(b))),
]
const SHOWN = 12

export default function FilterPanel({ filters, setFilters, resultCount, onClear }) {
  const [dbMin, dbMax] = meta.ratingRange
  const debounceRef = useRef(null)
  const [showAll, setShowAll] = useState(false)

  // Local, instantly-updating slider values — dragging updates these
  // immediately so the handle/number feel responsive. The actual filter
  // state (which triggers re-filtering + re-rendering the puzzle grid)
  // only updates after a short pause, so a full drag doesn't re-filter
  // thousands of puzzles on every pixel of movement.
  const [localMin, setLocalMin] = useState(filters.minRating)
  const [localMax, setLocalMax] = useState(filters.maxRating)

  useEffect(() => {
    setLocalMin(filters.minRating)
    setLocalMax(filters.maxRating)
  }, [filters.minRating, filters.maxRating])

  function commitRange(min, max) {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setFilters((f) => ({ ...f, minRating: min, maxRating: max }))
    }, DEBOUNCE_MS)
  }

  function onMinChange(e) {
    const val = Math.min(Number(e.target.value), localMax)
    setLocalMin(val)
    commitRange(val, localMax)
  }

  function onMaxChange(e) {
    const val = Math.max(Number(e.target.value), localMin)
    setLocalMax(val)
    commitRange(localMin, val)
  }

  function applyPreset(preset) {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setLocalMin(preset.min)
    setLocalMax(preset.max)
    setFilters((f) => ({ ...f, minRating: preset.min, maxRating: preset.max }))
  }

  const activePreset = DIFFICULTY_PRESETS.find((p) => p.min === localMin && p.max === localMax)

  const toggleTheme = (theme) => {
    setFilters((f) => ({
      ...f,
      themes: f.themes.includes(theme)
        ? f.themes.filter((t) => t !== theme)
        : [...f.themes, theme],
    }))
  }

  return (
    <div className="filter-panel" role="search" aria-label="Filter puzzles">
      <div>
        <label className="filter-section-label" htmlFor="puzzle-search">
          Search
        </label>
        <input
          id="puzzle-search"
          type="text"
          placeholder="Idea, opening or puzzle number"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        />
      </div>

      <div>
        <h2 className="filter-section-label">Difficulty</h2>
        <div className="difficulty-preset-list">
          {DIFFICULTY_PRESETS.map((preset) => (
            <button
              key={preset.label}
              className={`difficulty-preset${activePreset?.label === preset.label ? ' selected' : ''}`}
              aria-pressed={activePreset?.label === preset.label}
              onClick={() => applyPreset(preset)}
              type="button"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="filter-section-label">Rating</h2>
        <div className="rating-range-display">
          {localMin} to {localMax}
        </div>
        <input type="range" aria-label="Lowest rating" min={dbMin} max={dbMax} value={localMin} onChange={onMinChange} />
        <input type="range" aria-label="Highest rating" min={dbMin} max={dbMax} value={localMax} onChange={onMaxChange} />
      </div>

      <div>
        <label className="filter-section-label" htmlFor="opening-filter">
          Opening
        </label>
        <select
          id="opening-filter"
          className="filter-select"
          value={filters.opening}
          onChange={(e) => setFilters((f) => ({ ...f, opening: e.target.value }))}
        >
          <option value="">Any opening</option>
          {getOpeningFamilies().map(({ tag, count }) => (
            <option key={tag} value={tag}>
              {openingName(tag)} ({count})
            </option>
          ))}
        </select>
      </div>

      <div>
        <h2 className="filter-section-label">Ideas</h2>
        <div className="theme-chip-list">
          {THEMES.filter((t, i) => showAll || i < SHOWN || filters.themes.includes(t)).map((theme) => (
            <button
              key={theme}
              className={`theme-chip${filters.themes.includes(theme) ? ' selected' : ''}`}
              aria-pressed={filters.themes.includes(theme)}
              onClick={() => toggleTheme(theme)}
              type="button"
            >
              {themeLabel(theme)}
            </button>
          ))}
        </div>
        <button className="auth-link" style={{ marginTop: 12 }} onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} type="button">
          {showAll ? 'Show fewer ideas' : `Show all ${THEMES.length} ideas`}
        </button>
      </div>

      <div className="filter-foot">
        <p className="filter-count" role="status">
          {resultCount.toLocaleString()} {resultCount === 1 ? 'puzzle matches' : 'puzzles match'}
        </p>
        {resultCount > 0 && (
          <a className="btn" href="#/play/custom">
            Play these
          </a>
        )}
        <button className="auth-link" onClick={onClear} type="button">
          Clear everything
        </button>
      </div>
    </div>
  )
}
