import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { LinkList } from '@/components/link-list';
import { colors, space } from '@/theme';

/** More tab, from design/06-more/01-more.png. Settings is not listed here. */
export default function MoreRoute() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.screen, gap: space.xl }}>
      <View>
        <AppText variant="largeTitle">More</AppText>
      </View>
      <LinkList
        items={[
          { title: 'Runs', href: '/more/runs', icon: 'bolt' },
          { title: 'Routines', href: '/more/routines', icon: 'clock' },
          { title: 'Metrics', href: '/more/metrics', icon: 'waveform' },
          { title: 'Weekly recap', href: '/more/recap', icon: 'document' },
          { title: 'Files', href: '/more/files', icon: 'folder' },
        ]}
      />
    </ScrollView>
  );
}
