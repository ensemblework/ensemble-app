import { Children, Fragment, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { Card } from '@/screens/more/ui';
import { colors, space } from '@/theme';

/**
 * Grouped rows from the Settings, account sheet and sign-out mockups
 * (`.card` + `.srow`): a line icon, the label, a muted value and a chevron,
 * or a switch. Hairlines start after the icon.
 */
export function RowGroup({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <Card style={{ overflow: 'hidden' }}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={{ height: 1, marginLeft: 48, backgroundColor: colors.line }} /> : null}
          {row}
        </Fragment>
      ))}
    </Card>
  );
}

type RowProps = {
  icon?: IconName;
  label: string;
  /** A second line under the label (the sign-out computer row). */
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  tone?: 'danger';
  /** Something on the right instead of the value and chevron (a switch). */
  trailing?: ReactNode;
  busy?: boolean;
  accessibilityHint?: string;
};

export function SettingRow({ icon, label, subtitle, value, onPress, tone, trailing, busy, accessibilityHint }: RowProps) {
  const color = tone === 'danger' ? colors.red : colors.tx;
  const body = (
    <>
      {icon ? <Icon name={icon} size={20} color={tone === 'danger' ? colors.red : colors.tx2} /> : null}
      <View style={{ flex: 1, gap: 3 }}>
        <AppText variant="settingLabel" style={{ color, fontWeight: subtitle ? '600' : '400' }} numberOfLines={1}>
          {label}
        </AppText>
        {subtitle ? (
          <AppText variant="meta" style={{ fontWeight: '500' }} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ?? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, maxWidth: '55%' }}>
          {busy ? <ActivityIndicator size="small" color={colors.mu} /> : null}
          {value ? (
            <AppText variant="property" style={{ color: colors.mu }} numberOfLines={1}>
              {value}
            </AppText>
          ) : null}
          {onPress && tone !== 'danger' ? <Icon name="chevronRight" size={13} color={colors.mu2} /> : null}
        </View>
      )}
    </>
  );
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 13, minHeight: subtitle ? 68 : 50, paddingHorizontal: 14, paddingVertical: space.xs };
  if (!onPress) {
    return (
      <View style={style} accessible={!trailing} accessibilityLabel={trailing ? undefined : [label, subtitle, value].filter(Boolean).join(', ')}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [style, { backgroundColor: pressed ? colors.s2 : 'transparent' }]}>
      {body}
    </Pressable>
  );
}

export { SettingSwitch } from './setting-switch';
