import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { config } from '@/api/config';
import { useAuth } from '@/auth/auth-store';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { LinkList } from '@/components/link-list';
import { colors, radius, space } from '@/theme';

/**
 * Account sheet, from design/07-settings/01-avatar-sheet.png. Opened by the
 * "A" avatar on Today, Agents and Node. The only way into Settings.
 */
export default function AccountSheet() {
  const signOut = useAuth((s) => s.signOut);
  return (
    <ScrollView style={{ backgroundColor: colors.s1 }} contentContainerStyle={{ padding: space.screen, gap: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Avatar kind="person" initial="A" size={48} />
        <View>
          <AppText variant="headline">Akash</AppText>
          <AppText variant="meta">{config.useMocks ? 'Mock data (no server)' : config.apiUrl}</AppText>
        </View>
      </View>
      <LinkList
        items={[
          { title: 'Settings', href: '/settings', icon: 'settings' },
          { title: 'Pair a computer', href: '/settings', icon: 'terminal', detail: 'Later' },
        ]}
      />
      {!config.useMocks ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            signOut();
            router.dismissAll();
          }}
          style={{ padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.s2, alignItems: 'center' }}>
          <AppText variant="body" style={{ color: colors.red }}>
            Sign out
          </AppText>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
