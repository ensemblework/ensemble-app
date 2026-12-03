import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

export default function AgentsStack() {
  return <Stack screenOptions={tabStackOptions} />;
}
