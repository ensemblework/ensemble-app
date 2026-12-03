import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

export default function PagesStack() {
  return <Stack screenOptions={tabStackOptions} />;
}
