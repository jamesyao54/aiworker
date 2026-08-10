import { Component, type ErrorInfo, type ReactNode } from "react";

/** Keeps one broken component from blanking the page.
 *
 * A render-time throw anywhere in the tree (a missing context provider is the classic
 * one) unmounts everything above it, and the browser shows nothing at all — the error
 * is only in the console. Catching it here turns that into a readable panel. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("clawdotx crashed:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex h-screen items-center justify-center bg-paper p-8 text-ink">
        <div className="max-w-xl">
          <div className="mb-2 font-mono text-xs text-brand-strong">界面崩溃了</div>
          <pre className="mb-4 overflow-x-auto rounded-xl border border-line bg-panel p-4 font-mono text-xs leading-5 text-dim">
            {error.message}
          </pre>
          <button
            onClick={() => location.reload()}
            className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-medium text-paper"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }
}
