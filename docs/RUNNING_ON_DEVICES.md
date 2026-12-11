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

Expo is set up for this repo:

- The repo is linked to the EAS project **`@akash82228/ensemble-app`** ([expo.dev](https://expo.dev/accounts/akash82228/projects/ensemble-app)); its id is in `app.json` (`extra.eas.projectId`).
- EAS holds the Android signing key (made by the first build). Every later build, here or from a cloud agent, reuses it.

On another computer, sign in once (type your Expo email or username and password; the password stays in the terminal), then check it:

```bash
eas login
```

```bash
eas whoami
```

Optional: sign in to Expo Go and the Android development build with the same Expo account. Expo Go on a real iPhone needs it (see below). To let cloud agents start builds, see [CLOUD_AGENTS.md](CLOUD_AGENTS.md).

## iPhone (no Apple Developer account)

EAS cannot build an app that installs on a physical iPhone without a **paid** Apple Developer account (ad hoc signing needs one). So the iPhone has two routes:

### 1. Expo Go (default, free)

1. Install **Expo Go** from the App Store.
2. On this computer, in the repo:

   ```bash
   pnpm start:lan
   ```

3. Sign in to Expo Go (account icon, top right) with the **same Expo account** as this computer's CLI (`npx expo whoami`). On a real iPhone, Expo Go only opens a project when both are signed in to the same account.
4. Open Expo Go and tap the project under **Development servers** (it is listed there because both are signed in). Or scan the QR code with the iPhone camera: it opens a page in Safari that asks "How would you like to open this project?"; tap **Expo Go**. (The page is there because the same dev server also serves the Android development build.)

**Not on the same Wi-Fi** (away from home, or working on this computer remotely, e.g. over AnyDesk):

```bash
pnpm start:tunnel
```

This uses Expo's own tunnel tied to your Expo account (an `https://…on.expo.app` address; Expo Go opens it as `exps://…`). Nothing extra to install, and it works from any network. Open the project from **Development servers** in Expo Go, or type the `exps://…` address under **Enter URL manually**. The address is new each time the server starts, and public while the tunnel runs (random, but not secret): stop the server when you're done.

**The tunnel can drop** while the dev server keeps running. The terminal then prints "Tunnel connection has been closed", and no phone reaches the server: nothing shows in the terminal when a phone tries. To check, open the `https://…on.expo.app` address in a browser on this computer. "No server is connected to handle the request" means the tunnel is down: stop the server (Ctrl+C) and run `pnpm start:tunnel` again, then open the new address on the phones.

With **Tailscale** on the phone and this computer (same tailnet), `pnpm start:tailscale` also works from anywhere, privately and usually faster than the tunnel.

Notes:

- No cable is needed. The app runs only while the dev server runs on this computer.
- `pnpm start`, `pnpm start:lan`, `pnpm start:tailscale` and `pnpm start:tunnel` all start in Expo Go mode (`--go`) and serve the Android development build too. One dev server is enough for both phones. Use these scripts rather than a plain `npx expo start`: with the development build's package installed, that starts in development-build mode and its QR code doesn't open Expo Go.
- If the QR code shows an address like `169.254.x.x` or `172.x.x.x` (this computer also has an unplugged Ethernet port, Docker and Tailscale networks), use `pnpm start:lan`: it points the QR code at the real Wi-Fi / LAN address.
- The App Store's Expo Go runs only the **newest** Expo SDK. When it updates to a new SDK, upgrade this app first (`expo-upgrade` skill).
- Real data is the default: sign in with the phone flow (approve a short code on the Ensemble web app) or paste a key. For the design fixtures with no account, create `.env.local` with `EXPO_PUBLIC_USE_MOCKS=1` and restart the dev server.

### 2. The Mac, with a cable and a free Apple ID

For a stand-alone install (the app is on the iPhone and works with no dev server or tunnel, from any network), or for features that need a development build:

1. On the Mac: Xcode (with its iOS platform installed), Node 22+, and pnpm (`corepack enable`); then `git clone https://github.com/ensemblework/ensemble-app && cd ensemble-app && pnpm install`.
2. Sign in to Xcode with your Apple ID (Settings → Accounts). A free account is a "Personal Team".
3. Plug in the iPhone, trust the Mac, and turn on **Developer Mode** (Settings → Privacy & Security).
4. Run:

   ```bash
   npx expo run:ios --device --configuration Release
   ```

5. On the iPhone: Settings → General → VPN & Device Management → trust your Apple ID.

Free-account limits: the install **expires after 7 days** (run the command again to renew) and a free account can have only a few such apps at once.

For a **development build** (once the app needs native code Expo Go lacks, milestone M9), the dev client is already in the project: build a Debug app the same way. It then loads the JavaScript from `pnpm start` on the Linux computer (tap **Development Build** on the QR code's page), so only native changes need the Mac:

```bash
npx expo run:ios --device
```

### Decided: free plans only

No paid Apple Developer Program and no paid Expo plan. That rules out EAS builds that install on an iPhone, iPhone push notifications, and Expo's cloud simulators (Expo Simulators is paid-only). The iPhone uses Expo Go every day and the Mac for the rest. Android is unaffected: EAS builds are free (up to 15 a month on the free plan).

### iPad

The same Expo Go route: install Expo Go on the iPad, sign in to the same Expo account, run `pnpm start:tunnel` (or `pnpm start:lan` on the same Wi-Fi) and open the project from **Development servers**. The iPad gets the iPad layout (lists beside their detail, readable widths) and turns every way; Slide Over, the narrow side of Split View and small Stage Manager windows get the phone layout. Try it in portrait, in landscape, and in Split View at a third, a half and two thirds. A native build (the Mac, Xcode) is a real iPad app too (`ios.supportsTablet`).

**The Pencil probe** (development only: `/dev/pencil-probe`, which a release build sends home, linked from no screen) answers what pen ink in the page editor needs to know before it is built: does Apple Pencil reach the editor's web view as a pen (pressure, tilt, hover, coalesced events), does a pen drag scroll the page around it, does iPadOS Scribble type over the page, and does a finger still scroll. Open it on the iPad with the dev server running: in Safari, `exp://<the address start:lan prints>:8081/--/dev/pencil-probe` (or the `exp://…` address Expo Go shows for the project, with `/--/dev/pencil-probe` added). Write, drag and tap with the pen and drag with a finger in each layout (Native scroll, then Web view scrolls) with the stylus blocked and then not blocked, then screenshot the panel or use Share.

## Android

Android needs no paid account. There are two Android builds:

- **The app** (the `preview` profile): a normal APK with the JavaScript inside. It works on its own, on any network, with the real Ensemble. Use it to test on an Android phone or tablet without this computer, and to share with friends.
- **The development build**: the app with Expo's developer tools, loading the JavaScript from the dev server on this computer, so a code change shows up without a new build.

### Install the app (no dev server)

Open the [latest release](https://github.com/ensemblework/ensemble-app/releases/latest) on the phone or tablet, tap the `.apk` file under **Assets**, then open the download and tap **Install**. When Android asks, allow your browser to install unknown apps; if Play Protect warns about an unknown developer, tap **More details**, then **Install anyway**. The same release names its build page on [expo.dev](https://expo.dev/accounts/akash82228/projects/ensemble-app/builds), which has an install QR code.

A newer release installs over the old one and keeps you signed in, because each release raises `android.versionCode` in `app.json`. Installing the app replaces a development build on the same device (both are `com.ensemblework.app`); install the development build again to go back to the dev server, or use Expo Go for that.

### Release a new version of the app

1. Raise `expo.version` and `expo.android.versionCode` in `app.json` (the code by one) in a PR, and merge it.
2. Build from a clean checkout of `main`, so nothing untracked is uploaded:

   ```bash
   git worktree add .claude/worktrees/release origin/main
   cd .claude/worktrees/release
   pnpm build:android
   ```

3. When the build finishes, download its APK and publish it as a GitHub release named for the version, with the build page's link in the notes:

   ```bash
   gh release create android-v<version> ensemble-<version>.apk --title "Ensemble <version> for Android" --notes "<what is new; the expo.dev build page>"
   ```

The rest of this section is about the **development build**: the Ensemble app with Expo's developer tools, built on EAS. It loads the JavaScript from the dev server on this computer, like Expo Go does, so a code change shows up without a new build. A new build is needed only when native code changes (a new library with native code, a change in `app.json`, an Expo SDK upgrade).

### 1. Install the development build (once per build)

The builds are on [expo.dev](https://expo.dev/accounts/akash82228/projects/ensemble-app/builds). Use the newest finished one with the **development** profile.

1. Open its page on the Android phone (or scan the QR code on the page from this computer's screen).
2. Tap **Install**. The phone downloads an `.apk` file. When Android asks, allow your browser to install unknown apps (Settings opens; turn on **Allow from this source**, then go back).
3. Open the downloaded file and tap **Install**. If Play Protect warns about an unknown developer, tap **More details**, then **Install anyway**.
4. The app is called **Ensemble**, with the Ensemble icon.

To make a new development build (for example after adding a library with native code):

```bash
pnpm build:android:dev
```

It takes a while in the queue on the free plan (15 builds a month); the link to its page is printed when it starts. The development build is made for 64-bit ARM phones only (`arm64-v8a`, every recent Android phone), which keeps it quicker to build. Android builds run one Gradle task at a time (`plugins/android-build-memory.js`): the free build machine runs out of memory otherwise.

### 2. Open the app from the dev server

1. On this computer, in the repo, start the dev server. The same command serves the iPhone in Expo Go:

   ```bash
   pnpm start:tunnel
   ```

2. On the Android phone, scan the QR code in the terminal with the camera (or Google Lens). It opens a page in the browser that asks "How would you like to open this project?"; tap **Development Build**. The Ensemble app opens and loads the project.
3. Or open the Ensemble app on the phone. Its start screen lists development servers it can reach; if the project is not there, tap **Enter URL manually** and type the tunnel address from the terminal (`https://…on.expo.app`).

The first load takes a while over the tunnel (the whole app downloads); later reloads are quicker. Shake the phone to open the developer menu (Reload, and going back to the start screen).

Same Wi-Fi as this computer: `pnpm start:lan` works the same way and is faster. With Tailscale on both: `pnpm start:tailscale`.

Only the Android development build, no iPhone (the QR code opens the development build directly):

```bash
pnpm start:tunnel:dev
```

If nothing happens on the phone, check the tunnel as described under the iPhone (the tunnel can drop).

### Other ways

- **Expo Go** from the Play Store also opens the project, as on the iPhone. Scan the QR code with the phone camera and tap **Expo Go** on the page, or type the `exps://…` address in Expo Go under **Enter URL manually**. Android Expo Go needs no Expo sign-in.
- **The app with no dev server**: see [Install the app (no dev server)](#install-the-app-no-dev-server) above; a new one is made as described under [Release a new version of the app](#release-a-new-version-of-the-app).

## Friends' phones

| Phone | How |
| --- | --- |
| Android | Send them the [latest release](https://github.com/ensemblework/ensemble-app/releases/latest): its APK works on its own. The development build needs your running `pnpm start:tunnel` |
| iPhone | Expo Go plus your running `pnpm start:tunnel`; or the Mac route with their phone plugged in |

## For coding agents

- Expo's agent CLI answers "does this still run in Expo Go?" and starts things for you:

  ```bash
  npx @expo/agent-cli status
  ```

- A Linux machine (and cloud agents) cannot run the iOS simulator. Check layouts with `pnpm web` in a browser at 393 × 852 for a rough look, then confirm on the iPhone in Expo Go. On the Mac, Xcode's simulator runs the app too (`npx expo run:ios`). Expo's cloud simulators are not used (paid plan only).
