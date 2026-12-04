import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

/** Agents home, a thread, and Changes review, which opens over the thread. */
export default function AgentsStack() {
  return (
    <Stack screenOptions={tabStackOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[threadId]" />
      <Stack.Screen name="changes/[threadId]" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
