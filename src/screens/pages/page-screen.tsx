import { Stack, router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, Share, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useItemLabels } from '@/api/hub/labels';
import { fetchPageImage, pageVersionOf, pageWebUrl, usePage, usePageDirectory, useRenamePage, useTaskPage, type PageTarget } from '@/api/hub/pages';
import { usePageDraft } from '@/api/hub/pages-draft';
import { useHandOff, useTask, useTaskRuns } from '@/api/hub/pages-task';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { ApiError } from '@/api/client';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon, type IconName } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import type { BlockKind, MarkKind, PageEditorHandle, PageEditorState, PageMentionTarget } from '@/dom/page-editor/commands';
import PageEditor from '@/dom/page-editor/page-editor';
import { colors, radius, space } from '@/theme';

import { useFavourites } from './favourites';
import { pageIcon } from './format';
import { boardHref, pageHref } from './links';
import { MenuSheet, type MenuItem } from './menu-sheet';
import { PageProperties } from './page-properties';

const SIDE = 22;
/** Room the floating bar takes at the bottom, so the caret stays above it. */
const BAR_SPACE = 96;
const LEAVE_WAIT_MS = 6000;

const INSERT: MenuItem[] = [
  { key: 'paragraph', label: 'Text' },
  { key: 'heading2', label: 'Heading' },
  { key: 'taskList', label: 'Checklist' },
  { key: 'bulletList', label: 'Bulleted list' },
  { key: 'orderedList', label: 'Numbered list' },
  { key: 'blockquote', label: 'Quote' },
  { key: 'codeBlock', label: 'Code' },
  { key: 'divider', label: 'Divider' },
];

const STYLES: { key: BlockKind; label: string }[] = [
  { key: 'paragraph', label: 'Text' },
  { key: 'heading1', label: 'Heading 1' },
  { key: 'heading2', label: 'Heading 2' },
  { key: 'heading3', label: 'Heading 3' },
  { key: 'bulletList', label: 'Bulleted list' },
  { key: 'orderedList', label: 'Numbered list' },
  { key: 'taskList', label: 'Checklist' },
  { key: 'blockquote', label: 'Quote' },
  { key: 'codeBlock', label: 'Code' },
];
const MARKS: { key: MarkKind; label: string }[] = [
  { key: 'bold', label: 'Bold' },
  { key: 'italic', label: 'Italic' },
  { key: 'underline', label: 'Underline' },
  { key: 'strike', label: 'Strikethrough' },
  { key: 'code', label: 'Inline code' },
];

/**
 * A page, or a task's page (design/05-pages-and-boards/02-page-doc.png): native title and
 * properties, the TipTap editor below (src/dom/page-editor), and a floating bar with + (new
 * block), T (text style) and "Hand off to an agent" for tasks. Edits save as they come with the
 * revision they were made from; when someone else saved first, the draft stays and the person
 * chooses to reload or keep theirs.
 */
export function PageScreen({ target }: { target: PageTarget }) {
  const isTask = target.kind === 'task';
  const page = usePage(target.id, !isTask);
  const taskPage = useTaskPage(target.id, isTask);
  const record = isTask ? taskPage : page;
  const task = useTask(target.id, isTask);

  const missing = record.error instanceof ApiError && record.error.status === 404;

  return (
    <>
      <PageHeader target={target} title={isTask ? task.data?.title : page.data?.title} />
      {record.isPending ? (
        <PageLoading />
      ) : missing ? (
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
          <EmptyState title="This page is gone" body={(record.error as ApiError).message || 'It was deleted, or it is in Trash.'} actionLabel="Back" onAction={() => router.back()} />
        </View>
      ) : record.isError ? (
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
          <ErrorState title="Couldn't load this page" onRetry={() => void record.refetch()} />
        </View>
      ) : (
        <PageBody target={target} />
      )}
    </>
  );
}

/** Back, the breadcrumb (the board or parent page), Share and •••. */
function PageHeader({ target, title }: { target: PageTarget; title?: string }) {
  const page = usePage(target.id, target.kind === 'page');
  const directory = usePageDirectory();
  const favourites = useFavourites();
  const [menu, setMenu] = useState(false);
  const favourite = favourites.ids.includes(target.id);

  const crumb = useMemo((): { label: string; icon: IconName; href: ReturnType<typeof boardHref> } | null => {
    const parent = page.data?.ancestors?.at(-1);
    if (parent) return { label: parent.title || 'Untitled', icon: 'document', href: pageHref(parent.taskId ? { kind: 'task', id: parent.taskId } : { kind: 'page', id: parent.id }) };
    const listed = directory.data?.find((each) => each.id === target.id);
    if (listed?.board) return { label: listed.board.title, icon: 'board', href: boardHref(listed.board.id) };
    if (target.kind === 'task') return { label: 'Ensemble board', icon: 'board', href: boardHref(ENSEMBLE_BOARD_ID) };
    return null;
  }, [page.data, directory.data, target]);

  const items: MenuItem[] = [
    { key: 'favourite', label: favourite ? 'Remove from favourites' : 'Add to favourites', icon: 'star' },
    { key: 'web', label: 'Open on the web', icon: 'openExternal' },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: () =>
            crumb ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Open ${crumb.label}`} onPress={() => router.push(crumb.href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 200 }}>
                <Icon name={crumb.icon} size={15} color={colors.mu} />
                <AppText variant="meta" numberOfLines={1} style={{ color: colors.mu, flexShrink: 1 }}>
                  {crumb.label}
                </AppText>
                <AppText variant="meta" style={{ color: colors.mu2 }}>
                  /
                </AppText>
              </Pressable>
            ) : null,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton icon="share" label="Share" onPress={() => void Share.share({ message: `${title ?? 'Page'}: ${pageWebUrl(target)}`, url: pageWebUrl(target) })} />
              <GlassButton icon="more" label="More" onPress={() => setMenu(true)} />
            </View>
          ),
        }}
      />
      <MenuSheet
        visible={menu}
        items={items}
        onClose={() => setMenu(false)}
        onSelect={(key) => {
          if (key === 'favourite') favourites.toggle(target.id);
          if (key === 'web') void WebBrowser.openBrowserAsync(pageWebUrl(target));
        }}
      />
    </>
  );
}

function PageBody({ target }: { target: PageTarget }) {
  const isTask = target.kind === 'task';
  const insets = useSafeAreaInsets();
  const page = usePage(target.id, !isTask);
  const taskPage = useTaskPage(target.id, isTask);
  const task = useTask(target.id, isTask);
  const runs = useTaskRuns(target.id, isTask);
  const labels = useItemLabels(target);
  const rename = useRenamePage(target);
  const handOff = useHandOff();

  const data = isTask ? taskPage.data : page.data;
  const version = useMemo(() => (data ? pageVersionOf(data) : null), [data]);
  const { state, edit, reload, overwrite, retry } = usePageDraft(target, version);

  const editor = useRef<PageEditorHandle>(null);
  const [ui, setUi] = useState<PageEditorState | null>(null);
  const [sheet, setSheet] = useState<'insert' | 'style' | null>(null);
  const savedTitle = (isTask ? task.data?.title : page.data?.title) ?? '';
  // The title being typed; the saved one shows otherwise.
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const title = typedTitle ?? savedTitle;
  const icon = data ? pageIcon(data) : null;
  const editable = !version?.fromNotes;

  // Keep the caret above the keyboard and the floating bar: the editor does not scroll itself.
  const scroll = useRef<ScrollViewInstance>(null);
  const metrics = useRef({ editorTop: 0, scrollY: 0, viewport: 0, keyboard: 0 });
  useEffect(() => {
    const show = Keyboard.addListener(process.env.EXPO_OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (event) => {
      metrics.current.keyboard = event.endCoordinates.height;
    });
    const hide = Keyboard.addListener(process.env.EXPO_OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      metrics.current.keyboard = 0;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  function onEditorState(next: PageEditorState) {
    setUi(next);
    if (!next.focused || !next.caret) return;
    const m = metrics.current;
    const room = m.viewport - m.keyboard - BAR_SPACE;
    const bottom = m.editorTop + next.caret.bottom + space.md;
    const top = m.editorTop + next.caret.top - space.xxl;
    if (bottom > m.scrollY + room) scroll.current?.scrollTo({ y: bottom - room, animated: true });
    else if (top < m.scrollY) scroll.current?.scrollTo({ y: Math.max(0, top), animated: true });
  }

  // Leaving the page waits for the last edit to save (a few seconds at most).
  const busy = Boolean(ui?.pending) || state.status === 'unsaved' || state.status === 'saving';
  const [exit, setExit] = useState<{ repeat: () => void; at: number } | null>(null);
  usePreventRemove(busy && !exit, ({ repeat }) => {
    editor.current?.flush();
    setExit({ repeat, at: Date.now() });
  });
  useEffect(() => {
    if (!exit) return;
    if (!busy) return exit.repeat();
    const timer = setTimeout(exit.repeat, Math.max(0, LEAVE_WAIT_MS - (Date.now() - exit.at)));
    return () => clearTimeout(timer);
  }, [exit, busy]);

  function saveTitle() {
    const next = title.trim();
    if (!next || next === savedTitle) return setTypedTitle(null);
    rename.mutate(next, { onError: () => setTypedTitle(null) });
  }

  function openMention(mention: PageMentionTarget) {
    if (mention.kind === 'page') router.push(pageHref({ kind: 'page', id: mention.id }));
    else if (mention.kind === 'task') router.push(pageHref({ kind: 'task', id: mention.id }));
  }

  function handOffTask() {
    editor.current?.flush();
    handOff.mutate(target.id, {
      onSuccess: (result) => {
        if (result.threadId) router.push({ pathname: '/agents/[threadId]', params: { threadId: result.threadId } });
        else Alert.alert('Handed off to an agent', 'Follow it in Agents.');
      },
      onError: (error) => Alert.alert("Couldn't hand off", error.message),
    });
  }

  const styleItems: MenuItem[] = [
    ...STYLES.map((style) => ({ key: style.key, label: style.label, selected: ui?.block === style.key })),
    ...MARKS.map((mark) => ({ key: `mark:${mark.key}`, label: mark.label, selected: Boolean(ui?.marks[mark.key]) })),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={32}
        onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
          metrics.current.scrollY = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          metrics.current.viewport = event.nativeEvent.layout.height;
        }}
        style={{ backgroundColor: colors.bg }}>
        <View style={{ paddingHorizontal: SIDE, paddingTop: space.sm }}>
          {icon ? <Icon name={icon} size={40} color={colors.tx2} /> : null}
          <TextInput
            value={title}
            onChangeText={setTypedTitle}
            onBlur={saveTitle}
            onSubmitEditing={() => Keyboard.dismiss()}
            editable={!(isTask ? task.isPending : false)}
            multiline
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            placeholder="Untitled"
            placeholderTextColor={colors.mu2}
            accessibilityLabel="Title"
            style={{ marginTop: icon ? space.md : 0, marginBottom: 14, padding: 0, color: colors.tx, fontSize: 27, lineHeight: 32, fontWeight: '700', letterSpacing: -0.7 }}
          />
          <PageProperties target={target} task={task.data} runs={runs.data} pageLabels={page.data?.labels} boardLabels={labels.data} />
          <View style={{ height: 1, backgroundColor: colors.line, marginTop: space.md, marginBottom: space.lg }} />
          {version?.fromNotes ? (
            <AppText variant="caption" style={{ marginBottom: space.md }}>
              This task has notes but no page yet. Edit it on the web, which turns the notes into a page.
            </AppText>
          ) : null}
        </View>
        <View
          onLayout={(event) => {
            metrics.current.editorTop = event.nativeEvent.layout.y;
          }}>
          {state.ready ? (
            <PageEditor
              ref={editor}
              content={state.loaded}
              contentKey={`${target.kind}:${target.id}:${state.loads}`}
              editable={editable}
              placeholder="Write something"
              inset={{ horizontal: SIDE }}
              onChange={edit}
              onStateChange={onEditorState}
              onOpenPage={(pageId) => router.push(pageHref({ kind: 'page', id: pageId }))}
              onOpenMention={openMention}
              loadImage={fetchPageImage}
              dom={{ matchContents: true, scrollEnabled: false, style: { backgroundColor: colors.bg } }}
            />
          ) : null}
        </View>
        {/* Tapping below the text puts the caret at the end. */}
        <Pressable accessibilityLabel="Write at the end" onPress={() => editor.current?.focus()} style={{ height: 180 + insets.bottom }} />
      </ScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom - space.sm }} style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 10 }}>
        <SaveBanner status={state.status} error={state.error} onRetry={retry} onReload={() => void reload()} onKeep={() => void overwrite()} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.sm + 2, paddingHorizontal: space.screen }}>
          {editable ? (
            <>
              <BarButton icon="add" label="Add a block" onPress={() => setSheet('insert')} />
              <BarButton icon="textFormat" label="Text style" onPress={() => setSheet('style')} />
            </>
          ) : null}
          {isTask ? (
            <Pressable
              accessibilityRole="button"
              disabled={handOff.isPending}
              onPress={handOffTask}
              style={({ pressed }) => ({
                height: 48,
                paddingHorizontal: 22,
                borderRadius: radius.capsule,
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.sm,
                backgroundColor: colors.buttonLight,
                opacity: pressed || handOff.isPending ? 0.7 : 1,
              })}>
              <Icon name="terminal" size={17} color={colors.buttonLightText} />
              <AppText variant="callout" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
                {handOff.isPending ? 'Handing off…' : 'Hand off to an agent'}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </KeyboardStickyView>

      <MenuSheet visible={sheet === 'insert'} title="Add a block" items={INSERT} onClose={() => setSheet(null)} onSelect={(key) => editor.current?.insertBlock(key as BlockKind)} />
      <MenuSheet
        visible={sheet === 'style'}
        title="Text style"
        items={styleItems}
        onClose={() => setSheet(null)}
        onSelect={(key) => (key.startsWith('mark:') ? editor.current?.toggleMark(key.slice(5) as MarkKind) : editor.current?.setBlock(key as BlockKind))}
      />
    </View>
  );
}

function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.s3 : colors.s2,
        borderWidth: 1,
        borderColor: colors.glassLine,
      })}>
      <Icon name={icon} size={19} />
    </Pressable>
  );
}

/** Saving only shows when it needs the person: a failed save, or someone else's newer version. */
function SaveBanner({ status, error, onRetry, onReload, onKeep }: { status: string; error: string | null; onRetry: () => void; onReload: () => void; onKeep: () => void }) {
  if (status !== 'failed' && status !== 'conflict') return null;
  const conflict = status === 'conflict';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ marginHorizontal: space.screen, marginBottom: space.md, padding: space.lg, gap: space.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
      <View style={{ gap: 2 }}>
        <AppText variant="headline" style={{ fontSize: 15.5 }}>
          {conflict ? 'This page changed in another place' : "Couldn't save"}
        </AppText>
        <AppText variant="caption">{conflict ? 'Your edits are kept here. Reload to see the other version, or keep yours and save over it.' : (error ?? 'Check the connection.')}</AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {conflict ? (
          <>
            <BannerButton label="Reload" onPress={onReload} />
            <BannerButton label="Keep mine" onPress={onKeep} primary />
          </>
        ) : (
          <BannerButton label="Try again" onPress={onRetry} primary />
        )}
      </View>
    </View>
  );
}

function BannerButton({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ height: 36, paddingHorizontal: 15, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? colors.buttonLight : colors.s2 }}>
      <AppText variant="callout" style={{ fontSize: 14, fontWeight: '600', color: primary ? colors.buttonLightText : colors.tx }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function PageLoading() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: SIDE, gap: space.md, paddingTop: space.sm }}>
      <LoadingSkeleton height={30} width="80%" />
      <View style={{ height: space.sm }} />
      {[0, 1, 2, 3].map((row) => (
        <LoadingSkeleton key={row} height={18} width="60%" />
      ))}
      <View style={{ height: space.lg }} />
      <LoadingSkeleton height={16} />
      <LoadingSkeleton height={16} width="90%" />
      <LoadingSkeleton height={16} width="70%" />
    </ScrollView>
  );
}
