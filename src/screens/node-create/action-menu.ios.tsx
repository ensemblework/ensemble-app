import { Button, Host, Menu, RNHostView, Section } from '@expo/ui/swift-ui';
import { View } from 'react-native';

import { symbolName } from '@/components/icon';

import type { ActionMenuProps, MenuItem } from './action-menu';

export type { ActionMenuProps, MenuGroup, MenuItem } from './action-menu';

function MenuButton({ item }: { item: MenuItem }) {
  const icon = item.checked ? 'check' : item.icon;
  return <Button label={item.label} systemImage={icon ? symbolName(icon) : undefined} role={item.destructive ? 'destructive' : undefined} onPress={item.onPress} />;
}

/** iOS: the native SwiftUI menu. The trigger stays a React Native view inside it. */
export function ActionMenu({ children, label, groups, stretch }: ActionMenuProps) {
  return (
    <Host matchContents={stretch ? { vertical: true } : true} style={stretch ? { alignSelf: 'stretch' } : undefined}>
      <Menu
        label={
          <RNHostView matchContents={stretch ? { vertical: true } : true}>
            <View accessible accessibilityRole="button" accessibilityLabel={label} style={stretch ? { width: '100%' } : undefined}>
              {children}
            </View>
          </RNHostView>
        }>
        {groups.length === 1 && !groups[0]!.title
          ? groups[0]!.items.map((item) => <MenuButton key={item.key} item={item} />)
          : groups.map((group) => (
              <Section key={group.key} title={group.title}>
                {group.items.map((item) => (
                  <MenuButton key={item.key} item={item} />
                ))}
              </Section>
            ))}
      </Menu>
    </Host>
  );
}
