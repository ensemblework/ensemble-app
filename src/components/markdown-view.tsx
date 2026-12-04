import { lexer, type Token, type Tokens } from 'marked';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CodeView } from '@/components/code-view';
import { Icon } from '@/components/icon';
import { LinkChip } from '@/components/link-chip';
import { colors, radius } from '@/theme';

/** Draws a link some other way (a mention, an issue number). Return undefined for the usual link chip. */
export type RenderLink = (link: { href: string; label: string; key: string }) => ReactNode | undefined;

type Props = {
  /** Markdown the person wrote, or an agent wrote. Emoji in that text still render. */
  source: string;
  onLink?: (href: string) => void;
  renderLink?: RenderLink;
  /** Gap between blocks. Defaults to 12. */
  gap?: number;
  /** `chat` sets text and headings at the node bubble's size (15.5), as the Node chat mockups draw them. */
  variant?: 'document' | 'chat';
};

type OnLink = ((href: string) => void) | undefined;

/** View-only Markdown. `marked` lexes it; this file turns tokens into components. */
export function MarkdownView({ source, onLink, renderLink, gap = 12, variant = 'document' }: Props) {
  const tokens = useMemo(() => lexer(source), [source]);
  return (
    <Variant.Provider value={variant}>
      <LinkRenderer.Provider value={renderLink}>
        <View style={{ gap }}>{renderBlocks(tokens, onLink, 'md')}</View>
      </LinkRenderer.Provider>
    </Variant.Provider>
  );
}

const LinkRenderer = createContext<RenderLink | undefined>(undefined);
const Variant = createContext<'document' | 'chat'>('document');

function Heading({ depth, children }: { depth: number; children: ReactNode }) {
  const chat = useContext(Variant) === 'chat';
  if (chat) {
    return (
      <AppText variant="nodeBubble" accessibilityRole="header" style={{ fontWeight: '700', marginTop: 2 }}>
        {children}
      </AppText>
    );
  }
  return (
    <AppText variant={depth === 1 ? 'markdownTitle' : 'markdownHeading'} accessibilityRole="header">
      {children}
    </AppText>
  );
}

function Link({ href, label, id, onLink }: { href: string; label: string; id: string; onLink: OnLink }) {
  const custom = useContext(LinkRenderer)?.({ href, label, key: id });
  if (custom !== undefined) return <>{custom}</>;
  return <LinkChip label={label} onPress={onLink ? () => onLink(href) : undefined} />;
}

function renderBlocks(tokens: Token[], onLink: OnLink, keyPrefix: string): ReactNode[] {
  return tokens.map((token, index) => renderBlock(token, `${keyPrefix}-${index}`, onLink));
}

function renderBlock(token: Token, key: string, onLink: OnLink): ReactNode {
  switch (token.type) {
    case 'space':
      return null;
    case 'heading': {
      const heading = token as Tokens.Heading;
      return (
        <Heading key={key} depth={heading.depth}>
          {renderInline(heading.tokens, onLink, key)}
        </Heading>
      );
    }
    case 'paragraph':
      return <Paragraph key={key} tokens={(token as Tokens.Paragraph).tokens} onLink={onLink} id={key} />;
    case 'text': {
      // Loose text at block level (inside list items). It can hold inline tokens.
      const text = token as Tokens.Text;
      return <Paragraph key={key} tokens={text.tokens ?? [token]} onLink={onLink} id={key} />;
    }
    case 'list':
      return <List key={key} list={token as Tokens.List} onLink={onLink} id={key} />;
    case 'code': {
      const code = token as Tokens.Code;
      return <CodeView key={key} code={code.text} language={code.lang || undefined} />;
    }
    case 'blockquote':
      return (
        <View key={key} style={{ borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: 12, gap: 8 }}>
          {renderBlocks((token as Tokens.Blockquote).tokens, onLink, key)}
        </View>
      );
    case 'table':
      return <Table key={key} table={token as Tokens.Table} onLink={onLink} id={key} />;
    case 'hr':
      return <View key={key} style={{ height: 1, backgroundColor: colors.line }} />;
    default:
      // HTML blocks and anything else: show the source rather than drop it.
      return token.raw.trim() ? (
        <AppText key={key} variant="body" selectable style={{ color: colors.tx2 }}>
          {token.raw.trim()}
        </AppText>
      ) : null;
  }
}

function Paragraph({ tokens, onLink, id }: { tokens: Token[] | undefined; onLink: OnLink; id: string }) {
  const chat = useContext(Variant) === 'chat';
  return (
    // In a chat, Copy is in the message's long-press menu: selection would fight that press.
    <AppText variant={chat ? 'nodeBubble' : 'body'} selectable={!chat} style={{ color: chat ? colors.tx : colors.tx2 }}>
      {renderInline(tokens, onLink, id)}
    </AppText>
  );
}

function List({ list, onLink, id }: { list: Tokens.List; onLink: OnLink; id: string }) {
  const start = typeof list.start === 'number' ? list.start : 1;
  return (
    <View style={{ gap: 8 }}>
      {list.items.map((item, itemIndex) => {
        const key = `${id}-${itemIndex}`;
        return (
          <View key={key} style={{ flexDirection: 'row', gap: 10 }}>
            {item.task ? (
              <View accessibilityLabel={item.checked ? 'Done' : 'Not done'} style={{ marginTop: 3 }}>
                <Icon name={item.checked ? 'check' : 'circle'} size={16} color={colors.mu} />
              </View>
            ) : list.ordered ? (
              <AppText variant="body" style={{ color: colors.mu, fontVariant: ['tabular-nums'] }}>
                {`${start + itemIndex}.`}
              </AppText>
            ) : (
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.mu, marginTop: 9 }} />
            )}
            <View style={{ flex: 1, gap: 8 }}>{renderBlocks(item.tokens.filter((token) => token.type !== 'checkbox'), onLink, key)}</View>
          </View>
        );
      })}
    </View>
  );
}

function Table({ table, onLink, id }: { table: Tokens.Table; onLink: OnLink; id: string }) {
  const cell = (tokens: Token[], key: string, header: boolean) => (
    <AppText key={key} variant="callout" style={{ flex: 1, color: header ? colors.tx : colors.tx2, fontWeight: header ? '600' : undefined }}>
      {renderInline(tokens, onLink, key)}
    </AppText>
  );
  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous', overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', gap: 12, padding: 10, backgroundColor: colors.s1 }}>
        {table.header.map((head, index) => cell(head.tokens, `${id}-h${index}`, true))}
      </View>
      {table.rows.map((row, rowIndex) => (
        <View key={`${id}-r${rowIndex}`} style={{ flexDirection: 'row', gap: 12, padding: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
          {row.map((rowCell, index) => cell(rowCell.tokens, `${id}-r${rowIndex}-${index}`, false))}
        </View>
      ))}
    </View>
  );
}

/** Inline tokens as nested text, so a sentence wraps as one run. */
function renderInline(tokens: Token[] | undefined, onLink: OnLink, keyPrefix: string): ReactNode[] {
  if (!tokens) return [];
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (token.type) {
      case 'link': {
        const link = token as Tokens.Link;
        return <Link key={key} href={link.href} label={link.text} id={key} onLink={onLink} />;
      }
      case 'codespan':
        return (
          <AppText key={key} variant="mono" style={{ backgroundColor: colors.inlineChip, borderRadius: radius.xs }}>
            {` ${(token as Tokens.Codespan).text} `}
          </AppText>
        );
      case 'strong':
        return (
          <AppText key={key} style={{ fontWeight: '700', color: colors.tx }}>
            {renderInline((token as Tokens.Strong).tokens, onLink, key)}
          </AppText>
        );
      case 'em':
        return (
          <AppText key={key} style={{ fontStyle: 'italic' }}>
            {renderInline((token as Tokens.Em).tokens, onLink, key)}
          </AppText>
        );
      case 'del':
        return (
          <AppText key={key} style={{ textDecorationLine: 'line-through' }}>
            {renderInline((token as Tokens.Del).tokens, onLink, key)}
          </AppText>
        );
      case 'br':
        return '\n';
      case 'text': {
        const text = token as Tokens.Text;
        return text.tokens ? <AppText key={key}>{renderInline(text.tokens, onLink, key)}</AppText> : text.text;
      }
      case 'escape':
        return (token as Tokens.Escape).text;
      default:
        return 'text' in token && typeof token.text === 'string' ? token.text : token.raw;
    }
  });
}

