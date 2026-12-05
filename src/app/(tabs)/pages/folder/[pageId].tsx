import { useLocalSearchParams } from 'expo-router';

import { FolderScreen } from '@/screens/pages/folder-screen';

/** `/pages/folder/:pageId`: a page opened as a folder (the pages inside it). */
export default function FolderRoute() {
  const { pageId } = useLocalSearchParams<{ pageId: string }>();
  return <FolderScreen key={pageId} pageId={pageId} />;
}
