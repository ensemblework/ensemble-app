import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { kindFromName, MAX_ATTACHMENTS, uploadAttachment, type PickedFile } from '@/api/node/messages-files';
import { isImage, type MessageFile } from '@/api/node/messages-schema';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';

/** A file on its way into the next message: uploading to Files, ready, or failed. */
export type Attachment = { key: string; picked: PickedFile; status: 'uploading' | 'ready' | 'failed'; file?: MessageFile; error?: string };

let attachmentSeq = 0;

/**
 * The composer's attachments. A picked file uploads to the person's Files at
 * once (`POST /api/documents`); the message then carries its id. Photos come
 * from the library (`expo-image-picker`), other files from the Files app
 * (`expo-document-picker`), both in Expo Go.
 */
export function useAttachments() {
  const [items, setItems] = useState<Attachment[]>([]);

  const upload = useCallback((key: string, picked: PickedFile) => {
    setItems((list) => list.map((row) => (row.key === key ? { ...row, status: 'uploading', error: undefined } : row)));
    uploadAttachment(picked).then(
      (file) => setItems((list) => list.map((row) => (row.key === key ? { ...row, status: 'ready', file } : row))),
      (error: unknown) => setItems((list) => list.map((row) => (row.key === key ? { ...row, status: 'failed', error: error instanceof Error ? error.message : 'Upload failed.' } : row))),
    );
  }, []);

  const add = useCallback(
    (picked: PickedFile[]) => {
      const room = MAX_ATTACHMENTS - items.length;
      for (const one of picked.slice(0, Math.max(0, room))) {
        attachmentSeq += 1;
        const key = `a${attachmentSeq}`;
        setItems((list) => [...list, { key, picked: one, status: 'uploading' }]);
        upload(key, one);
      }
    },
    [items.length, upload],
  );

  const pickPhotos = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, MAX_ATTACHMENTS - items.length),
      // Each photo is read when it uploads, so eight photos are not held in memory at once.
      quality: 0.85,
    });
    if (result.canceled) return;
    add(result.assets.map((asset, index) => ({ uri: asset.uri, name: asset.fileName ?? `photo-${Date.now()}-${index + 1}.jpg`, mimeType: asset.mimeType, size: asset.fileSize })));
  }, [add, items.length]);

  const pickFiles = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return;
    add(result.assets.map((asset) => ({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, size: asset.size, base64: asset.base64 })));
  }, [add]);

  const remove = useCallback((key: string) => setItems((list) => list.filter((row) => row.key !== key)), []);
  const retry = useCallback((key: string) => {
    const row = items.find((item) => item.key === key);
    if (row) upload(key, row.picked);
  }, [items, upload]);
  /** The ready files go with the message; failed ones stay, with retry. */
  const takeReady = useCallback(() => {
    const files = items.flatMap((row) => (row.status === 'ready' && row.file ? [row.file] : []));
    setItems((list) => list.filter((row) => row.status !== 'ready'));
    return files;
  }, [items]);

  const ready = items.flatMap((row) => (row.status === 'ready' && row.file ? [row.file] : []));
  const uploading = items.some((row) => row.status === 'uploading');
  return { items, ready, uploading, pickPhotos, pickFiles, remove, retry, takeReady, full: items.length >= MAX_ATTACHMENTS };
}

/** The attachments above the composer: a thumbnail or a file name, with remove (and retry on a failure). */
export function AttachmentRow({ items, onRemove, onRetry }: { items: Attachment[]; onRemove: (key: string) => void; onRetry: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingHorizontal: 6, paddingBottom: 8 }}>
      {items.map((row) => {
        const image = isImage({ name: row.picked.name, kind: kindFromName(row.picked.name) });
        const label = `${row.picked.name}${row.status === 'uploading' ? ', uploading' : row.status === 'failed' ? `, failed: ${row.error ?? ''}` : ''}`;
        return (
          <View key={row.key} accessibilityLabel={label}>
            <Pressable
              accessibilityRole={row.status === 'failed' ? 'button' : undefined}
              accessibilityHint={row.status === 'failed' ? 'Uploads it again' : undefined}
              disabled={row.status !== 'failed'}
              onPress={() => onRetry(row.key)}
              style={{
                height: 54,
                minWidth: 54,
                maxWidth: image ? 54 : 180,
                borderRadius: radius.pill,
                borderCurve: 'continuous',
                borderWidth: 1,
                borderColor: row.status === 'failed' ? colors.redLine : colors.glassLine,
                backgroundColor: colors.s2,
                overflow: 'hidden',
                justifyContent: 'center',
                paddingHorizontal: image ? 0 : 12,
              }}>
              {image ? (
                <Image source={{ uri: row.picked.uri }} contentFit="cover" style={{ width: 54, height: 54 }} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 14 }}>
                  <Icon name="file" size={16} color={colors.tx2} />
                  <AppText variant="caption" numberOfLines={1} style={{ color: colors.tx, flexShrink: 1 }}>
                    {row.picked.name}
                  </AppText>
                </View>
              )}
              {row.status === 'uploading' ? (
                <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.scrim }}>
                  <ActivityIndicator color={colors.tx} />
                </View>
              ) : row.status === 'failed' ? (
                <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.scrim }}>
                  <Icon name="alert" size={18} color={colors.red} />
                </View>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${row.picked.name}`}
              onPress={() => onRemove(row.key)}
              hitSlop={13}
              style={{ position: 'absolute', top: 3, right: 3, width: 18, height: 18, borderRadius: radius.capsule, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" size={10} color={colors.tx} />
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}
