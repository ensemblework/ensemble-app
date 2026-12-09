import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { faceOf, useNodeBootstrap, type NodeRoom } from '@/api/node/bootstrap';
import { canSearch, SEARCH_FILTERS, searchRows, useNodeSearch, type SearchAuthor, type SearchRow } from '@/api/node/search';
import { useAdaptive, useSheetCard } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { MemberCluster } from '@/components/member-cluster';
import { SegmentedControl } from '@/components/segmented-control';
import { openInTab, usePaneWidth } from '@/components/split-view';
import { colors, radius, space, type } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { ChatFace } from './face';

/**
 * Search every conversation (design/04-node/02-search.png): a glass card over
 * the chats, All / People / Nodes, hits with the matched words marked.
 * Tapping a hit opens that chat at the message. `GET /api/node/search`.
 */
export function SearchScreen() {
  const insets = useSafeAreaInsets();
  // iPad: a form sheet's width, centred, not stretched across the screen.
  // Within the Node pane beside the chats (it floats over the pane, not the list).
  const card = useSheetCard(usePaneWidth());
  const { split } = useAdaptive();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(0);
  const author: SearchAuthor = SEARCH_FILTERS[filter]?.author ?? 'all';

  // Ask the server once typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 250);
    return () => clearTimeout(timer);
  }, [text]);

  const search = useNodeSearch(query, author);
  const boot = useNodeBootstrap();
  const rooms = useMemo(() => new Map((boot.data?.rooms ?? []).map((room) => [room.id, room])), [boot.data]);
  const rows = useMemo(() => (search.data && canSearch(query) ? searchRows(search.data, query) : []), [search.data, query]);

  function open(row: SearchRow) {
    const href = { pathname: '/node/[roomId]', params: { roomId: row.roomId, focus: row.messageId } } as const;
    // Search takes its own place on a phone. On an iPad it can sit over an open chat: the chat it
    // finds replaces that one beside the list, never lands over it (openInTab).
    openInTab(href, () => (split ? router.push(href) : router.replace(href)));
  }

  return (
    <View style={{ flex: 1 }}>
      <BlurView intensity={30} tint="dark" style={{ position: 'absolute', inset: 0 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Close search" onPress={() => goBackOr('/node')} style={{ position: 'absolute', inset: 0, backgroundColor: colors.scrim }} />
      <View
        accessibilityViewIsModal
        style={{
          marginTop: insets.top + 8,
          marginHorizontal: 14,
          maxHeight: '86%',
          backgroundColor: colors.searchCard,
          borderRadius: radius.sheet,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: colors.glassLine,
          paddingTop: space.lg,
          paddingHorizontal: space.lg,
          paddingBottom: 10,
          boxShadow: `0 20px 50px ${colors.shadow}`,
          ...card,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="headline" accessibilityRole="header" style={{ fontWeight: '700' }}>
            Search
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close search"
            hitSlop={8}
            onPress={() => goBackOr('/node')}
            style={{ width: 36, height: 36, borderRadius: radius.capsule, backgroundColor: colors.s3, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={16} />
          </Pressable>
        </View>
        <View
          style={{
            marginTop: 14,
            height: 46,
            borderRadius: radius.capsule,
            backgroundColor: colors.segment,
            borderWidth: 1,
            borderColor: colors.line,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
            paddingHorizontal: 14,
          }}>
          <Icon name="search" size={18} color={colors.mu} />
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            placeholder="Search every conversation"
            placeholderTextColor={colors.mu}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search every conversation"
            style={{ flex: 1, color: colors.tx, fontSize: type.body.fontSize, height: 44 }}
          />
          {text ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={15} onPress={() => setText('')}>
              <Icon name="close" size={15} color={colors.mu} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ marginTop: 12, width: 216 }}>
          <SegmentedControl values={SEARCH_FILTERS.map((row) => row.label)} selectedIndex={filter} onChange={setFilter} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ marginTop: space.sm, flexGrow: 0 }}>
          <Results query={query} rows={rows} rooms={rooms} pending={search.isFetching && !search.data} failed={search.isError} onRetry={() => void search.refetch()} onOpen={open} />
        </ScrollView>
      </View>
    </View>
  );
}

function Results({
  query,
  rows,
  rooms,
  pending,
  failed,
  onRetry,
  onOpen,
}: {
  query: string;
  rows: SearchRow[];
  rooms: ReadonlyMap<string, NodeRoom>;
  pending: boolean;
  failed: boolean;
  onRetry: () => void;
  onOpen: (row: SearchRow) => void;
}) {
  if (!query.trim()) return <Hint text="Find a message in any chat or crew." />;
  if (!canSearch(query)) return <Hint text="Type at least two characters." />;
  if (failed && !rows.length) {
    return (
      <View style={{ paddingVertical: space.lg, alignItems: 'center', gap: space.sm }}>
        <AppText variant="callout" style={{ color: colors.mu }}>
          {"Couldn't search. Check the connection."}
        </AppText>
        <Pressable accessibilityRole="button" onPress={onRetry} style={{ height: 36, paddingHorizontal: 16, borderRadius: radius.capsule, backgroundColor: colors.s3, justifyContent: 'center' }}>
          <AppText variant="callout" style={{ color: colors.tx, fontWeight: '600' }}>
            Try again
          </AppText>
        </Pressable>
      </View>
    );
  }
  if (pending) {
    return (
      <View accessibilityLabel="Searching" style={{ gap: 18, paddingVertical: 12 }}>
        {[0, 1, 2].map((row) => (
          <View key={row} style={{ flexDirection: 'row', gap: 12 }}>
            <LoadingSkeleton height={40} width={40} radius={radius.capsule} />
            <View style={{ flex: 1, gap: 8 }}>
              <LoadingSkeleton height={14} width="40%" />
              <LoadingSkeleton height={12} width="90%" />
            </View>
          </View>
        ))}
      </View>
    );
  }
  if (!rows.length) return <Hint text={`No messages with “${query.trim()}”.`} />;
  return (
    <View>
      {rows.map((row, index) => (
        <View key={row.key}>
          {index > 0 ? <View style={{ height: 1, backgroundColor: colors.line }} /> : null}
          <Hit row={row} room={rooms.get(row.roomId)} onPress={() => onOpen(row)} />
        </View>
      ))}
    </View>
  );
}

function Hint({ text }: { text: string }) {
  return (
    <AppText variant="callout" style={{ color: colors.mu, paddingVertical: space.lg, paddingHorizontal: 4 }}>
      {text}
    </AppText>
  );
}

function Hit({ row, room, onPress }: { row: SearchRow; room: NodeRoom | undefined; onPress: () => void }) {
  const nodes = room?.members.flatMap((member) => (member.kind === 'node' ? [member.node] : [])) ?? [];
  const when = new Date(row.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  const plain = row.segments.map((part) => part.text).join('');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${when}, ${plain}`}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}>
      {room?.kind === 'crew' ? (
        <MemberCluster members={nodes.map((node) => ({ id: node.id, appearance: faceOf(node.avatar), name: node.name }))} size={40} faceSize={26} />
      ) : (
        <ChatFace appearance={faceOf(nodes[0]?.avatar)} size={40} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <AppText variant="capsuleTitle" numberOfLines={1} style={{ flexShrink: 1, fontWeight: '700' }}>
            {row.title}
          </AppText>
          <AppText variant="caption" color="mu2">
            {when}
          </AppText>
        </View>
        <AppText variant="rowPreview" numberOfLines={3} style={{ marginTop: 3, lineHeight: 20 }}>
          {row.segments.map((part, index) =>
            part.match ? (
              <AppText key={index} variant="rowPreview" style={{ backgroundColor: colors.searchMark, color: colors.searchMarkText, borderRadius: radius.xs }}>
                {part.text}
              </AppText>
            ) : (
              part.text
            ),
          )}
        </AppText>
      </View>
    </Pressable>
  );
}
