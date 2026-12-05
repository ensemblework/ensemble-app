import { FlashList } from '@shopify/flash-list';
import { Link, router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { useNodeBootstrap, useNodeWaiting } from '@/api/node/bootstrap';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { GlassSurface } from '@/components/glass-surface';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { MemberCluster } from '@/components/member-cluster';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { colors, radius, size, space } from '@/theme';

import { chatRows, unreadConversations, type ChatFilter, type ChatRowModel } from './chat-list';
import { ChatFace } from './face';

/**
 * Chats, the Node tab's root (design/04-node/01-chats.png): direct chats and
 * crews, newest first. A row opens its chat; + opens Create (there is no
 * new-chat page); the avatar opens the account sheet; the floating capsule
 * opens Search. Reads `GET /api/node/bootstrap` and `GET /api/node/activity`.
 */
export function ChatsScreen() {
  const boot = useNodeBootstrap();
  const waiting = useNodeWaiting();
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [pulling, setPulling] = useState(false);
  const waitingMap = useMemo(() => waiting.data ?? new Map<string, number>(), [waiting.data]);
  const rows = useMemo(() => chatRows(boot.data, waitingMap, filter), [boot.data, waitingMap, filter]);
  const unread = boot.data ? unreadConversations(boot.data.rooms) : 0;
  const initial = boot.data?.me.name?.trim().charAt(0).toUpperCase() || 'A';
  // The search capsule floats just above the tab bar, as the Agents composer does.
  const floatBottom = useAboveTabBar();

  function pull() {
    setPulling(true);
    void Promise.allSettled([boot.refetch(), waiting.refetch()]).finally(() => setPulling(false));
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Link href="/account" asChild>
              <Pressable accessibilityRole="button" accessibilityLabel="Account">
                <Avatar kind="person" initial={initial} size={size.iconButton} />
              </Pressable>
            </Link>
          ),
          headerRight: () => <GlassButton icon="add" label="Create a node or crew" onPress={() => router.push('/create')} />,
        }}
      />
      <FlashList
        data={boot.data ? rows : []}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => <ChatRow row={item} />}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: floatBottom + 80 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.tx2} />}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 6, paddingBottom: space.sm, gap: 14 }}>
            <AppText variant="largeTitle" accessibilityRole="header">
              Chats
            </AppText>
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.sm }}>
              <FilterPill label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
              <FilterPill label="Unread" count={unread} selected={filter === 'unread'} onPress={() => setFilter('unread')} />
              <FilterPill label="Groups" selected={filter === 'groups'} onPress={() => setFilter('groups')} />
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
      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Search chats"
        onPress={() => router.push('/node/search')}
        style={{ position: 'absolute', left: 14, right: 14, bottom: floatBottom }}>
        <GlassSurface fill="glass" interactive style={{ height: 52, borderRadius: radius.capsule, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 }}>
          <Icon name="search" size={19} color={colors.mu} />
          <AppText variant="body" style={{ color: colors.mu }}>
            Search chats
          </AppText>
        </GlassSurface>
      </Pressable>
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
      style={{
        height: 32,
        paddingHorizontal: 13,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: selected ? colors.buttonLight : colors.line,
        backgroundColor: selected ? colors.buttonLight : colors.s1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}>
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

function ChatRow({ row }: { row: ChatRowModel }) {
  const needs = row.waiting > 0;
  const label = [row.title, row.unread ? `${row.unread} unread` : null, needs ? 'needs you' : null, row.empty ? null : row.preview, row.time || null].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push({ pathname: '/node/[roomId]', params: { roomId: row.id } })}
      style={({ pressed }) => ({ minHeight: 74, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 2, opacity: pressed ? 0.7 : 1 })}>
      <View>
        {row.kind === 'crew' ? <MemberCluster members={row.members} size={ROW_CLUSTER} faceSize={ROW_CLUSTER_FACE} label={`${row.title} crew`} /> : <ChatFace appearance={row.face} size={ROW_FACE} />}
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
          {row.locked ? <Icon name="lock" size={12} color={colors.mu} /> : null}
          <AppText variant="rowPreview" numberOfLines={1} style={{ flex: 1, color: row.empty ? colors.mu2 : colors.mu }}>
            {row.preview}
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
            <Badge count={row.unread} tone="accent" />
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
