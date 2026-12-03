import { lexer, type Token, type Tokens } from 'marked';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CodeView } from '@/components/code-view';
import { LinkChip } from '@/components/link-chip';
import { colors, radius } from '@/theme';

type Props = {
  /** Markdown the person wrote, or an agent wrote. Emoji in that text still render. */
  source: string;
  onLink?: (href: string) => void;
};

/** View-only Markdown. `marked` lexes it; this file turns tokens into components. */
export function MarkdownView({ source, onLink }: Props) {
  const tokens = lexer(source);
  return <View style={{ gap: 12 }}>{tokens.map((token, index) => renderBlock(token, index, onLink))}</View>;
}

function renderBlock(token: Token, index: number, onLink?: (href: string) => void): ReactNode {
  const key = `${token.type}-${index}`;
  if (token.type === 'space') return null;
  if (token.type === 'heading') {
    const heading = token as Tokens.Heading;
    return (
      <AppText key={key} variant={heading.depth === 1 ? 'markdownTitle' : 'markdownHeading'}>
        {inlineText(heading.tokens)}
      </AppText>
    );
  }
  if (token.type === 'paragraph') {
    return (
      <View key={key} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
        {renderInline((token as Tokens.Paragraph).tokens, onLink)}
      </View>
    );
  }
  if (token.type === 'list') {
    const list = token as Tokens.List;
    return (
      <View key={key} style={{ gap: 8 }}>
        {list.items.map((item, itemIndex) => (
          <View key={`${key}-${itemIndex}`} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.mu, marginTop: 9 }} />
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{renderInline((item.tokens ?? []).flatMap(itemTokens), onLink)}</View>
          </View>
        ))}
      </View>
    );
  }
  if (token.type === 'code') {
    const code = token as Tokens.Code;
    return <CodeView key={key} code={code.text} language={code.lang || undefined} />;
  }
  if (token.type === 'blockquote') {
    return (
      <View key={key} style={{ borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: 12 }}>
        <AppText variant="callout">{inlineText((token as Tokens.Blockquote).tokens)}</AppText>
      </View>
    );
  }
  if (token.type === 'hr') return <View key={key} style={{ height: 1, backgroundColor: colors.line }} />;
  return null;
}

function itemTokens(token: Token): Token[] {
  if (token.type === 'text' || token.type === 'paragraph') {
    const withTokens = token as Tokens.Text | Tokens.Paragraph;
    return withTokens.tokens ?? [token];
  }
  return [token];
}

function renderInline(tokens: Token[] | undefined, onLink?: (href: string) => void): ReactNode {
  if (!tokens) return null;
  return tokens.map((token, index) => {
    const key = `${token.type}-${index}`;
    if (token.type === 'link') {
      const link = token as Tokens.Link;
      return <LinkChip key={key} label={link.text} onPress={onLink ? () => onLink(link.href) : undefined} />;
    }
    if (token.type === 'codespan') {
      const code = token as Tokens.Codespan;
      return (
        <AppText key={key} variant="mono" style={{ backgroundColor: colors.inlineChip, borderRadius: radius.xs, paddingHorizontal: 6 }}>
          {code.text}
        </AppText>
      );
    }
    if (token.type === 'strong') {
      return (
        <AppText key={key} variant="body" style={{ fontWeight: '700' }}>
          {inlineText((token as Tokens.Strong).tokens)}
        </AppText>
      );
    }
    if (token.type === 'em') {
      return (
        <AppText key={key} variant="body" style={{ fontStyle: 'italic' }}>
          {inlineText((token as Tokens.Em).tokens)}
        </AppText>
      );
    }
    if (token.type === 'br') return <View key={key} style={{ width: '100%', height: 0 }} />;
    if ('text' in token && typeof token.text === 'string') {
      return (
        <AppText key={key} variant="body" style={{ color: colors.tx2 }}>
          {token.text}
        </AppText>
      );
    }
    return null;
  });
}

function inlineText(tokens: Token[] | undefined) {
  if (!tokens) return '';
  return tokens
    .map((token) => {
      if ('text' in token && typeof token.text === 'string') return token.text;
      return '';
    })
    .join('');
}
