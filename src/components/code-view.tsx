import { Highlight, type Language, type PrismTheme } from 'prism-react-renderer';
import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CopyButton } from '@/components/copy-button';
import { colors, fonts, radius } from '@/theme';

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
  md: 'markdown',
  markdown: 'markdown',
  css: 'css',
  html: 'markup',
  rust: 'rust',
  go: 'go',
  swift: 'swift',
  kotlin: 'kotlin',
  kt: 'kotlin',
  sql: 'sql',
  yaml: 'yaml',
  yml: 'yaml',
  c: 'c',
  cpp: 'cpp',
};

type Props = {
  code: string;
  /** Language hint from a fence. Languages without a grammar here (shell, diff) render as plain mono. */
  language?: string;
  /** A bar over the code with its language and Copy, as a code block in a reply. Off by default. */
  header?: boolean;
  /** Line numbers in a gutter (highlighted languages only). On by default. */
  lineNumbers?: boolean;
  /** `wrap` (default) breaks long lines; `scroll` keeps each line whole and scrolls sideways. */
  overflow?: 'wrap' | 'scroll';
  /** Copy in the header. Off while a reply is still being written (the block is not complete). */
  copy?: boolean;
};

/** "ts" → "TypeScript": the name over a code block. */
const LANGUAGE_NAME: Record<string, string> = {
  typescript: 'TypeScript',
  tsx: 'TSX',
  javascript: 'JavaScript',
  jsx: 'JSX',
  json: 'JSON',
  python: 'Python',
  markdown: 'Markdown',
  css: 'CSS',
  markup: 'HTML',
  rust: 'Rust',
  go: 'Go',
  swift: 'Swift',
  kotlin: 'Kotlin',
  sql: 'SQL',
  yaml: 'YAML',
  c: 'C',
  cpp: 'C++',
};

const SHELL = new Set(['sh', 'bash', 'zsh', 'shell', 'console', 'terminal', 'fish', 'powershell', 'ps1']);

export function languageName(language: string | undefined): string {
  if (!language) return 'Code';
  const key = language.toLowerCase();
  const lang = LANGUAGE[key];
  if (lang) return LANGUAGE_NAME[lang] ?? language;
  if (SHELL.has(key)) return 'Shell';
  if (key === 'diff' || key === 'patch') return 'Diff';
  return language;
}

/**
 * View-only source. There is no editor on the phone. Every line is a row, so a
 * screen that shows a whole file (the file viewer) should split it into a
 * virtualised list of lines rather than pass thousands of lines here.
 */
export function CodeView({ code, language, header = false, lineNumbers = true, overflow = 'wrap', copy = true }: Props) {
  const lang = language ? LANGUAGE[language.toLowerCase()] : undefined;
  const source = code.replace(/\n$/, '');
  const scroll = overflow === 'scroll';
  const diff = !lang && /^(diff|patch)$/i.test(language ?? '');
  const body = diff ? (
    // A diff washes its added lines green and its removed ones red (DESIGN_SPEC §6.1).
    <View style={{ paddingVertical: 10 }}>
      {source.split('\n').map((line, index) => {
        const added = line.startsWith('+') && !line.startsWith('+++');
        const removed = line.startsWith('-') && !line.startsWith('---');
        const hunk = line.startsWith('@@');
        return (
          <View key={index} style={{ paddingHorizontal: 14, backgroundColor: added ? colors.diffAddBg : removed ? colors.diffDelBg : 'transparent' }}>
            <AppText variant="code" selectable style={{ color: hunk ? colors.mu : added ? colors.tagGreenFg : removed ? colors.red : colors.tx2 }}>
              {line || ' '}
            </AppText>
          </View>
        );
      })}
    </View>
  ) : lang ? (
    <Highlight code={source} language={lang} theme={theme}>
      {({ tokens }) => (
        <View style={{ paddingVertical: 12, paddingHorizontal: lineNumbers ? 0 : 14 }}>
          {tokens.map((line, index) => (
            <View key={index} style={{ flexDirection: 'row', minHeight: 21 }}>
              {lineNumbers ? (
                <AppText variant="code" color="mu2" numberOfLines={1} style={{ width: gutterWidth(tokens.length), textAlign: 'right', paddingRight: 10 }}>
                  {index + 1}
                </AppText>
              ) : null}
              <AppText variant="code" selectable style={scroll ? null : { flex: 1 }}>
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
  ) : (
    <View style={{ padding: 14 }}>
      <AppText variant="code" selectable>
        {source}
      </AppText>
    </View>
  );
  return (
    <View style={{ backgroundColor: header ? colors.bg : colors.codeBg, borderRadius: header ? radius.sm : radius.md, borderCurve: 'continuous', overflow: 'hidden', borderWidth: header ? 1 : 0, borderColor: colors.line }}>
      {header ? (
        // A code block in a reply (DESIGN_SPEC §6.1): its language on the left, Copy on the right.
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 32, paddingLeft: 12, paddingRight: 6 }}>
          <AppText variant="time" style={{ flex: 1, fontFamily: fonts.mono, fontSize: 11 }} numberOfLines={1}>
            {language ? language.toLowerCase() : 'Code'}
          </AppText>
          {copy ? <CopyButton text={source} label="Copy code" showWord /> : null}
        </View>
      ) : null}
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false} directionalLockEnabled nestedScrollEnabled>
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </View>
  );
}

/** Wide enough for the largest line number at 12.5 pt mono, and at least the mockup's 30 pt. */
function gutterWidth(lines: number) {
  return Math.max(30, 10 + String(lines).length * 8);
}

function tokenColor(types: string[]) {
  if (types.some((type) => type === 'comment' || type === 'prolog')) return colors.syntaxComment;
  if (types.some((type) => type === 'string' || type === 'number' || type === 'char')) return colors.syntaxString;
  if (types.some((type) => type === 'function' || type === 'class-name')) return colors.syntaxFunction;
  if (types.some((type) => type === 'keyword' || type === 'boolean')) return colors.syntaxKeyword;
  return colors.tx;
}
