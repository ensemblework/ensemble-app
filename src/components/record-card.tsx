import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, View, type TextStyle } from 'react-native';

import { config } from '@/api/config';
import { useMeeting } from '@/api/hub/meetings';
import { usePage } from '@/api/hub/pages';
import { useTask } from '@/api/hub/pages-task';
import { AgentGlyph } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { RECORD_KIND_LABEL, type RecordKind, type RecordLink } from '@/components/markdown-model';
import { openInTab } from '@/components/split-view';
import { colors, radius, space } from '@/theme';

/**
 * An Ensemble record a reply links to (a page, a task, a file), shown as a
 * card with its icon, title and kind, never as its raw address. Pages, tasks,
 * meeting notes and diagrams open in Pages, files in the file viewer; kinds the phone
 * has no screen for open on the web app.
 */

const KIND_ICON: Record<RecordKind, IconName> = {
  file: 'file',
  page: 'document',
  task: 'checkbox',
  diagram: 'board',
  plot: 'metrics',
  project: 'folder',
  meeting: 'calendar',
  dataset: 'table',
};

const TASK_STATUS: Record<string, string> = {
  proposed: 'Proposed',
  todo: 'To do',
  in_progress: 'In progress',
  waiting_approval: 'Waiting on you',
  blocked: 'Blocked',
  done: 'Done',
  dropped: 'Dropped',
};

export function openRecord(record: RecordLink) {
  if (record.kind === 'page' || record.kind === 'task' || record.kind === 'meeting') {
    const href = { pathname: '/pages/[pageId]', params: record.kind === 'page' ? { pageId: record.id } : { pageId: record.id, kind: record.kind } } as const;
    // On an iPad the page opens beside the Pages list, in place of the open one (openInTab).
    openInTab(href, () => router.push(href));
  } else if (record.kind === 'diagram') {
    // A diagram opens in Pages, with its ink (src/screens/diagrams).
    const href = { pathname: '/pages/diagram/[diagramId]', params: { diagramId: record.id } } as const;
    openInTab(href, () => router.push(href));
  } else if (record.kind === 'file') router.push({ pathname: '/file/[id]', params: { id: record.id } });
  else void WebBrowser.openBrowserAsync(`${config.webUrl}${record.path}`);
}

/**
 * The record's title: the link's own words, else read from Ensemble (pages,
 * tasks and meeting notes), else its kind. `lookup: false` (text still arriving) reads nothing.
 */
function useRecordInfo(record: RecordLink, lookup = true): { title: string; detail: string | null } {
  const need = !record.label;
  const page = usePage(record.id, lookup && need && record.kind === 'page');
  const task = useTask(record.id, lookup && record.kind === 'task');
  const meeting = useMeeting(record.id, lookup && need && record.kind === 'meeting');
  const fetched = record.kind === 'page' ? page.data?.title : record.kind === 'task' ? task.data?.title : record.kind === 'meeting' ? meeting.data?.session.title : undefined;
  const title = record.label ?? fetched?.trim() ?? RECORD_KIND_LABEL[record.kind];
  const status = record.kind === 'task' && task.data ? (TASK_STATUS[task.data.status] ?? null) : null;
  return { title: title || RECORD_KIND_LABEL[record.kind], detail: status };
}

/** A record named inside a sentence: its title as a link, never the address. */
export function RecordText({ record, style, lookup = true }: { record: RecordLink; style?: TextStyle; lookup?: boolean }) {
  const { title } = useRecordInfo(record, lookup);
  return (
    <AppText accessibilityRole="link" onPress={() => openRecord(record)} style={[{ color: colors.tx, fontWeight: '500', textDecorationLine: 'underline', textDecorationColor: colors.mu }, style]}>
      {title}
    </AppText>
  );
}

export function RecordCard({ record }: { record: RecordLink }) {
  const { title, detail } = useRecordInfo(record);
  const kind = RECORD_KIND_LABEL[record.kind];
  const inApp = record.kind === 'page' || record.kind === 'task' || record.kind === 'file';
  return (
    <Pressable
      accessibilityRole={inApp ? 'button' : 'link'}
      accessibilityLabel={`${title}, ${kind} in Ensemble${detail ? `, ${detail}` : ''}`}
      accessibilityHint={inApp ? `Opens the ${kind.toLowerCase()}` : 'Opens Ensemble on the web'}
      onPress={() => openRecord(record)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: 11,
        paddingLeft: 12,
        paddingRight: 14,
        minHeight: 60,
        borderRadius: radius.lg,
        backgroundColor: pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        borderCurve: 'continuous',
      })}>
      <View style={{ width: 38, height: 38, borderRadius: radius.iconBox, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={KIND_ICON[record.kind]} size={18} color={colors.tx2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="itemTitle" numberOfLines={2}>
          {title}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <AgentGlyph engine="ensemble" size={11} color={colors.mu} />
          <AppText variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>
            {`${kind} in Ensemble${detail ? ` · ${detail}` : ''}`}
          </AppText>
        </View>
      </View>
      <Icon name={inApp ? 'chevronRight' : 'openExternal'} size={13} color={colors.mu2} />
    </Pressable>
  );
}
