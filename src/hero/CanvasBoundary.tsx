import { Component, type ReactNode } from 'react'

/** If the WebGL hero throws (driver, extension, shader), show the static fallback instead of a blank page. */
export default class CanvasBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
