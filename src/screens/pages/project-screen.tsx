import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useCreateProjectTask, useProject, useToggleDeliverable, type Deliverable, type Project, type ProjectTask } from '@/api/hub/projects';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { LoadingRows } from '@/components/loading-skeleton';
import { MarkdownView } from '@/components/markdown-view';
import { Tag } from '@/components/tag';
import { readableContent } from '@/components/readable-column';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { goBackOr } from '@/utils/go-back';

import { shortDueLabel, statusLabel } from './format';
import { pageHref } from './links';
import { meetingStatusLabel, meetingWhenLabel } from './meeting-properties';
import { PagesSnackbar, showPagesSnackbar } from './pages-snackbar';
import { useStructureActions } from './structure-actions';
import { AddRow, Muted, SectionLabel, TreeRow } from './structure-rows';
import { ProjectDiagrams } from '../diagrams/project-diagrams';

/**
 * A project, as the web's project page lists it: name, summary and status, the people and
 * repositories on it, its tasks (each opens its page; + adds a named task to the project, on the
 * Ensemble board) and its deliverables (tick one off). Its notes show here, and Project page opens them in the
 * page editor (a page of kind `project`: text, and pen ink with drawings on); its meeting notes open the same way
 * (kind `meeting`), and its diagrams in the Diagram screen. ••• renames, marks it done or reopens it, or deletes it (Undo).
 */
export function ProjectScreen({ projectId }: { projectId: string }) {
  const project = useProject(projectId);
  const createTask = useCreateProjectTask(projectId);
  const toggle = useToggleDeliverable(projectId);
  const [pulling, setPulling] = useState(false);
  const actions = useStructureActions({
    // This project is going to Trash from its own menu: leave it.
    onLeaving: (id) => {
      if (id === projectId) goBackOr('/pages');
    },
  });
  const data = project.data;

  function newTask() {
    actions.ask({
      title: 'New task',
      subtitle: data ? `In ${data.name}, on the Ensemble board in To do.` : undefined,
      placeholder: 'Task title',
      maxLength: 200,
      confirm: 'Add',
      onSubmit: (title) =>
        createTask
          .mutateAsync(title)
          .then((task) => {
            haptics.success();
            showPagesSnackbar(`“${title}” added.`, { label: 'Open', run: () => router.push(pageHref({ kind: 'task', id: task.id })) });
          })
          .catch((error: unknown) => {
            haptics.error();
            showPagesSnackbar(error instanceof ApiError ? error.message : "Couldn't add the task.");
          }),
    });
  }

  const open = data?.tasks.filter((task) => task.status !== 'done' && task.status !== 'dropped') ?? [];
  const finished = data?.tasks.filter((task) => task.status === 'done' || task.status === 'dropped') ?? [];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: data
            ? () => (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <GlassButton icon="add" label="New task" onPress={newTask} />
                  <GlassButton icon="more" label="More" onPress={() => actions.projectMenu(data, { open: false })} />
                </View>
              )
            : undefined,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingBottom: 140 }]}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={() => {
              setPulling(true);
              void project.refetch().finally(() => setPulling(false));
            }}
            tintColor={colors.tx2}
          />
        }>
        {project.isPending ? (
          <View style={{ paddingTop: space.xxl }}>
            <LoadingRows />
          </View>
        ) : project.isError && (project.error as ApiError).status === 404 ? (
          <View style={{ paddingTop: space.xxl * 2 }}>
            <EmptyState title="This project is gone" body="It was deleted, or it is in Trash." actionLabel="Back" onAction={() => goBackOr('/pages')} />
          </View>
        ) : project.isError || !data ? (
          <View style={{ paddingTop: space.xxl }}>
            <ErrorState title="Couldn't load this project" onRetry={() => void project.refetch()} />
          </View>
        ) : (
          <>
            <AppText variant="caption" style={{ marginBottom: space.xs }}>
              Project
            </AppText>
            <AppText variant="largeTitle" accessibilityRole="header" numberOfLines={3}>
              {data.name}
            </AppText>
            {data.summary ? (
              <AppText variant="callout" style={{ marginTop: space.xs }}>
                {data.summary}
              </AppText>
            ) : null}
            <View style={{ marginTop: space.lg, gap: space.sm }}>
              <Property label="Status">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Status: ${data.status === 'active' ? 'Active' : 'Done'}. Double tap to change.`}
                  onPress={() => {
                    haptics.select();
                    actions.setProjectDone(data);
                  }}
                  hitSlop={8}>
                  <Tag label={data.status === 'active' ? 'Active' : 'Done'} tone={data.status === 'active' ? 'blue' : 'green'} />
                </Pressable>
              </Property>
              {data.people.length ? (
                <Property label="People">
                  <AppText variant="property" numberOfLines={2} style={{ flex: 1 }}>
                    {data.people.map((row) => (row.role ? `${row.person.name} (${row.role})` : row.person.name)).join(', ')}
                  </AppText>
                </Property>
              ) : null}
              {data.repoLinks.length ? (
                <Property label="Repositories">
                  <AppText variant="property" numberOfLines={2} style={{ flex: 1 }}>
                    {data.repoLinks.map((row) => row.repo.fullName).join(', ')}
                  </AppText>
                </Property>
              ) : null}
            </View>

            <View style={{ marginTop: space.lg }}>
              {/* The project's page (its notes), under the properties as on the web: edited in the page editor, pen ink and all. */}
              <TreeRow
                icon="document"
                title="Project page"
                subtitle={projectPageHint(data)}
                depth={0}
                twisty="none"
                chevron
                hint={projectPageHint(data)}
                onPress={() => router.push(pageHref({ kind: 'project', id: projectId }))}
              />
              {data.notes.trim() ? (
                <View style={{ marginTop: space.sm }}>
                  <MarkdownView source={data.notes} />
                </View>
              ) : null}
            </View>

            <SectionLabel title="Tasks" count={data.tasks.length} />
            {open.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
            {data.tasks.length === 0 ? <Muted>No tasks yet.</Muted> : null}
            <AddRow label="New task" onPress={newTask} />
            {finished.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}

            <SectionLabel title="Deliverables" count={data.deliverables.length} />
            {data.deliverables.length === 0 ? <Muted>No deliverables yet. Add them on the web.</Muted> : null}
            {data.deliverables.map((row) => (
              <DeliverableRow
                key={row.id}
                deliverable={row}
                onToggle={() => {
                  haptics.select();
                  toggle.mutateAsync({ id: row.id, done: row.status !== 'completed' }).catch(() => {
                    haptics.error();
                    showPagesSnackbar("Couldn't change the deliverable.");
                  });
                }}
              />
            ))}

            <ProjectDiagrams projectId={projectId} />

            {/* Its meetings' notes, each edited as a page, pen ink and all. */}
            {data.meetingSessions?.length ? (
              <>
                <SectionLabel title="Meeting notes" />
                {data.meetingSessions.map((meeting) => (
                  <TreeRow
                    key={meeting.id}
                    icon="calendar"
                    title={meeting.title || 'Meeting notes'}
                    subtitle={`${meetingWhenLabel(meeting.startedAt)} · ${meetingStatusLabel(meeting.status)}`}
                    depth={0}
                    twisty="none"
                    chevron
                    onPress={() => router.push(pageHref({ kind: 'meeting', id: meeting.id }))}
                  />
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
      <PagesSnackbar />
      {actions.element}
    </>
  );
}

/** What the project's page row says under its title, and to VoiceOver. */
function projectPageHint(project: Project) {
  if (project.contentUnreadable) return "The phone can't read it: open it to see its notes";
  return project.content || !project.notes.trim() ? 'The plan, goals and links, typed or written by hand' : 'Older notes: they become a page when edited on the web';
}

function Property({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <AppText variant="meta" style={{ width: 104 }}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

function TaskRow({ task }: { task: ProjectTask }) {
  const done = task.status === 'done' || task.status === 'dropped';
  const due = task.due && !done ? shortDueLabel(task.due) : null;
  return (
    <TreeRow
      icon={done ? 'checkboxChecked' : 'checkbox'}
      title={task.title || 'Untitled'}
      subtitle={[statusLabel(task.status), due].filter(Boolean).join(' · ')}
      depth={0}
      twisty="none"
      chevron
      dimmed={done}
      onPress={() => router.push(pageHref({ kind: 'task', id: task.id }))}
    />
  );
}

function DeliverableRow({ deliverable, onToggle }: { deliverable: Deliverable; onToggle: () => void }) {
  const done = deliverable.status === 'completed';
  return (
    <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 4 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`${deliverable.title}${done ? ', done' : ''}`}
        onPress={onToggle}
        hitSlop={8}
        style={({ pressed }) => ({ width: 32, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: pressed ? colors.s1 : 'transparent' })}>
        <Icon name={done ? 'succeeded' : 'circle'} size={20} color={done ? colors.green : colors.mu} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <AppText variant="treeRow" numberOfLines={2} style={done ? { color: colors.mu, textDecorationLine: 'line-through' } : undefined}>
          {deliverable.title}
        </AppText>
        {deliverable.due ? <AppText variant="caption">{done ? 'Done' : `Due ${shortDueLabel(deliverable.due)}`}</AppText> : null}
      </View>
    </View>
  );
}
