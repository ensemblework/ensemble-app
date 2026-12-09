import { useCallback, useEffect, useRef } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';

import { tabScrollTarget } from './board-drag';

type Tab = { id: string; name: string; count: number };

/**
 * The column tabs above a board. They follow the board: when a swipe (or a held card) turns it
 * to a column whose tab is out of view, the row scrolls just enough to show that tab whole.
 * Tapping a tab turns the board to that column. With several columns in view (`inView`, an
 * iPad), every tab whose column shows is marked.
 */
export function ColumnTabs({ tabs, current, inView = 1, onSelect }: { tabs: readonly Tab[]; current: number; inView?: number; onSelect: (index: number) => void }) {
  const row = useRef<ScrollViewInstance>(null);
  const places = useRef<Record<number, { x: number; width: number }>>({});
  const scroll = useRef(0);
  const viewport = useRef(0);
  const content = useRef(0);

  const reveal = useCallback((index: number, animated: boolean) => {
    const tab = places.current[index];
    if (!tab || !viewport.current || !content.current) return;
    const x = tabScrollTarget(tab, scroll.current, viewport.current, content.current, space.screen);
    if (Math.abs(x - scroll.current) < 1) return;
    scroll.current = x;
    row.current?.scrollTo({ x, animated });
  }, []);

  useEffect(() => {
    reveal(current, true);
  }, [current, reveal]);

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      onLayout={(event) => {
        viewport.current = event.nativeEvent.layout.width;
        reveal(current, false);
      }}
      onContentSizeChange={(width) => {
        content.current = width;
        reveal(current, false);
      }}
      onScroll={(event) => {
        scroll.current = event.nativeEvent.contentOffset.x;
      }}
      scrollEventThrottle={32}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: space.lg }}>
      {tabs.map((tab, index) => (
        <View
          key={tab.id}
          onLayout={(event) => {
            const { x, width } = event.nativeEvent.layout;
            places.current[index] = { x, width };
            if (index === current) reveal(index, false);
          }}>
          {/* An iPad shows several columns: each one in view is marked. */}
          <ColumnPill name={tab.name} count={tab.count} selected={index >= current && index < current + inView} onPress={() => onSelect(index)} />
        </View>
      ))}
    </ScrollView>
  );
}

function ColumnPill({ name, count, selected, onPress }: { name: string; count: number; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${count}`}
      onPress={onPress}
      // 32 pt pills, 44 pt to the finger.
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={({ pressed }) => ({
        height: 32,
        paddingHorizontal: 13,
        borderRadius: radius.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: selected ? colors.buttonLight : pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: selected ? colors.buttonLight : colors.line,
      })}>
      <AppText variant="chipTitle" numberOfLines={1} style={{ fontWeight: '500', color: selected ? colors.buttonLightText : colors.tx2 }}>
        {name}
      </AppText>
      <AppText variant="chipTitle" style={{ fontWeight: '500', color: selected ? colors.buttonLightText : colors.mu2, opacity: selected ? 0.55 : 1 }}>
        {count}
      </AppText>
    </Pressable>
  );
}
