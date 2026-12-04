import { mockApplyQueue, mockDecisions } from '@/mocks/needs-me';

import { mockHeldItem, mockNeedsMeCount, mockPendingDecisions, useMockNeedsMe } from './decisions-mock';

beforeEach(() => useMockNeedsMe.getState().reset());

test('the fixtures count as the mockup draws them: two to answer and one to apply', () => {
  // d3 is someone else's to answer: listed, not counted.
  expect(mockNeedsMeCount([], [])).toBe(3);
  expect(mockPendingDecisions([]).map((row) => row.id)).toEqual(mockDecisions.map((row) => row.id));
});

test('an answer takes the request out of the list and the count', () => {
  useMockNeedsMe.getState().answer('d1');
  const answered = useMockNeedsMe.getState().answered;
  expect(mockPendingDecisions().map((row) => row.id)).toEqual(['d2', 'd3']);
  expect(mockNeedsMeCount(answered, [])).toBe(2);
  // Answering twice changes nothing.
  useMockNeedsMe.getState().answer('d1');
  expect(useMockNeedsMe.getState().answered).toEqual(['d1']);
});

test('applied or hidden routine changes leave the count', () => {
  const item = mockApplyQueue[0]!;
  expect(mockHeldItem(item.conversationId)?.id).toBe(item.id);
  expect(mockNeedsMeCount([], [item.id])).toBe(2);
  useMockNeedsMe.getState().answer(item.id);
  expect(mockHeldItem(item.conversationId)).toBeNull();
  expect(mockNeedsMeCount(useMockNeedsMe.getState().answered, [])).toBe(2);
});

test('someone else’s request does not count, answered or not', () => {
  expect(mockNeedsMeCount(['d3'], [])).toBe(3);
});
