import { Host } from '@expo/ui';
import { Button, ContextMenu, RNHostView, Toggle } from '@expo/ui/swift-ui';
import { View } from 'react-native';

import { symbolName } from '@/components/icon';

import type { MessageMenuProps } from './message-menu-types';

/**
 * Long-press menu on iPhone: SwiftUI's context menu from `@expo/ui`, so the
 * bubble lifts and the rest blurs as in design/04-node/06 and 07. A native
 * context menu cannot hold the tappable emoji bar the mockup draws above the
 * bubble, so React is the menu's first item, holding the eight reactions
 * (a tick on the ones I added).
 */
export function MessageMenu({ children, actions, reactions, onReact, disabled, align }: MessageMenuProps) {
  if (disabled) return <>{children}</>;
  return (
    <Host matchContents={{ vertical: true }} style={{ alignSelf: 'stretch' }} colorScheme="dark">
      <ContextMenu>
        <ContextMenu.Items>
          <ContextMenu>
            <ContextMenu.Trigger>
              <Button label="React" systemImage={symbolName('react')} />
            </ContextMenu.Trigger>
            <ContextMenu.Items>
              {reactions.map((reaction) => (
                <Toggle key={reaction.emoji} label={reaction.emoji} isOn={reaction.mine} onIsOnChange={() => onReact(reaction.emoji)} />
              ))}
            </ContextMenu.Items>
          </ContextMenu>
          {actions.map((action) => (
            <Button key={action.key} label={action.label} systemImage={symbolName(action.icon)} role={action.destructive ? 'destructive' : undefined} onPress={action.onPress} />
          ))}
        </ContextMenu.Items>
        <ContextMenu.Trigger>
          <RNHostView matchContents={{ vertical: true }}>
            <View style={{ alignItems: align === 'right' ? 'flex-end' : 'stretch' }}>{children}</View>
          </RNHostView>
        </ContextMenu.Trigger>
      </ContextMenu>
    </Host>
  );
}
