import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

export default function NodeStack() {
  return (
    <Stack screenOptions={tabStackOptions}>
      {/* Node create + profiles: the two edit sheets open over their profile. */}
      <Stack.Screen name="crew/[roomId]/edit" options={{ presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.7], sheetGrabberVisible: true }} />
      <Stack.Screen name="node-profile/[nodeId]/edit" options={{ presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.92], sheetGrabberVisible: true }} />
    </Stack>
  );
}
