import { refreshFailed } from './pull-refresh';

jest.mock('@/utils/haptics', () => ({ haptics: {} }));

describe('refreshFailed', () => {
  it('reads a refetch result and allSettled results', () => {
    expect(refreshFailed({ isError: false, data: 1 })).toBe(false);
    expect(refreshFailed({ isError: true })).toBe(true);
    expect(refreshFailed([{ status: 'fulfilled', value: { isError: false } }, { status: 'fulfilled', value: undefined }])).toBe(false);
    expect(refreshFailed([{ status: 'fulfilled', value: { isError: false } }, { status: 'fulfilled', value: { isError: true } }])).toBe(true);
    expect(refreshFailed([{ status: 'rejected', reason: new Error('x') }])).toBe(true);
    expect(refreshFailed(undefined)).toBe(false);
  });
});
