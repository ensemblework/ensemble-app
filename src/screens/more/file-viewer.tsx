import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { normalizeTokens, Prism, type Token } from 'prism-react-renderer';
import { useMemo, type ReactNode } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import { useDocument, useDocumentText, useJobFile } from '@/api/hub/documents';
import { fileExtension, fileGroup, formatBytes, viewerMode } from '@/api/hub/documents-view';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { MarkdownView } from '@/components/markdown-view';
import { colors, radius, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { useOpenFile } from './open-file';
import { PillButton, StateBlock } from './ui';
import { openLink } from './web';

/** Extensions → Prism grammars bundled with prism-react-renderer. */
const GRAMMAR: Record<string, string> = {
  ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'jsx', mjs: 'javascript', cjs: 'javascript', json: 'json', py: 'python',
  go: 'go', rs: 'rust', swift: 'swift', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', css: 'css', html: 'markup',
  xml: 'markup', yaml: 'yaml', yml: 'yaml', sql: 'sql', graphql: 'graphql',
};

/**
 * The view-only sheet for Markdown, text and code (design/06-more/08 and 09):
 * close, the name with "View only", and Share. No editor, ever.
 * - `/file/[id]`: a document (Files, Node). A document that is not text (PDF,
 *   Office…) is never drawn here: it gets a button to the native sheet.
 * - `/file/[jobId]?source=job&path=…`: a file an agent run left (the Agents
 *   thread's chips), read with `GET /api/agent/jobs/:id/file`.
 */
export function FileViewerScreen() {
  const { id, source, path } = useLocalSearchParams<{ id: string; source?: string; path?: string }>();
  if (source === 'job' && path) return <JobFileView jobId={id ?? ''} path={path} />;
  return <DocumentView id={id ?? ''} />;
}

function DocumentView({ id }: { id: string }) {
  const file = useDocument(id);
  const record = file.data;
  const viewable = record ? fileGroup(record) === 'view' : false;
  const ready = Boolean(record && viewable && record.textStatus === 'ready');
  const text = useDocumentText(id, ready);
  const { open, share, busyId } = useOpenFile();
  const content = useMemo(() => (text.data ? text.data.pages.map((page) => page.text).join('') : ''), [text.data]);

  function onShare() {
    if (!record) return;
    if (config.useMocks) void Share.share({ title: record.filename, message: content }).catch(() => undefined);
    else void share(record);
  }

  return (
    <Sheet
      title={record?.filename}
      meta={record ? [fileExtension(record).toUpperCase(), formatBytes(record.byteSize)].filter(Boolean).join(' · ') : undefined}
      onShare={record ? onShare : undefined}
      sharing={Boolean(busyId)}>
      {file.isPending ? (
        <Loading />
      ) : file.isError || !record ? (
        <StateBlock>
          <ErrorState
            title={file.error instanceof ApiError && file.error.status === 404 ? 'File not found' : "Couldn't load this file"}
            body={file.error instanceof ApiError && file.error.status === 404 ? 'It may have been deleted.' : undefined}
            onRetry={() => void file.refetch()}
          />
        </StateBlock>
      ) : !viewable ? (
        <StateBlock>
          <View style={{ paddingHorizontal: 40, gap: space.lg, alignItems: 'center' }}>
            <AppText variant="callout" style={{ textAlign: 'center', color: colors.mu }}>
              Documents open outside the app, in Quick Look or another app.
            </AppText>
            <PillButton label="Open" tone="light" busy={busyId === record.id} onPress={() => open(record)} />
          </View>
        </StateBlock>
      ) : record.textStatus === 'queued' ? (
        <StateBlock>
          <AppText variant="callout" style={{ textAlign: 'center', color: colors.mu }}>
            Getting this file ready…
          </AppText>
        </StateBlock>
      ) : record.textStatus !== 'ready' ? (
        <StateBlock>
          <ErrorState title="Nothing to show" body="This file has no text the app can show. Share it to open it in another app." />
        </StateBlock>
      ) : text.isPending ? (
        <Loading />
      ) : text.isError ? (
        <StateBlock>
          <ErrorState title="Couldn't load the text" onRetry={() => void text.refetch()} />
        </StateBlock>
      ) : (
        <TextBody
          content={content}
          mode={viewerMode(record)}
          hasMore={text.hasNextPage}
          loadingMore={text.isFetchingNextPage}
          onMore={() => {
            if (text.hasNextPage && !text.isFetchingNextPage) void text.fetchNextPage();
          }}
        />
      )}
    </Sheet>
  );
}

function JobFileView({ jobId, path }: { jobId: string; path: string }) {
  const file = useJobFile(jobId, path);
  const name = path.split('/').pop() || path;
  const data = file.data;
  const ext = fileExtension({ format: '', filename: name }).toUpperCase();
  const content = data?.content ?? null;

  return (
    <Sheet
      title={name}
      meta={data ? [ext, formatBytes(data.size)].filter(Boolean).join(' · ') : ext || undefined}
      onShare={content != null ? () => void Share.share({ title: name, message: content }).catch(() => undefined) : undefined}>
      {file.isPending ? (
        <Loading />
      ) : file.isError || !data ? (
        <StateBlock>
          <ErrorState
            title={file.error instanceof ApiError && file.error.status === 404 ? 'File not found' : "Couldn't load this file"}
            body={file.error instanceof ApiError ? file.error.message : 'Check the connection and try again.'}
            onRetry={() => void file.refetch()}
          />
        </StateBlock>
      ) : content == null || data.binary ? (
        <StateBlock>
          <ErrorState title="Nothing to show" body="This file is not text, so the app cannot show it." />
        </StateBlock>
      ) : (
        <TextBody
          content={content}
          mode={viewerMode({ format: '', filename: name })}
          footer={data.truncated ? 'Only the start of this file is shown.' : undefined}
        />
      )}
    </Sheet>
  );
}

/** The sheet: close, the name with its meta and "View only", Share. */
function Sheet({ title, meta, onShare, sharing, children }: { title?: string; meta?: string; onShare?: () => void; sharing?: boolean; children: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.sheet }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.xl, gap: 10 }}>
        <GlassButton icon="close" label="Close" onPress={() => goBackOr()} />
        <View style={{ flex: 1, alignItems: 'center', minWidth: 0 }}>
          <AppText variant="listTitle" style={{ color: colors.tx }} numberOfLines={1} accessibilityRole="header">
            {title ?? ' '}
          </AppText>
          {meta !== undefined ? <MetaLine meta={meta} /> : null}
        </View>
        {onShare ? <GlassButton icon="share" label={sharing ? 'Preparing to share' : 'Share'} onPress={onShare} /> : <View style={{ width: 44 }} />}
      </View>
      {children}
    </View>
  );
}

/** Rendered Markdown, or code as a virtualised list of lines. */
function TextBody({
  content,
  mode,
  hasMore,
  loadingMore,
  onMore,
  footer,
}: {
  content: string;
  mode: ReturnType<typeof viewerMode>;
  hasMore?: boolean;
  loadingMore?: boolean;
  onMore?: () => void;
  footer?: string;
}) {
  const insets = useSafeAreaInsets();
  const note = footer ? (
    <AppText variant="meta" style={{ paddingTop: space.xl, textAlign: 'center' }}>
      {footer}
    </AppText>
  ) : null;
  if (mode.mode === 'markdown') {
    return (
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.xxl, paddingTop: 26, paddingBottom: insets.bottom + 40 }}>
        <MarkdownView source={content} onLink={openLink} />
        {hasMore ? (
          <View style={{ paddingTop: space.xl, alignItems: 'center' }}>
            <PillButton label="Show more" busy={loadingMore} onPress={onMore} />
          </View>
        ) : null}
        {note}
      </ScrollView>
    );
  }
  return <CodeLines code={content} language={mode.language} bottom={insets.bottom} onEnd={onMore} footer={note} />;
}

function MetaLine({ meta }: { meta: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
      {meta ? <AppText variant="label" style={{ color: colors.mu }}>{meta}</AppText> : null}
      <View
        accessible
        accessibilityLabel="View only"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 6, paddingRight: 8, paddingVertical: 2, borderRadius: radius.link, backgroundColor: colors.segment }}>
        <Icon name="lock" size={10} color={colors.mu} />
        <AppText variant="badge" style={{ color: colors.mu }}>View only</AppText>
      </View>
    </View>
  );
}

function Loading() {
  return (
    <View style={{ paddingHorizontal: space.xxl, paddingTop: 30, gap: 14 }}>
      <LoadingSkeleton height={26} width="70%" />
      <LoadingSkeleton height={14} />
      <LoadingSkeleton height={14} width="85%" />
      <LoadingSkeleton height={80} radius={radius.md} />
    </View>
  );
}

/** Colour a patch by line when there is no diff grammar: additions, removals, hunks. */
function diffLineType(line: string): string[] {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ')) return ['plain'];
  if (line.startsWith('+')) return ['inserted'];
  if (line.startsWith('-')) return ['deleted'];
  if (line.startsWith('@@')) return ['comment'];
  return ['plain'];
}

function tokenColor(types: string[]): string {
  if (types.some((t) => t === 'comment' || t === 'prolog')) return colors.syntaxComment;
  if (types.some((t) => t === 'string' || t === 'char' || t === 'inserted')) return colors.syntaxString;
  if (types.some((t) => t === 'function' || t === 'class-name')) return colors.syntaxFunction;
  if (types.some((t) => t === 'keyword' || t === 'boolean' || t === 'builtin')) return colors.syntaxKeyword;
  if (types.some((t) => t === 'deleted')) return colors.red;
  return colors.tx;
}

/** Highlight once, then draw one row per line in a virtualised list, so a whole file stays fast. */
function CodeLines({ code, language, bottom, onEnd, footer }: { code: string; language?: string; bottom: number; onEnd?: () => void; footer?: ReactNode }) {
  const lines = useMemo<Token[][]>(() => {
    const source = code.replace(/\n$/, '');
    const grammarName = language ? (GRAMMAR[language] ?? language) : undefined;
    const diff = language === undefined && /^(diff --git|--- |\+\+\+ |@@ )/m.test(source);
    const grammar = grammarName ? Prism.languages[grammarName] : diff ? Prism.languages.diff : undefined;
    if (!grammar) return source.split('\n').map((line) => [{ types: diff ? diffLineType(line) : ['plain'], content: line }]);
    return normalizeTokens(Prism.tokenize(source, grammar));
  }, [code, language]);
  const gutter = Math.max(30, 10 + String(lines.length).length * 8);

  return (
    <FlashList
      data={lines}
      keyExtractor={(_, index) => String(index)}
      contentContainerStyle={{ paddingTop: 26, paddingBottom: bottom + 40, paddingLeft: space.sm, paddingRight: space.lg }}
      onEndReached={onEnd}
      ListFooterComponent={footer ? <View>{footer}</View> : null}
      renderItem={({ item, index }) => (
        <View style={{ flexDirection: 'row', minHeight: 21 }}>
          <AppText variant="codeLine" style={{ width: gutter, paddingRight: 14, textAlign: 'right', color: colors.mu2 }}>{index + 1}</AppText>
          <AppText variant="codeLine" selectable style={{ flex: 1, color: colors.tx }}>
            {item.length === 0 || (item.length === 1 && item[0].content === '') ? ' ' : null}
            {item.map((token, i) => (
              <AppText variant="codeLine" key={i} style={{ color: tokenColor(token.types) }}>
                {token.content}
              </AppText>
            ))}
          </AppText>
        </View>
      )}
    />
  );
}
