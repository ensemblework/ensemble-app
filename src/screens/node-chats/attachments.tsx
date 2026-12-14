import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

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
 * from the library or the camera (`expo-image-picker`), other files from the
 * Files app (`expo-document-picker`), all in Expo Go.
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

  const takePhoto = useCallback(async () => {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) {
      Alert.alert('No camera access', 'Allow Ensemble to use the camera in Settings to take a photo here.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (result.canceled) return;
    add(result.assets.map((asset, index) => ({ uri: asset.uri, name: asset.fileName ?? `photo-${Date.now()}-${index + 1}.jpg`, mimeType: asset.mimeType, size: asset.fileSize })));
  }, [add]);

  const pickFiles = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return;
    add(result.assets.map((asset) => ({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, size: asset.size, base64: asset.base64 })));
  }, [add]);

  /** Files already in my Files, back in the composer as they were (Edit on a message that was not sent). */
  const restore = useCallback((files: readonly MessageFile[]) => {
    setItems((list) => [
      ...list,
      ...files.slice(0, Math.max(0, MAX_ATTACHMENTS - list.length)).map((file): Attachment => {
        attachmentSeq += 1;
        return { key: `a${attachmentSeq}`, picked: { uri: '', name: file.name, size: file.size }, status: 'ready', file };
      }),
    ]);
  }, []);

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
  return { items, ready, uploading, pickPhotos, takePhoto, pickFiles, restore, remove, retry, takeReady, full: items.length >= MAX_ATTACHMENTS };
}

/** A tile in the composer (DESIGN_SPEC §6.3): 56 pt. */
const TILE = 56;

/**
 * The attachments inside the composer, over the text: 56 pt tiles (a picture, or a file's mark and name), each
 * with its remove button; a spinner while it uploads; a failed one in red, tapped to try again.
 */
export function AttachmentRow({ items, onRemove, onRetry }: { items: Attachment[]; onRemove: (key: string) => void; onRetry: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 2 }}>
      {items.map((row) => {
        // A file put back from a message has no picture on the phone: it shows as a file.
        const image = Boolean(row.picked.uri) && isImage({ name: row.picked.name, kind: kindFromName(row.picked.name) });
        const failed = row.status === 'failed';
        const label = `${row.picked.name}${row.status === 'uploading' ? ', uploading' : failed ? `, failed: ${row.error ?? ''}` : ''}`;
        return (
          <View key={row.key} accessibilityLabel={label}>
            <Pressable
              accessibilityRole={failed ? 'button' : undefined}
              accessibilityHint={failed ? 'Uploads it again' : undefined}
              disabled={!failed}
              onPress={() => onRetry(row.key)}
              style={{
                width: image ? TILE : undefined,
                height: TILE,
                minWidth: TILE,
                maxWidth: image ? TILE : 168,
                borderRadius: radius.sm,
                borderCurve: 'continuous',
                borderWidth: failed ? 1 : 0,
                borderColor: colors.redLine,
                backgroundColor: colors.s2,
                overflow: 'hidden',
                justifyContent: 'center',
                paddingHorizontal: image ? 0 : 10,
              }}>
              {image ? (
                <Image source={{ uri: row.picked.uri }} contentFit="cover" style={{ width: TILE, height: TILE }} />
              ) : (
                <View style={{ gap: 4, paddingRight: 14 }}>
                  <Icon name="paperclip" size={14} />
                  <AppText variant="time" numberOfLines={2} style={{ color: colors.tx2, flexShrink: 1 }}>
                    {row.picked.name}
                  </AppText>
                </View>
              )}
              {row.status === 'uploading' ? (
                <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.scrim }}>
                  <ActivityIndicator size="small" color={colors.tx} />
                </View>
              ) : failed ? (
                <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: colors.scrim }}>
                  <Icon name="error" size={16} color={colors.red} />
                  <AppText variant="time" style={{ color: colors.red, fontSize: 10.5 }}>
                    Retry
                  </AppText>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${row.picked.name}`}
              onPress={() => onRemove(row.key)}
              hitSlop={12}
              style={{ position: 'absolute', top: 3, right: 3, width: 20, height: 20, borderRadius: radius.capsule, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" size={12} color={colors.tx} />
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}
