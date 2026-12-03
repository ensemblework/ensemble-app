---
name: ensemble-app-build-screen
description: Build or change a screen of the Ensemble phone app (Expo / React Native) from its approved mockup in design/. Use whenever you implement, restyle or finish a screen listed in docs/SCREENS.md, replace a ScreenPlaceholder, or add a shared component for screens.
---

# Build a screen in ensemble-app

The mockups in `design/` are the source of truth. Build what they show, with the tokens and components this repo already has, and nothing they don't show.

## 1. Find the screen

- Open `docs/SCREENS.md`. Find the row: route file, design PNG(s), API, notes.
- Open the route file in `src/app/`. An unbuilt screen renders `<ScreenPlaceholder …>` with the same design and API list.
- Read `design/README.md` for that screen's row ("Key interactions") and the product rules. Check "Mock or inferred items" so you don't treat mock copy as real.

## 2. Measure the design

- Look at the PNG (393 × 852 pt at 3×).
- Open the matching HTML in `design/source/html/` (`v3-*` Hub, `v5-*` Node) for exact sizes, radii, colours and copy. 1 CSS px = 1 pt.
- Map every colour and size to `src/theme` tokens. If a value is missing, add it to `src/theme/tokens.ts` with a comment, don't hard-code it.

## 3. Reuse before you build

- Shared components: `src/components/` (list in `docs/DESIGN_SYSTEM.md`). Text is `<AppText variant>`, icons are `<Icon name>` (add new names to its SF / Material map), glass is `GlassSurface` / `GlassButton`.
- Native controls (switch, segmented control, menu, context menu, bottom sheet): `@expo/ui` first (load the `expo-ui` skill).
- A piece only this screen uses goes in `src/screens/<screen>/`. Move it to `src/components/` when a second screen needs it.

## 4. Structure

```tsx
// src/app/(tabs)/node/index.tsx: route only
import { ChatsScreen } from '@/screens/chats';
export default function ChatsRoute() {
  return <ChatsScreen />;
}
```

- The screen body lives in `src/screens/<screen>/index.tsx` with a named export.
- Header buttons and titles go through `<Stack.Screen options={{ headerLeft, headerRight, headerTitle }} />` inside the screen (see `src/screens/today/index.tsx`). On iOS 26 native bar buttons are glass circles, as in the mockups.
- Root of a scrolling screen: `ScrollView` or `FlashList` with `contentInsetAdjustmentBehavior="automatic"`; bottom padding so content clears the tab bar.
- Styles inline or in a `StyleSheet` at the bottom of the file; `gap` over margins; `borderCurve: 'continuous'` on rounded cards.

## 5. Data

- Read data only through hooks in `src/api/hub` or `src/api/node`. If the hook doesn't exist, follow the `ensemble-app-api` skill first (schema, fetcher, keys, hook, mock).
- Mock mode (default) returns `src/mocks` fixtures: fill them from the mockup so the screen looks exactly like the design without a server.
- Four states for anything loaded: loading (skeleton), error (message + retry), empty (the design's empty state if it has one), content. Never show empty while the first load runs.
- Actions (Allow, Send, Save) use mutations; keep the user's text on failure.

## 6. Check

1. `pnpm check`.
2. Look at it: Expo Go on the iPhone (`pnpm start`), or `pnpm web` at 393 × 852 if you can't run a phone (say so). Compare side by side with the PNG.
3. Try: long titles, empty lists, an error (turn off Wi-Fi or point `EXPO_PUBLIC_ENSEMBLE_API` at nothing), large Dynamic Type, VoiceOver labels on icon buttons.
4. Update `docs/SCREENS.md` (status, notes) in the same PR, with screenshots in the PR description.

## Don'ts

- Don't open PDFs, Office files or images inside the app; use the share sheet.
- Don't add editing to code files or agent output.
- Don't add a screen, link or button the design doesn't have.
- Don't add a library with native code that Expo Go lacks.
- Don't use orange except for send/stop, or amber except for "Needs you".
