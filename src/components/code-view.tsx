import { Highlight, type Language, type PrismTheme } from 'prism-react-renderer';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius } from '@/theme';

const theme: PrismTheme = {
  plain: { color: colors.tx, backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: colors.syntaxComment } },
    { types: ['keyword', 'boolean', 'operator'], style: { color: colors.syntaxKeyword } },
    { types: ['string', 'char', 'attr-value', 'number'], style: { color: colors.syntaxString } },
    { types: ['function', 'function-variable', 'class-name'], style: { color: colors.syntaxFunction } },
  ],
};

const LANGUAGE: Record<string, Language> = {
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'jsx',
  typescript: 'typescript',
  javascript: 'javascript',
  json: 'json',
  py: 'python',
  python: 'python',
  bash: 'bash',
  sh: 'bash',
  md: 'markdown',
  markdown: 'markdown',
  css: 'css',
  html: 'markup',
  diff: 'diff',
  rust: 'rust',
  go: 'go',
};

type Props = {
  code: string;
  /** Language hint from a fence. Unknown languages render as plain mono. */
  language?: string;
};

/** View-only source. There is no editor on the phone. */
export function CodeView({ code, language }: Props) {
  const lang = language ? LANGUAGE[language.toLowerCase()] : undefined;
  const source = code.replace(/\n$/, '');
  if (!lang) {
    return (
      <View style={{ backgroundColor: colors.codeBg, borderRadius: radius.md, padding: 14, borderCurve: 'continuous' }}>
        <AppText variant="code" selectable>
          {source}
        </AppText>
      </View>
    );
  }
  return (
    <Highlight code={source} language={lang} theme={theme}>
      {({ tokens }) => (
        <View style={{ backgroundColor: colors.codeBg, borderRadius: radius.md, paddingVertical: 12, borderCurve: 'continuous' }}>
          {tokens.map((line, index) => (
            <View key={index} style={{ flexDirection: 'row', minHeight: 21 }}>
              <AppText variant="code" color="mu2" style={{ width: 30, textAlign: 'right', paddingRight: 14 }}>
                {index + 1}
              </AppText>
              <AppText variant="code" selectable style={{ flex: 1 }}>
                {line.length === 0 ? ' ' : null}
                {line.map((token, tokenIndex) => (
                  <AppText key={tokenIndex} variant="code" style={{ color: tokenColor(token.types) }}>
                    {token.content}
                  </AppText>
                ))}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </Highlight>
  );
}

function tokenColor(types: string[]) {
  if (types.some((type) => type === 'comment' || type === 'prolog')) return colors.syntaxComment;
  if (types.some((type) => type === 'string' || type === 'number' || type === 'char')) return colors.syntaxString;
  if (types.some((type) => type === 'function' || type === 'class-name')) return colors.syntaxFunction;
  if (types.some((type) => type === 'keyword' || type === 'boolean')) return colors.syntaxKeyword;
  return colors.tx;
}
