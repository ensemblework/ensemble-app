import { Host, Switch } from '@expo/ui';
import { View } from 'react-native';

import { haptics } from '@/utils/haptics';

export type SettingSwitchProps = { label: string; value: boolean; onValueChange: (on: boolean) => void; disabled?: boolean };

/**
 * The native switch (`@expo/ui`: Compose on Android, a web switch in the
 * preview). The row draws the label; the wrapper names it for TalkBack and
 * toggles it on a double tap. iOS uses `setting-switch.ios.tsx`.
 */
export function SettingSwitch({ label, value, onValueChange: change, disabled }: SettingSwitchProps) {
  // A soft selection tick when the switch flips, as the system switch does in Settings.
  const onValueChange = (on: boolean) => {
    haptics.select();
    change(on);
  };
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate' && !disabled) onValueChange(!value);
      }}>
      <Host matchContents>
        <Switch value={value} onValueChange={onValueChange} disabled={disabled} />
      </Host>
    </View>
  );
}
