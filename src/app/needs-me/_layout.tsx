import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

/** Opens over the tabs as a modal; screens inside push normally. */
export default function NeedsMeStack() {
  return <Stack screenOptions={tabStackOptions} />;
}
