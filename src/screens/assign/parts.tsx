import type { ReactNode } from 'react';
import { Pressable, Switch, TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

/** A labelled group in the Assign sheet, with an optional note under it. */
export function Field({ label, optional, note, warn, children }: { label: string; optional?: boolean; note?: string | null; warn?: boolean; children: ReactNode }) {
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 2 }}>
        <AppText variant="meta" style={{ fontWeight: '500' }}>
          {label}
        </AppText>
        {optional ? (
          <AppText variant="meta" color="mu2">
            Optional
          </AppText>
        ) : null}
      </View>
      {children}
      {note ? (
        <AppText variant="caption" accessibilityRole={warn ? 'alert' : undefined} style={{ paddingHorizontal: 2, color: warn ? colors.amber : colors.mu }}>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

/** A field that opens a picker: an optional mark, the value, a detail and the up-down chevron. */
export function SelectRow({ label, detail, leading, onPress, disabled, accessibilityLabel }: { label: string; detail?: string | null; leading?: ReactNode; onPress: () => void; disabled?: boolean; accessibilityLabel?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}, ${detail}. Change` : `${label}. Change`)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.field, backgroundColor: pressed ? colors.s2 : colors.s1, borderWidth: 1, borderColor: colors.line, opacity: disabled ? 0.55 : 1 })}>
      {leading}
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="field" numberOfLines={1}>
          {label}
        </AppText>
        {detail ? (
          <AppText variant="caption" numberOfLines={2}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </Pressable>
  );
}

/** One line of text input in the sheet's field style. */
export function TextField({ mono, style, ...rest }: TextInputProps & { mono?: boolean }) {
  return (
    <TextInput
      placeholderTextColor={colors.mu2}
      autoCorrect={false}
      {...rest}
      style={[
        type.field,
        { fontWeight: '400', minHeight: 50, borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 12 },
        mono ? { fontFamily: type.mono.fontFamily, fontSize: 14 } : null,
        style,
      ]}
    />
  );
}

/** A setting with a switch: its name, an optional line under it, and the switch. */
export function SwitchRow({ label, detail, value, onChange, disabled, icon }: { label: string; detail?: string | null; value: boolean; onChange: (on: boolean) => void; disabled?: boolean; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, opacity: disabled ? 0.55 : 1 }}>
      {icon ? <Icon name={icon} size={16} color={colors.tx2} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="settingLabel">{label}</AppText>
        {detail ? <AppText variant="caption">{detail}</AppText> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        disabled={disabled}
        value={value}
        onValueChange={(on) => {
          haptics.select();
          onChange(on);
        }}
        trackColor={{ false: colors.s3, true: colors.green }}
        thumbColor={colors.tx}
      />
    </View>
  );
}

/** Choices as pills that wrap (Runs on, Git, Branch). */
export function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; text: string; leading?: ReactNode; detail?: string; disabled?: boolean }[]; value: T | null; onChange: (id: T) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.detail ? `${option.text}, ${option.detail}` : option.text}
            accessibilityState={{ checked: on, disabled: option.disabled }}
            disabled={option.disabled}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(option.id);
            }}
            style={{ minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, borderRadius: radius.capsule, backgroundColor: on ? colors.segmentOn : colors.s1, borderWidth: 1, borderColor: on ? colors.glassLine : colors.line, opacity: option.disabled ? 0.45 : 1 }}>
            {option.leading}
            <AppText variant="filterLabel" style={{ color: on ? colors.tx : colors.tx2 }}>
              {option.text}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Larger choices with a line of explanation each (Mode, Where it works), one per row. */
export function Tiles<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; title: string; text?: string; icon?: IconName }[]; value: T; onChange: (id: T) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
      {options.map((option, index) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.text ? `${option.title}. ${option.text}` : option.title}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(option.id);
            }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line, backgroundColor: on ? colors.segment : pressed ? colors.s2 : 'transparent' })}>
            {option.icon ? <Icon name={option.icon} size={17} color={on ? colors.tx : colors.mu} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="itemTitle" style={{ color: on ? colors.tx : colors.tx2 }}>
                {option.title}
              </AppText>
              {option.text ? <AppText variant="caption">{option.text}</AppText> : null}
            </View>
            <View style={{ width: 20, height: 20, borderRadius: radius.capsule, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.tx : colors.mu2, marginTop: 1 }} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** The round Close (x) in a sheet's header. */
export function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close"
      onPress={onPress}
      hitSlop={8}
      style={{ width: 36, height: 36, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="close" size={16} />
    </Pressable>
  );
}

/** The sheet's bottom buttons: a light primary (Assign, Save profile) and an optional quiet one beside it. */
export function FooterButtons({
  primary,
  onPrimary,
  primaryDisabled,
  busy,
  secondary,
  onSecondary,
  secondaryDisabled,
}: {
  primary: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  busy?: boolean;
  secondary?: string | null;
  onSecondary?: () => void;
  secondaryDisabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      {secondary && onSecondary ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: secondaryDisabled }}
          disabled={secondaryDisabled}
          onPress={onSecondary}
          style={{ height: 54, paddingHorizontal: 18, maxWidth: '50%', borderRadius: radius.capsule, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center', opacity: secondaryDisabled ? 0.5 : 1 }}>
          <AppText variant="button" numberOfLines={1}>
            {secondary}
          </AppText>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: primaryDisabled, busy }}
        onPress={onPrimary}
        style={{ flex: 1, height: 54, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center', opacity: primaryDisabled && !busy ? 0.5 : 1 }}>
        <AppText variant="headline" style={{ color: colors.buttonLightText }}>
          {primary}
        </AppText>
      </Pressable>
    </View>
  );
}
