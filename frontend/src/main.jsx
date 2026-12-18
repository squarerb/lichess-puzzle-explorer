import React, { useState } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import First from './components/First.jsx'
import PuzzleLoader from './components/PuzzleLoader.jsx'
import { getInitialTheme, applyTheme } from './lib/theme'
import { setStartingRating } from './lib/stats'
import { isNewVisitor, setWelcomed } from './lib/welcome'
import './index.css'

applyTheme(getInitialTheme())

function Root() {
  const [isNew, setIsNew] = useState(isNewVisitor)
  if (isNew) {
    return (
      <First
        onDone={(rating) => {
          setWelcomed()
          if (rating) setStartingRating(rating)
          setIsNew(false)
        }}
      />
    )
  }
  return (
    <PuzzleLoader>
      <App />
    </PuzzleLoader>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Root />
    </ErrorBoundary>
  </React.StrictMode>,
)
