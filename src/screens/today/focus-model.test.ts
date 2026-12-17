import { focusTags, focusTone } from './focus-model';

describe('focusTags', () => {
  it('splits the meta line into toned tags', () => {
    expect(focusTags('Due Fri · High')).toEqual([
      { label: 'Due Fri', tone: 'neutral', icon: 'clock' },
      { label: 'High', tone: 'purple', icon: 'flag' },
    ]);
    expect(focusTags('Due today')).toEqual([{ label: 'Due today', tone: 'blue', icon: 'clock' }]);
  });

  it('keeps how long a task is overdue with its tag', () => {
    expect(focusTags('Overdue · 1d')).toEqual([{ label: 'Overdue 1d', tone: 'red', icon: 'clock' }]);
  });

  it('has no tags for an empty meta line', () => {
    expect(focusTags('')).toEqual([]);
  });
});

describe('focusTone', () => {
  it('takes the most pressing tag', () => {
    expect(focusTone(focusTags('Overdue · High'))).toBe('red');
    expect(focusTone(focusTags('Due today · High'))).toBe('blue');
    expect(focusTone(focusTags('Due Fri'))).toBe('neutral');
  });
});
