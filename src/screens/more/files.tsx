import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { useDocuments, type FileRecord } from '@/api/hub/documents';
import { fileBadge, fileMeta, groupFiles, matchesFile, type BadgeTone, type FileFilter } from '@/api/hub/documents-view';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { Icon } from '@/components/icon';
import { LoadingRows } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { useOpenFile } from './open-file';
import { FoldBody, FoldHeader } from './fold-section';
import { useFold } from './fold-store';
import { FilterPills, ScreenTitle, SearchField, StateBlock } from './ui';
import { showActionSheet } from './web';

const FILTERS: { value: FileFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'documents', label: 'Documents' },
  { value: 'view', label: 'Code and text' },
];

type Sort = 'newest' | 'name' | 'size';

export const BADGE_COLOR: Record<BadgeTone, string> = {
  red: colors.red,
  orange: colors.fileSlides,
  green: colors.green,
  blue: colors.syntaxFunction,
  purple: colors.purple,
  grey: colors.tx2,
};

/**
 * Files, from design/06-more/07-files.png. Documents (PDF, Office, sheets,
 * images) open only through the native menu; Markdown, text and code open
 * the view-only sheet. Search matches the file name; the header button sorts.
 */
export function FilesScreen() {
  const files = useDocuments();
  const { open, busyId } = useOpenFile();
  const [filter, setFilter] = useState<FileFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const pull = usePullRefresh(() => files.refetch());
  // Each group folds, and stays folded on this device; a search shows every match.
  const [docsFold, toggleDocs] = useFold('files.documents');
  const [viewFold, toggleView] = useFold('files.view');
  const searchingNow = query.trim().length > 0;
  const docsOpen = docsFold || searchingNow;
  const viewOpen = viewFold || searchingNow;

  const groups = useMemo(() => {
    const shown = (files.data ?? []).filter((file) => matchesFile(file, filter, query));
    const { documents, view } = groupFiles(shown);
    const order = (list: FileRecord[]) =>
      sort === 'name' ? [...list].sort((a, b) => a.filename.localeCompare(b.filename)) : sort === 'size' ? [...list].sort((a, b) => b.byteSize - a.byteSize) : list;
    return { documents: order(documents), view: order(view) };
  }, [files.data, filter, query, sort]);

  function chooseSort() {
    showActionSheet({
      title: 'Sort files',
      actions: [
        { label: sort === 'newest' ? 'Newest first (now)' : 'Newest first', onPress: () => setSort('newest') },
        { label: sort === 'name' ? 'Name (now)' : 'Name', onPress: () => setSort('name') },
        { label: sort === 'size' ? 'Largest first (now)' : 'Largest first', onPress: () => setSort('size') },
      ],
    });
  }

  const empty = files.data && groups.documents.length === 0 && groups.view.length === 0;

  return (
    <>
      <Stack.Screen options={{ ...headerRightButtons(() => <GlassButton icon="filter" label="Sort files" onPress={chooseSort} />) }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[readableContent, { paddingBottom: 60 }]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl {...pull} />}>
        <ScreenTitle title="Files" />
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search files" />
        </View>
        <View style={{ paddingTop: 14 }}>
          <FilterPills options={FILTERS} value={filter} onChange={setFilter} />
        </View>
        <View style={{ paddingHorizontal: space.screen }}>
          {files.isPending ? (
            <View style={{ paddingTop: space.xxl }}>
              <LoadingRows />
            </View>
          ) : files.isError ? (
            <StateBlock>
              <ErrorState title="Couldn't load files" onRetry={() => void files.refetch()} />
            </StateBlock>
          ) : empty ? (
            <StateBlock>
              {files.data.length === 0 ? (
                <EmptyState title="No files yet" body="Files you add on the web, and files from your apps, show here." />
              ) : (
                <EmptyState title="Nothing matches" body="Try another name or filter." />
              )}
            </StateBlock>
          ) : (
            <>
              {groups.documents.length > 0 ? (
                <>
                  <FoldHeader title="Documents" icon="files" tone="blue" open={docsOpen} onToggle={toggleDocs} note={String(groups.documents.length)} summary="PDF, Office, sheets and pictures" />
                  <FoldBody open={docsOpen}>
                    {groups.documents.map((file) => (
                      <FileRow key={file.id} file={file} busy={busyId === file.id} onPress={() => open(file)} />
                    ))}
                  </FoldBody>
                </>
              ) : null}
              {groups.view.length > 0 ? (
                <>
                  <FoldHeader title="Code and text · view only" icon="inlineCode" tone="purple" open={viewOpen} onToggle={toggleView} note={String(groups.view.length)} summary="Markdown, text and code" />
                  <FoldBody open={viewOpen}>
                    {groups.view.map((file) => (
                      <FileRow key={file.id} file={file} viewOnly onPress={() => open(file)} />
                    ))}
                  </FoldBody>
                </>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </>
  );
}

export function FileMark({ file, size = 46 }: { file: Pick<FileRecord, 'format' | 'filename' | 'kind'>; size?: number }) {
  const badge = fileBadge(file);
  const color = BADGE_COLOR[badge.tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, borderCurve: 'continuous', backgroundColor: `${color}22`, alignItems: 'center', justifyContent: 'center' }}>
      <AppText style={{ fontSize: badge.label.length > 4 ? 9.5 : 10, fontWeight: '800', letterSpacing: 0.2, color }}>{badge.label}</AppText>
    </View>
  );
}

function FileRow({ file, viewOnly, busy, onPress }: { file: FileRecord; viewOnly?: boolean; busy?: boolean; onPress: () => void }) {
  const meta = fileMeta(file);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${file.filename}, ${meta}${viewOnly ? ', view only' : ''}`}
      accessibilityHint={viewOnly ? 'Opens a read-only view' : 'Opens Quick Look, Save to Files and Share'}
      accessibilityState={{ busy: Boolean(busy) }}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      disabled={busy}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 64, paddingVertical: space.xs, opacity: pressed ? 0.7 : 1 })}>
      <FileMark file={file} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="listTitle" style={{ color: colors.tx }} numberOfLines={1}>
          {file.filename}
        </AppText>
        <AppText variant="meta" style={{ color: colors.mu }} numberOfLines={1}>
          {meta}
        </AppText>
      </View>
      {busy ? <ActivityIndicator size="small" color={colors.mu} /> : viewOnly ? <Icon name="lock" size={16} color={colors.mu2} /> : null}
    </Pressable>
  );
}
