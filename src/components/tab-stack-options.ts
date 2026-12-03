import { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { colors } from '@/theme';

type StackOptions = ComponentProps<typeof Stack>['screenOptions'];

/**
 * Header defaults for every tab's Stack. Native headers on iOS 26 draw bar
 * buttons as liquid-glass circles, matching the designs' 44 pt glass buttons.
 * Root tab screens hide the title (they draw a large title in content, as in
 * the mockups); pushed screens set their own title or a header capsule.
 */
export const tabStackOptions: StackOptions = {
  headerTransparent: true,
  headerShadowVisible: false,
  headerTintColor: colors.tx,
  headerTitle: '',
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bg },
};
