import AuthStatus from './AuthStatus'
import SoundToggle from './SoundToggle'
import ThemeToggle from './ThemeToggle'

// 24px line icons, one path each.
const ICONS = {
  browse: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.5 4.5',
  play: 'M8 5l11 7-11 7z',
  ideas: 'M4 4.5h6.5V11H4zM13.5 4.5H20V11h-6.5zM4 14h6.5v6.5H4zM13.5 14H20v6.5h-6.5z',
  review: 'M4 8h11.5a4 4 0 010 8H4M7 5L4 8l3 3',
  stats: 'M5 20v-7M12 20V4M19 20v-11',
  rush: 'M13 3L5 14h6l-1 7 8-11h-6z',
}

const Icon = ({ name }) => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)

// The same pawn as the tab icon.
export const Brand = () => (
  <span className="brand">
    <svg className="brand-pawn" viewBox="14 9 36 46" width="22" height="28" fill="currentColor" aria-hidden="true">
      <circle cx="32" cy="19" r="9" />
      <rect x="21" y="27" width="22" height="5" rx="2.5" />
      <path d="M27 32h10c0 8 3 12 7 16H20c4-4 7-8 7-16z" />
      <rect x="15" y="47" width="34" height="7" rx="3" />
    </svg>
    <span className="brand-mark">squarerb</span>
  </span>
)

// Pages that belong to a menu entry without being one themselves.
const PARENT = { daily: 'browse', puzzle: 'browse', puzzles: 'ideas', hill: 'ideas', racing: 'ideas', race: 'rush' }

// The bar at the top. On narrow screens its links become a tab bar at the
// bottom, within reach of a thumb.
export default function Nav({ page, arg, stats, dueCount, session, onSignIn, theme, onToggleTheme }) {
  const current = page === 'play' && arg ? (arg === 'custom' ? 'browse' : 'ideas') : PARENT[page] ?? page

  const link = (name, label, extra) => (
    <a className="nav-link" href={`#/${name}`} aria-current={current === name ? 'page' : undefined}>
      <Icon name={name} />
      <span>{label}</span>
      {extra}
    </a>
  )

  return (
    <header className="nav">
      <a className="brand-link" href="#/browse" aria-label="squarerb, home">
        <Brand />
      </a>
      <nav className="nav-links" aria-label="Main">
        {link('browse', 'Browse')}
        {link('play', 'Play')}
        {link('ideas', 'Ideas')}
        {link('review', 'Review', dueCount > 0 && <b className="nav-count" role="img" aria-label={`${dueCount} due`}>{dueCount}</b>)}
        {link('rush', 'Rush')}
        {link('stats', 'Stats')}
      </nav>
      <div className="nav-tools">
        <a className="nav-rating" href="#/stats" aria-label={`Rating ${stats.rating}, see your stats`}>
          <span className="nav-rating-label">Rating</span> {stats.rating}
        </a>
        <SoundToggle />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <AuthStatus session={session} onSignInClick={onSignIn} />
      </div>
    </header>
  )
}
