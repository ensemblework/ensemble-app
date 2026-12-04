import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

/** A request opened by a link (`/needs-me/:id`) has the list under it, so Back reaches it. */
export const unstable_settings = { anchor: 'index' };

/** Opens over the tabs as a modal; screens inside push normally. */
export default function NeedsMeStack() {
  return <Stack screenOptions={tabStackOptions} />;
}
