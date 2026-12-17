import { fireEvent, render, screen } from '@testing-library/react-native';

import { BriefCard } from './brief';
import { FocusCard } from './focus';

jest.mock('@/components/loading-skeleton', () => ({ LoadingSkeleton: () => null }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('@/utils/haptics', () => ({ haptics: { tap: () => undefined, select: () => undefined } }));

const LONG = [
  '# Morning brief',
  '',
  'Start with **the #268 review**: it is overdue.',
  '',
  "## Today's focus",
  '- Board columns swipe',
  '- Tap feedback on card peek',
  '- Release notes for 0.2',
  '',
  '## Meetings',
  '- Design sync at 10:00',
  '- 1:1 with Priya at 14:00',
  '- Planning at 16:00',
  '- Retro at 17:00',
].join('\n');

describe('BriefCard', () => {
  it('sets the lead, the section titles and the items apart, without the Markdown marks', async () => {
    await render(<BriefCard text={LONG} loading={false} />);
    expect(screen.getByText("Today's focus")).toBeTruthy();
    expect(screen.getByText('the #268 review')).toBeTruthy();
    expect(screen.queryByText(/\*\*|##/)).toBeNull();
    expect(screen.queryByText('Morning brief')).toBeNull();
  });

  it('shows the first part of a long brief, then all of it', async () => {
    await render(<BriefCard text={LONG} loading={false} />);
    expect(screen.queryByText('Retro at 17:00')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show the full brief' }));
    expect(screen.getByText('Retro at 17:00')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show less of the brief' })).toBeTruthy();
  });

  it('says when there is no brief yet', async () => {
    await render(<BriefCard text="" loading={false} />);
    expect(screen.getByText('No brief yet. It arrives each morning.')).toBeTruthy();
  });
});

describe('FocusCard', () => {
  it('numbers the rows and shows their tags', async () => {
    const open = jest.fn();
    await render(<FocusCard focus={[{ id: 't1', title: 'Review #268', meta: 'Overdue · 1d' }]} onOpen={open} />);
    expect(screen.getByText('Overdue 1d')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '1. Review #268, Overdue · 1d' }));
    expect(open).toHaveBeenCalledWith('t1');
  });

  it('has an empty state', async () => {
    await render(<FocusCard focus={[]} onOpen={() => {}} />);
    expect(screen.getByText('Nothing in focus')).toBeTruthy();
  });
});
