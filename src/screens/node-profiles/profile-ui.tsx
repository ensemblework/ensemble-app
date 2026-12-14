import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassSurface } from '@/components/glass-surface';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon, type IconName } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, radius, size, space } from '@/theme';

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

/**
 * One row (`.prow`): icon, label, value and a chevron when it opens
 * something. A row with no action shows its value and no chevron; a row
 * inside a menu passes `chevron` (the menu handles the touch).
 */
export function ProfileRow({ icon, leading, label, value, onPress, first, busy, accessibilityHint, chevron }: { icon: IconName; leading?: ReactNode; label: string; value?: string; onPress?: () => void; first?: boolean; busy?: boolean; accessibilityHint?: string; chevron?: boolean }) {
  const body = (
    <View style={{ minHeight: 52, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}>
      <View style={{ width: 22, alignItems: 'center' }}>
        {leading ?? <Icon name={icon} size={20} color={colors.mu} />}
      </View>
      <AppText variant="body" style={{ flexShrink: 0 }}>
        {label}
      </AppText>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, minWidth: 0 }}>
        {busy ? <ActivityIndicator size="small" color={colors.mu} /> : null}
        {value ? (
          <AppText variant="callout" numberOfLines={1} style={{ color: colors.mu, flexShrink: 1, textAlign: 'right' }}>
            {value}
          </AppText>
        ) : null}
        {(chevron ?? Boolean(onPress)) ? <Icon name="chevronRight" size={14} color={colors.mu} /> : null}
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
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} accessibilityHint={accessibilityHint} onPress={onPress} style={({ pressed }) => ({ backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      {body}
    </Pressable>
  );
}

/** The ••• look of a header menu button: a 44 pt glass circle, drawn without its own touch handling (the menu handles it). */
export function MoreButtonFace() {
  return (
    <GlassSurface style={{ width: size.iconButton, height: size.iconButton, borderRadius: size.iconButton / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="more" size={20} />
    </GlassSurface>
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
