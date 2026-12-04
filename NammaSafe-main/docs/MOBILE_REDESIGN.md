# NammaSafe mobile redesign

The redesign is on `redesign/mobile-guardian`. The Android WebView and mobile web preview share the same citizen routes. The reviewer portal retains its desktop-first layout.

## Screens

- Native launch screen, Bengaluru onboarding, sign-in and registration
- Map-first home, interactive Safety Map, and Safety Network
- Emergency SOS, countdown, and active session
- Voice recording, incident and civic reporting, and report tracking
- Evidence Vault, trusted contacts, location sharing, and notifications
- Profile, settings, and public emergency helplines

The dock uses the live session state, the maps distinguish demonstration resources, and recording uses the real audio input. In-app SOS delivery remains simulated. Automated transcription and analysis remain off in the local build.

## Files

The following list groups the redesign source and assets. Android’s generated sync output and the pre-existing local Gradle JVM criteria are outside this source list.

- **Native project and client build** — `android/app/src/main/AndroidManifest.xml`, `android/app/src/debug/AndroidManifest.xml`, `android/app/src/debug/res/xml/nammasafe_debug_network.xml`, `android/app/src/main/java/com/nammasafe/app/MainActivity.java`, `android/app/src/main/java/com/nammasafe/app/NativeFeedbackPlugin.java`, `android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml`, `android/app/src/main/res/values/colors.xml`, `android/app/src/main/res/values/ic_launcher_background.xml`, `android/app/src/main/res/values/styles.xml`, `capacitor.config.ts`, `vite.mobile.config.ts`, `mobile/index.html`, `mobile/main.tsx`, and `src/services/native-feedback.ts`.
- **Theme, layout and routes** — `src/styles.css`, `src/citizen.css`, `src/components/layout/citizen-frame.tsx`, `src/components/maps/safety-map-view.tsx`, `src/routes/__root.tsx`, `src/routes/safety-network.tsx`, generated `src/routeTree.gen.ts`, and `src/context/app-context.tsx`.
- **Citizen features** — `src/features/citizen/account.tsx`, `city-map.tsx`, `emergency.tsx`, `home.tsx`, `reports.tsx`, `resources.tsx`, `safety-network.tsx`, `shared.tsx`, and `voice.tsx`.
- **Packaged assets** — `public/manifest.webmanifest`, `public/media/bengaluru-at-night.jpg`, `public/fonts/inter.woff2`, `public/fonts/inter-OFL.txt`, `public/fonts/manrope.woff2`, and `public/fonts/manrope-OFL.txt`.
- **Local defaults, tests and instructions** — `backend/app/api/v1/routes/auth.py`, `scripts/start-local.ps1`, `eslint.config.js`, `playwright.config.ts`, `e2e/citizen-reviewer.spec.ts`, `src/test/app-routing.test.tsx`, `docs/MOBILE_BUILD.md`, and this record.

[Manual Android Studio launch](MOBILE_BUILD.md)

## Terminal verification

- TypeScript and ESLint passed. ESLint reported nine Fast Refresh warnings and zero errors.
- Vitest passed 39 tests. Pytest passed eight tests.
- The full Playwright citizen and reviewer workflow passed against a separate production build of the mobile client and an isolated FastAPI/SQLite instance. The test exercised responsive citizen layouts at 360, 390 and 430 CSS pixels, plus a desktop reviewer layout.
- The mobile production build, Capacitor synchronization, and Gradle debug assembly passed. Android Build Tools verified the debug APK signature. The APK is at android/app/build/outputs/apk/debug/app-debug.apk.
- The local API is running on port 8010. Its Capacitor-origin CORS preflight returned HTTP 200.
- The APK was built and verified from the terminal. Native visual checks, Android runtime permission prompts, microphone recording, keyboard displacement and haptics await manual testing on an emulator or device.
