import { briefModel, briefPreview, briefSectionMark, plainText } from './brief-model';

describe('briefModel', () => {
  it('keeps a one-paragraph brief as its lead', () => {
    const model = briefModel('4 tasks due today on Ensemble board. Codex opened #271 and checks passed.');
    expect(model.lead.map(plainText)).toEqual(['4 tasks due today on Ensemble board. Codex opened #271 and checks passed.']);
    expect(model.sections).toEqual([]);
  });

  it('turns headings and bullets into titled sections, dropping a title that only names the brief', () => {
    const model = briefModel(
      [
        '# Morning brief',
        '',
        'Start with **the #268 review**: it is overdue.',
        '',
        "## Today's focus",
        '- Board columns swipe (due Fri)',
        '- Tap feedback on card peek',
        '',
        '## Meetings:',
        '1. Design sync at 10:00',
        '2. 1:1 with Priya',
      ].join('\n'),
    );
    expect(model.lead).toHaveLength(1);
    expect(model.lead[0]).toEqual([{ text: 'Start with ' }, { text: 'the #268 review', bold: true }, { text: ': it is overdue.' }]);
    expect(model.sections.map((section) => section.title)).toEqual(["Today's focus", 'Meetings']);
    expect(model.sections[0]!.blocks.map((block) => plainText(block.spans))).toEqual(['Board columns swipe (due Fri)', 'Tap feedback on card peek']);
    expect(model.sections[1]!.blocks[1]).toMatchObject({ kind: 'item', number: 2 });
  });

  it('reads a bold-only line as a heading and plain "•" lines as bullets', () => {
    const model = briefModel(['**Waiting on you:**', '• Approve the deploy', '• Reply to Sam'].join('\n'));
    expect(model.sections).toHaveLength(1);
    expect(model.sections[0]!.title).toBe('Waiting on you');
    expect(model.sections[0]!.blocks.map((block) => plainText(block.spans))).toEqual(['Approve the deploy', 'Reply to Sam']);
  });

  it('keeps links, inline code and nested items', () => {
    const model = briefModel(['## Reviews', '- Open [#271](https://github.com/o/r/pull/271) in `ensemble-app`', '  - checks passed'].join('\n'));
    const [first, nested] = model.sections[0]!.blocks;
    expect(first!.spans).toEqual([{ text: 'Open ' }, { text: '#271', href: 'https://github.com/o/r/pull/271' }, { text: ' in ' }, { text: 'ensemble-app', code: true }]);
    expect(nested).toMatchObject({ kind: 'item', depth: 1 });
  });

  it('gives a list before any heading a section without a title, and drops empty sections', () => {
    const model = briefModel(['- One', '- Two', '', '## Nothing here'].join('\n'));
    expect(model.sections).toEqual([{ title: '', blocks: [expect.objectContaining({ kind: 'item' }), expect.objectContaining({ kind: 'item' })] }]);
  });

  it('is empty for an empty brief', () => {
    expect(briefModel('  ')).toEqual({ lead: [], sections: [] });
  });
});

describe('briefPreview', () => {
  it('shows the first blocks and says when more are left', () => {
    const body = ['Lead line.', '', '## A', '- 1', '- 2', '- 3', '', '## B', '- 4', '- 5', '- 6', '- 7'].join('\n');
    const preview = briefPreview(briefModel(body), 5);
    expect(preview.sections.map((section) => [section.title, section.blocks.length])).toEqual([
      ['A', 3],
      ['B', 1],
    ]);
    expect(preview.more).toBe(true);
    expect(briefPreview(briefModel(body), 20).more).toBe(false);
  });
});

describe('briefSectionMark', () => {
  it('matches common section names, and cycles colours for the rest', () => {
    expect(briefSectionMark("Today's focus", 0)).toEqual({ icon: 'target', tone: 'blue' });
    expect(briefSectionMark('Meetings', 1)).toEqual({ icon: 'calendar', tone: 'purple' });
    expect(briefSectionMark('Waiting on you', 2).tone).toBe('red');
    expect(briefSectionMark('Notes', 1)).toEqual({ icon: 'list', tone: 'purple' });
  });
});
