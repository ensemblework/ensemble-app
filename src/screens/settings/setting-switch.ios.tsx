import { Host, Switch } from '@expo/ui';
import { accessibilityLabel, labelsHidden } from '@expo/ui/swift-ui/modifiers';

import { haptics } from '@/utils/haptics';

import type { SettingSwitchProps } from './setting-switch';

/**
 * The native switch on iOS (`@expo/ui`, SwiftUI). Its label is hidden on
 * screen (the row draws it) but VoiceOver still reads it. The SwiftUI
 * modifiers are imported only here: they would crash on Android and the web.
 */
export function SettingSwitch({ label, value, onValueChange: change, disabled }: SettingSwitchProps) {
  const onValueChange = (on: boolean) => {
    haptics.select();
    change(on);
  };
  return (
    <Host matchContents>
      <Switch value={value} onValueChange={onValueChange} disabled={disabled} label={label} modifiers={[labelsHidden(), accessibilityLabel(label)]} />
    </Host>
  );
}
