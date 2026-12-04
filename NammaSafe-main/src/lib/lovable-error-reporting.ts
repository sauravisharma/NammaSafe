type LovableEvents = {
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: { mechanism: "react_error_boundary"; handled: boolean; severity: "error" },
  ) => void;
};

declare global {
  interface Window {
    __lovableEvents?: LovableEvents;
    __lovableReportRuntimeError?: (payload: { message: string }) => void;
  }
}

export function reportLovableError() {
  if (typeof window === "undefined") return;
  const message = "NammaSafe could not render a page.";
  window.__lovableEvents?.captureException?.(
    { message },
    { source: "react_error_boundary" },
    { mechanism: "react_error_boundary", handled: false, severity: "error" },
  );
  window.__lovableReportRuntimeError?.({ message });
}
