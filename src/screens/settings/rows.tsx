import { Children, Fragment, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { Card } from '@/screens/more/ui';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Grouped rows from the Settings, account sheet and sign-out mockups
 * (`.card` + `.srow`): a line icon, the label, a muted value and a chevron,
 * or a switch. Hairlines start after the icon.
 *
 * What the right edge promises, as in iPhone Settings: a chevron only when the
 * row slides in a screen; the open-outside mark when it opens the web; a tick
 * for the chosen option in a list of choices; nothing when it does neither.
 */
type GroupProps = {
  children: ReactNode;
  /** Rows without icons (a list of choices): hairlines start at the text. */
  plain?: boolean;
};

export function RowGroup({ children, plain }: GroupProps) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <Card style={{ overflow: 'hidden' }}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={{ height: 1, marginLeft: plain ? 14 : 48, backgroundColor: colors.line }} /> : null}
          {row}
        </Fragment>
      ))}
    </Card>
  );
}

type RowProps = {
  icon?: IconName;
  /** Drawn instead of the icon, 20 to 24 pt wide (an agent's logo). */
  leading?: ReactNode;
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
  /** Opens a web page or another app: the open-outside mark instead of a chevron. */
  external?: boolean;
  /** One option in a list of choices: a tick when chosen, never a chevron. */
  selected?: boolean;
};

export function SettingRow({ icon, leading, label, subtitle, value, onPress, tone, trailing, busy, accessibilityHint, external, selected }: RowProps) {
  const choice = selected !== undefined;
  const color = tone === 'danger' ? colors.red : colors.tx;
  const body = (
    <>
      {leading ?? (icon ? <Icon name={icon} size={20} color={tone === 'danger' ? colors.red : colors.tx2} /> : null)}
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
          {choice ? (
            selected ? <Icon name="check" size={16} color={colors.tx} /> : null
          ) : external ? (
            <Icon name="openExternal" size={15} color={colors.mu2} />
          ) : onPress && tone !== 'danger' ? (
            <Icon name="chevronRight" size={13} color={colors.mu2} />
          ) : null}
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
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={[label, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      accessibilityState={choice ? { selected } : undefined}
      onPress={() => {
        if (choice) haptics.select();
        else haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [style, { backgroundColor: pressed ? colors.s2 : 'transparent' }]}>
      {body}
    </Pressable>
  );
}

export { SettingSwitch } from './setting-switch';
