import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, space, type } from '@/theme';

export type DuePickerProps = {
  /** The day shown, `YYYY-MM-DD`. */
  day: string;
  onDay: (day: string) => void;
};

/**
 * The due date's calendar. The iPhone draws SwiftUI's calendar (`due-picker.ios.tsx`); Android
 * and the web preview take the date typed as `YYYY-MM-DD`.
 */
export function DuePicker({ day, onDay }: DuePickerProps) {
  const [text, setText] = useState(day);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(new Date(`${text}T12:00:00`).getTime());
  return (
    <View style={{ gap: space.xs, paddingHorizontal: space.lg, paddingVertical: space.md }}>
      <TextInput
        value={text}
        onChangeText={(value) => {
          setText(value);
          if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime())) onDay(value);
        }}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.mu2}
        keyboardType="numbers-and-punctuation"
        autoCorrect={false}
        accessibilityLabel="Due date"
        style={[type.field, { height: 44, paddingHorizontal: space.md, borderRadius: radius.sm, backgroundColor: colors.s1 }]}
      />
      {!valid && text ? <AppText variant="caption">Type the date as YYYY-MM-DD.</AppText> : null}
    </View>
  );
}
