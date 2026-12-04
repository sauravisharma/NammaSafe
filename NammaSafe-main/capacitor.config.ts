import { readFileSync } from "node:fs";
import type { CapacitorConfig } from "@capacitor/cli";

const profilePath = "dist/mobile/nammasafe-api-profile.json";
let profile: string | undefined;
try {
  profile = (JSON.parse(readFileSync(profilePath, "utf8")) as { profile: string }).profile;
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
const allowLocalHttp = profile === "android-emulator" || profile === "android-device";
const config: CapacitorConfig = {
  appId: "com.nammasafe.app",
  appName: "NammaSafe",
  webDir: "dist/mobile",
  android: { allowMixedContent: allowLocalHttp },
  server: { androidScheme: "https" },
  plugins: {
    // Android's launch theme owns the splash and dismisses it on the first frame.
    SplashScreen: { launchShowDuration: 0 },
    SystemBars: { insetsHandling: "css" },
  },
};
export default config;
