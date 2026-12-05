import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Small pieces the More, Settings, account and sign-in screens share, drawn
 * from the v3 / v6 mockups (`.card`, `.pill`, `.tp`, `.go`). Kept in this area
 * until another area needs them.
 */

/** Large title with an optional muted line under it (`.hdr h1` + `.sub`). */
export function ScreenTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ paddingHorizontal: space.screen, gap: 3 }}>
      <AppText variant="largeTitle" accessibilityRole="header">
        {title}
      </AppText>
      {subtitle ? (
        <AppText variant="rowPreview">
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

/** The raised card: s1, hairline edge, 22 pt continuous corners. */
export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'amber' }) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.s1,
          borderWidth: 1,
          borderColor: tone === 'amber' ? colors.amberLine : colors.line,
          borderRadius: radius.xl,
          borderCurve: 'continuous',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

type PillProps = {
  label: string;
  onPress?: () => void;
  icon?: IconName;
  /** light: the main action (near-white). dark: secondary (s2). danger: Sign out. */
  tone?: 'light' | 'dark' | 'danger';
  /** md 44 pt (`.pill.lg`), lg 52 pt (`.go`), sm 34 pt (`.pill.sm`). */
  size?: 'sm' | 'md' | 'lg';
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const PILL_HEIGHT = { sm: 34, md: 44, lg: 52 } as const;

export function PillButton({ label, onPress, icon, tone = 'dark', size = 'md', busy, disabled, accessibilityLabel, style }: PillProps) {
  const fg = tone === 'light' ? colors.buttonLightText : tone === 'danger' ? colors.red : colors.tx;
  const bg = tone === 'light' ? colors.buttonLight : tone === 'danger' ? colors.redSoft : colors.s2;
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      hitSlop={size === 'sm' ? 6 : 0}
      onPress={() => {
        haptics.tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          height: PILL_HEIGHT[size],
          minWidth: PILL_HEIGHT[size],
          paddingHorizontal: size === 'sm' ? 15 : 20,
          borderRadius: radius.capsule,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: off ? 0.55 : pressed ? 0.8 : 1,
        },
        style,
      ]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Icon name={icon} size={size === 'sm' ? 15 : 18} color={fg} /> : null}
      {label ? (
        <AppText variant={size === 'lg' ? 'pillLabelLarge' : size === 'sm' ? 'pillLabelSmall' : 'pillLabel'} style={{ color: fg }} numberOfLines={1}>
          {label}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** A quiet text button under the main one ("Paste a key instead"; `.linkish`). */
export function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={{ height: 44, marginTop: space.xs, alignItems: 'center', justifyContent: 'center' }}>
      <AppText variant="capsuleTitle" style={{ color: colors.tx2 }}>{label}</AppText>
    </Pressable>
  );
}

/** Filter pills under a title (`.tbpills .tp`): All / Agents / Routines / Cloud. */
export function FilterPills<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen }} accessibilityRole="tablist">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={6}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(option.value);
            }}
            style={{
              height: 32,
              paddingHorizontal: 13,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: on ? colors.buttonLight : colors.line,
              backgroundColor: on ? colors.buttonLight : colors.s1,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <AppText variant="filterLabel" style={{ color: on ? colors.buttonLightText : colors.tx2 }}>{option.label}</AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Uppercase section label inside a padded column (`.ul`, `.sec3`), with an optional right-hand note. */
export function SectionLabel({ title, note, tone, style }: { title: string; note?: string; tone?: 'amber'; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxl, marginBottom: 10, paddingHorizontal: 2 }, style]}>
      <AppText variant="section" accessibilityRole="header" style={tone === 'amber' ? { color: colors.amber } : null}>
        {title}
      </AppText>
      {note ? (
        <AppText variant="section" style={{ color: colors.mu2 }}>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * The rounded search field (`.search`): the magnifier, then a text input
 * that fills the whole 40 pt bar. The input is as tall as the bar, with no padding
 * of its own, so iOS centres the text and never clips the placeholder (a
 * short input inside a centred row cut the letters off at larger text sizes).
 */
export function SearchField({ value, onChangeText, placeholder, autoFocus }: { value: string; onChangeText: (text: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <View
      style={{
        height: 40,
        borderRadius: radius.sm,
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: space.md,
      }}>
      <Icon name="search" size={17} color={colors.mu2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mu2}
        accessibilityLabel={placeholder}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
        maxFontSizeMultiplier={1.4}
        style={{ ...type.settingLabel, flex: 1, alignSelf: 'stretch', paddingVertical: 0, includeFontPadding: false }}
      />
    </View>
  );
}

/** A centred block for the loading, error and empty states of a list. */
export function StateBlock({ children }: { children: ReactNode }) {
  return <View style={{ paddingTop: 48, paddingBottom: 24 }}>{children}</View>;
}
