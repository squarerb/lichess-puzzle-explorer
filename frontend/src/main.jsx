import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import PuzzleLoader from './components/PuzzleLoader.jsx'
import { getInitialTheme, applyTheme } from './lib/theme'
import './index.css'

applyTheme(getInitialTheme())

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PuzzleLoader>
      <App />
    </PuzzleLoader>
  </React.StrictMode>,
)
