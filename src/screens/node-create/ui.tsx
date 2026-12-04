import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { NodeFace } from '@/components/node-face';
import type { NodeLook } from '@/api/node/nodes-look';
import { colors, radius, space, type as typeScale } from '@/theme';

/**
 * Form pieces of the Create and profile screens (`.fi4`, `.seg3`, `.start`,
 * `.nrow` in the v5 Node mockups). Used only by Node create + profiles, so
 * they live here rather than in `src/components`.
 */

/** The face painter's body fills 0.56 of its canvas; the mockups' blobs fill 0.88 of theirs (see MemberCluster). */
const BODY_FILL = 0.88 / 0.56;

/** A node face drawn so its body fills `box` like the mockups' blobs. Hidden from VoiceOver unless it has a label. */
export function FaceSlot({ look, box, label }: { look: NodeLook; box: number; label?: string }) {
  const canvas = Math.round(box * BODY_FILL);
  const shift = (canvas - box) / 2;
  return (
    <View
      pointerEvents="none"
      accessible={Boolean(label)}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{ width: box, height: box }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -shift, top: -shift }}>
        <NodeFace appearance={look} size={canvas} animated={false} label={label ?? 'Node'} />
      </View>
    </View>
  );
}

/** Title row of a sheet: the title and the round close button (`.rbtn` 36 pt). */
export function SheetTitle({ title, onClose, size = 'large' }: { title: string; onClose: () => void; size?: 'large' | 'medium' | 'small' }) {
  const variant = size === 'large' ? 'emptyTitle' : size === 'medium' ? 'title' : 'headline';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
      <AppText variant={variant} accessibilityRole="header" style={[{ flex: 1 }, size === 'small' ? { fontWeight: '700' } : null]} numberOfLines={2}>
        {title}
      </AppText>
      <RoundButton icon="close" label="Close" onPress={onClose} />
    </View>
  );
}

/** A 36 pt round button on a sheet (close), with a 44 pt touch target. */
export function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: radius.capsule,
        backgroundColor: pressed ? colors.s3 : colors.s2,
        borderWidth: 1,
        borderColor: colors.line,
        alignItems: 'center',
        justifyContent: 'center',
      })}>
      <Icon name={icon} size={16} />
    </Pressable>
  );
}

/** A labelled form field: label, the control, then an error or a hint under it. */
export function Field({ label, hint, error, children, trailing }: { label: string; hint?: string; error?: string | null; children: ReactNode; trailing?: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm, marginHorizontal: 2 }}>
        <AppText variant="chipTitle">
          {label}
        </AppText>
        {trailing}
      </View>
      {children}
      {error ? (
        <AppText variant="caption" accessibilityRole="alert" style={{ color: colors.red, marginHorizontal: 4 }}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" style={{ color: colors.mu2, marginHorizontal: 4 }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** The 48 pt input (`.fi4 .in`). Multiline grows to `minHeight`. */
export function TextField({ invalid, minHeight, style, ...props }: TextInputProps & { invalid?: boolean; minHeight?: number }) {
  return (
    <TextInput
      placeholderTextColor={colors.mu2}
      selectionColor={colors.tx2}
      keyboardAppearance="dark"
      {...props}
      style={[
        typeScale.body,
        {
          minHeight: minHeight ?? 48,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.s1,
          borderWidth: 1,
          borderColor: invalid ? colors.redLine : colors.line,
          paddingHorizontal: space.lg,
          paddingTop: props.multiline ? 14 : 0,
          paddingBottom: props.multiline ? 14 : 0,
          textAlignVertical: props.multiline ? 'top' : 'center',
        },
        props.multiline ? { lineHeight: 23 } : null,
        style,
      ]}
    />
  );
}

/** The big capsule button (`.start`): light for the final action, dark for Continue. */
export function PrimaryButton({ label, onPress, busy, disabled, tone = 'light' }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; tone?: 'light' | 'dark' }) {
  const light = tone === 'light';
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={() => {
        if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => ({
        height: 54,
        borderRadius: radius.capsule,
        backgroundColor: light ? colors.buttonLight : colors.s2,
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: space.sm,
      })}>
      {busy ? <ActivityIndicator color={light ? colors.buttonLightText : colors.tx2} /> : null}
      <AppText variant="headline" style={{ color: light ? colors.buttonLightText : colors.tx2 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** The small capsule buttons (`.pbtn`): Add a node, Add from a template. */
export function PillButton({ label, icon, trailingIcon, onPress, disabled }: { label: string; icon?: IconName; trailingIcon?: IconName; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={{ top: 2, bottom: 2 }}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 40,
        paddingHorizontal: 14,
        borderRadius: radius.capsule,
        backgroundColor: pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: disabled ? 0.45 : 1,
      })}>
      {icon ? <Icon name={icon} size={15} /> : null}
      <AppText variant="property" style={{ fontWeight: '600' }}>
        {label}
      </AppText>
      {trailingIcon ? <Icon name={trailingIcon} size={14} color={colors.tx2} /> : null}
    </Pressable>
  );
}

export type SwitchOption<T extends string> = { value: T; label: string; icon?: IconName };

/** The 40 pt segmented switch sized to its content (`.seg3`): Node / Crew, Coordinated / Independent. */
export function PillSwitch<T extends string>({ options, value, onChange, label }: { options: readonly SwitchOption<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignSelf: 'flex-start', height: 40, padding: 3, borderRadius: radius.pill, backgroundColor: colors.segment, borderCurve: 'continuous' }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 5, bottom: 5 }}
            onPress={() => onChange(option.value)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: option.icon ? 16 : 13,
              borderRadius: radius.sm - 1,
              backgroundColor: on ? colors.segmentOn : 'transparent',
              borderCurve: 'continuous',
            }}>
            {option.icon ? <Icon name={option.icon} size={14} color={on ? colors.tx : colors.mu} /> : null}
            <AppText variant="chipTitle" style={{ fontWeight: '500', color: on ? colors.tx : colors.mu }}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The square checkbox of a multi-select row (`.ck`). White when on: orange is only send and stop. */
export function Checkbox({ checked }: { checked: boolean }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: radius.xs,
        borderWidth: 1.6,
        borderColor: checked ? colors.buttonLight : colors.mu2,
        backgroundColor: checked ? colors.buttonLight : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {checked ? <Icon name="check" size={14} color={colors.buttonLightText} /> : null}
    </View>
  );
}

/** An error from the server under a form, in red, kept until the next try. */
export function FormError({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.md, borderRadius: radius.md, backgroundColor: colors.redSoft }}>
      <Icon name="alert" size={16} color={colors.red} />
      <AppText variant="callout" style={{ flex: 1, color: colors.red }}>
        {text}
      </AppText>
    </View>
  );
}

/** The gold "Lead" badge with its crown (`.leadb`). */
export function LeadBadge() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 8, borderRadius: radius.capsule, backgroundColor: colors.leadBg }}>
      <Icon name="crown" size={12} color={colors.leadText} />
      <AppText variant="time" style={{ color: colors.leadText, fontWeight: '700' }}>
        Lead
      </AppText>
    </View>
  );
}

/** The grey intro under the Node / Crew switch. */
export function CreateIntro({ text }: { text: string }) {
  return (
    <AppText variant="property" style={{ color: colors.mu, lineHeight: 21 }}>
      {text}
    </AppText>
  );
}
