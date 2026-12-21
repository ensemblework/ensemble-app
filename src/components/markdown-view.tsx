import * as WebBrowser from 'expo-web-browser';
import type { Token, Tokens } from 'marked';
import { createContext, Fragment, useContext, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { config } from '@/api/config';
import { AppText } from '@/components/app-text';
import { CodeView } from '@/components/code-view';
import { Icon } from '@/components/icon';
import { LinkChip } from '@/components/link-chip';
import { MarkdownImage } from '@/components/markdown-image';
import { ensembleHosts, imageSource, lexMarkdown, onlyRecords, recordKey, recordOf, recordsByBlock, splitHandles, type HighlightToken, type ModelToken } from '@/components/markdown-model';
import { MarkdownTable, type TableCell } from '@/components/markdown-table';
import { RecordCard, RecordText } from '@/components/record-card';
import { colors, fonts, type, type TypeVariant } from '@/theme';

/** Draws a link some other way (a mention, an issue number). Return undefined for the usual link. */
export type RenderLink = (link: { href: string; label: string; key: string }) => ReactNode | undefined;

type Variant = 'document' | 'chat' | 'reply';

type Props = {
  /** Markdown the person wrote, or an agent wrote. Emoji in that text still render. */
  source: string;
  /** Opens a link. Without it, web links open in the in-app browser. Ensemble records always open in the app. */
  onLink?: (href: string) => void;
  renderLink?: RenderLink;
  /** Gap between blocks. Defaults to 12 (16 for `reply`). */
  gap?: number;
  /**
   * `document` (the file viewer), `chat` (Node bubbles, at the node bubble's 15.5 pt) or `reply`
   * (an agent's answer on the whole canvas, as the Claude and Codex iPhone apps).
   */
  variant?: Variant;
  /** Cards for the Ensemble records the text links to (pages, tasks, files). On by default. */
  recordCards?: boolean;
  /**
   * The text is still arriving: no record cards and no title lookups yet, so a
   * half-written id never shows a card or asks the server for a record.
   */
  streaming?: boolean;
};

type Style = {
  body: TypeVariant;
  color: string;
  headings: [TypeVariant, TypeVariant, TypeVariant];
  /** Line height of body text, to centre list markers on the first line. */
  line: number;
  /** Inline code, a little smaller than the text around it. */
  codeSize: number;
};

const STYLES: Record<Variant, Style> = {
  document: { body: 'body', color: colors.tx2, headings: ['markdownTitle', 'markdownHeading', 'markdownHeading'], line: type.body.lineHeight, codeSize: inlineCodeSize(type.body.fontSize) },
  chat: { body: 'nodeBubble', color: colors.tx, headings: ['nodeBubble', 'nodeBubble', 'nodeBubble'], line: type.nodeBubble.lineHeight, codeSize: inlineCodeSize(type.nodeBubble.fontSize) },
  reply: { body: 'reply', color: colors.tx, headings: ['replyTitle', 'replyHeading', 'replySubheading'], line: type.reply.lineHeight, codeSize: inlineCodeSize(type.reply.fontSize) },
};

function inlineCodeSize(size: number) {
  return Math.round(size * 0.88 * 2) / 2;
}

type Context = {
  variant: Variant;
  style: Style;
  open: (href: string) => void;
  renderLink?: RenderLink;
  hosts: readonly string[];
  /** Records that have a card in this document (`recordKey`). */
  carded: ReadonlySet<string>;
  /** Text still arriving: record titles are not looked up. */
  streaming: boolean;
  /** Inside a quote: text is muted. */
  muted: boolean;
};

const Ctx = createContext<Context | null>(null);

function useMd(): Context {
  const context = useContext(Ctx);
  if (!context) throw new Error('Markdown parts render inside MarkdownView.');
  return context;
}

function openWeb(href: string) {
  if (/^https?:\/\//i.test(href)) void WebBrowser.openBrowserAsync(href);
}

const HOSTS = ensembleHosts(config.webUrl, config.apiUrl);

/**
 * View-only Markdown. `marked` lexes it; this file turns tokens into
 * components: paragraphs, headings, lists (ordered, nested, tasks), quotes,
 * rules, tables (sideways scroll, Copy, full screen), code (Copy), images
 * (full screen) and Ensemble records as cards. Text always wraps inside the
 * width it is given; only tables and code scroll sideways.
 */
export function MarkdownView({ source, onLink, renderLink, gap, variant = 'document', recordCards = true, streaming = false }: Props) {
  const tokens = useMemo(() => lexMarkdown(source), [source]);
  const cards = useMemo(() => (recordCards && !streaming ? recordsByBlock(tokens as unknown as ModelToken[], HOSTS) : []), [tokens, recordCards, streaming]);
  const context = useMemo<Context>(
    () => ({ variant, style: STYLES[variant], open: onLink ?? openWeb, renderLink, hosts: HOSTS, carded: new Set(cards.flat().map(recordKey)), streaming, muted: false }),
    [variant, onLink, renderLink, cards, streaming],
  );
  return (
    <Ctx.Provider value={context}>
      <View style={{ gap: gap ?? (variant === 'reply' ? 16 : 12), alignSelf: 'stretch' }}>
        {tokens.map((token, index) => (
          <Fragment key={`md-${index}`}>
            {renderBlock(token, `md-${index}`, 0, index === 0)}
            {(cards[index] ?? []).map((record) => (
              <RecordCard key={`${record.kind}:${record.id}`} record={record} />
            ))}
          </Fragment>
        ))}
      </View>
    </Ctx.Provider>
  );
}

function renderBlocks(tokens: Token[], keyPrefix: string, depth: number): ReactNode[] {
  return tokens.map((token, index) => renderBlock(token, `${keyPrefix}-${index}`, depth, index === 0));
}

function renderBlock(token: Token, key: string, depth: number, first: boolean): ReactNode {
  switch (token.type) {
    case 'space':
    case 'def':
      return null;
    case 'heading': {
      const heading = token as Tokens.Heading;
      return <Heading key={key} depth={heading.depth} tokens={heading.tokens} id={key} first={first} />;
    }
    case 'paragraph':
      return <Paragraph key={key} tokens={(token as Tokens.Paragraph).tokens} id={key} topLevel={depth === 0} />;
    case 'text': {
      // Loose text at block level (inside list items). It can hold inline tokens.
      const text = token as Tokens.Text;
      return <Paragraph key={key} tokens={text.tokens ?? [token]} id={key} topLevel={depth === 0} />;
    }
    case 'list':
      return <List key={key} list={token as Tokens.List} id={key} depth={depth} />;
    case 'code': {
      const code = token as Tokens.Code;
      return <CodeBlock key={key} code={code.text} language={code.lang?.split(/\s/)[0] || undefined} />;
    }
    case 'blockquote':
      return <Quote key={key} tokens={(token as Tokens.Blockquote).tokens} id={key} depth={depth} />;
    case 'table':
      return <Table key={key} table={token as Tokens.Table} id={key} />;
    case 'hr':
      return <View key={key} accessibilityRole="none" style={{ height: 1, backgroundColor: colors.line, marginVertical: 4 }} />;
    case 'html':
      return <Html key={key} raw={token.raw} />;
    default:
      return token.raw.trim() ? <Plain key={key} text={token.raw.trim()} /> : null;
  }
}

/** A fenced code block: its language and Copy over it (no Copy while the reply is still being written), scrolling sideways. */
function CodeBlock({ code, language }: { code: string; language: string | undefined }) {
  const { streaming } = useMd();
  return <CodeView code={code} language={language} header lineNumbers={false} overflow="scroll" copy={!streaming} />;
}

function Plain({ text }: { text: string }) {
  const { style, muted } = useMd();
  return (
    <AppText variant={style.body} selectable style={{ color: muted ? colors.mu : style.color }}>
      {text}
    </AppText>
  );
}

/** An HTML block: its images drawn, its words kept, its tags dropped. */
function Html({ raw }: { raw: string }) {
  const { hosts } = useMd();
  const images = [...raw.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((match) => ({ src: match[1]!, alt: /\balt=["']([^"']*)["']/i.exec(match[0])?.[1] ?? '' }));
  const text = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
  if (!images.length) return text ? <Plain text={text} /> : null;
  return (
    <View style={{ gap: 10 }}>
      {text ? <Plain text={text} /> : null}
      {images.map((image, index) => (
        // Keyed by its address: a recycled row never keeps another image's size or failure.
        <MarkdownImage key={`${index}-${image.src}`} source={imageSource(image.src, hosts)} alt={image.alt} />
      ))}
    </View>
  );
}

function Heading({ depth, tokens, id, first }: { depth: number; tokens: Token[]; id: string; first: boolean }) {
  const { style, variant } = useMd();
  const level = Math.min(3, Math.max(1, depth)) - 1;
  return (
    <AppText
      variant={style.headings[level]}
      accessibilityRole="header"
      style={[variant === 'chat' ? { fontWeight: '700', marginTop: 2 } : null, variant === 'reply' && !first ? { marginTop: 6 } : null]}>
      {renderInline(tokens, id)}
    </AppText>
  );
}

/** A paragraph's words; the images in it below them, each as wide as the text. */
function Paragraph({ tokens, id, topLevel }: { tokens: Token[] | undefined; id: string; topLevel: boolean }) {
  const { style, variant, muted, hosts, carded } = useMd();
  const all = tokens ?? [];
  const images = all.filter((token): token is Tokens.Image => token.type === 'image');
  const words = images.length ? all.filter((token) => token.type !== 'image') : all;
  const hasWords = words.some((token) => token.type !== 'br' && !(token.type === 'text' && !(token as Tokens.Text).text.trim()));
  // An address (or handles) alone on a line: the card after this block shows it. In a list the item keeps its words.
  const showWords = hasWords && !(topLevel && onlyRecords(words as unknown as ModelToken[], hosts, carded));
  const text = showWords ? (
    // In a chat, Copy is in the message's long-press menu: selection would fight that press.
    <AppText variant={style.body} selectable={variant !== 'chat'} style={{ color: muted ? colors.mu : style.color }}>
      {renderInline(words, id)}
    </AppText>
  ) : null;
  if (!images.length) return text;
  return (
    <View style={{ gap: 10 }}>
      {text}
      {images.map((image, index) => (
        // Keyed by its address: a recycled row never keeps another image's size or failure.
        <MarkdownImage key={`${id}-img${index}-${image.href}`} source={imageSource(image.href, hosts)} alt={image.text} />
      ))}
    </View>
  );
}

function Quote({ tokens, id, depth }: { tokens: Token[]; id: string; depth: number }) {
  const context = useMd();
  const quoted = useMemo(() => ({ ...context, muted: true }), [context]);
  return (
    <Ctx.Provider value={quoted}>
      <View style={{ borderLeftWidth: 3, borderLeftColor: colors.s3, paddingLeft: 14, gap: 8 }}>{renderBlocks(tokens, id, depth)}</View>
    </Ctx.Provider>
  );
}

/**
 * Bulleted, numbered and task lists. The marker sits in the item's left
 * padding (not in a flex row), so an item's text wraps exactly as a
 * paragraph does, whatever the width its bubble or screen gives.
 */
function List({ list, id, depth }: { list: Tokens.List; id: string; depth: number }) {
  const { style, muted } = useMd();
  const start = typeof list.start === 'number' ? list.start : 1;
  const digits = String(start + list.items.length - 1).length;
  // Room for the widest number and its full stop at the text's size (tabular digits are about 0.62 em).
  const size = type[style.body].fontSize;
  const indent = list.ordered ? Math.ceil((digits * 0.62 + 0.4) * size) + 8 : 20;
  const color = muted ? colors.mu : style.color;
  return (
    <View style={{ gap: list.loose ? 10 : 6 }}>
      {list.items.map((item, itemIndex) => {
        const key = `${id}-${itemIndex}`;
        return (
          <View key={key} style={{ paddingLeft: indent }}>
            <View style={{ position: 'absolute', left: 0, top: 0, width: indent - 6, height: style.line, alignItems: list.ordered ? 'flex-end' : 'center', justifyContent: 'center' }}>
              {item.task ? (
                <View accessibilityLabel={item.checked ? 'Done' : 'Not done'}>
                  <Icon name={item.checked ? 'checkboxChecked' : 'checkbox'} size={16} color={item.checked ? colors.tx2 : colors.mu} />
                </View>
              ) : list.ordered ? (
                <AppText variant={style.body} numberOfLines={1} style={{ color: colors.mu, fontVariant: ['tabular-nums'] }}>
                  {`${start + itemIndex}.`}
                </AppText>
              ) : (
                <Bullet depth={depth} color={color} />
              )}
            </View>
            <View style={{ gap: 8 }}>{renderBlocks(item.tokens.filter((token) => token.type !== 'checkbox'), key, depth + 1)}</View>
          </View>
        );
      })}
    </View>
  );
}

/** A filled dot, a ring for the next level in, then a small square. */
function Bullet({ depth, color }: { depth: number; color: string }) {
  const level = depth % 3;
  if (level === 1) return <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.2, borderColor: color }} />;
  if (level === 2) return <View style={{ width: 5, height: 5, backgroundColor: color }} />;
  return <View style={{ width: 5.5, height: 5.5, borderRadius: 3, backgroundColor: color }} />;
}

function Table({ table, id }: { table: Tokens.Table; id: string }) {
  const context = useMd();
  // Inline code in a cell is set a little smaller than the cell's text, as in a paragraph.
  const inCells = useMemo(() => ({ ...context, style: { ...context.style, codeSize: inlineCodeSize(type.tableCell.fontSize) } }), [context]);
  const cell = (row: Tokens.TableCell, key: string): TableCell => ({ text: plainText(row.tokens) || row.text, plain: plainText(row.tokens, false) || row.text, node: renderInline(row.tokens, key) });
  return (
    <Ctx.Provider value={inCells}>
      <MarkdownTable
        header={table.header.map((head, index) => cell(head, `${id}-h${index}`))}
        rows={table.rows.map((row, rowIndex) => row.map((value, index) => cell(value, `${id}-r${rowIndex}-${index}`)))}
        align={table.align}
        source={table.raw}
      />
    </Ctx.Provider>
  );
}

/**
 * A cell's words without their Markdown, to size its column. Code is set in a
 * monospaced face a little smaller than the text, with a space each side, so
 * it counts for about two characters more.
 */
function plainText(tokens: Token[] | undefined, sizing = true): string {
  if (!tokens) return '';
  return tokens
    .map((token) => {
      if (token.type === 'codespan') {
        const code = (token as Tokens.Codespan).text;
        return sizing ? `${code}${'_'.repeat(Math.ceil(code.length * 0.04) + 2)}` : code;
      }
      if ('tokens' in token && Array.isArray(token.tokens) && token.tokens.length) return plainText(token.tokens as Token[], sizing);
      return 'text' in token && typeof token.text === 'string' ? token.text : '';
    })
    .join('');
}

function Link({ link, id }: { link: Tokens.Link; id: string }) {
  const { renderLink, open, variant, hosts, streaming } = useMd();
  const custom = renderLink?.({ href: link.href, label: link.text, key: id });
  if (custom !== undefined) return <>{custom}</>;
  const record = recordOf(link.href, link.text, hosts);
  if (record) return <RecordText record={record} lookup={!streaming} />;
  const words = link.tokens?.length ? renderInline(link.tokens, id) : link.text;
  // A path on the agent's computer (`[apps/ide-shell/](apps/ide-shell/)`) opens nothing here: just its words.
  if (!opensHere(link.href)) return <>{words}</>;
  // A short link in a Node chat keeps its chip; anything longer is underlined text, so it wraps.
  if (variant === 'chat' && link.text.length <= 24 && !/\s{2,}|\n/.test(link.text)) return <LinkChip label={link.text} onPress={() => open(link.href)} />;
  // Code in a link keeps its chip, without a line under it.
  const codeOnly = Boolean(link.tokens?.length) && link.tokens!.every((token) => token.type === 'codespan' || (token.type === 'text' && !(token as Tokens.Text).text.trim()));
  return (
    <AppText accessibilityRole="link" onPress={() => open(link.href)} style={codeOnly ? null : { textDecorationLine: 'underline', textDecorationColor: colors.mu }}>
      {words}
    </AppText>
  );
}

/** Links the phone can open: the web, mail, a phone number. */
function opensHere(href: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(href.trim());
}

function InlineCode({ text }: { text: string }) {
  const { style } = useMd();
  // No-break spaces pad the chip without letting a line break inside the padding.
  return <AppText style={{ fontFamily: fonts.mono, fontSize: style.codeSize, color: colors.tx, backgroundColor: colors.inlineChip }}>{`\u00A0${text}\u00A0`}</AppText>;
}

/** Text with its bare `ensemble://` handles drawn as the records they name. */
function TextWithHandles({ text, id }: { text: string; id: string }) {
  const { hosts, streaming } = useMd();
  if (!text.includes('ensemble://')) return <>{text}</>;
  return (
    <>
      {splitHandles(text).map((part, index) => {
        if (part.type === 'text') return part.text;
        const record = recordOf(part.href, null, hosts);
        return record ? <RecordText key={`${id}-h${index}`} record={record} lookup={!streaming} /> : part.href;
      })}
    </>
  );
}

/** Page highlights (`==words==`, `<mark data-color>`): the page's tints behind the words. */
const HIGHLIGHTS: Record<HighlightToken['color'], string> = {
  yellow: colors.highlightYellow,
  green: colors.highlightGreen,
  blue: colors.highlightBlue,
  pink: colors.highlightPink,
};

/** Inline tokens as nested text, so a sentence wraps as one run. */
function renderInline(tokens: Token[] | undefined, keyPrefix: string): ReactNode[] {
  if (!tokens) return [];
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (token.type) {
      case 'link':
        return <Link key={key} link={token as Tokens.Link} id={key} />;
      case 'codespan':
        return <InlineCode key={key} text={(token as Tokens.Codespan).text} />;
      case 'strong':
        return (
          <AppText key={key} style={{ fontWeight: '700', color: colors.tx }}>
            {renderInline((token as Tokens.Strong).tokens, key)}
          </AppText>
        );
      case 'em':
        return (
          <AppText key={key} style={{ fontStyle: 'italic' }}>
            {renderInline((token as Tokens.Em).tokens, key)}
          </AppText>
        );
      case 'highlight': {
        const highlight = token as unknown as HighlightToken;
        return (
          <AppText key={key} style={{ backgroundColor: HIGHLIGHTS[highlight.color] }}>
            {renderInline(highlight.tokens, key)}
          </AppText>
        );
      }
      case 'del':
        return (
          <AppText key={key} style={{ textDecorationLine: 'line-through' }}>
            {renderInline((token as Tokens.Del).tokens, key)}
          </AppText>
        );
      case 'br':
        return '\n';
      case 'image':
        // An image inside a link or emphasis: its words stand in.
        return (token as Tokens.Image).text;
      case 'html':
        return /^<br\s*\/?>$/i.test(token.raw.trim()) ? '\n' : token.raw.replace(/<[^>]+>/g, '');
      case 'text': {
        const text = token as Tokens.Text;
        return text.tokens ? <AppText key={key}>{renderInline(text.tokens, key)}</AppText> : <TextWithHandles key={key} text={text.text} id={key} />;
      }
      case 'escape':
        return (token as Tokens.Escape).text;
      default:
        return 'text' in token && typeof token.text === 'string' ? token.text : token.raw;
    }
  });
}
