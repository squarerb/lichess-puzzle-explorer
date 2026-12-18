import { Component } from 'react'

// Shown instead of a blank page if anything below it crashes while rendering.
// React only supports this as a class component.
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="empty-state" role="alert">
        <div className="empty-state-title">Something went wrong</div>
        <div>Reload the page to carry on. Your saved progress hasn't been deleted.</div>
        <button className="btn" style={{ marginTop: 16 }} onClick={() => window.location.reload()} type="button">
          Reload
        </button>
      </div>
    )
  }
}
