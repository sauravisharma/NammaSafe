type ApiEnv = Record<string, string | undefined>;

export function requireDeployedApi(value: string | undefined) {
  let url: URL | undefined;
  try {
    url = value ? new URL(value) : undefined;
  } catch {
    // Report the expected format without printing a potentially sensitive URL.
  }
  if (
    !url ||
    url.protocol !== "https:" ||
    !url.hostname.includes(".") ||
    /(^|\.)(localhost|local)\.?$/.test(url.hostname) ||
    /^[\d.]+$/.test(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.endsWith("/api/v1")
  ) {
    throw new Error("Set VITE_API_BASE_URL to the deployed HTTPS endpoint ending in /api/v1.");
  }
  return url.href;
}

export function resolveMobileApi(mode: string, env: ApiEnv) {
  const apiBaseUrl = env["VITE_API_BASE_URL"];
  if (mode === "production") {
    return { profile: mode, apiBaseUrl: requireDeployedApi(apiBaseUrl) };
  }
  if (mode === "android-emulator" || mode === "android-device") {
    const port = env["VITE_ANDROID_API_PORT"] ?? "8010";
    if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
      throw new Error("VITE_ANDROID_API_PORT must be a TCP port between 1 and 65535.");
    }
    return { profile: mode, apiBaseUrl: `http://127.0.0.1:${port}/api/v1` };
  }
  if (
    mode === "mobile-test" &&
    apiBaseUrl &&
    /^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/.test(apiBaseUrl)
  ) {
    return { profile: mode, apiBaseUrl };
  }
  throw new Error("Select production, android-emulator, android-device or mobile-test.");
}
