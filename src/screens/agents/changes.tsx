import { FlashList } from '@shopify/flash-list';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAcceptReview, useCommitAndPush, useDecideHunk, useFileDiffs, useReviewSource, type FileDiff, type ReviewFile } from '@/api/hub/code';
import { useThread } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { LoadingRows } from '@/components/loading-skeleton';
import { colors, radius, space } from '@/theme';

import { fileTag, reviewRows, splitPath, type ReviewRow } from './diff';
import { DiffFold, DiffLineRow, languageOf } from './diff-view';
import { PickerSheet } from './picker-sheet';
import { pullRequestUrl, reviewTurn } from './thread-model';

/**
 * Changes review (design/02-agents/04-changes-review.png): the files the
 * agent changed, each diff read only, and review actions: Reject or Accept
 * one change, Accept all (the computer commits what is on disk), and
 * Commit & push (that, then a push of the run's branch with the person's own
 * sign-in on the computer). Nothing here edits code.
 *
 * Every call goes through the Code relay to the computer that ran the turn
 * (`POST /api/devices/:id/code`), which needs a phone sign-in key.
 */

type Row =
  | { type: 'file'; key: string; file: ReviewFile; open: boolean; first: boolean; last: boolean }
  | { type: 'diff'; key: string; row: ReviewRow; file: ReviewFile; last: boolean }
  | { type: 'note'; key: string; text: string; last: boolean };

export function ChangesReviewScreen() {
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const thread = useThread(threadId);
  const turn = reviewTurn(thread.data?.turns ?? []);
  const deviceId = thread.data?.thread.place.deviceId ?? turn?.deviceId ?? null;
  const reviewId = turn?.deviceReviewId ?? null;
  const prUrl = turn ? pullRequestUrl(turn) : null;

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTitle: 'Changes',
          headerTitleAlign: 'center',
          headerLeft: () => <GlassButton icon="close" label="Close" onPress={() => router.back()} />,
          headerRight: () =>
            prUrl ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="View pull request"
                onPress={() => void WebBrowser.openBrowserAsync(prUrl)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingHorizontal: 16, borderRadius: radius.capsule, backgroundColor: colors.buttonLight }}>
                <Icon name="pullRequest" size={15} color={colors.buttonLightText} />
                <AppText variant="headline" style={{ color: colors.buttonLightText, fontSize: 15 }}>
                  View PR
                </AppText>
              </Pressable>
            ) : null,
        }}
      />
      {thread.isPending ? (
        <View style={{ padding: space.screen }}>
          <LoadingRows />
        </View>
      ) : thread.isError ? (
        <ErrorState title="Couldn't load this thread" onRetry={() => void thread.refetch()} />
      ) : !turn ? (
        <Centered text="This thread has no changes to review." />
      ) : !reviewId || !deviceId ? (
        <Centered text="These changes were made on the server, not on a paired computer. Review them in Ensemble on the web." />
      ) : (
        <Review deviceId={deviceId} reviewId={reviewId} branchHint={turn.branch ?? null} />
      )}
    </>
  );
}

function Centered({ text }: { text: string }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 40 }}>
      <AppText variant="callout" style={{ textAlign: 'center', color: colors.mu }}>
        {text}
      </AppText>
    </View>
  );
}

function Review({ deviceId, reviewId, branchHint }: { deviceId: string; reviewId: string; branchHint: string | null }) {
  const insets = useSafeAreaInsets();
  const source = useReviewSource(deviceId, reviewId);
  const files = useMemo(() => source.data?.files ?? [], [source.data]);
  const [openPaths, setOpenPaths] = useState<ReadonlySet<string> | null>(null);
  // The first file starts open, as in the mockup.
  const open = useMemo(() => openPaths ?? new Set(files[0] ? [files[0].path] : []), [openPaths, files]);
  const openFiles = useMemo(() => files.filter((file) => open.has(file.path)), [files, open]);
  const diffs = useFileDiffs(deviceId, reviewId, openFiles);
  const decide = useDecideHunk(deviceId, reviewId);
  const accept = useAcceptReview(deviceId, reviewId);
  const commit = useCommitAndPush(deviceId, reviewId);
  const [menuFor, setMenuFor] = useState<ReviewFile | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const completed = Boolean(source.data?.review.completedAt) || done !== null;
  const branch = source.data?.branch ?? branchHint;
  const added = files.reduce((sum, file) => sum + file.added, 0);
  const removed = files.reduce((sum, file) => sum + file.removed, 0);

  const diffByPath = useMemo(() => {
    const map = new Map<string, { data?: FileDiff; error: unknown; pending: boolean }>();
    openFiles.forEach((file, index) => map.set(file.path, { data: diffs[index]?.data, error: diffs[index]?.error, pending: diffs[index]?.isPending ?? true }));
    return map;
  }, [openFiles, diffs]);

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = [];
    files.forEach((file, index) => {
      const isOpen = open.has(file.path);
      const lastFile = index === files.length - 1;
      list.push({ type: 'file', key: `f:${file.path}`, file, open: isOpen, first: index === 0, last: lastFile && !isOpen });
      if (!isOpen) return;
      const state = diffByPath.get(file.path);
      if (file.binary || state?.data?.diff.binary) {
        list.push({ type: 'note', key: `n:${file.path}`, text: 'A binary file. Its change is not shown.', last: lastFile });
      } else if (state?.data) {
        const diffRows = reviewRows(state.data.diff.hunks);
        if (!diffRows.length) list.push({ type: 'note', key: `n:${file.path}`, text: 'No changes left in this file.', last: lastFile });
        diffRows.forEach((row, rowIndex) => list.push({ type: 'diff', key: `d:${file.path}:${row.key}`, row, file, last: lastFile && rowIndex === diffRows.length - 1 }));
      } else if (state?.error) {
        list.push({ type: 'note', key: `n:${file.path}`, text: state.error instanceof Error ? state.error.message : 'The diff could not be read.', last: lastFile });
      } else {
        list.push({ type: 'note', key: `n:${file.path}`, text: 'Reading the diff…', last: lastFile });
      }
    });
    return list;
  }, [files, open, diffByPath]);

  function toggle(path: string) {
    const next = new Set(open);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setOpenPaths(next);
  }

  function decideHunk(file: ReviewFile, key: string, decision: 'accepted' | 'rejected') {
    decide.mutate({ path: file.path, key, untracked: file.status === 'U', decision }, { onError: (error) => Alert.alert("Couldn't save that", error instanceof Error ? error.message : 'Try again.') });
  }

  function decideFile(file: ReviewFile, decision: 'accepted' | 'rejected') {
    const state = diffByPath.get(file.path);
    if (!state?.data) {
      setOpenPaths(new Set(open).add(file.path));
      Alert.alert('Open the file first', 'Its changes are loading. Try again in a moment.');
      return;
    }
    for (const hunk of state.data.diff.hunks) decideHunk(file, hunk.key, decision);
  }

  function acceptAll() {
    accept.mutate(undefined, {
      onSuccess: (result) => setDone(result.commit ? `Accepted and committed on ${result.branch ?? 'the run’s branch'}.` : 'Accepted.'),
      onError: (error) => Alert.alert("Couldn't accept", error instanceof Error ? error.message : 'Try again.'),
    });
  }

  function commitAndPush() {
    Alert.alert('Commit and push?', `The computer commits these changes${branch ? ` on ${branch}` : ''} and pushes the branch with its own sign-in.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Commit & push',
        onPress: () =>
          commit.mutate(undefined, {
            onSuccess: (result) => setDone(result.pushed ? `Committed and pushed${result.branch ? ` ${result.branch}` : ''}.` : 'Committed. This branch has nowhere to push to.'),
            onError: (error) => Alert.alert("Couldn't commit and push", error instanceof Error ? error.message : 'Try again.'),
          }),
      },
    ]);
  }

  if (source.isPending) {
    return (
      <View style={{ padding: space.screen }}>
        <LoadingRows />
      </View>
    );
  }
  if (source.isError) {
    return <ErrorState title="Couldn't open the changes" body={source.error instanceof Error ? source.error.message : undefined} onRetry={() => void source.refetch()} />;
  }

  const busy = accept.isPending || commit.isPending;

  return (
    <View style={{ flex: 1 }}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => (row.type === 'diff' ? `diff-${row.row.type}` : row.type)}
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
        ListHeaderComponent={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 22, paddingTop: space.xs, paddingBottom: space.lg }}>
            <Icon name="git" size={14} color={colors.mu} />
            <AppText variant="meta" numberOfLines={1} style={{ flexShrink: 1, fontSize: 13.5 }}>
              {[branch, `${files.length} ${files.length === 1 ? 'file' : 'files'}`, 'read-only'].filter(Boolean).join(' · ')} ·{' '}
              <AppText variant="meta" style={{ fontSize: 13.5, color: colors.green }}>{`+${added}`}</AppText>{' '}
              <AppText variant="meta" style={{ fontSize: 13.5, color: colors.red }}>{`−${removed}`}</AppText>
            </AppText>
          </View>
        }
        ListEmptyComponent={<Centered text="The agent's changes are already gone from this folder." />}
        renderItem={({ item }) => {
          if (item.type === 'file') return <FileRow item={item} onToggle={() => toggle(item.file.path)} onMore={() => setMenuFor(item.file)} />;
          if (item.type === 'note') {
            return (
              <CardSlice last={item.last}>
                <AppText variant="caption" style={{ padding: 14 }}>
                  {item.text}
                </AppText>
              </CardSlice>
            );
          }
          const row = item.row;
          if (row.type === 'fold') {
            return (
              <CardSlice last={item.last}>
                <DiffFold count={row.count} />
              </CardSlice>
            );
          }
          if (row.type === 'line') {
            return (
              <CardSlice last={item.last}>
                <DiffLineRow line={row.line} language={languageOf(item.file.path)} />
              </CardSlice>
            );
          }
          const decision = diffByPath.get(item.file.path)?.data?.decisions.find((entry) => entry.chunkKey === row.hunkKey)?.decision ?? null;
          return (
            <CardSlice last={item.last}>
              <ChangeBar index={row.index} of={row.of} decision={completed ? 'done' : decision} onReject={() => decideHunk(item.file, row.hunkKey, 'rejected')} onAccept={() => decideHunk(item.file, row.hunkKey, 'accepted')} />
            </CardSlice>
          );
        }}
      />

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + space.sm, alignItems: 'center', gap: space.sm }}>
        {done ? (
          <AppText variant="callout" accessibilityRole="alert" style={{ color: colors.green, paddingHorizontal: space.screen, textAlign: 'center' }}>
            {done}
          </AppText>
        ) : null}
        {completed ? null : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy: accept.isPending }}
              disabled={busy}
              onPress={acceptAll}
              style={{ height: 48, paddingHorizontal: 22, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center', boxShadow: `0 10px 30px ${colors.shadow}`, opacity: busy ? 0.6 : 1 }}>
              <AppText variant="headline" style={{ fontSize: 15 }}>
                {accept.isPending ? 'Accepting…' : 'Accept all'}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy: commit.isPending }}
              disabled={busy}
              onPress={commitAndPush}
              style={{ flexDirection: 'row', gap: 8, height: 48, paddingHorizontal: 22, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center', boxShadow: `0 10px 30px ${colors.shadow}`, opacity: busy ? 0.6 : 1 }}>
              <Icon name="check" size={16} color={colors.buttonLightText} />
              <AppText variant="headline" style={{ fontSize: 15, color: colors.buttonLightText }}>
                {commit.isPending ? 'Pushing…' : 'Commit & push'}
              </AppText>
            </Pressable>
          </View>
        )}
      </View>

      <PickerSheet
        visible={menuFor !== null}
        title={menuFor ? splitPath(menuFor.path).name : 'File'}
        options={
          completed
            ? []
            : [
                { key: 'accept', label: 'Accept every change in this file' },
                { key: 'reject', label: 'Reject every change in this file', detail: 'The computer puts the old lines back' },
              ]
        }
        empty="This review is finished."
        onPick={(key) => menuFor && decideFile(menuFor, key === 'accept' ? 'accepted' : 'rejected')}
        onClose={() => setMenuFor(null)}
      />
    </View>
  );
}

/** One slice of the rounded card that holds every file and its diff. */
function CardSlice({ children, first, last }: { children: React.ReactNode; first?: boolean; last?: boolean }) {
  return (
    <View
      style={{
        marginHorizontal: 12,
        backgroundColor: colors.s1,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopWidth: first ? 1 : 0,
        borderBottomWidth: last ? 1 : 0,
        borderColor: colors.line,
        borderTopLeftRadius: first ? radius.xl : 0,
        borderTopRightRadius: first ? radius.xl : 0,
        borderBottomLeftRadius: last ? radius.xl : 0,
        borderBottomRightRadius: last ? radius.xl : 0,
        overflow: 'hidden',
      }}>
      {children}
    </View>
  );
}

const TAG_TINT: Record<string, { bg: string; fg: string }> = {
  CSS: { bg: colors.fileTagPurpleBg, fg: colors.tagPurpleFg },
  SCSS: { bg: colors.fileTagPurpleBg, fg: colors.tagPurpleFg },
};

function FileRow({ item, onToggle, onMore }: { item: Extract<Row, { type: 'file' }>; onToggle: () => void; onMore: () => void }) {
  const { name, folder } = splitPath(item.file.path);
  const tag = fileTag(item.file.path);
  const tint = TAG_TINT[tag] ?? { bg: colors.fileTagBlueBg, fg: colors.blue };
  return (
    <CardSlice first={item.first} last={item.last}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 54, borderTopWidth: item.first ? 0 : 1, borderTopColor: colors.line, borderBottomWidth: item.open ? 1 : 0, borderBottomColor: colors.line }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: item.open }}
          accessibilityLabel={`${item.file.path}, ${item.file.added} added, ${item.file.removed} removed. ${item.open ? 'Hide' : 'Show'} changes`}
          onPress={onToggle}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: '100%', paddingLeft: 12 }}>
          <Icon name={item.open ? 'chevronDown' : 'chevronRight'} size={14} color={colors.mu} />
          <View style={{ width: 22, height: 22, borderRadius: radius.xs, backgroundColor: tint.bg, alignItems: 'center', justifyContent: 'center' }}>
            <AppText variant="fileTag" style={{ color: tint.fg }}>
              {tag}
            </AppText>
          </View>
          <AppText variant="callout" numberOfLines={1} style={{ flexShrink: 1, color: colors.tx, fontSize: 14.5, fontWeight: '500' }}>
            {name}
          </AppText>
          <AppText variant="caption" numberOfLines={1} style={{ flex: 1, color: colors.mu2 }}>
            {folder}
          </AppText>
          <AppText variant="caption" style={{ fontWeight: '500' }}>
            <AppText variant="caption" style={{ color: colors.green, fontWeight: '500' }}>{`+${item.file.added}`}</AppText>{' '}
            <AppText variant="caption" style={{ color: colors.red, fontWeight: '500' }}>{`−${item.file.removed}`}</AppText>
          </AppText>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`More for ${name}`} onPress={onMore} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="more" size={16} color={colors.mu2} />
        </Pressable>
      </View>
    </CardSlice>
  );
}

/** "Change 1 of 2" with Reject and Accept; once decided, what was decided. */
function ChangeBar({ index, of, decision, onReject, onAccept }: { index: number; of: number; decision: string | null; onReject: () => void; onAccept: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, paddingVertical: space.sm, paddingLeft: 14, paddingRight: 10, backgroundColor: colors.diffBar, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}>
      <AppText variant="caption">{`Change ${index} of ${of}`}</AppText>
      {decision === 'accepted' || decision === 'rejected' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 30 }}>
          <Icon name={decision === 'accepted' ? 'check' : 'close'} size={13} color={decision === 'accepted' ? colors.green : colors.red} />
          <AppText variant="caption" style={{ color: decision === 'accepted' ? colors.green : colors.red, fontWeight: '600' }}>
            {decision === 'accepted' ? 'Accepted' : 'Rejected'}
          </AppText>
        </View>
      ) : decision === 'done' ? (
        <AppText variant="caption" style={{ height: 30, lineHeight: 30 }}>
          Review finished
        </AppText>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reject change ${index} of ${of}`}
            onPress={onReject}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 13, borderRadius: radius.capsule, backgroundColor: colors.rejectBg }}>
            <Icon name="close" size={12} color={colors.red} />
            <AppText variant="caption" style={{ color: colors.red, fontWeight: '600', fontSize: 13 }}>
              Reject
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Accept change ${index} of ${of}`}
            onPress={onAccept}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 13, borderRadius: radius.capsule, backgroundColor: colors.acceptBg }}>
            <Icon name="check" size={12} color={colors.green} />
            <AppText variant="caption" style={{ color: colors.green, fontWeight: '600', fontSize: 13 }}>
              Accept
            </AppText>
          </Pressable>
        </View>
      )}
    </View>
  );
}
