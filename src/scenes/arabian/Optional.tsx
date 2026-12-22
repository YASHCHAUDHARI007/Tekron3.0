import { Component, type ReactNode } from 'react'

// One model failing to load drops out of the scene and the story carries on without it.
export default class Optional extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err: unknown) { console.error(`${this.props.name} failed to load`, err) }
  render() { return this.state.failed ? null : this.props.children }
}
