import { Stack } from 'expo-router';

import { colors } from '@/theme';

/**
 * Create opens over the tabs as a modal sheet. Its steps push inside it.
 * The mockups draw the title and the close button in the sheet itself, so
 * there is no navigation bar; swipe back returns to the previous step.
 */
export default function CreateStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
