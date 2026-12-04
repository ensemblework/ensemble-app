import { useSegments } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { useShell } from '@/api/hub/shell';
import { colors } from '@/theme';

/**
 * Five tabs, left to right: Today · Agents · Node · Pages · More.
 * Native tabs: iOS 26 draws the floating liquid-glass bar from the designs;
 * Android draws a Material bottom bar. Each tab nests its own Stack.
 *
 * The Node tab uses the coral spark face, exported to
 * `assets/images/node-tab.png`. The amber attention dot stays a badge,
 * not part of the icon.
 */
export default function TabsLayout() {
  const { data: shell } = useShell();
  const needsMe = shell?.needsMe ?? 0;
  // Agents: a thread and its Changes review have no tab bar in the designs (02-agents/02, 03, 04, 06).
  const segments = useSegments() as string[];
  const hidden = segments[1] === 'agents' && segments.length > 2;

  return (
    <NativeTabs tintColor={colors.tx} backgroundColor={colors.bg} badgeBackgroundColor={colors.amber} minimizeBehavior="never" hidden={hidden}>
      <NativeTabs.Trigger name="today">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sun.max" md="wb_sunny" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="agents">
        <NativeTabs.Trigger.Label>Agents</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="apple.terminal" md="terminal" />
        {needsMe > 0 ? <NativeTabs.Trigger.Badge>{String(needsMe)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="node">
        <NativeTabs.Trigger.Label>Node</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={require('../../../assets/images/node-tab.png')} renderingMode="original" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="pages">
        <NativeTabs.Trigger.Label>Pages</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="doc.text" md="description" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="more">
        <NativeTabs.Trigger.Label>More</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="square.grid.2x2" md="apps" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
