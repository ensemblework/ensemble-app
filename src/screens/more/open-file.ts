import { Directory, File } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { downloadDocument, type FileRecord } from '@/api/hub/documents';
import { fileExtension, fileGroup, formatBytes } from '@/api/hub/documents-view';

import { showActionSheet } from './web';

/**
 * Open a file the way the product rules say:
 * - Markdown, text and code: the in-app view-only sheet (`/file/[id]`).
 * - Everything else: the native menu (Quick Look, Save to Files, Share), as in
 *   design/06-more/10-files-native-action-sheet.png. The file downloads to the
 *   cache first; it is never drawn inside the app.
 * Quick Look is `File.preview` from expo-file-system (in Expo Go). The mockup's
 * "Open in Files" needs native code the app does not have; Share offers "Open in".
 */
export function useOpenFile() {
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = useCallback(async (file: FileRecord, action: 'look' | 'save' | 'share') => {
    setBusyId(file.id);
    try {
      const local = await downloadDocument(file);
      if (action === 'look') {
        if (await File.canPreview(local, { mimeType: file.mediaType })) await File.preview(local, { title: file.filename, mimeType: file.mediaType });
        else await shareLocal(local, file);
      } else if (action === 'save') {
        const folder = await Directory.pickDirectoryAsync().catch(() => null);
        if (!folder) return;
        await local.copy(folder);
        Alert.alert('Saved to Files', `${file.filename} is in the folder you picked.`);
      } else {
        await shareLocal(local, file);
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : '';
      if (/cancel/i.test(text)) return;
      Alert.alert("Couldn't open the file", text && text.length < 160 ? text : 'Check the connection and try again.');
    } finally {
      setBusyId(null);
    }
  }, []);

  const open = useCallback(
    (file: FileRecord) => {
      if (fileGroup(file) === 'view') {
        router.push({ pathname: '/file/[id]', params: { id: file.id } });
        return;
      }
      showActionSheet({
        title: file.filename,
        message: [fileExtension(file).toUpperCase(), formatBytes(file.byteSize)].filter(Boolean).join(' · '),
        actions: [
          { label: 'Quick Look', onPress: () => void act(file, 'look') },
          { label: 'Save to Files', onPress: () => void act(file, 'save') },
          { label: 'Share…', onPress: () => void act(file, 'share') },
        ],
      });
    },
    [act],
  );

  return { open, share: (file: FileRecord) => act(file, 'share'), busyId };
}

async function shareLocal(local: File, file: Pick<FileRecord, 'filename' | 'mediaType'>) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(local.uri, { mimeType: file.mediaType, dialogTitle: file.filename });
}
