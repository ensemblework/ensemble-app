import { useRouter } from 'expo-router';

import { useDeleteCrew, useExportCrew } from '@/api/node/crews';
import type { NodeRoomInfo } from '@/api/node/nodes';

import { confirmAction, showError } from './confirm';

/** Export as Markdown and Delete crew, shared by the crew profile's ••• menu and the Members screen. */
export function useCrewActions(room: NodeRoomInfo | undefined) {
  const router = useRouter();
  const exporter = useExportCrew();
  const remover = useDeleteCrew();
  const name = room?.title ?? 'this crew';

  const exportCrew = () => {
    if (!room) return;
    exporter.mutate({ roomId: room.id, title: room.title }, { onError: (failure) => showError("Couldn't export", failure) });
  };

  const deleteCrew = async () => {
    if (!room) return;
    const ok = await confirmAction({
      title: `Delete ${name}?`,
      message: 'The crew and its chat are deleted for everyone in it. Its nodes stay. This cannot be undone.',
      action: 'Delete crew',
      destructive: true,
    });
    if (!ok) return;
    remover.mutate(room.id, {
      // Back to Chats: the crew's chat and profile are gone.
      onSuccess: () => router.dismissAll(),
      onError: (failure) => showError(`Couldn't delete ${name}`, failure),
    });
  };

  return { exportCrew, deleteCrew, exporting: exporter.isPending, deleting: remover.isPending };
}
