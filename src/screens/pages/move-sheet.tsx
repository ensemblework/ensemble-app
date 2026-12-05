import { useMemo } from 'react';
import { Pressable, ScrollView, useWindowDimensions } from 'react-native';

import type { DirectoryPage } from '@/api/hub/pages';
import { moveTargets } from '@/api/hub/pages-tree';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space } from '@/theme';

import { pageIcon } from './format';
import { PageSheet } from './page-sheet';

/**
 * Move a page into another page (its folder) or to the top level. Only the places it can go are
 * listed: not itself or a page inside it, and not so deep that it, with what it carries, would go
 * past four levels. Where it is now has a tick.
 */
export function MoveSheet({ page, pages, onClose, onMove }: { page: DirectoryPage | null; pages: readonly DirectoryPage[]; onClose: () => void; onMove: (parent: DirectoryPage | null) => void }) {
  const { height } = useWindowDimensions();
  const targets = useMemo(() => (page ? moveTargets(pages, page.id) : []), [page, pages]);

  function pick(parent: DirectoryPage | null) {
    onClose();
    if ((parent?.id ?? null) !== (page?.parentId ?? null)) onMove(parent);
  }

  return (
    <PageSheet visible={page !== null} title={`Move “${page?.title || 'Untitled'}”`} subtitle="Into another page, or to the top level." onClose={onClose} closeButton>
      <ScrollView style={{ maxHeight: height * 0.55 }} contentContainerStyle={{ paddingHorizontal: space.sm, paddingBottom: space.lg }}>
        <Target title="Top level" icon="folder" depth={0} current={page?.parentId === null} onPress={() => pick(null)} />
        {targets.map((target) => (
          <Target key={target.page.id} title={target.page.title || 'Untitled'} icon={pageIcon(target.page) ?? 'document'} depth={target.depth + 1} current={target.current} onPress={() => pick(target.page)} />
        ))}
        {targets.length === 0 ? (
          <AppText variant="caption" style={{ paddingHorizontal: space.md, paddingTop: space.sm }}>
            No other page can take it.
          </AppText>
        ) : null}
      </ScrollView>
    </PageSheet>
  );
}

function Target({ title, icon, depth, current, onPress }: { title: string; icon: IconName; depth: number; current: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      accessibilityLabel={current ? `${title}, where it is now` : title}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: space.sm + Math.min(depth, 4) * 18, paddingRight: space.md, borderRadius: radius.sm, backgroundColor: pressed ? colors.s3 : 'transparent' })}>
      <Icon name={icon} size={18} color={colors.mu} />
      <AppText variant="treeRow" numberOfLines={1} style={{ flex: 1 }}>
        {title}
      </AppText>
      {current ? <Icon name="check" size={16} color={colors.blue} /> : null}
    </Pressable>
  );
}
