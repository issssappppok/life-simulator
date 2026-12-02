import { StrictMode, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/tokens.css';
import './styles/app.css';
import { App } from './ui/App';
import { useUI } from './ui/store';
import { saveGame } from './ui/saves';

/** Last line of defence: show a recovery screen instead of a blank window. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) {
    console.error(error);
    if (useUI.getState().game) void saveGame('auto', { quiet: true });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="loading-screen">
        <div className="card" style={{ maxWidth: 520 }}>
          <h2>Something went wrong</h2>
          <p className="muted" style={{ margin: '10px 0' }}>Your game was autosaved. You can return to the main menu and load your autosave.</p>
          <pre className="small faint" style={{ whiteSpace: 'pre-wrap' }}>{this.state.error.message}</pre>
          <button className="btn primary" onClick={() => { useUI.getState().set({ screen: 'title', game: null }); this.setState({ error: null }); }}>Main menu</button>
        </div>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
);
