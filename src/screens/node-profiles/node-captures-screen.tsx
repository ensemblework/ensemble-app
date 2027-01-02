import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';

import { captureKept, captureShow, captureThumbnail, downloadCapture, durationLabel, useNodeCaptures, type NodeCapture } from '@/api/node/captures';
import { useNodeDirectory } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { colors, radius, space } from '@/theme';

import { showNotice } from './confirm';
import { ProfileError, ProfilePage } from './profile-ui';

const COLUMNS = 3;
const GAP = 4;

/**
 * Captures, from the node profile: the screenshots and videos the node took
 * on your computers, newest first, as a grid. A tap downloads one and opens
 * it through the system (Quick Look, else the share sheet), never in the app.
 * A held one waits on its card in the chat (checked on the web); one kept on
 * the computer cannot be opened from here.
 */
export function NodeCapturesScreen({ nodeId }: { nodeId: string }) {
  const directory = useNodeDirectory();
  const captures = useNodeCaptures(nodeId);
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  const [width, setWidth] = useState(0);
  const [opening, setOpening] = useState<string | null>(null);
  const tile = width ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0;
  const name = node?.name ?? 'This node';

  const open = async (capture: NodeCapture) => {
    const kept = captureKept(capture);
    if (kept === 'held') {
      showNotice('Waiting for you to check it', `${capture.holdReason ? `${capture.holdReason} ` : ''}It waits on its card in ${name}'s chat until you check it on the web.`);
      return;
    }
    if (kept === 'local') {
      showNotice('Kept on the computer', 'Uploading is off on the computer that took it, so it stays there.');
      return;
    }
    setOpening(capture.id);
    try {
      const local = await downloadCapture(capture);
      if (await File.canPreview(local, { mimeType: capture.mime ?? undefined })) await File.preview(local, { title: capture.name ?? 'Capture', mimeType: capture.mime ?? undefined });
      else if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(local.uri, { mimeType: capture.mime ?? undefined, dialogTitle: capture.name ?? 'Capture' });
      else throw new Error('Sharing is not available on this device.');
    } catch (error) {
      const text = error instanceof Error ? error.message : '';
      if (!/cancel/i.test(text)) showNotice("Couldn't open it", text && text.length < 160 ? text : 'Check the connection and try again.');
    } finally {
      setOpening(null);
    }
  };

  // Pull to refresh: a tick as the pull goes far enough, a softer one when it is in (only the pull spins).
  const pull = usePullRefresh(() => captures.refetch());
  return (
    <ProfilePage title="Captures" refreshControl={<RefreshControl {...pull} />}>
      <AppText variant="note" style={{ marginHorizontal: 4, marginTop: space.xs, marginBottom: space.lg }}>
        {`Screenshots and videos ${name} took on your computers. One that may show something private waits on a card in its chat until you check it.`}
      </AppText>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {captures.isPending ? (
          <View style={{ flexDirection: 'row', gap: GAP }}>
            {[0, 1, 2].map((index) => (
              <View key={index} style={{ flex: 1 }}>
                <LoadingSkeleton height={tile || 110} radius={radius.sm} />
              </View>
            ))}
          </View>
        ) : captures.isError ? (
          <ProfileError title="Couldn't load the captures" onRetry={() => void captures.refetch()} />
        ) : !captures.data?.length ? (
          <AppText variant="callout" style={{ color: colors.mu, marginHorizontal: 4 }}>
            Nothing yet.
          </AppText>
        ) : tile ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
            {captures.data.map((capture) => (
              <CaptureTile key={capture.id} capture={capture} size={tile} busy={opening === capture.id} onPress={() => void open(capture)} />
            ))}
          </View>
        ) : null}
      </View>
    </ProfilePage>
  );
}

function CaptureTile({ capture, size, busy, onPress }: { capture: NodeCapture; size: number; busy: boolean; onPress: () => void }) {
  const [failed, setFailed] = useState(false);
  const show = captureShow(capture);
  const kept = captureKept(capture);
  const picture = failed ? null : captureThumbnail(capture);
  const name = capture.name ?? 'Capture';
  const label = kept === 'held' ? 'Held' : kept === 'local' ? 'On the computer' : show === 'video' ? durationLabel(capture.durationMs) : null;
  const icon: IconName = kept === 'held' ? 'lock' : kept === 'local' ? 'computer' : show === 'video' ? 'run' : show === 'image' ? 'photo' : 'document';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, kept === 'held' ? 'held until you check it' : kept === 'local' ? 'kept on the computer' : show === 'video' ? 'video' : null].filter(Boolean).join(', ')}
      accessibilityHint={kept ? undefined : 'Opens it through the system'}
      accessibilityState={{ busy }}
      onPress={onPress}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.s2, opacity: pressed ? 0.8 : 1 })}>
      {picture ? (
        <Image source={picture} style={{ width: size, height: size }} contentFit="cover" recyclingKey={capture.id} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 }}>
          <Icon name={icon} size={24} color={colors.mu} />
          <AppText variant="label" numberOfLines={2} style={{ textAlign: 'center' }}>
            {name}
          </AppText>
        </View>
      )}
      {picture && show === 'video' ? (
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="run" size={26} color={colors.tx} />
        </View>
      ) : null}
      {label ? (
        <View style={{ position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, backgroundColor: colors.dim }}>
          <AppText variant="badge" style={{ color: colors.tx }}>
            {label}
          </AppText>
        </View>
      ) : null}
      {busy ? (
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dim }}>
          <ActivityIndicator color={colors.tx} />
        </View>
      ) : null}
    </Pressable>
  );
}
