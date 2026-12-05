import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { CopyButton } from '@/components/copy-button';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { tableColumnWidths } from '@/components/markdown-model';
import { colors, radius, space } from '@/theme';

export type TableCell = {
  /** The cell's words, for sizing its column. */
  text: string;
  /** The cell as drawn (inline Markdown). */
  node: ReactNode;
};

type Props = {
  header: TableCell[];
  rows: TableCell[][];
  /** Column alignment from the Markdown (`:--`, `:-:`, `--:`). */
  align: ('left' | 'center' | 'right' | null)[];
  /** The table's Markdown, for Copy. */
  source: string;
};

/**
 * A Markdown table. Columns are sized to their text and fit the width the
 * table has whenever their words do (`tableColumnWidths`): cells wrap. Only a
 * table too wide for that scrolls sideways (the screen's back swipe starts
 * at its edge only, so the swipe stays with the table). Copy puts the
 * table's Markdown on the clipboard; the expand button opens it full screen.
 */
export function MarkdownTable({ header, rows, align, source }: Props) {
  const [width, setWidth] = useState(0);
  const [full, setFull] = useState(false);
  const widths = tableColumnWidths(
    header.map((cell) => cell.text),
    rows.map((row) => row.map((cell) => cell.text)),
    { fill: width },
  );
  const noun = rows.length === 1 ? 'row' : 'rows';
  return (
    <View
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width) - 2)}
      style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', borderCurve: 'continuous' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 38, paddingLeft: 12, paddingRight: 6, backgroundColor: colors.s1, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <Icon name="table" size={13} color={colors.mu} />
        <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>{`Table · ${rows.length} ${noun}`}</AppText>
        <CopyButton text={source.trim()} label="Copy table" showWord />
        <Pressable accessibilityRole="button" accessibilityLabel="Open the table full screen" onPress={() => setFull(true)} hitSlop={10} style={({ pressed }) => ({ minHeight: 28, paddingHorizontal: 8, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Icon name="expand" size={14} color={colors.mu} />
        </Pressable>
      </View>
      <Grid header={header} rows={rows} align={align} widths={widths} fill={width} />
      <FullTable visible={full} onClose={() => setFull(false)} header={header} rows={rows} align={align} source={source} />
    </View>
  );
}

function Grid({ header, rows, align, widths, fill = 0 }: Omit<Props, 'source'> & { widths: number[]; fill?: number }) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={total > fill} bounces={false} directionalLockEnabled nestedScrollEnabled accessibilityLabel={total > fill ? 'Table, scrolls sideways' : 'Table'}>
      <View style={{ width: total }}>
        <Row cells={header} align={align} widths={widths} header />
        {rows.map((row, index) => (
          <Row key={index} cells={row} align={align} widths={widths} />
        ))}
      </View>
    </ScrollView>
  );
}

function Row({ cells, align, widths, header = false }: { cells: TableCell[]; align: Props['align']; widths: number[]; header?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: header ? colors.s1 : 'transparent', borderTopWidth: header ? 0 : 1, borderTopColor: colors.line }}>
      {widths.map((width, column) => (
        <View key={column} style={{ width, paddingHorizontal: 12, paddingVertical: 10 }}>
          <AppText variant="tableCell" style={[{ textAlign: align[column] ?? 'left' }, header ? { color: colors.tx, fontWeight: '600' } : null]}>
            {cells[column]?.node ?? ''}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** The table on its own screen: more room per column, scrolls both ways. */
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
            Table
          </AppText>
          <CopyButton text={source.trim()} label="Copy table" showWord />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.xxl }}>
          <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', borderCurve: 'continuous' }}>
            <Grid header={header} rows={rows} align={align} widths={widths} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
