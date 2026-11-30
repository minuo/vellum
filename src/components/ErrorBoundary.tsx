import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, copied: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, copied: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled Vellum error', error, info);
  }

  private handleCopy = async (): Promise<void> => {
    const { error } = this.state;
    if (!error) return;

    const details = `Vellum error: ${error.message}\n\n${error.stack ?? 'No stack trace available.'}`;
    try {
      await navigator.clipboard.writeText(details);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      this.setState({ copied: false });
    }
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen w-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0D1117] px-6 py-10 text-slate-900 dark:text-slate-100">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161B22] p-6 shadow-xl">
            <h1 className="text-base font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Vellum hit an unexpected error. Your notes are still stored in this browser. Reload
              to continue; if the problem persists, export a backup before clearing site data.
            </p>
            <pre className="mt-3 max-h-32 overflow-auto rounded-lg bg-slate-100 dark:bg-slate-900 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              {this.state.error.message}
            </pre>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Reload Vellum
              </button>
              <button
                type="button"
                onClick={() => void this.handleCopy()}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {this.state.copied ? 'Copied' : 'Copy error details'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
