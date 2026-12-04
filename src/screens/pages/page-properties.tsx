import { View } from 'react-native';

import { labelColor, type BoardLabel } from '@/api/hub/labels';
import type { PageTarget } from '@/api/hub/pages';
import type { Task, TaskRun } from '@/api/hub/pages-task';
import { useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { PropertyRow } from '@/components/property-row';
import { Tag, type TagTone } from '@/components/tag';
import { colors } from '@/theme';

import { agentOf, dueLabel, priorityLabel, pullRequestOf, statusLabel, tagTone } from './format';

type Props = {
  target: PageTarget;
  task?: Task;
  runs?: TaskRun[];
  /** A page of its own: its labels. */
  pageLabels?: string[];
  /** The board's labels, for their colours. */
  boardLabels?: BoardLabel[];
};

const STATUS_TONE: Record<string, TagTone> = { in_progress: 'blue', waiting_approval: 'blue', blocked: 'blue', done: 'green' };

/**
 * The page's properties, view only (design/05-pages-and-boards/02-page-doc.png): a task's
 * Status, Owner, Priority, Due, Labels and GitHub; a page's labels. They change on the web, or
 * by moving the card on its board.
 */
export function PageProperties({ target, task, runs, pageLabels, boardLabels }: Props) {
  if (target.kind === 'page') {
    return pageLabels?.length ? <PropertyRow icon="tag" label="Labels" trailing={<Labels names={pageLabels} board={boardLabels} />} /> : null;
  }
  if (!task) return null;
  const pr = pullRequestOf(task.sourceUrl);
  return (
    <View>
      <PropertyRow icon="sparkle" label="Status" tag={`● ${statusLabel(task.status)}`} tagTone={STATUS_TONE[task.status] ?? 'purple'} />
      <PropertyRow icon="person" label="Owner" trailing={<Owner task={task} runs={runs} />} />
      <PropertyRow icon="flag" label="Priority" value={priorityLabel(task.priority)} />
      <PropertyRow icon="calendar" label="Due" trailing={task.due ? <Value text={dueLabel(task.due)} /> : <Value text="No date" muted />} />
      {task.labels.length ? <PropertyRow icon="tag" label="Labels" trailing={<Labels names={task.labels} board={boardLabels} />} /> : null}
      {pr ? <PropertyRow icon="pullRequest" label="GitHub" value={pr} /> : null}
    </View>
  );
}

function Owner({ task, runs }: { task: Task; runs?: TaskRun[] }) {
  const shell = useShell();
  if (task.owner === 'me') {
    const name = shell.data?.user.name.trim() || 'You';
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Avatar kind="person" initial={name.charAt(0).toUpperCase()} size={20} />
        <Value text={name} />
      </View>
    );
  }
  if (task.owner === 'node') return <Value text={task.nodeAssignee?.name ?? 'A node'} />;
  if (task.owner !== 'agent') return <Value text="No one yet" muted />;
  const latest = runs?.[0];
  const agent = agentOf(latest?.requestedModel);
  const working = latest !== undefined && latest.outcome === null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
      {agent ? <Avatar kind="agent" agent={agent.kind} size={20} /> : null}
      <Value text={agent?.name ?? 'An agent'} />
      {working ? (
        <AppText variant="meta" numberOfLines={1} style={{ color: colors.mu2 }}>
          · working
        </AppText>
      ) : null}
    </View>
  );
}

function Labels({ names, board }: { names: string[]; board?: BoardLabel[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 4 }}>
      {names.map((name) => (
        <Tag key={name} label={name} tone={tagTone(labelColor(name, board))} />
      ))}
    </View>
  );
}

function Value({ text, muted = false }: { text: string; muted?: boolean }) {
  return (
    <AppText variant="property" numberOfLines={1} style={muted ? { color: colors.mu2 } : null}>
      {text}
    </AppText>
  );
}
