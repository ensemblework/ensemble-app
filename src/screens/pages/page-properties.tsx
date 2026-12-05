import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { labelColor, type BoardLabelList } from '@/api/hub/labels';
import type { PageTarget } from '@/api/hub/pages';
import { TASK_PRIORITIES, TASK_STATUSES, dateOnlyDue, fetchNodeTaskWork, useNodeAssignable, useSetPageLabels, useUpdateTask, type TaskChange } from '@/api/hub/pages-properties';
import type { Task, TaskRun } from '@/api/hub/pages-task';
import { useMe } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { PropertyRow } from '@/components/property-row';
import { Tag, type TagTone } from '@/components/tag';
import { ActionMenu, type MenuGroup } from '@/screens/node-create/action-menu';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { DuePicker } from './due-picker';
import { agentOf, priorityLabel, pullRequestOf, statusLabel, tagTone } from './format';
import { LabelSheet } from './label-sheet';
import { dueChoices, dueDay, dueDayLabel, isOverdue } from './page-due';
import { PageSheet, SheetButton } from './page-sheet';
import { isoDate } from './page-suggestions';

type LabelQuery = { data: BoardLabelList | undefined; isPending: boolean; isError: boolean; refetch: () => unknown };

type Props = {
  target: PageTarget;
  task?: Task;
  runs?: TaskRun[];
  /** A page of its own: its labels. */
  pageLabels?: string[];
  /** The item's board's labels: their colours, and the label picker's list. */
  labels: LabelQuery;
};

const STATUS_TONE: Record<string, TagTone> = { in_progress: 'blue', waiting_approval: 'blue', blocked: 'blue', done: 'green' };

const DOING: Record<string, string> = { thinking: 'is working on this now', plan: 'is running a plan for this', session: 'has an agent session on this' };

/**
 * The page's properties (design/05-pages-and-boards/02-page-doc.png), each one changed from the
 * phone as on the web's task page: Status, Owner, Priority and Due from native menus, Due's
 * calendar and Labels in sheets. A page of its own has Labels. GitHub opens the pull request.
 * A change shows at once and goes back, with the reason, if the server refuses it.
 */
export function PageProperties({ target, task, runs, pageLabels, labels }: Props) {
  if (target.kind === 'page') return <PageLabelsRow pageId={target.id} names={pageLabels ?? []} labels={labels} />;
  if (!task) return null;
  return <TaskProperties task={task} runs={runs} labels={labels} />;
}

function TaskProperties({ task, runs, labels }: { task: Task; runs?: TaskRun[]; labels: LabelQuery }) {
  const update = useUpdateTask(task.id);
  const nodes = useNodeAssignable();
  const [sheet, setSheet] = useState<'due' | 'labels' | null>(null);
  const pr = pullRequestOf(task.sourceUrl);
  const day = dueDay(task.due);

  function save(change: TaskChange, what: string) {
    haptics.select();
    update.mutate(change, {
      onSuccess: (result) => {
        if (result.answered) Alert.alert('Status changed', result.answered);
      },
      onError: (error) => {
        haptics.error();
        Alert.alert(`Couldn't change the ${what}`, error.message || 'Try again.');
      },
    });
  }

  // Taking a task from a node that is working on it stops that work: ask first, as the web does.
  async function changeOwner(change: TaskChange) {
    if (task.owner === 'node') {
      const work = await fetchNodeTaskWork(task.id);
      if (work) {
        Alert.alert(`@${work.node.slug} ${DOING[work.doing] ?? 'is working on this'}`, 'Changing the owner stops that work.', [
          { text: 'Keep it', style: 'cancel' },
          { text: 'Change owner', style: 'destructive', onPress: () => save(change, 'owner') },
        ]);
        return;
      }
    }
    save(change, 'owner');
  }

  const statusGroups: MenuGroup[] = [
    {
      key: 'status',
      items: TASK_STATUSES.map((status) => ({ key: status, label: statusLabel(status), checked: task.status === status, onPress: () => task.status !== status && save({ patch: { status } }, 'status') })),
    },
  ];

  const isOwner = (owner: string) => task.owner === owner;
  const ownerGroups: MenuGroup[] = [
    {
      key: 'owner',
      items: [
        { key: 'me', label: 'Me', icon: 'person', checked: isOwner('me'), onPress: () => !isOwner('me') && void changeOwner({ patch: { owner: 'me' } }) },
        { key: 'agent', label: 'Agent', icon: 'sparkle', checked: isOwner('agent'), onPress: () => !isOwner('agent') && void changeOwner({ patch: { owner: 'agent' } }) },
        { key: 'unassigned', label: 'Unassigned', icon: 'circle', checked: isOwner('unassigned'), onPress: () => !isOwner('unassigned') && void changeOwner({ patch: { owner: 'unassigned' } }) },
      ],
    },
    ...(nodes.nodes.length
      ? [
          {
            key: 'nodes',
            title: 'Nodes',
            items: nodes.nodes.map((node) => ({
              key: `node:${node.id}`,
              label: node.role ? `${node.name} · ${node.role}` : node.name,
              checked: task.owner === 'node' && task.assigneeNodeId === node.id,
              onPress: () => !(task.owner === 'node' && task.assigneeNodeId === node.id) && void changeOwner({ patch: { assigneeNodeId: node.id, assigneeRoomId: null }, nodeName: node.name }),
            })),
          },
        ]
      : []),
    ...(nodes.crews.length
      ? [
          {
            key: 'crews',
            title: 'Crews',
            items: nodes.crews.map((crew) => ({
              key: `crew:${crew.roomId}`,
              label: crew.title,
              icon: 'group' as const,
              checked: task.owner === 'node' && task.assigneeRoomId === crew.roomId,
              onPress: () => !(task.owner === 'node' && task.assigneeRoomId === crew.roomId) && void changeOwner({ patch: { assigneeNodeId: null, assigneeRoomId: crew.roomId }, nodeName: crew.title }),
            })),
          },
        ]
      : []),
  ];

  const priorityGroups: MenuGroup[] = [
    {
      key: 'priority',
      items: TASK_PRIORITIES.map((priority) => ({ key: priority, label: priorityLabel(priority), checked: task.priority === priority, onPress: () => task.priority !== priority && save({ patch: { priority } }, 'priority') })),
    },
  ];

  const setDue = (next: string | null) => {
    if (next === day) return;
    save({ patch: { due: next ? dateOnlyDue(next) : null } }, 'due date');
  };
  const dueGroups: MenuGroup[] = [
    { key: 'quick', items: dueChoices().map((choice) => ({ key: choice.key, label: `${choice.label} · ${dueDayLabel(choice.day)}`, checked: day === choice.day, onPress: () => setDue(choice.day) })) },
    {
      key: 'more',
      items: [
        { key: 'pick', label: 'Choose a date…', icon: 'calendar', onPress: () => setSheet('due') },
        ...(day ? [{ key: 'none', label: 'Remove due date', icon: 'close' as const, destructive: true, onPress: () => setDue(null) }] : []),
      ],
    },
  ];

  return (
    <View>
      <ActionMenu label={`Status: ${statusLabel(task.status)}. Change status`} groups={statusGroups} stretch>
        <PropertyRow icon="sparkle" label="Status" tag={`● ${statusLabel(task.status)}`} tagTone={STATUS_TONE[task.status] ?? 'purple'} />
      </ActionMenu>
      <ActionMenu label="Change owner" groups={ownerGroups} stretch>
        <PropertyRow icon="person" label="Owner" trailing={<Owner task={task} runs={runs} />} />
      </ActionMenu>
      <ActionMenu label={`Priority: ${priorityLabel(task.priority)}. Change priority`} groups={priorityGroups} stretch>
        <PropertyRow icon="flag" label="Priority" value={priorityLabel(task.priority)} />
      </ActionMenu>
      <ActionMenu label={day ? `Due ${dueDayLabel(day)}. Change due date` : 'Add a due date'} groups={dueGroups} stretch>
        <PropertyRow
          icon="calendar"
          label="Due"
          trailing={day ? <Value text={dueDayLabel(day)} color={isOverdue(day) && task.status !== 'done' ? colors.red : undefined} /> : <Value text="Add a date" muted />}
        />
      </ActionMenu>
      <RowButton label={task.labels.length ? `Labels: ${task.labels.join(', ')}. Change labels` : 'Add labels'} onPress={() => setSheet('labels')}>
        <PropertyRow icon="tag" label="Labels" trailing={task.labels.length ? <Labels names={task.labels} board={labels.data} /> : <Value text="Add labels" muted />} />
      </RowButton>
      {pr && task.sourceUrl ? (
        <RowButton label={`Open pull request ${pr}`} onPress={() => void WebBrowser.openBrowserAsync(task.sourceUrl!)}>
          <PropertyRow icon="pullRequest" label="GitHub" trailing={<Value text={pr} color={colors.blue} />} />
        </RowButton>
      ) : null}

      <DueSheet visible={sheet === 'due'} day={day} onClose={() => setSheet(null)} onSave={(next) => setDue(next)} />
      <LabelSheet
        visible={sheet === 'labels'}
        list={labels.data}
        loading={labels.isPending}
        failed={labels.isError}
        onRetry={() => void labels.refetch()}
        value={task.labels}
        onChange={(next) => save({ patch: { labels: next } }, 'labels')}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function PageLabelsRow({ pageId, names, labels }: { pageId: string; names: string[]; labels: LabelQuery }) {
  const setLabels = useSetPageLabels(pageId);
  const [open, setOpen] = useState(false);
  return (
    <View>
      <RowButton label={names.length ? `Labels: ${names.join(', ')}. Change labels` : 'Add labels'} onPress={() => setOpen(true)}>
        <PropertyRow icon="tag" label="Labels" trailing={names.length ? <Labels names={names} board={labels.data} /> : <Value text="Add labels" muted />} />
      </RowButton>
      <LabelSheet
        visible={open}
        list={labels.data}
        loading={labels.isPending}
        failed={labels.isError}
        onRetry={() => void labels.refetch()}
        value={names}
        onChange={(next) => setLabels.mutate(next, { onError: (error) => Alert.alert("Couldn't change the labels", error.message || 'Try again.') })}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

/** The due date's calendar, for a day the quick picks do not offer. */
function DueSheet({ visible, day, onClose, onSave }: { visible: boolean; day: string | null; onClose: () => void; onSave: (day: string) => void }) {
  const [picked, setPicked] = useState(day ?? isoDate(new Date()));
  const [shown, setShown] = useState(visible);
  // A fresh start each time it opens: the saved day, or today.
  if (visible !== shown) {
    setShown(visible);
    if (visible) setPicked(day ?? isoDate(new Date()));
  }
  return (
    <PageSheet visible={visible} title="Due date" subtitle={dueDayLabel(picked)} onClose={onClose}>
      <DuePicker key={visible ? 'open' : 'closed'} day={picked} onDay={setPicked} />
      <View style={{ flexDirection: 'row', gap: space.sm, padding: space.lg }}>
        <SheetButton label="Cancel" onPress={onClose} />
        <SheetButton
          label="Save"
          primary
          onPress={() => {
            onClose();
            onSave(picked);
          }}
        />
      </View>
    </PageSheet>
  );
}

/** A property row that opens a sheet or a link: it looks pressed while held. */
function RowButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}>
      {children}
    </Pressable>
  );
}

function Owner({ task, runs }: { task: Task; runs?: TaskRun[] }) {
  const me = useMe();
  if (task.owner === 'me') {
    const name = me?.name.trim() || 'You';
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Avatar kind="person" initial={me?.initials ?? ''} avatar={me?.avatar} size={20} />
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

function Labels({ names, board }: { names: string[]; board?: BoardLabelList }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 4, flexShrink: 1 }}>
      {names.map((name) => (
        <Tag key={name} label={name} tone={tagTone(labelColor(name, board?.labels))} />
      ))}
    </View>
  );
}

function Value({ text, muted = false, color }: { text: string; muted?: boolean; color?: string }) {
  return (
    <AppText variant="property" numberOfLines={1} style={muted ? { color: colors.mu2 } : color ? { color } : null}>
      {text}
    </AppText>
  );
}
