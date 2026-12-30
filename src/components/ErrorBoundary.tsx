import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep silent in prod unless inspecting via logcat
    void error;
    void info;
  }

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('biosphere_audit_session_v1');
    } catch {
      // Ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: 'var(--bg-canvas)',
            color: 'var(--ink-primary)',
            fontFamily: 'var(--font-sans)',
          }}
        >
          <div
            className="surface-card"
            style={{
              maxWidth: 460,
              padding: 28,
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              borderRadius: 'var(--r-lg)',
              boxShadow: 'var(--elev-2)',
            }}
          >
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.55rem',
                fontWeight: 600,
                letterSpacing: '-0.025em',
                color: 'var(--ink-primary)',
              }}
            >
              Something went wrong
            </h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              {this.state.errorMessage}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload App
              </button>
              <button
                type="button"
                className="btn btn-tonal"
                onClick={this.handleResetAndReload}
              >
                Clear Cached Session &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
