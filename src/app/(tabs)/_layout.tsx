import { NativeTabs } from 'expo-router/native-tabs';

import { useShell } from '@/api/hub/shell';
import { colors } from '@/theme';

/**
 * Five tabs, left to right: Today · Agents · Node · Pages · More.
 * Native tabs: iOS 26 draws the floating liquid-glass bar from the designs;
 * Android draws a Material bottom bar. Each tab nests its own Stack.
 *
 * TODO(node-tab-icon): the Node tab uses the Node character face, not a
 * symbol. Export a PNG of the face and pass it with
 * `<NativeTabs.Trigger.Icon src={…} renderingMode="original" />`.
 */
export default function TabsLayout() {
  const { data: shell } = useShell();
  const needsMe = shell?.needsMe ?? 0;

  return (
    <NativeTabs tintColor={colors.tx} backgroundColor={colors.bg} badgeBackgroundColor={colors.amber} minimizeBehavior="never">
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
        <NativeTabs.Trigger.Icon sf="face.smiling" md="sentiment_satisfied" />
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
