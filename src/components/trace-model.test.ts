import { commandOf, describeTool, humanName, sheetTitle, shortPath, splitSystemLines, thoughtTitle, toolKind, traceLabel, traceRows, type TraceStep } from './trace-model';

const tool = (name: string, input: unknown = {}, state: 'ok' | 'running' | 'failed' = 'ok', summary: string | null = null): TraceStep => ({ type: 'tool', key: `${name}-${JSON.stringify(input)}`, name, input, summary, state });

describe('toolKind', () => {
  it('reads raw names from each agent', () => {
    expect(toolKind('Read')).toBe('read');
    expect(toolKind('read_file')).toBe('read');
    expect(toolKind('Edit')).toBe('edit');
    expect(toolKind('apply_patch')).toBe('edit');
    expect(toolKind('fileChange')).toBe('edit');
    expect(toolKind('Bash')).toBe('command');
    expect(toolKind('commandExecution')).toBe('command');
    expect(toolKind('execute')).toBe('command');
    expect(toolKind('Grep')).toBe('search');
    expect(toolKind('Glob')).toBe('search');
    expect(toolKind('WebSearch')).toBe('web');
    expect(toolKind('web_fetch')).toBe('fetch');
    expect(toolKind('TodoWrite')).toBe('plan');
    expect(toolKind('Task')).toBe('agent');
    expect(toolKind('LS')).toBe('list');
    expect(toolKind('mcp__github__list_issues')).toBe('other');
  });

  it('treats any other call with a command as a command', () => {
    expect(toolKind('functions.run', { cmd: 'ls' })).toBe('command');
  });

  it('reads the text editor tool by what it does', () => {
    expect(toolKind('str_replace_editor', { command: 'view', path: 'a.ts' })).toBe('read');
    expect(toolKind('str_replace_based_edit_tool', { command: 'str_replace', path: 'a.ts' })).toBe('edit');
    expect(describeTool('str_replace_editor', { command: 'view', path: 'src/a.ts' }, null).title).toBe('Read a.ts');
  });

  it('reads Node tools by their words', () => {
    expect(toolKind('Read page')).toBe('fetch');
    expect(toolKind('browser_open')).toBe('fetch');
    expect(toolKind('Save file')).toBe('save');
    expect(toolKind('Screenshot')).toBe('image');
    expect(toolKind('Search papers')).toBe('search');
    expect(toolKind('Deep research')).toBe('other');
  });
});

describe('describeTool', () => {
  it('says what a read did, with the file and its folder', () => {
    expect(describeTool('Read', { file_path: '/Users/a/code/app/src/screens/agents/thread.tsx' }, null)).toMatchObject({ title: 'Read thread.tsx', detail: 'src/screens/agents', icon: 'document' });
    expect(describeTool('Read', JSON.stringify({ path: 'README.md' }), null, true).title).toBe('Reading README.md');
  });

  it('uses a command’s description when it has one', () => {
    expect(describeTool('Bash', { command: 'pnpm test --filter lesson-engine', description: 'Run the lesson tests' }, null)).toMatchObject({ title: 'Run the lesson tests', detail: 'pnpm test --filter lesson-engine' });
    expect(describeTool('commandExecution', { command: "bash -lc 'git status'" }, 'Run git status')).toMatchObject({ title: 'Ran a command', detail: 'git status' });
  });

  it('says what was searched for', () => {
    expect(describeTool('Grep', { pattern: 'startAgentServer', path: 'apps' }, null)).toMatchObject({ title: 'Searched for “startAgentServer”', detail: 'apps' });
    expect(describeTool('WebSearch', { query: 'mycobacterial shuttle vector' }, null)).toMatchObject({ title: 'Searched the web', detail: 'mycobacterial shuttle vector', icon: 'globe' });
    expect(describeTool('Glob', { pattern: 'apps/*/package.json' }, null)).toMatchObject({ title: 'Found files', detail: 'apps/*/package.json' });
  });

  it('keeps a Node tool’s own words and its summary', () => {
    expect(describeTool('Search papers', {}, '6 papers, by relevance.')).toMatchObject({ title: 'Search papers', detail: '6 papers, by relevance.', icon: 'search' });
    expect(describeTool('browser_open', {}, 'cleartrip.com')).toMatchObject({ title: 'Read a web page', detail: 'cleartrip.com' });
  });

  it('turns an unknown identifier into words', () => {
    expect(describeTool('mcp__github__list_issues', {}, null).title).toBe('List issues');
    expect(humanName('listIssues')).toBe('List issues');
  });

  it('counts a plan’s finished items', () => {
    expect(describeTool('TodoWrite', { todos: [{ status: 'completed' }, { status: 'in_progress' }, { status: 'pending' }] }, null)).toMatchObject({ title: 'Updated the plan', detail: '1 of 3 done' });
  });

  it('lists the files of a Codex change', () => {
    expect(describeTool('fileChange', { files: ['src/a.ts', 'src/b.ts'] }, null)).toMatchObject({ title: 'Edited 2 files', detail: 'a.ts, b.ts' });
  });
});

describe('traceLabel', () => {
  it('names a run by what it did most', () => {
    const steps = [tool('Read', { path: 'a.ts' }), tool('Read', { path: 'b.ts' }), tool('Read', { path: 'a.ts' }), tool('Bash', { command: 'pnpm test' })];
    expect(traceLabel(steps).text).toBe('Read 2 files and ran a command');
  });

  it('says "Searched the web" for web searches alone', () => {
    expect(traceLabel([tool('WebSearch', { query: 'a' }), tool('WebSearch', { query: 'b' })])).toMatchObject({ text: 'Searched the web', icon: 'globe' });
  });

  it('shortens a long mix to one line', () => {
    const steps = [tool('Read', { path: 'a' }), tool('Read', { path: 'b' }), tool('Read', { path: 'c' }), tool('Bash', { command: 'x' }), tool('Bash', { command: 'y' }), tool('Grep', { pattern: 'z' })];
    expect(traceLabel(steps).text).toBe('Read 3 files and 3 more');
    const node = [tool('Search papers'), tool('Search papers'), tool('Deep research'), tool('Save file', {}, 'ok', 'a.pdf'), tool('Save file', {}, 'ok', 'b.pdf'), tool('Read page')];
    expect(traceLabel(node).text).toBe('Searched papers 2 times and 4 more');
  });

  it('says how long a finished turn worked', () => {
    expect(traceLabel([tool('Read', { path: 'a' })], { durationMs: 158_000 }).text).toBe('Worked for 2m 38s');
  });

  it('shows what is running while it works', () => {
    expect(traceLabel([tool('Read', { path: 'a.ts' }), tool('Read', { path: 'docs/b.md' }, 'running')], { live: true })).toMatchObject({ text: 'Reading b.md', running: true });
    expect(traceLabel([{ type: 'thought', key: 't', text: 'Hmm' }], { live: true })).toMatchObject({ text: 'Thinking', running: true });
  });

  it('counts failures', () => {
    expect(traceLabel([tool('Bash', { command: 'x' }, 'failed')]).failed).toBe(1);
  });

  it('keeps a repeated Node tool’s name', () => {
    expect(traceLabel([tool('Search papers'), tool('Search papers')]).text).toBe('Searched papers 2 times');
    expect(traceLabel([tool('Deep research')]).text).toBe('Used Deep research');
    expect(traceLabel([tool('mcp__github__list_issues')]).text).toBe('Listed issues');
  });

  it('says how long it thought when nothing else ran', () => {
    expect(traceLabel([{ type: 'thought', key: 't', text: 'a', ms: 4200 }]).text).toBe('Thought for 4s');
  });
});

describe('thoughtTitle', () => {
  it('uses a bold heading as the line', () => {
    expect(thoughtTitle('**Comparing shuttle vectors**\n\nI should check the literature first.')).toEqual({ title: 'Comparing shuttle vectors', body: 'I should check the literature first.' });
  });

  it('uses the first sentence otherwise', () => {
    expect(thoughtTitle('I’ll look up what’s available first. Then sketch a design.')).toEqual({ title: 'I’ll look up what’s available first.', body: 'I’ll look up what’s available first. Then sketch a design.' });
    expect(thoughtTitle('Short one')).toEqual({ title: 'Short one', body: null });
  });
});

describe('traceRows', () => {
  it('lays out thoughts, tools and notes in order', () => {
    const rows = traceRows([{ type: 'thought', key: 'a', text: 'Plan it.' }, tool('Read', { path: 'x/y.ts' }), { type: 'note', key: 'n', text: 'Remote index: queued' }]);
    expect(rows.map((row) => row.type)).toEqual(['thought', 'tool', 'note']);
    expect(rows[1]).toMatchObject({ title: 'Read y.ts', detail: 'x' });
  });

  it('drops empty thoughts', () => {
    expect(traceRows([{ type: 'thought', key: 'a', text: '  ' }])).toEqual([]);
  });
});

describe('splitSystemLines', () => {
  it('takes an Info line out, and keeps the message glued onto it', () => {
    const text = 'Info: Remote index: queued ensemblework/trellis for indexingI’ll read the project docs, map the main folders.\n\n**Trellis is an IDE.**';
    expect(splitSystemLines(text)).toEqual({ text: 'I’ll read the project docs, map the main folders.\n\n**Trellis is an IDE.**', notes: ['Remote index: queued ensemblework/trellis for indexing'] });
  });

  it('does not split names with a capital inside them', () => {
    expect(splitSystemLines('Debug: Starting MCP server GitHub with 3 tools')).toEqual({ text: '', notes: ['Starting MCP server GitHub with 3 tools'] });
    expect(splitSystemLines('Info: Opened the iPhone app\nDone.').notes).toEqual(['Opened the iPhone app']);
  });

  it('keeps an Info line that stands alone as a note only', () => {
    expect(splitSystemLines('Info: Loaded myConfig.json\nDone.')).toEqual({ text: 'Done.', notes: ['Loaded myConfig.json'] });
  });

  it('leaves code and ordinary text alone', () => {
    const text = '```\nInfo: in a log\n```\nNote: this stays.';
    expect(splitSystemLines(text)).toEqual({ text, notes: [] });
  });
});

describe('helpers', () => {
  it('keeps a sheet title short', () => {
    expect(sheetTitle('Searched the web')).toBe('Searched the web');
    expect(sheetTitle('Searched papers 6 times and 10 more')).toBe('Searched papers 6 times');
    expect(sheetTitle('Read 3 files, ran 2 commands and 1 more')).toBe('Read 3 files');
  });

  it('opens a long detail in full', () => {
    const long = 'Saved “Lewis_et_al_2020_Retrieval-Augmented_Generation.pdf” (375 KB) to Ensemble Files.';
    expect(describeTool('Save file', {}, long).more).toBe(long);
    expect(describeTool('Save file', {}, 'a.pdf').more).toBeNull();
  });

  it('shortens paths and unwraps shells', () => {
    expect(shortPath('/home/me/code/app/src/a/b.ts')).toBe('src/a/b.ts');
    expect(commandOf({ command: ['bash', '-lc', 'ls'] })).toBe('bash -lc ls');
    expect(commandOf({ command: 'bash -lc "pnpm test"' })).toBe('pnpm test');
  });
});
