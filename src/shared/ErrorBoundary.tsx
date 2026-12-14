import { Component, type ErrorInfo, type ReactNode } from "react";

/** Catches render and Suspense-load failures (a 404 GLB, no WebGL) so the rest of the app keeps working. */
export class ErrorBoundary extends Component<
  { fallback: ReactNode | ((error: Error) => ReactNode); onError?: (error: Error) => void; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[rhu] caught:", error.message, info.componentStack);
    this.props.onError?.(error);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const f = this.props.fallback;
    return typeof f === "function" ? f(error) : f;
  }
}

/** Plain stand-in for the 3D view; the shell, About and panels stay live around it. */
export function SceneUnavailable() {
  return (
    <div role="alert" className="flex h-full w-full items-center justify-center bg-paper p-6 text-center">
      <p className="max-w-sm text-lg text-ink">
        Campus view unavailable. Your browser could not draw the 3D scene, but the rest of the site still works.
      </p>
    </div>
  );
}
