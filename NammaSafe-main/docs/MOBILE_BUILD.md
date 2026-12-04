# Run NammaSafe on Android

NammaSafe uses the Capacitor Android project in `android/` and the client build in `dist/mobile/`. The app ID is `com.nammasafe.app`. The Android Studio project uses SDK 37.0 and the project’s configured Gradle JDK. Android Studio’s bundled JBR 25 works with the generated Gradle JVM criteria.

## Local API on the Android emulator

From the repository root, start FastAPI with the Android profile. It defaults to port 8010 and permits the Capacitor origin `https://localhost`.

```powershell
./scripts/start-local.ps1 -Android
```

If the launcher says an existing NammaSafe API does not allow the Android origin, stop that NammaSafe API process and rerun the command. Leave unrelated processes alone.

Build and sync the client. The launcher sets up ADB port forwarding when the emulator connects and restores it after reconnects while the backend is running.

```powershell
bun run build:mobile:emulator
bun run android:sync
```

1. In Android Studio choose **File → Open** and select `C:\Users\User\Desktop\NS\android`.
2. Wait for Gradle sync. Use Android Studio’s bundled JBR with the project’s configured Gradle JVM.
3. Select **app**, choose your Android emulator, then press **Run**.
4. Start at onboarding. Create a citizen account with synthetic details, then sign in. Test the map, permission prompts and SOS that only simulates delivery.

For a command-line debug build use `cd android` followed by `./gradlew.bat assembleDebug` on Windows. In Android Studio, **Build → Build APK(s)** produces the same debug variant.

The emulator accesses FastAPI at `http://127.0.0.1:8010/api/v1` through ADB reverse. Android 17 can block apps targeting API 37 from reaching the emulator's `10.0.2.2` host address. The tunnel uses loopback and needs no LAN permission. Check the mapping with `adb -e reverse --list` or read `backend/.runtime/logs/android-forward-8010.stdout.log` if the emulator cannot connect.

If you choose a different API port, pass it to `start-local.ps1 -Android -ApiPort <port>` and set `VITE_ANDROID_API_PORT` to that port before building. The launcher forwards the chosen port on connected emulators.

## Other backend targets

- **Desktop browser development.** Run `./scripts/start-local.ps1` and open the printed frontend URL. The launcher gives Vite the selected FastAPI URL and keeps the frontend and API on the same hostname for browser cookies.
- **Physical Android development.** Enable USB debugging, run `adb -d reverse tcp:8010 tcp:8010`, then run `bun run build:mobile:device` and `bun run android:sync` before building the debug APK.
- **Production Android.** Set `VITE_API_BASE_URL` to your deployed HTTPS API endpoint including `/api/v1`, then run `bun run build:mobile` and `bun run android:sync` before building the release. Add `https://localhost` to the backend's explicit CORS origins. Gradle rejects release builds with a synced development bundle, and release Android network policy blocks HTTP.
- **Production browser.** Route `/api/v1` to FastAPI on the same HTTPS origin, or provide a deployed HTTPS `VITE_API_BASE_URL`. With an explicit separate API origin, configure backend CORS for the frontend and keep both hosts on the same HTTPS site for the session cookie.
- For links intended for another device, set `VITE_SHARING_WEB_ORIGIN` to a reachable NammaSafe frontend origin before building. A phone’s `https://localhost` cannot serve those recipients.
- Optional AI is disabled in the local build. Manual text reporting and microphone controls remain available.

The app uses Capacitor for back navigation, foreground location, system bar appearance, safe areas, connectivity, and the native splash. Voice recording uses the Android WebView’s microphone permissions and recording APIs. Haptic feedback uses the Android view’s confirmation feedback when supported. Permission behavior, haptics, and layout with the on-screen keyboard should be checked on the emulator or a device.

## GestureSOS

Open **SOS → GestureSOS**, select one or more verified trusted contacts, and draw one continuous **S**. You have five seconds to cancel. Leaving the screen or putting the app in the background cancels a pending gesture. After activation, the location watch runs while this screen is visible. **Resolve emergency** closes the session and revokes its recipient links.

Set `APPROVED_EMERGENCY_CONTACTS` in the backend environment and restart FastAPI. Only the deployment operator can approve entries. Use this list for a single college or hostel deployment and replace the synthetic example below with the contacts that institution has approved. With an empty list, the normal SOS controls remain available and GestureSOS stays unarmed.

```dotenv
APPROVED_EMERGENCY_CONTACTS=[{"id":"hostel-desk","name":"Synthetic Hostel Desk","kind":"hostel","phone":"+12025550136"}]
```

For links recipients can open on another device, set `VITE_SHARING_WEB_ORIGIN` to a reachable HTTPS NammaSafe web app using the same backend before building Android. The owner can copy one private link per authorized recipient. Treat each link like a password. Delivery is simulated and the app does not send SMS, push notifications, or contact emergency services.

Onboarding uses [Bangalore Skyline (UB City)](https://commons.wikimedia.org/wiki/File:Bangalore_Skyline_(UB_City)_(8082053923).jpg) by Ashwin Kumar under [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/). The app crops the photograph for display. Inter and Manrope are bundled with their Open Font License texts.
