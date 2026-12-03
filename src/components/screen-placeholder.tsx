import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';

type Props = {
  /** Screen name as in docs/SCREENS.md. */
  title: string;
  /** Design PNG(s) to build from, relative to `design/`. */
  designs: string[];
  /** API endpoints this screen will use (from docs/SYSTEM_DESIGN.md). */
  endpoints?: string[];
  notes?: string;
};

/**
 * Stand-in for a screen that is not built yet. It names the design to build
 * from and the API it needs, so the app can be explored on a phone before the
 * screens exist. Replace it with the real screen; see docs/SCREENS.md.
 */
export function ScreenPlaceholder({ title, designs, endpoints = [], notes }: Props) {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: space.screen, gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        <AppText variant="title">{title}</AppText>
        <AppText variant="meta">Not built yet. Build it from the design below.</AppText>
      </View>
      <Block label="Design">
        {designs.map((d) => (
          <AppText key={d} variant="mono" selectable>
            design/{d}
          </AppText>
        ))}
      </Block>
      {endpoints.length > 0 ? (
        <Block label="API">
          {endpoints.map((e) => (
            <AppText key={e} variant="mono" selectable>
              {e}
            </AppText>
          ))}
        </Block>
      ) : null}
      {notes ? (
        <Block label="Notes">
          <AppText variant="callout">{notes}</AppText>
        </Block>
      ) : null}
    </ScrollView>
  );
}

function Block({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.sm, padding: space.lg, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
      <AppText variant="section">{label}</AppText>
      {children}
    </View>
  );
}
