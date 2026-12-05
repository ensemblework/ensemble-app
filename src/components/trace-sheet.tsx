import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { sheetTitle, type TraceRowView } from '@/components/trace-model';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  visible: boolean;
  /** The row's words: "Searched the web", "Worked for 2m 38s". */
  title: string;
  rows: readonly TraceRowView[];
  /** The steps are still being read (a finished turn's run). */
  loading?: boolean;
  /** Reading them failed. */
  error?: string | null;
  onRetry?: () => void;
  /** A line under the timeline ("gpt-5-mini · 40s · 12.4k tokens"). */
  footer?: string | null;
  onClose: () => void;
};

/**
 * A run of thinking and tool calls, as a vertical timeline in a sheet (the
 * Claude iPhone app's trace sheet): each thought a bullet line, each tool
 * call an icon with a short title and one line of detail. A row with more
 * to say (a long command, the rest of a thought) opens in place. View only.
 */
export function TraceSheet({ visible, title, rows, loading = false, error = null, onRetry, footer, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* Android shows this full screen, edge to edge: start below the status bar. */}
      <View style={{ flex: 1, backgroundColor: colors.s1, paddingTop: process.env.EXPO_OS === 'android' ? insets.top : 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <GlassButton icon="close" label="Close" onPress={onClose} />
          <AppText variant="headline" accessibilityRole="header" accessibilityLabel={title} numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
            {sheetTitle(title)}
          </AppText>
          {/* Balances the Close button so the title stays centred. */}
          <View style={{ width: 44 }} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: insets.bottom + space.xxl }}>
          {loading ? <TraceLoading /> : null}
          {!loading && error ? <ErrorState title="Couldn't read the steps" body={error} onRetry={onRetry} /> : null}
          {!loading && !error && !rows.length ? (
            <AppText variant="callout" style={{ color: colors.mu, textAlign: 'center', paddingTop: space.xxl }}>
              No steps were recorded.
            </AppText>
          ) : null}
          {!loading && !error
            ? rows.map((row, index) => <TimelineRow key={row.key} row={row} last={index === rows.length - 1} />)
            : null}
          {footer && !loading ? (
            <AppText variant="caption" style={{ color: colors.mu2, paddingTop: space.lg, paddingLeft: GUTTER }}>
              {footer}
            </AppText>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The left column: the marker and the line down to the next row. */
const GUTTER = 34;

function TimelineRow({ row, last }: { row: TraceRowView; last: boolean }) {
  const [open, setOpen] = useState(false);
  const more = row.type === 'thought' ? row.body : row.type === 'tool' ? row.more : null;
  const toggle = more
    ? () => {
        haptics.select();
        setOpen((value) => !value);
      }
    : undefined;
  const failed = row.type === 'tool' && row.state === 'failed';
  const title = row.type === 'note' ? row.text : row.title;
  const detail = row.type === 'tool' ? (failed ? [row.detail, 'Failed'].filter(Boolean).join(' · ') : row.detail) : null;
  const spoken = [row.type === 'note' ? `Note: ${title}` : title, detail].filter(Boolean).join('. ');
  return (
    <Pressable
      accessibilityRole={toggle ? 'button' : 'text'}
      accessibilityLabel={spoken}
      accessibilityState={toggle ? { expanded: open } : undefined}
      disabled={!toggle}
      onPress={toggle}
      style={({ pressed }) => ({ flexDirection: 'row', opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: GUTTER, alignItems: 'center' }}>
        <View style={{ height: 24, justifyContent: 'center', alignItems: 'center' }}>
          <Marker row={row} />
        </View>
        {!last ? <View style={{ flex: 1, width: 1.5, minHeight: 14, marginVertical: 6, borderRadius: 1, backgroundColor: colors.s3 }} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingLeft: space.sm, paddingBottom: last ? 0 : space.xl, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
          <AppText variant={row.type === 'note' ? 'callout' : 'body'} style={{ flex: 1, color: row.type === 'note' ? colors.mu : colors.tx, lineHeight: 24 }}>
            {title}
          </AppText>
          {toggle ? <Icon name={open ? 'chevronDown' : 'chevronRight'} size={13} color={colors.mu} /> : null}
        </View>
        {detail ? (
          <AppText variant="callout" numberOfLines={1} style={{ color: failed ? colors.red : colors.mu }}>
            {detail}
          </AppText>
        ) : null}
        {open && more ? (
          <AppText
            selectable
            variant={row.type === 'tool' && row.mono ? 'code' : 'callout'}
            style={[{ color: colors.tx2, marginTop: 4 }, row.type === 'tool' && row.mono ? { backgroundColor: colors.s2, borderRadius: radius.sm, padding: space.sm, overflow: 'hidden' } : null]}>
            {more}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function Marker({ row }: { row: TraceRowView }) {
  if (row.type === 'thought') return <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mu }} />;
  if (row.type === 'note') return <Icon name="info" size={17} color={colors.mu} />;
  if (row.state === 'running') return <ActivityIndicator size="small" color={colors.mu} />;
  return <Icon name={row.icon} size={19} color={row.state === 'failed' ? colors.red : colors.tx2} />;
}

function TraceLoading() {
  return (
    <View accessibilityLabel="Reading the steps" style={{ gap: space.xl }}>
      {[0, 1, 2, 3].map((index) => (
        <View key={index} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <LoadingSkeleton width={20} height={20} radius={10} />
          <View style={{ flex: 1, gap: 6 }}>
            <LoadingSkeleton height={14} width="70%" />
            <LoadingSkeleton height={12} width="45%" />
          </View>
        </View>
      ))}
    </View>
  );
}
