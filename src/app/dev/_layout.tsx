import { Redirect, Stack } from 'expo-router';

import { colors } from '@/theme';

/** The gallery is for development. A release build sends this route home. */
export default function DevLayout() {
  if (!__DEV__) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
