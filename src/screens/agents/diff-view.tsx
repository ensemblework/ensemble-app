import { Highlight, type Language, type PrismTheme } from 'prism-react-renderer';
import { memo } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

import type { DiffLine, DiffRow } from './diff';

/**
 * The read-only diff of one file in Changes review (design/02-agents/04-changes-review.png):
 * numbered lines, red and green bands with a 3 pt edge, and "N unmodified lines"
 * folds. There is no editor and no selection to change code.
 */

const theme: PrismTheme = {
  plain: { color: colors.tx2, backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: colors.syntaxComment } },
    { types: ['keyword', 'boolean'], style: { color: colors.syntaxKeyword } },
    { types: ['string', 'char', 'attr-value', 'number'], style: { color: colors.syntaxString } },
    { types: ['function', 'function-variable', 'class-name'], style: { color: colors.syntaxFunction } },
  ],
};

const LANGUAGE: Record<string, Language> = {
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'jsx',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  py: 'python',
  md: 'markdown',
  css: 'css',
  scss: 'css',
  html: 'markup',
  rs: 'rust',
  go: 'go',
  swift: 'swift',
  kt: 'kotlin',
  sql: 'sql',
  yaml: 'yaml',
  yml: 'yaml',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
};

export function languageOf(path: string): Language | undefined {
  const dot = path.lastIndexOf('.');
  return dot < 0 ? undefined : LANGUAGE[path.slice(dot + 1).toLowerCase()];
}

const LINE_HEIGHT = 19.5;

function tokenColor(types: string[]): string | undefined {
  for (const entry of theme.styles) {
    if (entry.types.some((value) => types.includes(value))) return entry.style.color;
  }
  return undefined;
}

/** One code line: number, band and syntax colours. */
export const DiffLineRow = memo(function DiffLineRow({ line, language }: { line: DiffLine; language?: Language }) {
  const number = line.kind === 'del' ? line.oldNo : line.newNo;
  const band = line.kind === 'add' ? colors.diffAddBg : line.kind === 'del' ? colors.diffDelBg : 'transparent';
  const edge = line.kind === 'add' ? colors.green : line.kind === 'del' ? colors.red : 'transparent';
  const sign = line.kind === 'add' ? 'Added' : line.kind === 'del' ? 'Removed' : 'Unchanged';
  return (
    <View
      accessible
      accessibilityLabel={`${sign} line ${number ?? ''}: ${line.text}`}
      style={{ flexDirection: 'row', minHeight: LINE_HEIGHT, backgroundColor: band, borderLeftWidth: 3, borderLeftColor: edge }}>
      <AppText variant="diff" color="mu2" style={{ width: 27, textAlign: 'right', paddingRight: 10 }}>
        {number ?? ''}
      </AppText>
      <View style={{ flex: 1 }}>
        <Code text={line.text} language={language} />
      </View>
    </View>
  );
});

function Code({ text, language }: { text: string; language?: Language }) {
  if (!language || text.length === 0) {
    return <AppText variant="diff">{text.length === 0 ? ' ' : text}</AppText>;
  }
  return (
    <Highlight code={text} language={language} theme={theme}>
      {({ tokens }) => (
        <AppText variant="diff">
          {(tokens[0] ?? []).map((token, index) => (
            <AppText key={index} variant="diff" style={{ color: tokenColor(token.types) ?? colors.tx2 }}>
              {token.content}
            </AppText>
          ))}
        </AppText>
      )}
    </Highlight>
  );
}

/** "33 unmodified lines" between hunks. */
export function DiffFold({ count }: { count: number }) {
  const noun = count === 1 ? 'line' : 'lines';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 6,
        paddingLeft: 40,
        backgroundColor: colors.diffFold,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.line,
      }}>
      <Icon name="chevronUpDown" size={11} color={colors.mu2} />
      <AppText variant="time">{`${count} unmodified ${noun}`}</AppText>
    </View>
  );
}

/** Every row of one file. A long file's rows are cut by the screen, not here. */
export function DiffRows({ rows, language }: { rows: readonly DiffRow[]; language?: Language }) {
  return (
    <View>
      {rows.map((row) => (row.type === 'fold' ? <DiffFold key={row.key} count={row.count} /> : <DiffLineRow key={row.key} line={row.line} language={language} />))}
    </View>
  );
}
