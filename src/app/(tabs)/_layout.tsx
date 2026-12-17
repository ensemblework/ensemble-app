import { useSegments } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useState } from 'react';

import { useShell } from '@/api/hub/shell';
import { useNodeWaiting } from '@/api/node/bootstrap';
import { useAdaptive } from '@/components/adaptive';
import { PreviewInsets } from '@/components/preview-insets';
import { useTabBarAside } from '@/components/top-tab-bar';
import { colors } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Five tabs, left to right: Today · Agents · Node · Pages · More.
 * Native tabs: iOS 26 draws the floating liquid-glass bar from the designs;
 * Android draws a Material bottom bar. Each tab nests its own Stack.
 *
 * The Agents tab uses Ensemble's own mark as a template image, tinted like
 * the system icons (`assets/images/agents-tab.png`, from
 * `scripts/export-agents-tab-icon.mjs`). The Node tab is Lucide's Network
 * (Nodes, the place, as on Hub and the Node website), a template image too
 * (`assets/images/node-tab.png`, from `scripts/export-node-tab-icon.mjs`).
 * The amber attention dot stays a badge, not part of the icon.
 */
/** A soft selection tick when a tab is pressed, as the system pickers do. */
const TAB_LISTENERS = { tabPress: () => haptics.select() };

export default function TabsLayout() {
  const { data: shell } = useShell();
  const needsMe = shell?.needsMe ?? 0;
  // Node: the amber dot when something in a chat waits for you.
  const nodeWaiting = (useNodeWaiting().data?.size ?? 0) > 0;
  // Only a tab's own screen and the board (and the Pages tab's folders and projects, lists like it) draw the tab bar in the designs. A thread, a chat (its
  // composer sits there), a page, Runs, Routines, Metrics, Recap, Files, a profile and Search have none
  // (design/README.md, 02-agents, 04-node, 05-pages-and-boards/02, 06-more).
  // Over a modal or sheet the segments are that screen's, so the tab under it keeps what it had.
  const segments = useSegments() as string[];
  const [hidden, setHidden] = useState(false);
  // iPad: the bar stays. It sits at the top there, beside the list and its detail, as in Apple's iPad apps.
  const { split } = useAdaptive();
  // Except where the tab's open detail needs the top row the bar floats in (Pages: a page with the list put away,
  // which is its full screen, or a page inside a board whose back button would sit under the bar).
  const aside = useTabBarAside((state) => (segments[0] === '(tabs)' ? (state.tabs[segments[1] ?? ''] ?? false) : false));
  if (segments[0] === '(tabs)') {
    const deeper = segments.length > 2 && !(segments[1] === 'pages' && ['board', 'folder', 'project'].includes(segments[2]!));
    if (deeper !== hidden) setHidden(deeper);
  }

  return (
    // Web preview only: its floating tab bar keeps the top of each tab clear, as iPadOS's does (src/components/preview-insets.tsx).
    <PreviewInsets tabBar>
      <NativeTabs tintColor={colors.tx} backgroundColor={colors.bg} badgeBackgroundColor={colors.amber} minimizeBehavior="never" hidden={split ? aside : hidden} screenListeners={TAB_LISTENERS}>
        <NativeTabs.Trigger name="today">
          <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="sun.max" md="wb_sunny" />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="agents">
          <NativeTabs.Trigger.Label>Agents</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={require('../../../assets/images/agents-tab.png')} renderingMode="template" />
          {needsMe > 0 ? <NativeTabs.Trigger.Badge>{String(needsMe)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="node">
          <NativeTabs.Trigger.Label>Node</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={require('../../../assets/images/node-tab.png')} renderingMode="template" />
          {nodeWaiting ? <NativeTabs.Trigger.Badge /> : null}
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
    </PreviewInsets>
  );
}
