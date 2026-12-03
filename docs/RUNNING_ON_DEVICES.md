# Running on devices

The app is for the owner and friends, installed by hand. There is no App Store, Play Store or update pipeline. This file covers this computer's setup, the iPhone, Android, and friends' phones.

## This computer (Linux)

Already set up:

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 24 (nvm) | `engines` asks for ≥ 22 |
| pnpm | 12 | `pnpm install` in the repo |
| EAS CLI | 27 (global `eas`) | Cloud builds; no Xcode or Android Studio needed |
| Expo CLI | per project (`npx expo …`) | Comes with the `expo` package |

When you are ready for cloud builds (not needed for Expo Go):

```bash
eas login
```

```bash
eas init
```

`eas init` creates the project on expo.dev and writes its id into `app.json`. Commit that change.

## iPhone (no Apple Developer account)

EAS cannot build an app that installs on a physical iPhone without a **paid** Apple Developer account (ad hoc signing needs one). So the iPhone has three routes:

### 1. Expo Go (default, free)

1. Install **Expo Go** from the App Store.
2. On this computer, in the repo:

   ```bash
   pnpm start
   ```

3. Scan the QR code with the iPhone camera. The phone and computer must be on the same Wi-Fi. Away from home, use a tunnel instead:

   ```bash
   pnpm start:tunnel
   ```

Notes:

- No cable is needed.
- The app runs only while `pnpm start` runs on this computer.
- The App Store's Expo Go runs only the **newest** Expo SDK. When it updates to a new SDK, upgrade this app first (`expo-upgrade` skill).
- Mock data is on by default. For real data, create `.env.local` with `EXPO_PUBLIC_USE_MOCKS=0`, restart `pnpm start`, and sign in with a key from the Ensemble web app (Settings → Editors).

### 2. The Mac, with a cable and a free Apple ID

For a stand-alone install (works without this computer running), or for features that need a development build:

1. On the Mac: Xcode, Node, pnpm; clone the repo and `pnpm install`.
2. Sign in to Xcode with your Apple ID (Settings → Accounts). A free account is a "Personal Team".
3. Plug in the iPhone, trust the Mac, and turn on **Developer Mode** (Settings → Privacy & Security).
4. Run:

   ```bash
   npx expo run:ios --device --configuration Release
   ```

5. On the iPhone: Settings → General → VPN & Device Management → trust your Apple ID.

Free-account limits: the install **expires after 7 days** (run the command again to renew) and a free account can have only a few such apps at once.

### 3. Paid Apple Developer account (later, optional)

With a paid account, EAS builds installable iPhone apps in the cloud:

```bash
eas device:create
```

```bash
eas build --platform ios --profile device-ios
```

Each iPhone (yours and friends') must be registered with `eas device:create` before the build.

## Android

Android needs no paid account.

- **Expo Go** (Play Store) works exactly as on the iPhone: `pnpm start`, scan the QR code in Expo Go.
- **A real app (APK) from the cloud:**

  ```bash
  pnpm build:android
  ```

  This runs the `preview` profile in `eas.json` (an APK with real data, mock mode off). When the build finishes, open its link on the phone and install it (allow installs from your browser), or download the APK and run `adb install <file>.apk`.
- **A development build** (once the app uses native code Expo Go lacks):

  ```bash
  pnpm build:android:dev
  ```

## Friends' phones

| Phone | How |
| --- | --- |
| Android | Send them the APK from the EAS build page (or its install link) |
| iPhone | Expo Go plus your running `pnpm start:tunnel`; or the Mac route on their phone; or a paid account with their device registered |

## For coding agents

- Expo's agent CLI answers "does this still run in Expo Go?" and starts things for you:

  ```bash
  npx @expo/agent-cli status
  ```

- A Linux machine (and cloud agents) cannot run the iOS simulator. Check layouts with `pnpm web` in a browser at 393 × 852 for a rough look, then confirm on the iPhone in Expo Go. EAS can build iOS **simulator** apps (`eas build -p ios --profile development`) for a Mac or for Expo's hosted simulators (`eas-simulator` skill).
