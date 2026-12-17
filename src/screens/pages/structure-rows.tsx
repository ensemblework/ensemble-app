import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import type { DirectoryPage } from '@/api/hub/pages';
import { visibleRows, type PageTreeNode } from '@/api/hub/pages-tree';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { useInSidebar } from '@/components/split-view';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { pageIcon } from './format';
import { KINDS, type KindTone } from './kinds';

const ROW = 44;
/** Beside a detail on a tablet the list has the height to breathe: roomier rows. */
const ROW_SIDEBAR = 48;
const INDENT = 22;

export type Twisty = 'open' | 'closed' | 'none';

type TreeRowProps = {
  icon: IconName;
  title: string;
  subtitle?: string;
  /** What VoiceOver says after the title (a row whose subtitle says what it opens); a held row says it has more actions. */
  hint?: string;
  /** Pages inside (a folder) or cards on a board. */
  count?: number;
  countLabel?: string;
  depth: number;
  twisty: Twisty;
  onToggle?: () => void;
  onPress: () => void;
  /** Hold the row: its menu (favourite, rename, move, delete…). */
  onLongPress?: () => void;
  /** A star after the title: it is a favourite. */
  starred?: boolean;
  /** Shows a chevron: the row drills into a screen (a board, a folder, a project). */
  chevron?: boolean;
  dimmed?: boolean;
  /** On an iPad: what this row opens is open beside the list. */
  selected?: boolean;
  /** Its kind's soft colour (pages blue, boards purple, projects green): the icon when `tinted`, and the open row's wash. */
  tone?: KindTone;
  /** Draw the icon in the tone's colour (boards and projects; pages keep grey icons so a long tree stays calm). */
  tinted?: boolean;
};

/**
 * A row of the Pages tab's lists: a twisty that shows what is inside (a page's pages, a board's
 * pages), then the icon and title, which open it. Holding the row opens its menu. Long titles
 * stay on one line, cut at the end.
 */
export function TreeRow({ icon, title, subtitle, hint, count, countLabel = 'pages inside', depth, twisty, onToggle, onPress, onLongPress, starred, chevron, dimmed, selected = false, tone, tinted = false }: TreeRowProps) {
  // In the list beside a detail (iPad) a row opens beside it rather than pushing, so it has no chevron.
  const inSidebar = useInSidebar();
  const height = inSidebar ? ROW_SIDEBAR : ROW;
  const iconColor = (tinted || selected) && tone ? tone.color : colors.mu;
  return (
    <View style={{ minHeight: height, flexDirection: 'row', alignItems: 'center', paddingLeft: 4 + depth * INDENT, opacity: dimmed ? 0.55 : 1 }}>
      {/* The twisty and the row are separate buttons: one shows the pages inside, the other opens it.
          The twisty is a full row high and 32 pt wide (44 pt with its slop), its chevron where the mockup draws it. */}
      <Pressable
        accessibilityRole={twisty === 'none' ? undefined : 'button'}
        accessibilityLabel={twisty === 'none' ? undefined : twisty === 'open' ? `Hide what is in ${title}` : `Show what is in ${title}`}
        accessibilityState={twisty === 'none' ? undefined : { expanded: twisty === 'open' }}
        accessibilityElementsHidden={twisty === 'none'}
        importantForAccessibility={twisty === 'none' ? 'no-hide-descendants' : 'auto'}
        disabled={twisty === 'none'}
        onPress={() => {
          haptics.select();
          onToggle?.();
        }}
        hitSlop={{ left: 8, right: 4 }}
        style={({ pressed }) => ({ width: 32, height, marginLeft: -8, marginRight: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: pressed ? colors.s1 : 'transparent' })}>
        {twisty === 'none' ? null : <Icon name={twisty === 'open' ? 'chevronDown' : 'chevronRight'} size={13} color={colors.mu2} />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={count ? `${title}, ${count} ${countLabel}` : title}
        accessibilityHint={hint ?? (onLongPress ? 'Hold for more actions' : undefined)}
        accessibilityState={selected ? { selected } : undefined}
        accessibilityActions={onLongPress ? [{ name: 'longpress', label: 'More actions' }] : undefined}
        onAccessibilityAction={onLongPress ? () => onLongPress() : undefined}
        onPress={onPress}
        onLongPress={
          onLongPress
            ? () => {
                haptics.lift();
                onLongPress();
              }
            : undefined
        }
        delayLongPress={380}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: height,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 9,
          paddingRight: inSidebar ? space.sm : 4,
          paddingLeft: inSidebar ? space.xxs : 0,
          borderRadius: radius.sm,
          borderCurve: 'continuous',
          backgroundColor: selected ? (tone?.wash ?? colors.s2) : pressed ? colors.s1 : 'transparent',
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}>
        <View style={{ width: 24, alignItems: 'center' }}>
          <Icon name={icon} size={19} color={iconColor} />
        </View>
        <View style={{ flex: 1, paddingVertical: subtitle ? 6 : 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <AppText variant="treeRow" numberOfLines={1} style={{ flexShrink: 1, fontWeight: selected ? '600' : undefined }}>
              {title}
            </AppText>
            {starred ? <Icon name="starFill" size={11} color={colors.mu2} /> : null}
          </View>
          {subtitle ? (
            <AppText variant="caption" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {count ? (
          <AppText variant="caption" style={{ color: colors.mu2 }}>
            {count}
          </AppText>
        ) : null}
        {chevron && !inSidebar ? <Icon name="chevronRight" size={12} color={colors.mu2} /> : null}
      </Pressable>
    </View>
  );
}

/** A group's heading, with its count, and an optional small button at the right (Sort, Add). */
export function SectionLabel({ title, count, action }: { title: string; count?: number; action?: { label: string; icon?: IconName; onPress: () => void; accessibilityLabel?: string } }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxl, marginBottom: 10, paddingHorizontal: 2, minHeight: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <AppText variant="section" accessibilityRole="header">
          {title}
        </AppText>
        {count !== undefined ? (
          <AppText variant="caption" style={{ color: colors.mu2, fontWeight: '500' }}>
            {count}
          </AppText>
        ) : null}
      </View>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel ?? action.label}
          onPress={() => {
            haptics.tap();
            action.onPress();
          }}
          hitSlop={10}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.5 : 1 })}>
          {action.icon ? <Icon name={action.icon} size={13} color={colors.mu} /> : null}
          <AppText variant="caption" style={{ color: colors.mu, fontWeight: '500' }}>
            {action.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return (
    <AppText variant="callout" style={{ color: colors.mu, paddingVertical: space.md }}>
      {children}
    </AppText>
  );
}

/** A row that makes something new in place ("New page", "New board"…), at the end of a list. */
export function AddRow({ label, depth = 0, onPress }: { label: string; depth?: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ minHeight: ROW, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 4 + depth * INDENT + 25, borderRadius: radius.sm, backgroundColor: pressed ? colors.s1 : 'transparent' })}>
      <View style={{ width: 24, alignItems: 'center' }}>
        <Icon name="add" size={17} color={colors.mu2} />
      </View>
      <AppText variant="treeRow" style={{ color: colors.mu }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export type PageRowHandlers = {
  open: (page: DirectoryPage) => void;
  /** On an iPad: the page is open beside the list. */
  isOpen?: (page: DirectoryPage) => boolean;
  menu: (page: DirectoryPage) => void;
  isFavourite: (id: string) => boolean;
};

/** A page in a tree: its pages show under it when its twisty is open. */
export function PageRow({ page, depth, count, twisty = 'none', onToggle, subtitle, handlers }: { page: DirectoryPage; depth: number; count?: number; twisty?: Twisty; onToggle?: () => void; subtitle?: string; handlers: PageRowHandlers }) {
  return (
    <TreeRow
      tone={KINDS.pages}
      icon={pageIcon(page) ?? 'document'}
      title={page.title || 'Untitled'}
      subtitle={subtitle}
      count={count}
      depth={depth}
      twisty={twisty}
      onToggle={onToggle}
      starred={handlers.isFavourite(page.id)}
      selected={handlers.isOpen?.(page) ?? false}
      onPress={() => handlers.open(page)}
      onLongPress={() => handlers.menu(page)}
    />
  );
}

/** Pages of a tree, depth first, skipping what is inside closed pages. */
export function PageNodes({ nodes, depth, expanded, onToggle, handlers }: { nodes: readonly PageTreeNode[]; depth: number; expanded: ReadonlySet<string>; onToggle: (key: string) => void; handlers: PageRowHandlers }) {
  return visibleRows(nodes, expanded).map(({ node, depth: level, expanded: open }) => (
    <PageRow
      key={node.page.id}
      page={node.page}
      depth={depth + level}
      count={node.count}
      twisty={node.children.length ? (open ? 'open' : 'closed') : 'none'}
      onToggle={() => onToggle(node.page.id)}
      handlers={handlers}
    />
  ));
}
