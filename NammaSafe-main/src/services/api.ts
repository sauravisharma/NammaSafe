import {
  clearNativeRefresh,
  loadNativeRefresh,
  nativeSession,
  saveNativeRefresh,
} from "./native-session";

const apiBaseUrl =
  import.meta.env["VITE_API_BASE_URL"] ||
  (import.meta.env.DEV ? "http://localhost:8000/api/v1" : "/api/v1");
export const useMockApi =
  import.meta.env.MODE === "development" && import.meta.env["VITE_USE_MOCK_API"] === "true";

const REQUEST_TIMEOUT = 12_000;
const FILE_TIMEOUT = 45_000;

export class ApiConnectionError extends Error {}

function connectionError(kind: "timeout" | "unreachable") {
  const timedOut = kind === "timeout";
  if (nativeSession() && apiBaseUrl.startsWith("http:")) {
    const port = new URL(apiBaseUrl).port;
    const reason = timedOut ? "The local API did not respond." : "Cannot reach the local API.";
    return new ApiConnectionError(
      `${reason} Check that FastAPI is running on port ${port} and ADB port forwarding is active, then retry.`,
    );
  }
  return new ApiConnectionError(
    timedOut
      ? "NammaSafe took too long to respond. Please try again."
      : "Cannot reach NammaSafe. Check your connection and try again.",
  );
}

async function withDeadline<T>(
  timeout: number,
  callerSignal: AbortSignal | null | undefined,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  callerSignal?.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort(callerSignal?.reason);
  callerSignal?.addEventListener("abort", abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const interrupted = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener("abort", () => reject(controller.signal.reason), {
      once: true,
    });
    timer = setTimeout(() => controller.abort(connectionError("timeout")), timeout);
  });
  try {
    return await Promise.race([interrupted, operation(controller.signal)]);
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener("abort", abort);
  }
}

let accessToken = "";
let refreshInFlight: Promise<boolean> | undefined;
export const setAccessToken = (token: string) => {
  accessToken = token;
};

async function request(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);
  const native = nativeSession();
  if (native && path.startsWith("/auth/")) {
    headers.set("X-NammaSafe-Native", "android");
    if (["/auth/login", "/auth/refresh", "/auth/logout"].includes(path)) {
      const refresh = await loadNativeRefresh();
      init.signal?.throwIfAborted();
      if (refresh) headers.set("X-NammaSafe-Refresh", refresh);
      else if (path === "/auth/refresh") return new Response(null, { status: 401 });
    }
  }
  try {
    return await fetch(apiBaseUrl + path, {
      ...init,
      headers,
      credentials: native ? "omit" : "include",
      cache: "no-store",
    });
  } catch (error) {
    init.signal?.throwIfAborted();
    if (error instanceof TypeError) throw connectionError("unreachable");
    throw error;
  }
}

export function refreshSession() {
  refreshInFlight ??= withDeadline(REQUEST_TIMEOUT, undefined, async (signal) => {
    const response = await request("/auth/refresh", { method: "POST", signal });
    if (response.ok) {
      const payload = (await response.json()) as { accessToken: string; refreshToken?: string };
      signal.throwIfAborted();
      if (payload.refreshToken) await saveNativeRefresh(payload.refreshToken);
      signal.throwIfAborted();
      setAccessToken(payload.accessToken);
      return true;
    }
    if (response.status === 401) {
      await clearNativeRefresh();
      signal.throwIfAborted();
      setAccessToken("");
      return false;
    }
    throw new Error("The session service is unavailable.");
  }).finally(() => {
    refreshInFlight = undefined;
  });
  return refreshInFlight;
}

async function checkedRequest(path: string, init: RequestInit) {
  let response = await request(path, init);
  if (response.status === 401 && !path.startsWith("/auth/") && path !== "/location-shares/public") {
    const refreshed = await refreshSession();
    init.signal?.throwIfAborted();
    if (refreshed) response = await request(path, init);
    else window.dispatchEvent(new Event("nammasafe:session-expired"));
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const fallback =
      response.status === 422
        ? "Check the information you entered and try again."
        : response.status >= 500
          ? "NammaSafe is temporarily unavailable. Please try again."
          : "Request failed (" + response.status + ").";
    throw new Error(typeof body?.detail === "string" ? body.detail : fallback);
  }
  return response;
}

export async function apiRequest<T = void>(path: string, init?: RequestInit): Promise<T> {
  const timeout = init?.body instanceof FormData ? FILE_TIMEOUT : REQUEST_TIMEOUT;
  return withDeadline(timeout, init?.signal, async (signal) => {
    if (path === "/auth/login" || path === "/auth/logout") {
      await refreshInFlight?.catch(() => undefined);
      signal.throwIfAborted();
    }
    const response = await checkedRequest(path, { ...init, signal });
    if (path === "/auth/logout") await clearNativeRefresh();
    if (response.status === 204) return undefined as T;
    const body = (await response.json()) as T & { refreshToken?: string };
    signal.throwIfAborted();
    if (path === "/auth/login" && body.refreshToken) await saveNativeRefresh(body.refreshToken);
    return body;
  });
}

export async function apiBlob(path: string, signal: AbortSignal): Promise<Blob> {
  return withDeadline(FILE_TIMEOUT, signal, async (requestSignal) =>
    (await checkedRequest(path, { signal: requestSignal })).blob(),
  );
}

export function json(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, body: JSON.stringify(body) };
}
