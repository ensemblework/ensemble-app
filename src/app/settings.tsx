import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function SettingsRoute() {
  return (
    <ScreenPlaceholder
      title="Settings"
      designs={["07-settings/02-settings.png"]}
      endpoints={["GET|PATCH /api/settings", "GET|PUT /api/preferences/:key"]}
      notes="Opened only from the account sheet. AI group has Show terminal in threads (off by default)."
    />
  );
}
