import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * The Pages tab's four kinds and their soft colours (docs/DESIGN_SYSTEM.md, "Pages' kinds"): pages blue,
 * boards purple, projects green, whiteboards teal. A kind's colour marks its tile, its New button, board and
 * project icons in the list, and the row that is open; the rest of the list stays grey.
 */
export const KINDS = {
  pages: { label: 'Pages', one: 'page', icon: 'document', color: colors.blue, wash: colors.blueSoft, edge: colors.blueEdge },
  boards: { label: 'Boards', one: 'board', icon: 'board', color: colors.purple, wash: colors.purpleSoft, edge: colors.purpleEdge },
  projects: { label: 'Projects', one: 'project', icon: 'project', color: colors.green, wash: colors.greenTint, edge: colors.greenEdge },
  whiteboards: { label: 'Whiteboards', one: 'whiteboard', icon: 'whiteboard', color: colors.teal, wash: colors.tealSoft, edge: colors.tealEdge },
} as const satisfies Record<string, { label: string; one: string; icon: IconName; color: string; wash: string; edge: string }>;

export type Kind = keyof typeof KINDS;
export type KindTone = { color: string; wash: string };

const TILE_HEIGHT = 78;
const WELL = 30;

/**
 * The kinds as tiles, two to a row (three in one row while Whiteboards is hidden): each with its icon in a tinted
 * well, how many there are, and its name. The chosen one takes its colour's wash and edge. A tab list for
 * VoiceOver, like the switch it replaces.
 */
export function KindTiles({ kinds, selected, counts, onChange }: { kinds: readonly Kind[]; selected: Kind; counts: Partial<Record<Kind, number>>; onChange: (kind: Kind) => void }) {
  const perRow = kinds.length === 3 ? 3 : 2;
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {kinds.map((kind) => {
        const info = KINDS[kind];
        const on = kind === selected;
        const count = counts[kind];
        return (
          <Pressable
            key={kind}
            accessibilityRole="tab"
            accessibilityLabel={count === undefined ? info.label : `${info.label}, ${count}`}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(kind);
            }}
            style={({ pressed }) => ({
              flexBasis: `${Math.floor(100 / perRow) - 3}%`,
              flexGrow: 1,
              height: TILE_HEIGHT,
              justifyContent: 'space-between',
              padding: space.md,
              borderRadius: radius.md,
              borderCurve: 'continuous',
              borderWidth: 1,
              borderColor: on ? info.edge : colors.line,
              backgroundColor: on ? info.wash : colors.s1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ width: WELL, height: WELL, borderRadius: WELL / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? info.color : info.wash }}>
                <Icon name={info.icon} size={16} color={on ? colors.bg : info.color} />
              </View>
              {count !== undefined ? (
                <AppText variant="headline" style={{ fontVariant: ['tabular-nums'], color: on ? colors.tx : colors.tx2 }}>
                  {count}
                </AppText>
              ) : null}
            </View>
            <AppText variant="chipTitle" numberOfLines={1} style={{ color: on ? colors.tx : colors.tx2 }}>
              {info.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A full-width button in the kind's soft colour that names the kind ("New page", "New board"…) and opens its name sheet. */
export function NewKindButton({ kind, onPress }: { kind: Kind; onPress: () => void }) {
  const info = KINDS[kind];
  const label = `New ${info.one}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
        borderRadius: radius.sm,
        borderCurve: 'continuous',
        backgroundColor: info.wash,
        opacity: pressed ? 0.7 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}>
      <Icon name="add" size={17} color={info.color} />
      <AppText variant="button" style={{ color: info.color }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** The search field under the title. Tapping it searches every kind; Cancel (shown while searching) clears it and goes back to the list. */
export function SearchField({ searching, query, placeholder, onStart, onChange, onCancel }: { searching: boolean; query: string; placeholder: string; onStart: () => void; onChange: (query: string) => void; onCancel: () => void }) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Pressable
        accessible={false}
        onPress={() => input.current?.focus()}
        style={{ flex: 1, height: 40, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: searching ? colors.blueEdge : colors.line }}>
        <Icon name="search" size={16} color={searching ? colors.blue : colors.mu2} />
        <TextInput
          ref={input}
          value={query}
          onChangeText={onChange}
          onFocus={onStart}
          // Starting a search swaps the list under the field, which draws the field again: it keeps the keyboard.
          autoFocus={searching}
          placeholder={placeholder}
          placeholderTextColor={colors.mu2}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel={placeholder}
          style={[type.treeRow, { flex: 1, paddingVertical: 0 }]}
        />
      </Pressable>
      {searching ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel search"
          hitSlop={8}
          onPress={() => {
            input.current?.blur();
            onCancel();
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
          <AppText variant="callout" style={{ color: colors.blue }}>
            Cancel
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
