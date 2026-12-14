import { Stack } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type RefreshControlProps } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon, type IconName } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { readableContent } from '@/components/readable-column';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Pieces of the node and crew profiles (`.editp`, `.sblock`, `.prow` in the
 * v5 Node mockups 14 and 16).
 */

/**
 * Room for the transparent header. iOS insets scroll views under it by
 * itself (`contentInsetAdjustmentBehavior`); the web preview does not, and on
 * Android the header is opaque, so nothing is needed (`useHeaderOverlap`).
 */
export function useHeaderInset(): number {
  const overlap = useHeaderOverlap();
  return process.env.EXPO_OS === 'ios' ? 0 : overlap;
}

/**
 * Room above a form that is a sheet on the iPhone and a full screen on Android
 * (Edit node, New routine: `GUARDED_SHEET` in the Node layout): the status bar's
 * height there, nothing in a sheet.
 */
export function screenTop(insetTop: number): number {
  return process.env.EXPO_OS === 'android' ? insetTop : 0;
}

/** Big face or cluster, name, a grey line under it, and the Edit pill. */
export function ProfileHeader({ art, name, subtitle, onEdit, editLabel }: { art: ReactNode; name: string; subtitle: string; onEdit?: () => void; editLabel: string }) {
  return (
    <View style={{ alignItems: 'center', paddingTop: 8 }}>
      {art}
      <AppText variant="title" accessibilityRole="header" style={{ marginTop: 16, textAlign: 'center' }}>
        {name}
      </AppText>
      <AppText variant="rowPreview" style={{ marginTop: 3, textAlign: 'center' }}>
        {subtitle}
      </AppText>
      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editLabel}
          onPress={onEdit}
          hitSlop={8}
          style={({ pressed }) => ({ marginTop: 14, height: 30, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: pressed ? colors.s3 : colors.inlineChip, justifyContent: 'center' })}>
          <AppText variant="rowPreview" style={{ color: colors.tx2, fontWeight: '600' }}>
            Edit
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A grouped block of rows (`.sblock`). */
export function RowGroup({ children }: { children: ReactNode }) {
  return <View style={{ borderRadius: radius.xl, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.s1, overflow: 'hidden' }}>{children}</View>;
}

/** Where a row's text starts: the hairline above a row starts there, as in iPhone Settings. */
const TEXT_INSET = space.lg + 22 + 12;

type RowProps = {
  icon?: IconName;
  /** Drawn instead of the icon (a model's vendor mark), 22 pt wide. */
  leading?: ReactNode;
  label: string;
  value?: string;
  onPress?: () => void;
  first?: boolean;
  busy?: boolean;
  accessibilityHint?: string;
  /** A row inside a menu: the menu handles the touch, the row shows the chevron. */
  chevron?: boolean;
  /** Delete: red, no chevron. */
  tone?: 'danger';
};

/**
 * One row (`.prow`): icon, label, value and a chevron when it opens
 * something. A row with no action shows its value and no chevron; a row
 * inside a menu passes `chevron` (the menu handles the touch). An action row
 * (Pause, Export chat, Delete) passes `onPress` and no value: it shows no chevron.
 */
export function ProfileRow({ icon, leading, label, value, onPress, first, busy, accessibilityHint, chevron, tone }: RowProps) {
  const danger = tone === 'danger';
  const showChevron = chevron ?? (Boolean(onPress) && value !== undefined && !danger);
  const body = (
    <View style={{ minHeight: 52, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {first ? null : <View style={{ position: 'absolute', top: 0, left: leading || icon ? TEXT_INSET : space.lg, right: 0, height: 1, backgroundColor: colors.line }} />}
      {leading || icon ? <View style={{ width: 22, alignItems: 'center' }}>{leading ?? (icon ? <Icon name={icon} size={20} color={danger ? colors.red : colors.mu} /> : null)}</View> : null}
      <AppText variant="body" style={{ flexShrink: 0, color: danger ? colors.red : colors.tx }}>
        {label}
      </AppText>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, minWidth: 0 }}>
        {busy ? <ActivityIndicator size="small" color={colors.mu} /> : null}
        {value ? (
          <AppText variant="callout" numberOfLines={1} style={{ color: colors.mu, flexShrink: 1, textAlign: 'right' }}>
            {value}
          </AppText>
        ) : null}
        {showChevron ? (
          <View style={{ flexShrink: 0 }}>
            <Icon name="chevronRight" size={14} color={colors.mu2} />
          </View>
        ) : null}
      </View>
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={value ? `${label}, ${value}` : label}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: Boolean(busy) }}
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      {body}
    </Pressable>
  );
}

/** A group's title on a settings page, in sentence case (no uppercase labels in Node). */
export function GroupTitle({ title }: { title: string }) {
  return (
    <AppText variant="itemTitle" accessibilityRole="header" style={{ color: colors.tx2, marginTop: space.xxl, marginBottom: space.sm, marginHorizontal: 4 }}>
      {title}
    </AppText>
  );
}

/** A line under a group, saying what it does. */
export function GroupNote({ children }: { children: ReactNode }) {
  return (
    <AppText variant="caption" style={{ color: colors.mu, lineHeight: 18, marginTop: space.sm, marginHorizontal: 4 }}>
      {children}
    </AppText>
  );
}

/**
 * One choice in a list of choices: its name, a line on what it does, and a
 * tick when chosen (as iPhone Settings). The whole row is the target.
 * `disabled` while a save of the same setting is on its way: a second tap
 * could leave a refused choice showing.
 */
export function ChoiceRow({ title, hint, selected, onPress, first, busy, disabled }: { title: string; hint?: string; selected: boolean; onPress: () => void; first?: boolean; busy?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={hint ? `${title}. ${hint}` : title}
      accessibilityState={{ selected, checked: selected, busy: Boolean(busy), disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => {
        if (!selected) haptics.select();
        onPress();
      }}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      {first ? null : <View style={{ height: 1, marginLeft: space.lg, backgroundColor: colors.line }} />}
      <View style={{ minHeight: 52, paddingHorizontal: space.lg, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <AppText variant="body">{title}</AppText>
          {hint ? (
            <AppText variant="caption" style={{ lineHeight: 17 }}>
              {hint}
            </AppText>
          ) : null}
        </View>
        <View style={{ width: 20, alignItems: 'center' }}>{busy ? <ActivityIndicator size="small" color={colors.mu} /> : selected ? <Icon name="check" size={17} color={colors.tx} /> : null}</View>
      </View>
    </Pressable>
  );
}

/**
 * A page pushed from a profile (Model, Permissions, Routines, Captures,
 * Memory, Pinned messages): the native header with its title and back
 * button, then the content in a readable column.
 */
export function ProfilePage({ title, children, refreshControl }: { title: string; children: ReactNode; refreshControl?: ReactElement<RefreshControlProps> }) {
  const headerInset = useHeaderInset();
  return (
    <>
      <Stack.Screen options={{ headerTitle: title }} />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
        refreshControl={refreshControl}
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingTop: space.sm + headerInset, paddingBottom: 120 }]}>
        {children}
      </KeyboardAwareScrollView>
    </>
  );
}

export function ProfileLoading({ cluster }: { cluster?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingTop: 8 }}>
      <LoadingSkeleton height={cluster ? 120 : 104} width={cluster ? 120 : 104} radius={cluster ? radius.xl : 52} />
      <LoadingSkeleton height={26} width={180} />
      <LoadingSkeleton height={16} width={220} />
      <View style={{ height: 20 }} />
      <LoadingSkeleton height={160} radius={radius.xl} />
    </View>
  );
}

export function ProfileError({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <View style={{ paddingTop: 48 }}>
      <ErrorState title={title} onRetry={onRetry} />
    </View>
  );
}

/** The node or crew is not there (deleted, or not the person's). */
export function ProfileGone({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ paddingTop: 64, paddingHorizontal: 40, gap: 10, alignItems: 'center' }}>
      <AppText variant="emptyTitle" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="nodeBubble" style={{ color: colors.mu, textAlign: 'center' }}>
        {body}
      </AppText>
    </View>
  );
}
