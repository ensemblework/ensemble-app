import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { useNodeBootstrap, useNodeWaiting } from '@/api/node/bootstrap';
import { useBusyRooms } from '@/api/node/messages';
import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { MemberCluster } from '@/components/member-cluster';
import { TabRootHeader, useIsOpenBeside, useOpenDetail } from '@/components/split-view';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { chatRows, unreadConversations, type ChatFilter, type ChatRowModel } from './chat-list';
import { ChatFace } from './face';

/**
 * Chats, the Node tab's root (design/04-node/01-chats.png): direct chats and
 * crews, newest first. A row opens its chat; + opens Create (there is no
 * new-chat page); the avatar opens the account sheet; the search button in
 * the top bar opens Search. Reads `GET /api/node/bootstrap` and
 * `GET /api/node/activity`.
 */
export function ChatsScreen() {
  const boot = useNodeBootstrap();
  const waiting = useNodeWaiting();
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [pulling, setPulling] = useState(false);
  const waitingMap = useMemo(() => waiting.data ?? new Map<string, number>(), [waiting.data]);
  const rows = useMemo(() => chatRows(boot.data, waitingMap, filter), [boot.data, waitingMap, filter]);
  // A node at work in a chat: its row says "Working…" (DESIGN_SPEC §4.2), the same as on the web.
  const busy = useBusyRooms();
  const unread = boot.data ? unreadConversations(boot.data.rooms) : 0;
  // The list's end stays clear of the floating tab bar.
  const floatBottom = useAboveTabBar();

  function pickFilter(next: ChatFilter) {
    if (next !== filter) haptics.select();
    setFilter(next);
  }

  function pull() {
    setPulling(true);
    void Promise.allSettled([boot.refetch(), waiting.refetch()]).finally(() => setPulling(false));
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TabRootHeader
        avatarSize={size.iconButton}
        right={() => (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GlassButton icon="search" label="Search chats" onPress={() => router.push('/node/search')} />
            <GlassButton icon="add" label="Create a node or crew" onPress={() => router.push('/create')} />
          </View>
        )}
      />
      <FlashList
        data={boot.data ? rows : []}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => <ChatRow row={item} busy={busy.has(item.id)} />}
        extraData={busy}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: floatBottom + space.xl }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.tx2} />}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 6, paddingBottom: space.sm, gap: 14 }}>
            <AppText variant="largeTitle" accessibilityRole="header">
              Chats
            </AppText>
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.sm }}>
              <FilterPill label="All" selected={filter === 'all'} onPress={() => pickFilter('all')} />
              <FilterPill label="Unread" count={unread} selected={filter === 'unread'} onPress={() => pickFilter('unread')} />
              <FilterPill label="Groups" selected={filter === 'groups'} onPress={() => pickFilter('groups')} />
            </View>
          </View>
        }
        ListEmptyComponent={
          boot.isPending ? (
            <ChatsLoading />
          ) : boot.isError ? (
            <View style={{ paddingTop: space.xxl }}>
              <ErrorState title="Couldn't load your chats" onRetry={() => void boot.refetch()} />
            </View>
          ) : (
            <EmptyChats filter={filter} />
          )
        }
      />
    </View>
  );
}

function FilterPill({ label, count, selected, onPress }: { label: string; count?: number; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => ({
        transform: [{ scale: pressed ? 0.95 : 1 }],
        height: 32,
        paddingHorizontal: 13,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: selected ? colors.buttonLight : colors.line,
        backgroundColor: selected ? colors.buttonLight : colors.s1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      })}>
      <AppText variant="filterLabel" style={{ color: selected ? colors.buttonLightText : colors.tx2 }}>
        {label}
      </AppText>
      {count ? (
        <AppText variant="filterLabel" style={{ color: selected ? colors.buttonLightText : colors.mu2 }}>
          {count}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/**
 * A row's face, a little larger than the mockup's 52 pt box (the owner asked
 * for slightly bigger faces in the list; inside a chat they stay as drawn).
 */
const ROW_FACE = 56;
/** A crew's cluster, grown by about the same share (54/36 in the mockup). */
const ROW_CLUSTER = 58;
const ROW_CLUSTER_FACE = 39;

function ChatRow({ row, busy }: { row: ChatRowModel; busy: boolean }) {
  const open = useOpenDetail();
  const href = { pathname: '/node/[roomId]', params: { roomId: row.id } } as const;
  // On an iPad the open chat's row stays marked in the list beside it.
  const selected = useIsOpenBeside(href);
  const needs = row.waiting > 0;
  const label = [row.title, row.unread ? `${row.unread} unread` : null, needs ? 'needs you' : null, busy ? 'working' : row.empty ? null : row.preview, row.time || null].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => open(href)}
      style={({ pressed }) => ({
        minHeight: 74,
        paddingVertical: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: selected ? space.sm : 2,
        marginHorizontal: selected ? -6 : 0,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        backgroundColor: selected ? colors.s2 : pressed ? colors.s1 : 'transparent',
        // A press sinks the row a little, as a list row in Claude Duet does.
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}>
      <View>
        {row.kind === 'crew' ? <MemberCluster members={row.members} size={ROW_CLUSTER} faceSize={ROW_CLUSTER_FACE} label={`${row.title} crew`} /> : <ChatFace appearance={row.face} size={ROW_FACE} state={busy ? 'working' : undefined} animated={busy} />}
        {needs ? (
          <View style={{ position: 'absolute', right: -4, top: -4, width: 19, height: 19, borderRadius: radius.capsule, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Badge dot tone="amber" />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="rowTitle" numberOfLines={1}>
          {row.title}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
          {row.locked && !busy ? <Icon name="lock" size={12} color={colors.mu} /> : null}
          <AppText variant="rowPreview" numberOfLines={1} style={{ flex: 1, color: busy ? colors.tx2 : row.empty ? colors.mu2 : row.unread ? colors.tx2 : colors.mu }}>
            {busy ? 'Working…' : row.preview}
          </AppText>
        </View>
      </View>
      <View style={{ alignSelf: 'flex-start', marginTop: 14 }}>
        {needs ? (
          <AppText variant="caption" style={{ color: colors.amber, fontWeight: '600' }}>
            Needs you
          </AppText>
        ) : row.unread ? (
          <View style={{ marginTop: -1 }}>
            <UnreadCount count={row.unread} />
          </View>
        ) : row.time ? (
          <AppText variant="caption" color="mu2">
            {row.time}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Node's unread count: Satin Gold, as on the web (DESIGN_SPEC §2.1). */
function UnreadCount({ count }: { count: number }) {
  return (
    <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: radius.capsule, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' }}>
      <AppText variant="meta" style={{ color: colors.onTint, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
        {count > 99 ? '99+' : count}
      </AppText>
    </View>
  );
}

function EmptyChats({ filter }: { filter: ChatFilter }) {
  const copy =
    filter === 'unread'
      ? { title: 'All read', body: 'Nothing new in your chats.' }
      : filter === 'groups'
        ? { title: 'No crews yet', body: 'A crew is a team of your nodes in one conversation. Make one with +.' }
        : { title: 'No chats yet', body: 'Make a node or a crew with + to start talking.' };
  return (
    <View style={{ paddingTop: 80, alignItems: 'center', gap: 8, paddingHorizontal: 40 }}>
      <AppText variant="headline">{copy.title}</AppText>
      <AppText variant="callout" style={{ color: colors.mu, textAlign: 'center' }}>
        {copy.body}
      </AppText>
    </View>
  );
}

function ChatsLoading() {
  return (
    <View accessibilityLabel="Loading chats" style={{ gap: 18, paddingTop: 10, paddingHorizontal: 2 }}>
      {[0, 1, 2, 3, 4].map((row) => (
        <View key={row} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <LoadingSkeleton height={ROW_FACE} width={ROW_FACE} radius={ROW_FACE / 2} />
          <View style={{ flex: 1, gap: 8 }}>
            <LoadingSkeleton height={15} width="45%" />
            <LoadingSkeleton height={12} width="80%" />
          </View>
        </View>
      ))}
    </View>
  );
}
