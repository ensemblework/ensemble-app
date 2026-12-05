import { ScreenPlaceholder } from '@/components/screen-placeholder';

/**
 * Assign to an agent: run profiles first (saved profiles, up to 3, plus "+"),
 * then a custom setup like the web's "Assign to agent" (agent and model,
 * thinking and context size, runs on, where it works, mode, more options).
 * Opened from a task page (Ensemble-logo button), the board and anywhere
 * work is handed to an agent: `router.push({ pathname: '/assign', params: { taskId } })`.
 *
 * PLACEHOLDER: the Assign session replaces this file.
 */
export default function AssignRoute() {
  return <ScreenPlaceholder title="Assign to an agent" designs={[]} notes="Being built: run profiles and the custom assign sheet." />;
}
