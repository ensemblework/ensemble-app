import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PillButton } from '@/screens/more/ui';
import { colors, radius, space } from '@/theme';

/**
 * The big code with Copy code (`.ccard`), for Pair a computer and the phone
 * sign-in. `copyValue` is what Copy puts on the clipboard when it differs from
 * the shown code (the computer's pairing field takes the 8 characters, no dash).
 * Copy confirms for two seconds. `footer` sits under the button.
 */
export function CodeCard({ code, copyValue, dimmed, footer }: { code: string; copyValue?: string; dimmed?: boolean; footer?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <View
      style={{
        marginTop: 26,
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.xl,
        borderCurve: 'continuous',
        paddingTop: 28,
        paddingHorizontal: space.lg,
        paddingBottom: space.lg,
        alignItems: 'center',
        gap: 18,
      }}>
      <AppText variant="codeLarge"
        selectable
        accessibilityLabel={`Code ${code.split('').join(' ')}`} style={{ color: dimmed ? colors.mu2 : colors.tx, textDecorationLine: dimmed ? 'line-through' : 'none' }}>
        {code}
      </AppText>
      <PillButton
        label={copied ? 'Copied' : 'Copy code'}
        icon={copied ? 'check' : 'copy'}
        disabled={dimmed}
        style={{ alignSelf: 'stretch' }}
        onPress={() => {
          void Clipboard.setStringAsync(copyValue ?? code).then(() => {
            if (process.env.EXPO_OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setCopied(true);
          });
        }}
      />
      {footer}
    </View>
  );
}
