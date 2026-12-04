import type { ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { COLOR_NAMES, PICKER_COLORS, pickerEyes, pickerShapes } from '@/api/node/nodes-look';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import type { NodeAppearance } from '@/components/node-face-model';
import { colors, radius, space, type as typeScale } from '@/theme';

import { FaceSlot } from './ui';

const SHAPE_NAMES: Readonly<Record<string, string>> = {
  orb: 'Orb',
  square: 'Square',
  spark: 'Spark',
  hex: 'Hexagon',
  leaf: 'Leaf',
  compass: 'Compass',
  pebble: 'Pebble',
  bloom: 'Bloom',
  gumdrop: 'Gumdrop',
};
const EYE_NAMES: Readonly<Record<string, string>> = { dot: 'Dot eyes', happy: 'Happy eyes', sleepy: 'Sleepy eyes' };

/**
 * Appearance (design 12): a live preview, then shape, colour and eyes. Offers
 * only looks the server accepts today (`nodes-look.ts`, server change S4).
 */
export function AppearancePicker({ value, onChange }: { value: NodeAppearance; onChange: (look: NodeAppearance) => void }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View style={{ width: 96, height: 96, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1, alignItems: 'center', justifyContent: 'center' }}>
          <FaceSlot look={value} box={68} label={`Preview: ${SHAPE_NAMES[value.shape] ?? value.shape}, ${COLOR_NAMES[value.color] ?? value.color}, ${EYE_NAMES[value.eyes] ?? value.eyes}`} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <AppText variant="caption">Shape</AppText>
          <View accessibilityRole="radiogroup" accessibilityLabel="Shape" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {pickerShapes().map((shape) => (
              <Option key={shape} label={SHAPE_NAMES[shape] ?? shape} selected={value.shape === shape} size={34} corner={radius.sm - 1} onPress={() => onChange({ ...value, shape })}>
                <FaceSlot look={{ ...value, shape }} box={26} />
              </Option>
            ))}
          </View>
        </View>
      </View>

      <View style={{ gap: 7 }}>
        <AppText variant="caption">Colour</AppText>
        <View accessibilityRole="radiogroup" accessibilityLabel="Colour" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
          {PICKER_COLORS.map((color) => {
            const on = value.color.toUpperCase() === color;
            return (
              <Pressable
                key={color}
                accessibilityRole="radio"
                accessibilityLabel={COLOR_NAMES[color] ?? color}
                accessibilityState={{ checked: on }}
                hitSlop={6}
                onPress={() => onChange({ ...value, color })}
                style={{ width: 32, height: 32, margin: -3, borderRadius: radius.capsule, borderWidth: 1.5, borderColor: on ? colors.tx : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 26, height: 26, borderRadius: radius.capsule, backgroundColor: color, borderWidth: 1.5, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={13} color={colors.buttonLightText} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 5 }}>
        <AppText variant="caption">Eyes</AppText>
        <View accessibilityRole="radiogroup" accessibilityLabel="Eyes" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {pickerEyes().map((eyes) => (
            <Option key={eyes} label={EYE_NAMES[eyes] ?? eyes} selected={value.eyes === eyes} size={46} corner={radius.md} onPress={() => onChange({ ...value, eyes })}>
              <FaceSlot look={{ ...value, eyes }} box={30} />
            </Option>
          ))}
        </View>
      </View>
    </View>
  );
}

function Option({ label, selected, size, corner, onPress, children }: { label: string; selected: boolean; size: number; corner: number; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      onPress={onPress}
      style={{ width: size, height: size, borderRadius: corner, borderCurve: 'continuous', backgroundColor: selected ? colors.segmentOn : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </Pressable>
  );
}

/** The handle input: an "@" then the handle (lowercase, dashes for spaces). */
export function HandleInput({ value, onChangeText, invalid, placeholder = 'scout', label = 'Handle' }: { value: string; onChangeText: (value: string) => void; invalid?: boolean; placeholder?: string; label?: string }) {
  return (
    <View
      style={{
        height: 48,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: invalid ? colors.redLine : colors.line,
        paddingHorizontal: space.lg,
        flexDirection: 'row',
        alignItems: 'center',
      }}>
      <AppText variant="body" style={{ color: value ? colors.tx : colors.mu2 }}>
        @
      </AppText>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mu2}
        selectionColor={colors.tx2}
        keyboardAppearance="dark"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        maxLength={24}
        style={[typeScale.body, { flex: 1, height: 46, paddingVertical: 0 }]}
      />
    </View>
  );
}
