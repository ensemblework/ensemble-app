import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme';

/**
 * Create opens over the tabs as a modal sheet. Its steps push inside it.
 * The mockups draw the title and the close button in the sheet itself, so
 * there is no navigation bar; swipe back returns to the previous step.
 * Android shows the modal full screen, edge to edge, so its steps start below
 * the status bar.
 */
export default function CreateStack() {
  const top = useSafeAreaInsets().top;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg, paddingTop: process.env.EXPO_OS === 'android' ? top : 0 } }} />;
}
