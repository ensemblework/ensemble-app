import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, View } from 'react-native';

import { useNodeBootstrap } from '@/api/node/bootstrap';
import { usePins } from '@/api/node/messages';
import { messagePreview, type NodeMessage } from '@/api/node/messages-schema';
import { useNodeDirectory } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, radius, space } from '@/theme';
import { relativeTime } from '@/utils/relative-time';

import { directChatOf } from './pins';
import { ProfileError, ProfilePage, RowGroup } from './profile-ui';

/**
 * Pinned messages, from a node's profile (its direct chat) or a crew's
 * profile (the crew's chat): each pin's first words, who wrote it and when.
 * A tap goes back to the chat at that message.
 */
export function PinnedScreen({ nodeId, roomId }: { nodeId?: string; roomId?: string }) {
  const router = useRouter();
  const boot = useNodeBootstrap();
  const directory = useNodeDirectory();
  const chatId = roomId ?? (nodeId ? directChatOf(boot.data?.rooms, nodeId) : undefined);
  const count = boot.data?.rooms.find((room) => room.id === chatId)?.pinned.length ?? 0;
  const pins = usePins(chatId ?? '', { enabled: Boolean(chatId) && count > 0 });
  const nodes = new Map((directory.data?.nodes ?? []).map((node) => [node.id, node.name]));

  const author = (message: NodeMessage) => {
    if (message.authorKind === 'system') return 'Ensemble';
    if (message.authorKind === 'node') return (message.authorNodeId && nodes.get(message.authorNodeId)) || 'Node';
    return message.authorAccountId === directory.data?.me.id ? 'You' : 'Someone';
  };

  const loading = boot.isPending || (count > 0 && pins.isPending);
  const rows = count > 0 ? (pins.data ?? []) : [];

  return (
    <ProfilePage title="Pinned messages" refreshControl={<RefreshControl refreshing={pins.isRefetching} onRefresh={() => void Promise.all([boot.refetch(), pins.refetch()])} tintColor={colors.mu} />}>
      <View style={{ marginTop: space.sm }}>
        {loading ? (
          <LoadingSkeleton height={140} radius={radius.xl} />
        ) : boot.isError || pins.isError ? (
          <ProfileError title="Couldn't load the pinned messages" onRetry={() => void Promise.all([boot.refetch(), pins.refetch()])} />
        ) : rows.length ? (
          <RowGroup>
            {rows.map((message, index) => (
              <Pressable
                key={message.id}
                accessibilityRole="button"
                accessibilityLabel={`${author(message)}: ${messagePreview(message)}`}
                accessibilityHint="Opens the chat at this message"
                // Back to the chat under this profile (or the chat itself, when it is not under it), at the message.
                onPress={() => chatId && router.dismissTo({ pathname: '/node/[roomId]', params: { roomId: chatId, focus: message.id } })}
                style={({ pressed }) => ({ backgroundColor: pressed ? colors.s2 : 'transparent' })}>
                {index > 0 ? <View style={{ height: 1, marginLeft: space.lg, backgroundColor: colors.line }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: space.lg, paddingRight: space.md, paddingVertical: 12 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <AppText variant="body" numberOfLines={3}>
                      {messagePreview(message) || 'Message'}
                    </AppText>
                    <AppText variant="caption">{`${author(message)} · ${relativeTime(message.createdAt)}`}</AppText>
                  </View>
                  <Icon name="chevronRight" size={14} color={colors.mu2} />
                </View>
              </Pressable>
            ))}
          </RowGroup>
        ) : (
          <AppText variant="callout" style={{ color: colors.mu, marginHorizontal: 4 }}>
            {chatId ? 'None yet. Long-press a message in the chat and choose Pin.' : 'There is no chat to pin messages in yet.'}
          </AppText>
        )}
      </View>
    </ProfilePage>
  );
}
