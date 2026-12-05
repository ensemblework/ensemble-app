import { Stack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { usePageDirectory, type DirectoryPage } from '@/api/hub/pages';
import { ancestorsOf, buildPageTree, findNode } from '@/api/hub/pages-tree';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { LoadingRows } from '@/components/loading-skeleton';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { goBackOr } from '@/utils/go-back';

import { useFavourites } from './favourites';
import { folderHref, pageHref } from './links';
import { PagesSnackbar } from './pages-snackbar';
import { useStructureActions } from './structure-actions';
import { AddRow, Muted, PageNodes, SectionLabel, TreeRow } from './structure-rows';
import { usePagesView, useTreeOpen } from './tree-open';

/**
 * A page opened as a folder: Ensemble has no folder record, a page with pages inside it is one.
 * The page itself opens from the first row; the pages inside are a tree of their own (open a
 * twisty to see deeper), and + makes a new page in here. The trail above the title goes up a
 * level. Pushed in the Pages tab, so it has the native back button.
 */
export function FolderScreen({ pageId }: { pageId: string }) {
  const directory = usePageDirectory();
  const sort = usePagesView((state) => state.sort);
  const expanded = useTreeOpen((state) => state.open);
  const toggle = useTreeOpen((state) => state.toggle);
  const favourites = useFavourites((state) => state.ids);
  const [pulling, setPulling] = useState(false);
  const actions = useStructureActions({
    // This folder went to Trash from its own menu: leave it.
    onDeleted: (id) => {
      if (id === pageId) goBackOr('/pages');
    },
  });

  const pages = directory.data;
  const page = pages?.find((each) => each.id === pageId);
  const node = useMemo(() => (pages ? findNode(buildPageTree(pages, sort), pageId) : null), [pages, sort, pageId]);
  const trail = useMemo(() => (pages ? ancestorsOf(pages, pageId) : []), [pages, pageId]);
  const handlers = useMemo(
    () => ({
      open: (row: DirectoryPage) => router.push(pageHref({ kind: row.kind, id: row.id })),
      menu: actions.pageMenu,
      isFavourite: (id: string) => favourites.includes(id),
    }),
    [actions.pageMenu, favourites],
  );
  const own = page?.kind === 'page';

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: page
            ? () => (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {own ? (
                    <GlassButton
                      icon="add"
                      label="New page inside"
                      onPress={() => {
                        haptics.tap();
                        actions.newPage(page, { open: false });
                      }}
                    />
                  ) : null}
                  <GlassButton
                    icon="more"
                    label="More"
                    onPress={() => {
                      haptics.tap();
                      actions.pageMenu(page);
                    }}
                  />
                </View>
              )
            : undefined,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingBottom: 140 }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={() => {
              setPulling(true);
              void directory.refetch().finally(() => setPulling(false));
            }}
            tintColor={colors.tx2}
          />
        }>
        {directory.isPending ? (
          <View style={{ paddingTop: space.xxl }}>
            <LoadingRows />
          </View>
        ) : directory.isError ? (
          <View style={{ paddingTop: space.xxl }}>
            <ErrorState title="Couldn't load this folder" onRetry={() => void directory.refetch()} />
          </View>
        ) : !page || !node ? (
          <View style={{ paddingTop: space.xxl * 2 }}>
            <EmptyState title="This folder is gone" body="It was deleted, or it is in Trash." actionLabel="Back" onAction={() => goBackOr('/pages')} />
          </View>
        ) : (
          <>
            {trail.length ? (
              <AppText
                variant="caption"
                numberOfLines={1}
                accessibilityRole="button"
                accessibilityLabel={`Up to ${trail[trail.length - 1]!.title || 'Untitled'}`}
                onPress={() => router.replace(folderHref(trail[trail.length - 1]!.id))}
                style={{ marginBottom: space.xs }}>
                {trail.map((each) => each.title || 'Untitled').join(' / ')}
              </AppText>
            ) : page.board ? (
              <AppText variant="caption" numberOfLines={1} style={{ marginBottom: space.xs }}>
                {page.board.title}
              </AppText>
            ) : null}
            <AppText variant="largeTitle" accessibilityRole="header" numberOfLines={3}>
              {page.title || 'Untitled'}
            </AppText>
            <View style={{ marginTop: space.lg }}>
              <TreeRow icon="document" title="Open the page" depth={0} twisty="none" chevron onPress={() => handlers.open(page)} />
            </View>
            <SectionLabel title="Pages inside" count={node.count} />
            {node.children.length === 0 ? <Muted>Nothing in here yet.</Muted> : null}
            <PageNodes nodes={node.children} depth={0} expanded={expanded} onToggle={toggle} handlers={handlers} />
            {own ? <AddRow label="New page inside" onPress={() => actions.newPage(page, { open: false })} /> : null}
          </>
        )}
      </ScrollView>
      <PagesSnackbar />
      {actions.element}
    </>
  );
}
