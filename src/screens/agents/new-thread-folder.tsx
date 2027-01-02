import { useRef } from 'react';
import { View } from 'react-native';

import { repoName, type Repo } from '@/api/hub/code';
import { AppText } from '@/components/app-text';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { colors, space } from '@/theme';
import { sameFolder } from '@/utils/folder-key';
import { haptics } from '@/utils/haptics';

type Props = {
  visible: boolean;
  computerName: string;
  /** The folders Code can use on the computer. */
  repos: readonly Repo[] | undefined;
  reposError?: string | null;
  /** Folders this phone started threads in lately on this computer, newest first. */
  recent: readonly string[];
  /** The chosen folder's path, or null for a new folder in Ensemble's workspace. */
  value: string | null;
  onPick: (path: string | null) => void;
  /** Open the folder browser for any folder on the computer. */
  onBrowse: () => void;
  onClose: () => void;
};

/**
 * Where a new thread works: a folder used lately, one of the folders Code can use on the computer, a new
 * folder in Ensemble's workspace, or any other folder on the computer (browsed through the Code relay,
 * as the web's "Pick a folder for the agent").
 */
export function NewThreadFolderSheet({ visible, computerName, repos, reposError, recent, value, onPick, onBrowse, onClose }: Props) {
  const known = repos ?? [];
  const recentRows = recent.map((path) => known.find((row) => sameFolder(row.path, path)) ?? { path, name: repoName(path), branch: null });
  const rest = known.filter((row) => !recent.some((path) => sameFolder(path, row.path)));
  // iOS presents the folder browser only once this sheet has gone (`onDismiss`); elsewhere at once.
  const browseNext = useRef(false);
  const pick = (path: string | null) => {
    haptics.select();
    onPick(path);
    onClose();
  };
  return (
    <ChoiceSheet
      visible={visible}
      title="Folder"
      subtitle={`Where the agent works on ${computerName}`}
      maxHeight="82%"
      onClose={onClose}
      onDismiss={() => {
        if (!browseNext.current) return;
        browseNext.current = false;
        onBrowse();
      }}>
      {recentRows.length ? <Group title="Recent" /> : null}
      {recentRows.map((row, index) => (
        <ChoiceRow key={`recent-${row.path}`} first={index === 0} title={row.name} detail={row.branch ? `${row.path} · ${row.branch}` : row.path} leading={<Icon name="clock" size={17} color={colors.tx2} />} selected={sameFolder(row.path, value)} onPress={() => pick(row.path)} />
      ))}
      {rest.length ? <Group title={`On ${computerName}`} /> : null}
      {rest.map((row, index) => (
        <ChoiceRow key={row.path} first={index === 0} title={row.name} detail={row.branch ? `${row.path} · ${row.branch}` : row.path} leading={<Icon name="folder" size={17} color={colors.blue} />} selected={sameFolder(row.path, value)} onPress={() => pick(row.path)} />
      ))}
      {reposError ? (
        <AppText variant="caption" style={{ paddingHorizontal: space.xl, paddingVertical: space.sm, color: colors.red }}>
          {reposError}
        </AppText>
      ) : null}
      <Group title="Other" />
      <ChoiceRow
        first
        title="Choose a folder…"
        detail={`Any folder on ${computerName}`}
        leading={<Icon name="search" size={17} color={colors.tx2} />}
        onPress={() => {
          haptics.tap();
          if (process.env.EXPO_OS === 'ios') {
            browseNext.current = true;
            onClose();
            return;
          }
          onClose();
          onBrowse();
        }}
      />
      <ChoiceRow title="New folder" detail="A new folder in Ensemble’s workspace" leading={<Icon name="add" size={17} color={colors.tx2} />} selected={value === null} onPress={() => pick(null)} />
    </ChoiceSheet>
  );
}

function Group({ title }: { title: string }) {
  return (
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xs, borderTopWidth: 1, borderTopColor: colors.line }}>
      <AppText variant="label" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
        {title}
      </AppText>
    </View>
  );
}
