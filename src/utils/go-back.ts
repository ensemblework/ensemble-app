import { router, type Href } from 'expo-router';

/**
 * Back, or to `fallback` when nothing is under this screen. The root stack and
 * Needs me anchor a screen opened by a link (`unstable_settings.anchor`), so
 * there is normally something to go back to; this covers the rest (a web
 * preview reloaded on a sheet, a link the anchor did not apply to), where a
 * plain back would do nothing.
 */
export function goBackOr(fallback: Href = '/today') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
