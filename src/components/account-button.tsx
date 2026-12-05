import { Link } from 'expo-router';
import { Pressable } from 'react-native';

import { useMe } from '@/api/hub/shell';
import { Avatar } from '@/components/avatar';
import { haptics } from '@/utils/haptics';

/**
 * The person's own avatar at the top left of Today, Agents, Node, Pages and
 * More: their Ensemble picture, else their initials ("AS"). It opens the
 * account sheet, the only way into Settings. Only a tab's own screen shows it
 * (`tabStackScreenOptions` puts it there); a deeper screen has the back button.
 */
export function AccountButton({ size = 40 }: { size?: number }) {
  const me = useMe();
  return (
    <Link href="/account" asChild>
      <Pressable onPress={haptics.tap} accessibilityRole="button" accessibilityLabel="Account" accessibilityHint="Opens your account and Settings" hitSlop={6}>
        <Avatar kind="person" initial={me?.initials ?? ''} avatar={me?.avatar} size={size} />
      </Pressable>
    </Link>
  );
}
