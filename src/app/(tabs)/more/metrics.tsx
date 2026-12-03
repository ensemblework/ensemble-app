import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function MetricsRoute() {
  return (
    <ScreenPlaceholder
      title="Metrics"
      designs={["06-more/05-metrics.png"]}
      endpoints={["GET /api/subscriptions/usage", "GET /api/metrics/summary?days=&provider="]}
      notes="Per-agent limits, usage bars, reset times, one or two small charts. Not the full web Metrics page."
    />
  );
}
