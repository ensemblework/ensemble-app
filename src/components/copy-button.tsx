import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

/** Copy text, with a light tap and "Copied" for a moment. */
export function useCopy(): { copied: boolean; copy: (text: string) => void } {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return {
    copied,
    copy: (text: string) => {
      void Clipboard.setStringAsync(text);
      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    },
  };
}

type Props = {
  text: string;
  /** What is copied, for VoiceOver ("Copy code", "Copy table"). */
  label: string;
  /** Show the word beside the icon ("Copy" / "Copied"). */
  showWord?: boolean;
};

/** A small Copy button: the icon (and word), a check once copied. 44 pt to tap. */
export function CopyButton({ text, label, showWord = false }: Props) {
  const { copied, copy } = useCopy();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Copied' : label}
      onPress={() => copy(text)}
      hitSlop={10}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={copied ? 'check' : 'copy'} size={14} color={copied ? colors.tx : colors.mu} />
      {showWord ? (
        <AppText variant="caption" style={{ color: copied ? colors.tx : colors.mu }}>
          {copied ? 'Copied' : 'Copy'}
        </AppText>
      ) : null}
    </Pressable>
  );
}
