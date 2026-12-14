# Tech stack

Chosen from the system design ([SYSTEM_DESIGN.md](SYSTEM_DESIGN.md)) and the approved designs ([../design/README.md](../design/README.md)). The deciding constraints:

1. **One codebase, iPhone first, Android too.**
2. **Runs in Expo Go**, because there is no paid Apple Developer account. Every library below marked "Expo Go: yes" works there.
3. **Native feel**: true-black dark UI, liquid glass on iOS 26, native tabs, sheets and menus.
4. **No new server.** The existing hub API (TypeScript, Fastify, Prisma, Postgres) on the home server is the backend.
5. **Agent-friendly**: popular, well-documented libraries with official skills, so Claude, Codex, Cursor, Copilot and Grok can all build features.

Versions are pinned in `package.json`. Always add packages with `npx expo install <pkg>` so they match the Expo SDK.

## The stack

| Layer | Choice | Expo Go | Why |
| --- | --- | --- | --- |
| Language | TypeScript (strict) | — | Same language as the hub API and both web apps; types can be copied across |
| App framework | **React Native 0.88 + Expo SDK 58** (New Architecture, React 19.3, React Compiler on) | yes | One codebase for iPhone, iPad and Android; Expo Go for the iPhone without an Apple account; EAS cloud builds for Android; official Expo agent skills |
| Navigation | **Expo Router** (file-based), **native tabs**, native stacks, form sheets | yes | Native tab bar (iOS 26 liquid glass), native headers with glass bar buttons, deep links for free |
| Styling | React Native styles + **design tokens** in `src/theme` | yes | The design is one fixed dark theme; tokens are copied from the mockups' CSS. No styling library to learn or break. Matches the Expo skills (inline styles, `boxShadow`, `borderCurve`) |
| Native controls | **`@expo/ui`** (SwiftUI / Jetpack Compose): switches, segmented controls, menus, context menus, bottom sheets | yes (SDK 56+) | Real native controls with no custom build |
| Glass | **`expo-glass-effect`** (iOS 26), `expo-blur` fallback | yes | The floating glass buttons and capsules in the designs |
| Icons | **`lucide-react-native`** (pure JS on `react-native-svg`), behind one `Icon` component, each icon imported from its own module; `expo-symbols` names and Material names stay in the same map for chrome the OS draws (native menus, the tab bar) | yes | One family on iPhone and Android, and the same glyph per concept as Ensemble Hub and the Node website (both use `lucide-react`) |
| Lists | **`@shopify/flash-list` v2**; React Native's `FlatList` for the Node chat | yes | Fast long lists. The Node chat is an inverted `FlatList`: its rows are laid out in normal flow, so a reply that grows while streaming can never draw over the rows next to it, and iOS keeps what you read still (`maintainVisibleContentPosition`) |
| Keyboard | **`react-native-keyboard-controller`** | yes | Composer that tracks the keyboard exactly |
| Motion | **Reanimated 4** + Gesture Handler | yes | Swipes (board columns), springs, long-press |
| Server state | **TanStack Query v5** | yes | Same model as both web apps: queries + invalidation from live events |
| Client state | **Zustand** | yes | Tiny stores for auth, drafts, UI toggles |
| Validation | **Zod 4** | yes | Validate API responses at the boundary |
| Live updates | **`expo/fetch` streaming + `eventsource-parser`** | yes | The API speaks server-sent events; the browser `EventSource` cannot send the bearer key |
| Secrets | **`expo-secure-store`** | yes | Keychain / Keystore for the sign-in key |
| Local cache | **`expo-sqlite`** (key-value store) | yes | Persist the query cache for instant start (later) |
| Images | `expo-image` | yes | Caching, placeholders |
| Files | `expo-file-system`, `expo-sharing`, `expo-document-picker`, `expo-image-picker` | yes | Download + native share sheet (Save to Files, Open in…); attachments; a whiteboard's Add picture (Photos or the camera) |
| Pictures | `expo-image-manipulator`, `expo-crypto` | yes | A whiteboard picture: a large photo made a JPEG of at most 2048 px; its SHA-256 as its id |
| Haptics | `expo-haptics` | yes | Light feedback on taps and actions (iOS) |
| Rotation | `expo-screen-orientation` | yes | Upright for a phone-sized window, every way for a tablet-sized one (`useTabletRotation`: Android tablets and foldables; iPadOS ignores locks while the app supports Split View, so an iPad turns anyway). The layout follows the window's width (SYSTEM_DESIGN.md §3) |
| Node faces | **`@shopify/react-native-skia`** | yes | Port of the web's canvas face drawing, same shapes and animation states |
| Markdown | `marked` (lexer only) + our own renderer | yes (JS) | Full control to match the design (link chips, code blocks); add when building chats |
| Code view | `prism-react-renderer` | yes (JS) | Highlighted, read-only code in the file sheet; add when building it |
| Page editor | **TipTap inside an Expo DOM component** (`'use dom'`, runs in `@expo/dom-webview`) | yes | Ensemble pages are TipTap / ProseMirror JSON; reuse the same editor and schema as the web instead of rebuilding one |
| Whiteboard | **Excalidraw 0.18.1 inside an Expo DOM component** (`src/dom/whiteboard`), pinned to the web's version | yes | The web's whiteboard is Excalidraw: the same elements, merge rule and canvas. Its fonts are copied into `public/excalidraw-assets` by `node scripts/excalidraw-assets.mjs` (run it after upgrading Excalidraw; `pnpm check` fails when the copy and the package differ), with each font family's licence. Expo copies `public/` into the app; nothing is fetched from a CDN |
| Pen ink on pages | **The web's ink layer, vendored** (`src/vendor/`, copied from one commit of ensemblework/ensemble by `node scripts/sync-ink.mjs --from <checkout>`), hosted by the page editor's DOM component; `perfect-freehand` 1.2.0, `fractional-indexing` 3.2.0 and `lucide-react` (its icons, each imported from its own file through `src/dom/page-editor/ink-icons.ts`, never the whole set) in the web view | yes | The web's ink layer draws exactly as Excalidraw does, and pages on the web and here must store and read the same strokes and anchors. A copy keeps one source: `src/vendor/SOURCE.json` names the commit and each file's hash, and `pnpm check` fails when a vendored file was edited here; `pnpm ink:verify` proves the copies are that commit's. Never edit `src/vendor`; change the web and sync |
| File annotation (tablets) | `pdfjs-dist` 6.4.299 (the web's version; it runs on the DOM component's thread, from its worker module) for PDFs, and the web's PowerPoint reader (`src/vendor/files/pptx.ts`, vendored with the ink layer) on `fflate` 0.8 for slides, in the file-annotate DOM component | yes | The same pages and slides as the web's file screen, in the same units, so ink lines up on both. Plain JavaScript in the web view: no native module |
| Tests | **Jest** (`jest-expo`) + React Native Testing Library | — | Logic and component tests next to the code. Two Jest projects: `app` (React Native) and `dom` (`jest-expo/web` in jsdom, for the page editor's web view code: `src/dom/**/*.dom.test.tsx`, with `scripts/jest-dom-setup.cjs`) |
| End-to-end (later) | Maestro on an Android build | — | Scripted flows on a real build |
| Lint / types | ESLint (`eslint-config-expo`), `tsc --noEmit`, `expo-doctor` | — | `pnpm check` runs them all |
| Package manager | **pnpm 12** with a hoisted `node_modules` (`pnpm-workspace.yaml`) | — | Same as the other Ensemble repos; hoisted layout keeps React Native happy |
| Builds | **EAS Build** free plan (cloud) for Android APKs; Xcode on the Mac for iPhone development builds | — | No Android Studio needed; no paid Apple or Expo plan |
| Backend | Existing **hub API** (Fastify 5, Prisma 6, Postgres 16, Redis) on the home server behind a Cloudflare Tunnel | — | Ensemble and Node already share it; see SYSTEM_DESIGN.md |

## Not chosen, and why

| Option | Why not |
| --- | --- |
| Native Swift (SwiftUI) + Kotlin | Two codebases; the owner wants Android from the same code |
| Flutter | Different language from every other Ensemble repo; fewer agent skills for this setup |
| Wrapping the web app (Capacitor, a WebView shell) | The designs are native (glass, native tabs, sheets, menus); a web shell would not feel like them. Only the page editor body uses a web view, on purpose |
| A new backend or a "mobile BFF" server | More to host on the home server for no gain; the hub API already has every endpoint |
| tRPC / GraphQL | The server is plain REST; matching it is simpler |
| NativeWind / Tamagui / Unistyles | One fixed dark theme does not need a styling system; Unistyles also needs a custom build |
| Redux | TanStack Query already holds server state; what is left is tiny |
| MMKV | Needs a custom build; `expo-sqlite` and `expo-secure-store` cover storage in Expo Go |
| `react-native-markdown-display` | Unmaintained; harder to match the design |
| JS tabs (custom tab bar) | Native tabs give the iOS 26 glass bar for free. Switch only if Android must look identical to iOS |

## Rules that come from this stack

- **Expo Go first.** Before adding any library with native code, check it is in Expo Go. `expo-dev-client` is installed for the Android development build, so `npx @expo/agent-cli status` always reports "Expo Go: not compatible" for it; ignore those dev-client reasons. The real check: the library is in Expo Go's bundled modules for this SDK (`node_modules/expo/bundledNativeModules.json` and the Expo docs), and no app code imports a native module Expo Go lacks. If it is not, it waits for a development build; say so in the PR.
- **`npx expo install`**, never a bare `pnpm add`, for anything React Native.
- **Never create or edit `ios/` or `android/`.** They are generated (Continuous Native Generation). Native settings go in `app.json` or config plugins.
- **Check the versioned Expo docs** for the SDK in `package.json` (`https://docs.expo.dev/versions/v58.0.0/`) instead of memory; Expo changes every SDK.
