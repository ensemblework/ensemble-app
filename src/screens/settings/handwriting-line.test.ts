import { learningLine } from './handwriting-lines';


describe('learningLine', () => {
  const base = { last: null, after: null, learned: [], attempt: null, running: false, diagrams: null };
  it('says what learning is doing or last found', () => {
    expect(learningLine(null)).toMatch(/each week once your handwriting is saved/);
    expect(learningLine({ ...base, running: true })).toBe('Learning from your notes and diagrams…');
    expect(learningLine({ ...base, attempt: { status: 'retry', at: '2026-12-10T09:00:00Z', why: 'no model can read pictures' } })).toBe('Your handwriting could not be read last time: no model can read pictures.');
    expect(learningLine({ ...base, last: { at: '2026-12-09T09:00:00Z', strokes: 40, read: 3, words: ['the', 'and'], habits: [] } })).toBe('Learned 9 Dec from 3 lines of your notes. Words: the, and.');
    expect(learningLine(base)).toMatch(/Nothing learned from your notes yet/);
  });
});
