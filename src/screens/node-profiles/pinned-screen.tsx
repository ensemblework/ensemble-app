import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';

import { useNodeBootstrap } from '@/api/node/bootstrap';
import { usePin, usePins } from '@/api/node/messages';
import { messagePreview, type NodeMessage } from '@/api/node/messages-schema';
import { useNodeDirectory } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { colors, radius, space } from '@/theme';
import { relativeTime } from '@/utils/relative-time';

import { showError } from './confirm';
import { directChatOf } from './pins';
import { ProfileError, ProfilePage, RowGroup } from './profile-ui';

/** Most pins one chat holds, when the bootstrap does not say (the web's `DEFAULT_LIMITS.pins`). */
const DEFAULT_PINS = 25;

/**
 * Pinned messages, from a node's profile (its direct chat) or a crew's
 * profile (the crew's chat), in the web's words: who wrote each pin and when,
 * its first words, and Unpin. A tap goes back to the chat at that message.
 */
export function PinnedScreen({ nodeId, roomId }: { nodeId?: string; roomId?: string }) {
  const router = useRouter();
  const boot = useNodeBootstrap();
  const directory = useNodeDirectory();
  const chatId = roomId ?? (nodeId ? directChatOf(boot.data?.rooms, nodeId) : undefined);
  const count = boot.data?.rooms.find((room) => room.id === chatId)?.pinned.length ?? 0;
  const pins = usePins(chatId ?? '', { enabled: Boolean(chatId) && count > 0 });
  const pin = usePin(chatId ?? '');
  const max = directory.data?.limits?.pins ?? DEFAULT_PINS;
  const nodes = new Map((directory.data?.nodes ?? []).map((node) => [node.id, node.name]));

  const author = (message: NodeMessage) => {
    if (message.authorKind === 'system') return 'Ensemble';
    if (message.authorKind === 'node') return (message.authorNodeId && nodes.get(message.authorNodeId)) || 'A node';
    return message.authorAccountId === directory.data?.me.id ? 'You' : 'Someone';
  };

  const loading = boot.isPending || (count > 0 && pins.isPending);
  const rows = count > 0 ? (pins.data ?? []) : [];

  // Pull to refresh: a tick as the pull goes far enough, a softer one when it is in (only the pull spins).
  const pull = usePullRefresh(() => Promise.all([boot.refetch(), pins.refetch()]));
  return (
    <ProfilePage title="Pinned messages" refreshControl={<RefreshControl {...pull} />}>
      <AppText variant="note" style={{ marginHorizontal: 4, marginTop: space.xs, marginBottom: space.lg }}>
        {roomId ? `Everyone in this crew sees these. Up to ${max}. Choose one to go to it in the chat.` : 'Both of you see these. Choose one to go to it in the chat.'}
      </AppText>
      <View>
        {loading ? (
          <LoadingSkeleton height={140} radius={radius.xl} />
        ) : boot.isError || pins.isError ? (
          <ProfileError title="Couldn't load the pinned messages" onRetry={() => void Promise.all([boot.refetch(), pins.refetch()])} />
        ) : rows.length ? (
          <RowGroup>
            {rows.map((message, index) => (
              <View key={message.id}>
                {index > 0 ? <View style={{ height: 1, marginLeft: space.lg, backgroundColor: colors.line }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${author(message)}: ${messagePreview(message)}`}
                    accessibilityHint="Goes to the message in the chat"
                    // Back to the chat under this profile (or the chat itself, when it is not under it), at the message.
                    onPress={() => chatId && router.dismissTo({ pathname: '/node/[roomId]', params: { roomId: chatId, focus: message.id } })}
                    style={({ pressed }) => ({ flex: 1, paddingLeft: space.lg, paddingRight: space.xs, paddingVertical: 12, gap: 4, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm }}>
                      <AppText variant="itemTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {author(message)}
                      </AppText>
                      <AppText variant="time">{relativeTime(message.createdAt)}</AppText>
                    </View>
                    <AppText variant="callout" numberOfLines={2}>
                      {messagePreview(message) || 'Message'}
                    </AppText>
                  </Pressable>
                  {pin.isPending && pin.variables?.messageId === message.id ? (
                    <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                      <ActivityIndicator color={colors.mu} />
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Unpin"
                      disabled={pin.isPending}
                      hitSlop={4}
                      onPress={() => pin.mutate({ messageId: message.id, pinned: false }, { onError: (failure) => showError("Couldn't unpin it", failure) })}
                      style={({ pressed }) => ({ width: 48, height: 48, marginRight: space.xs, alignItems: 'center', justifyContent: 'center', borderRadius: radius.capsule, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
                      <Icon name="unpin" size={18} color={colors.mu} />
                    </Pressable>
                  )}
                </View>
              </View>
            ))}
          </RowGroup>
        ) : (
          <AppText variant="callout" style={{ color: colors.mu, marginHorizontal: 4 }}>
            Nothing is pinned. Pin a message from its menu (hover it, or press and hold on a phone).
          </AppText>
        )}
      </View>
    </ProfilePage>
  );
}
