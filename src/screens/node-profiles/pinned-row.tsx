import { useRouter } from 'expo-router';
import { Alert } from 'react-native';

import { useNodeBootstrap } from '@/api/node/bootstrap';
import { messagePreview } from '@/api/node/messages-schema';
import { usePins } from '@/api/node/messages';
import { useActionSheet } from '@/screens/node-chats/action-sheet';

import { pinLabel } from './pins';
import { ProfileRow, RowGroup } from './profile-ui';

/**
 * Pinned messages, on the node and crew profiles (the chat header has no
 * ••• menu; the capsule opens the profile). Shown only when the chat has
 * pins. A pin opens the chat at that message.
 */
export function PinnedRow({ roomId }: { roomId: string | undefined }) {
  const router = useRouter();
  const boot = useNodeBootstrap();
  const count = boot.data?.rooms.find((room) => room.id === roomId)?.pinned.length ?? 0;
  const pins = usePins(roomId ?? '', { enabled: Boolean(roomId) && count > 0 });
  const sheet = useActionSheet();
  if (!roomId || !count) return null;

  const open = () => {
    const rows = pins.data ?? [];
    if (!rows.length) {
      // Still loading: the row shows it is busy. Loaded with nothing, or failed: say so.
      if (pins.isError || pins.data) Alert.alert("Couldn't load the pinned messages", 'Try again in a moment.');
      void pins.refetch();
      return;
    }
    sheet.show({
      title: 'Pinned messages',
      options: rows.slice(0, 8).map((row) => ({
        label: pinLabel(messagePreview(row)),
        // Back to the chat under this profile (or the chat itself, when it is not under it), at the message.
        onPress: () => router.dismissTo({ pathname: '/node/[roomId]', params: { roomId, focus: row.id } }),
      })),
    });
  };

  return (
    <>
      <RowGroup>
        <ProfileRow first icon="pin" label="Pinned messages" value={String(count)} busy={pins.isFetching && !pins.data} onPress={open} accessibilityHint="Lists them; one opens the chat at that message" />
      </RowGroup>
      {sheet.element}
    </>
  );
}
