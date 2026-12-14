import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { useCopy } from '@/components/copy-button';
import { GlassButton } from '@/components/glass-button';
import { Icon, type IconName } from '@/components/icon';
import { tableAsCsv, tableColumnWidths } from '@/components/markdown-model';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

export type TableCell = {
  /** The cell's words as sized (code counts a little wider), for its column. */
  text: string;
  /** The cell's words as written, without Markdown, for Copy as CSV. */
  plain: string;
  /** The cell as drawn (inline Markdown). */
  node: ReactNode;
};

type Props = {
  header: TableCell[];
  rows: TableCell[][];
  /** Column alignment from the Markdown (`:--`, `:-:`, `--:`). */
  align: ('left' | 'center' | 'right' | null)[];
  /** The table's Markdown, for Copy as Markdown. */
  source: string;
};

/** Rows shown in the chat; the rest are one tap away, full screen (no scroll inside a scrolling list). */
export const TABLE_ROWS_SHOWN = 12;

/**
 * A Markdown table (DESIGN_SPEC §6.2): a 12 pt frame with a hairline, the header row on the raised grey in muted
 * words, cells with a rule between rows. Columns are sized to their text and fit the width whenever their words
 * do (`tableColumnWidths`); otherwise the table scrolls sideways (the back swipe starts at the screen's edge
 * only). The first 12 rows show, then "Show all N rows". Under it on the right: Copy (as Markdown or as CSV) and
 * Full screen, where the header row stays while the rows scroll.
 */
export function MarkdownTable({ header, rows, align, source }: Props) {
  const [width, setWidth] = useState(0);
  const [full, setFull] = useState(false);
  const widths = tableColumnWidths(
    header.map((cell) => cell.text),
    rows.map((row) => row.map((cell) => cell.text)),
    { fill: width },
  );
  const shown = rows.slice(0, TABLE_ROWS_SHOWN);
  const hidden = rows.length - shown.length;
  return (
    <View style={{ gap: 4 }}>
      <View
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width) - 2)}
        style={{ borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', borderCurve: 'continuous' }}>
        <Grid header={header} rows={shown} align={align} widths={widths} fill={width} />
        {hidden > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens the table full screen"
            onPress={() => {
              haptics.tap();
              setFull(true);
            }}
            style={({ pressed }) => ({ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
            <AppText variant="caption" style={{ fontSize: 13, color: colors.mu }}>{`Show all ${rows.length} rows`}</AppText>
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>
        {rows.length > TABLE_ROWS_SHOWN ? (
          <AppText variant="time" style={{ flex: 1 }}>
            {`${rows.length} rows`}
          </AppText>
        ) : null}
        <CopyMenu header={header} rows={rows} source={source} />
        <ToolButton icon="expand" label="Full screen" spoken="Open the table full screen" onPress={() => setFull(true)} />
      </View>
      <FullTable visible={full} onClose={() => setFull(false)} header={header} rows={rows} align={align} source={source} />
    </View>
  );
}

/** Copy, with its two ways: the table's Markdown, or CSV for a spreadsheet. "Copied" for a moment after. */
function CopyMenu({ header, rows, source }: Pick<Props, 'header' | 'rows' | 'source'>) {
  const [open, setOpen] = useState(false);
  const { copied, copy } = useCopy();
  const pick = (text: string) => {
    setOpen(false);
    copy(text);
  };
  return (
    <>
      <ToolButton icon={copied ? 'check' : 'copy'} label={copied ? 'Copied' : 'Copy'} spoken={copied ? 'Copied' : 'Copy the table'} onPress={() => setOpen(true)} />
      <ChoiceSheet visible={open} title="Copy table" onClose={() => setOpen(false)}>
        <ChoiceRow first title="Copy as Markdown" onPress={() => pick(source.trim())} />
        <ChoiceRow title="Copy as CSV" onPress={() => pick(tableAsCsv(header.map((cell) => cell.plain), rows.map((row) => row.map((cell) => cell.plain))))} />
      </ChoiceSheet>
    </>
  );
}

/** A small text button under a table: its icon and word, 6 pt corners (DESIGN_SPEC §6.2). */
function ToolButton({ icon, label, spoken, onPress }: { icon: IconName; label: string; spoken: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      hitSlop={8}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 8, borderRadius: radius.xs, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      <Icon name={icon} size={14} />
      <AppText variant="time" style={{ fontSize: 12, color: colors.mu }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Grid({ header, rows, align, widths, fill = 0, sticky = false }: Omit<Props, 'source'> & { widths: number[]; fill?: number; sticky?: boolean }) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const body = rows.map((row, index) => <Row key={index} cells={row} align={align} widths={widths} />);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={total > fill} bounces={false} directionalLockEnabled nestedScrollEnabled accessibilityLabel={total > fill ? 'Table, scrolls sideways' : 'Table'}>
      {sticky ? (
        // Full screen: the rows scroll under the header row, which stays.
        <ScrollView style={{ width: total }} stickyHeaderIndices={[0]} nestedScrollEnabled showsVerticalScrollIndicator>
          <Row cells={header} align={align} widths={widths} header />
          {body}
        </ScrollView>
      ) : (
        <View style={{ width: total }}>
          <Row cells={header} align={align} widths={widths} header />
          {body}
        </View>
      )}
    </ScrollView>
  );
}

function Row({ cells, align, widths, header = false }: { cells: TableCell[]; align: Props['align']; widths: number[]; header?: boolean }) {
  return (
    <View accessibilityRole={header ? 'header' : undefined} style={{ flexDirection: 'row', backgroundColor: header ? colors.s2 : colors.bg, borderTopWidth: header ? 0 : 1, borderTopColor: colors.line }}>
      {widths.map((width, column) => (
        <View key={column} style={{ width, paddingHorizontal: 12, paddingVertical: header ? 8 : 9 }}>
          <AppText
            variant="tableCell"
            numberOfLines={header ? 2 : undefined}
            style={[{ textAlign: align[column] ?? 'left', fontSize: 13.5, lineHeight: 20 }, header ? { color: colors.mu, fontSize: 12.5, fontWeight: '500' } : { color: colors.tx2 }]}>
            {cells[column]?.node ?? ''}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** The table on its own screen: more room per column, every row, the header row kept while the rows scroll. */
function FullTable({ visible, onClose, header, rows, align, source }: Props & { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const widths = tableColumnWidths(
    header.map((cell) => cell.text),
    rows.map((row) => row.map((cell) => cell.text)),
    { max: 320 },
  );
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md }}>
          <GlassButton icon="close" label="Close" onPress={onClose} />
          <AppText variant="headline" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
            {`Table · ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}
          </AppText>
          <CopyMenu header={header} rows={rows} source={source} />
        </View>
        <View style={{ flexShrink: 1, alignSelf: 'flex-start', maxWidth: '100%', marginHorizontal: space.lg, marginBottom: insets.bottom + space.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', borderCurve: 'continuous' }}>
          <Grid header={header} rows={rows} align={align} widths={widths} sticky />
        </View>
      </View>
    </Modal>
  );
}
