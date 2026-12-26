import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>Da ist etwas schiefgegangen</h1>
        <p>SunFinder ist gestolpert. Neu laden hilft meistens.</p>
        <button type="button" className="btn main" onClick={() => location.reload()}>Neu laden</button>
        <button type="button" className="btn" onClick={() => location.assign('/')}>Zur Startseite</button>
      </main>
    );
  }
}
