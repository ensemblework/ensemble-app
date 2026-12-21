import { lexer } from 'marked';

import { ensembleHosts, imageSource, isAddress, lexMarkdown, onlyRecords, recordOf, recordsByBlock, splitHandles, tableAsCsv, tableColumnWidths, type ModelToken } from './markdown-model';

const HOSTS = ensembleHosts('https://app.ensemblework.com', 'https://api.ensemblework.com');
const ID = '3f2b9c1e-7a4d-4c2e-9b1a-0d8e6f5a4b21';

const tokens = (source: string) => lexer(source) as unknown as ModelToken[];

describe('recordOf', () => {
  it('reads handles, Hub links and Hub paths', () => {
    expect(recordOf(`ensemble://task/${ID}`, null, HOSTS)).toEqual({ kind: 'task', id: ID, label: null, path: `/tasks/${ID}` });
    expect(recordOf(`https://app.ensemblework.com/pages/${ID}`, 'Launch plan', HOSTS)).toEqual({ kind: 'page', id: ID, label: 'Launch plan', path: `/pages/${ID}` });
    expect(recordOf(`/files/${ID}`, 'notes.pdf', HOSTS)).toMatchObject({ kind: 'file', label: 'notes.pdf' });
    expect(recordOf(`ensemble://meeting/${ID}`, null, HOSTS)).toMatchObject({ kind: 'meeting', path: `/meetings?session=${ID}` });
    expect(recordOf(`https://staging.ensemblework.com/projects/${ID}#top`, null, HOSTS)).toMatchObject({ kind: 'project', path: `/projects/${ID}` });
  });

  it('never shows an address as the label', () => {
    const url = `https://app.ensemblework.com/tasks/${ID}`;
    expect(recordOf(url, url, HOSTS)?.label).toBeNull();
    expect(recordOf(url, `ensemble://task/${ID}`, HOSTS)?.label).toBeNull();
    expect(recordOf(url, '**Fix the board**', HOSTS)?.label).toBe('Fix the board');
    expect(recordOf(url, '_Plan_', HOSTS)?.label).toBe('Plan');
    expect(recordOf(url, '01_ARCHITECTURE_NOTES.md', HOSTS)?.label).toBe('01_ARCHITECTURE_NOTES.md');
    expect(recordOf(url, 'the `board.tsx` file', HOSTS)?.label).toBe('the board.tsx file');
  });

  it('ignores other sites, screens and kinds it does not know', () => {
    expect(recordOf(`https://github.com/pages/${ID}`, null, HOSTS)).toBeNull();
    expect(recordOf(`https://example.com/tasks/${ID}`, null, HOSTS)).toBeNull();
    expect(recordOf('/pages/new-page', null, HOSTS)).toBeNull();
    expect(recordOf(`ensemble://person/${ID}`, null, HOSTS)).toBeNull();
    expect(recordOf('https://app.ensemblework.com/today', null, HOSTS)).toBeNull();
  });

  it('knows an address when it sees one', () => {
    expect(isAddress('https://x.y/z')).toBe(true);
    expect(isAddress(`ensemble://page/${ID}`)).toBe(true);
    expect(isAddress(`/tasks/${ID}`)).toBe(true);
    expect(isAddress('Launch plan')).toBe(false);
  });
});

describe('handles in text', () => {
  it('cuts bare handles out of a sentence', () => {
    expect(splitHandles(`See ensemble://page/${ID} and ensemble://task/${ID}.`)).toEqual([
      { type: 'text', text: 'See ' },
      { type: 'handle', href: `ensemble://page/${ID}` },
      { type: 'text', text: ' and ' },
      { type: 'handle', href: `ensemble://task/${ID}` },
      { type: 'text', text: '.' },
    ]);
    expect(splitHandles('No links here')).toEqual([{ type: 'text', text: 'No links here' }]);
  });
});

describe('recordsByBlock', () => {
  it('puts each record after the block that names it first, once', () => {
    const source = [
      `I made [the plan](https://app.ensemblework.com/pages/${ID}).`,
      '',
      `- Task: ensemble://task/1111aaaa-2222`,
      `- Again: [the plan](/pages/${ID})`,
      '',
      '`ensemble://task/9999bbbb-0000` in code is not a link.',
      '',
      '| What | Where |',
      '| --- | --- |',
      `| Notes | [notes](ensemble://file/5555cccc-6666) |`,
    ].join('\n');
    const blocks = recordsByBlock(tokens(source), HOSTS).map((records) => records.map((record) => `${record.kind}:${record.label ?? '-'}`));
    expect(blocks.filter((records) => records.length)).toEqual([['page:the plan'], ['task:-'], ['file:notes']]);
  });

  it('stops at eight cards', () => {
    const source = Array.from({ length: 12 }, (_, index) => `- ensemble://task/0000aaaa-${String(index).padStart(4, '0')}`).join('\n');
    expect(recordsByBlock(tokens(source), HOSTS).flat()).toHaveLength(8);
  });
});

describe('onlyRecords', () => {
  const inline = (source: string) => (lexer(source)[0] as unknown as { tokens: ModelToken[] }).tokens;
  const carded = new Set([`page:${ID}`, `task:${ID}`]);

  it('is true for a line that is only addresses, each with its card', () => {
    expect(onlyRecords(inline(`https://app.ensemblework.com/pages/${ID}`), HOSTS, carded)).toBe(true);
    expect(onlyRecords(inline(`ensemble://task/${ID}, ensemble://page/${ID}`), HOSTS, carded)).toBe(true);
  });

  it('is false when there are words, or no records', () => {
    expect(onlyRecords(inline(`Done: https://app.ensemblework.com/pages/${ID}`), HOSTS, carded)).toBe(false);
    expect(onlyRecords(inline('https://example.com'), HOSTS, carded)).toBe(false);
  });

  it('keeps the line when a record has no card (past the eighth, or cards off)', () => {
    expect(onlyRecords(inline(`ensemble://task/${ID}, ensemble://file/${ID}`), HOSTS, carded)).toBe(false);
    expect(onlyRecords(inline(`https://app.ensemblework.com/pages/${ID}`), HOSTS, new Set())).toBe(false);
  });
});

describe('imageSource', () => {
  it('tells web images, Ensemble files and paths on the computer apart', () => {
    expect(imageSource('https://example.com/a.png', HOSTS)).toEqual({ kind: 'uri', uri: 'https://example.com/a.png' });
    expect(imageSource('data:image/png;base64,AAAA', HOSTS)).toMatchObject({ kind: 'uri' });
    expect(imageSource(`ensemble://file/${ID}`, HOSTS)).toEqual({ kind: 'file', id: ID });
    expect(imageSource(`https://api.ensemblework.com/api/documents/${ID}/original`, HOSTS)).toEqual({ kind: 'file', id: ID });
    expect(imageSource('screenshots/board-1.png', HOSTS)).toEqual({ kind: 'local', name: 'board-1.png' });
  });
});

describe('tableColumnWidths', () => {
  it('sizes each column to its longest cell, within limits', () => {
    const widths = tableColumnWidths(['Term', 'Plain meaning'], [['Utility', 'Regulated company that owns local power wires and the poles that hold them up']]);
    expect(widths[0]).toBeGreaterThanOrEqual(76);
    expect(widths[0]).toBeLessThan(120);
    expect(widths[1]).toBe(240);
  });

  it('stretches a narrow table to the width it has, exactly', () => {
    const widths = tableColumnWidths(['A', 'B', 'C'], [['1', '2', '3']], { fill: 350 });
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(350);
  });

  it('fits a table of short words and long prose to the screen, wrapping the prose', () => {
    const header = ['Folder', 'Responsibility'];
    const rows = [
      ['apps/ide-shell/', 'Application entry point: manages windows, native services, preload/ (the typed bridge) and renderer/ (the React workbench).'],
      ['apps/agent-server/', 'Lesson labs, curated packs, the model runtime and safety checks.'],
    ];
    const widths = tableColumnWidths(header, rows, { fill: 351 });
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(351);
    // The folder column holds its longest path on one line; the prose column takes the rest.
    expect(widths[0]).toBeGreaterThanOrEqual(Math.round('apps/agent-server/'.length * 7.6));
    expect(widths[1]).toBeGreaterThan(widths[0]!);
  });

  it('narrows a table that nearly fits, so a long path wraps instead of the table scrolling', () => {
    const widths = tableColumnWidths(['Folder', 'Responsibility'], [['packages/lesson-engine/___', 'The shared lesson state machine and grading.']], { fill: 351 });
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(351);
  });

  it('never shrinks a wide table: it scrolls instead', () => {
    const long = 'x'.repeat(60);
    const widths = tableColumnWidths(['a', 'b', 'c'], [[long, long, long]], { fill: 350 });
    expect(widths).toEqual([240, 240, 240]);
  });
});

test('a table copies as CSV: quoted where it must be, every row as wide as the header', () => {
  expect(tableAsCsv(['Name', 'Notes'], [['a', 'plain'], ['b, c', 'say "hi"'], ['d']])).toBe('Name,Notes\na,plain\n"b, c","say ""hi"""\nd,');
});

describe('page highlights', () => {
  /** A paragraph's inline tokens as [type, text or colour] pairs. */
  const inline = (source: string) => {
    const paragraph = lexMarkdown(source)[0] as { tokens: { type: string; raw: string; color?: string; tokens?: { type: string; raw: string }[] }[] };
    return paragraph.tokens.map((token) => (token.type === 'highlight' ? ['highlight', token.color, token.tokens!.map((inner) => inner.raw).join('')] : [token.type, token.raw]));
  };

  test('==words== is a yellow highlight, and keeps the emphasis inside it', () => {
    expect(inline('A ==key== point')).toEqual([
      ['text', 'A '],
      ['highlight', 'yellow', 'key'],
      ['text', ' point'],
    ]);
    const bold = lexMarkdown('==**loud**==')[0] as { tokens: { type: string; tokens: { type: string }[] }[] };
    expect(bold.tokens[0]!.tokens[0]!.type).toBe('strong');
  });

  test('<mark> carries its colour; a bare or unknown one is yellow', () => {
    expect(inline('<mark data-color="green">calm</mark> and <mark>sun</mark> and <mark data-color="teal">sea</mark>')).toEqual([
      ['highlight', 'green', 'calm'],
      ['text', ' and '],
      ['highlight', 'yellow', 'sun'],
      ['text', ' and '],
      ['highlight', 'yellow', 'sea'],
    ]);
  });

  test('a highlight of any length is a highlight, and unclosed markers stay fast', () => {
    const long = 'Field notes from the north site. '.repeat(160).trim();
    expect(inline(`==${long}==`)).toEqual([['highlight', 'yellow', long]]);
    expect(inline(`<mark data-color="pink">${long}</mark>`)).toEqual([['highlight', 'pink', long]]);
    const started = Date.now();
    lexMarkdown(`${'<mark>open '.repeat(5000)} and ${'(==a '.repeat(5000)}`);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  test('comparisons and equals inside words are not highlights', () => {
    for (const source of ['x==y and a == b', 'a==b==c', 'version 2==3==', '===not===']) {
      expect(inline(source).some(([type]) => type === 'highlight')).toBe(false);
    }
  });
});
