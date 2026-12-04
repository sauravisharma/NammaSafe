import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveMobileApi } from "../../scripts/api-build-config";
import { apiRequest, json, refreshSession } from "@/services/api";
import { loadNativeRefresh, nativeSession, saveNativeRefresh } from "@/services/native-session";

vi.mock("@/services/native-session", () => ({
  nativeSession: vi.fn(() => false),
  loadNativeRefresh: vi.fn(),
  saveNativeRefresh: vi.fn(),
  clearNativeRefresh: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("mobile API build profiles", () => {
  it("uses an explicit forwarded port and ignores a desktop API URL for Android debug", () => {
    expect(
      resolveMobileApi("android-emulator", { VITE_API_BASE_URL: "http://localhost:8000" }),
    ).toEqual({ profile: "android-emulator", apiBaseUrl: "http://127.0.0.1:8010/api/v1" });
    expect(resolveMobileApi("android-device", { VITE_ANDROID_API_PORT: "8000" }).apiBaseUrl).toBe(
      "http://127.0.0.1:8000/api/v1",
    );
  });

  it.each([undefined, "http://127.0.0.1:8010/api/v1", "https://localhost/api/v1"])(
    "rejects production API URL %s",
    (url) =>
      expect(() => resolveMobileApi("production", { VITE_API_BASE_URL: url })).toThrow("HTTPS"),
  );
});

describe("API request deadlines and sessions", () => {
  it("aborts a stalled registration and allows a manual retry without replaying the first POST", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValueOnce(Response.json({ message: "Account created." }, { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    const payload = json("POST", { name: "Synthetic Citizen" });
    const submission = apiRequest("/auth/register", payload);
    const timedOut = expect(submission).rejects.toThrow("too long");
    await vi.advanceTimersByTimeAsync(12_000);
    await timedOut;
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[1].signal.aborted).toBe(true);
    await expect(apiRequest("/auth/register", payload)).resolves.toEqual({
      message: "Account created.",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("also bounds a stalled response body and respects caller cancellation", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValue(new Response(new ReadableStream()));
    vi.stubGlobal("fetch", fetch);
    const body = apiRequest("/auth/register", json("POST", {}));
    const timedOut = expect(body).rejects.toThrow("too long");
    await vi.advanceTimersByTimeAsync(12_000);
    await timedOut;

    fetch.mockImplementation(() => new Promise(() => {}));
    const caller = new AbortController();
    const cancelled = apiRequest("/users/me", { signal: caller.signal });
    caller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch.mock.lastCall?.[1].signal.aborted).toBe(true);
  });

  it("uses native session headers and stores the rotated token without cookies", async () => {
    vi.mocked(nativeSession).mockReturnValue(true);
    vi.mocked(loadNativeRefresh).mockResolvedValue("previous-token");
    const fetch = vi.fn().mockResolvedValue(Response.json({ refreshToken: "next-token" }));
    vi.stubGlobal("fetch", fetch);
    await apiRequest("/auth/login", json("POST", {}));
    const init = fetch.mock.lastCall?.[1];
    expect(init.credentials).toBe("omit");
    expect(init.headers.get("X-NammaSafe-Native")).toBe("android");
    expect(init.headers.get("X-NammaSafe-Refresh")).toBe("previous-token");
    expect(saveNativeRefresh).toHaveBeenCalledWith("next-token");
  });

  it("skips native startup refresh when there is no stored session", async () => {
    vi.mocked(nativeSession).mockReturnValue(true);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(refreshSession()).resolves.toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
