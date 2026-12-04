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

## Accounts

| Account | Needed for | Cost |
| --- | --- | --- |
| None | Running the app in **Expo Go** on your phones (mock data) | — |
| **Expo** (expo.dev) | EAS cloud builds (Android APKs), and letting cloud agents start builds | Free plan |
| **Ensemble** (your existing account) | Real data in the app | — |
| Apple ID | Installing Expo Go from the App Store; the Mac route below | Free |
| ~~Apple Developer Program~~ | Not used: free plans only (see below) | — |

Setting up Expo, once:

1. Create an account at [expo.dev/signup](https://expo.dev/signup) (free plan).
2. On this computer, sign in (type your Expo email or username and password; the password stays in the terminal):

   ```bash
   eas login
   ```

   Check it worked:

   ```bash
   eas whoami
   ```

3. Link this repo to a project on expo.dev (answer **Yes** to create it):

   ```bash
   eas init
   ```

   This writes the project id into `app.json`. Commit and push that change, so cloud agents use the same project.
4. First Android build, made here so EAS can create the Android signing key (answer **Yes** to "Generate a new Android Keystore?"):

   ```bash
   pnpm build:android
   ```

   The key is stored on EAS; later builds, including ones cloud agents start, reuse it.
5. Optional: sign in to Expo Go on your phones with the same Expo account. Not needed to scan a QR code.
6. Optional: let cloud agents start builds with an access token: [CLOUD_AGENTS.md](CLOUD_AGENTS.md).

## iPhone (no Apple Developer account)

EAS cannot build an app that installs on a physical iPhone without a **paid** Apple Developer account (ad hoc signing needs one). So the iPhone has two routes:

### 1. Expo Go (default, free)

1. Install **Expo Go** from the App Store.
2. On this computer, in the repo:

   ```bash
   pnpm start:lan
   ```

3. Scan the QR code with the iPhone camera. The phone and computer must be on the same Wi-Fi. Away from home, use a tunnel instead:

   ```bash
   pnpm start:tunnel
   ```

Notes:

- No cable and no account are needed.
- If the QR code shows an address like `169.254.x.x` or `172.x.x.x` (this computer also has an unplugged Ethernet port, Docker and Tailscale networks), use `pnpm start:lan`: it points the QR code at the real Wi-Fi / LAN address.
- With Tailscale on both the phone and this computer, `pnpm start:tailscale` works from anywhere, without a tunnel.
- The app runs only while `pnpm start` runs on this computer.
- The App Store's Expo Go runs only the **newest** Expo SDK. When it updates to a new SDK, upgrade this app first (`expo-upgrade` skill).
- Real data is the default. Sign in with a key from the Ensemble web app (Settings → Editors). For the design fixtures with no account, create `.env.local` with `EXPO_PUBLIC_USE_MOCKS=1` and restart `pnpm start`.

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

For a **development build** (once the app needs native code Expo Go lacks, milestone M9), add the dev client once and build a Debug app the same way; it then loads the JavaScript from `pnpm start` on the Linux computer, so only native changes need the Mac:

```bash
npx expo install expo-dev-client
```

```bash
npx expo run:ios --device
```

### Decided: free plans only

No paid Apple Developer Program and no paid Expo plan. That rules out EAS builds that install on an iPhone, iPhone push notifications, and Expo's cloud simulators (Expo Simulators is paid-only). The iPhone uses Expo Go every day and the Mac for the rest. Android is unaffected: EAS builds are free (up to 15 a month on the free plan).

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
| iPhone | Expo Go plus your running `pnpm start:tunnel`; or the Mac route with their phone plugged in |

## For coding agents

- Expo's agent CLI answers "does this still run in Expo Go?" and starts things for you:

  ```bash
  npx @expo/agent-cli status
  ```

- A Linux machine (and cloud agents) cannot run the iOS simulator. Check layouts with `pnpm web` in a browser at 393 × 852 for a rough look, then confirm on the iPhone in Expo Go. On the Mac, Xcode's simulator runs the app too (`npx expo run:ios`). Expo's cloud simulators are not used (paid plan only).
