import { mockActivity } from '@/mocks/node';

import { chatApprovalAnswers, webReason } from './approvals';
import { mockActivityNow, mockSettle } from './approvals-mock';
import { approvalState, settledStatus, type NodeMessage } from './messages-schema';

const card = (data: Record<string, unknown>, kind = 'approval'): NodeMessage => ({
  id: 'm1',
  roomId: 'r1',
  seq: 3,
  authorKind: 'node',
  authorAccountId: 'me',
  authorNodeId: 'n1',
  kind,
  body: 'Hold a seat on IndiGo 6E 2131',
  data,
  private: true,
  createdAt: '2026-12-04T10:00:00.000Z',
});

describe('cards the phone answers in place, in the web’s words', () => {
  test('a node’s own requests', () => {
    expect(chatApprovalAnswers(card({ type: 'tools', status: 'pending' }))).toEqual({ approve: 'Allow', discard: "Don't allow" });
    expect(chatApprovalAnswers(card({ type: 'post', status: 'pending' }))).toEqual({ approve: 'Post', discard: 'Discard' });
    expect(chatApprovalAnswers(card({ type: 'session', action: 'start', status: 'pending' }))).toEqual({ approve: 'Start it', discard: 'Discard' });
    expect(chatApprovalAnswers(card({ type: 'session', action: 'delete', status: 'pending' }))).toEqual({ approve: 'Delete session', discard: 'Keep session' });
    expect(chatApprovalAnswers(card({ type: 'session', action: 'hand_over', status: 'pending' }))?.approve).toBe('Hand it over');
    expect(chatApprovalAnswers(card({ type: 'node_proposal', action: 'crew', status: 'pending' }))?.approve).toBe('Make it');
    expect(chatApprovalAnswers(card({ type: 'crew_add', status: 'pending' }))).toEqual({ approve: 'Approve', discard: 'Not now' });
  });

  test('a plan decision uses its own labels when it has them', () => {
    expect(chatApprovalAnswers(card({ type: 'plan_decision', status: 'pending' }))).toEqual({ approve: 'Try again', discard: 'Finish without it' });
    expect(chatApprovalAnswers(card({ type: 'plan_decision', status: 'pending', approveLabel: 'Redo with the new version', discardLabel: 'Keep the result' }))).toEqual({
      approve: 'Redo with the new version',
      discard: 'Keep the result',
    });
  });

  test('sharing with the room or answering someone', () => {
    expect(chatApprovalAnswers(card({ type: 'disclosure', mode: 'share', status: 'pending' }))).toEqual({ approve: 'Allow', discard: "Don't share" });
    expect(chatApprovalAnswers(card({ type: 'disclosure', mode: 'answer', status: 'pending' }))).toEqual({ approve: 'Answer', discard: "Don't answer" });
  });

  test('cards that need the web keep the link', () => {
    for (const type of ['secret', 'login', 'computer', 'sudo', 'run_decision', 'media_preview', 'peer_request', 'device_code', 'live', undefined]) {
      expect(chatApprovalAnswers(card({ type, status: 'pending' }))).toBeNull();
    }
    // A request drafted for another person's crew is edited before it is sent.
    expect(chatApprovalAnswers(card({ type: 'post', request: { to: { handle: 'sam' } }, status: 'pending' }))).toBeNull();
  });

  test('only a card still waiting', () => {
    expect(chatApprovalAnswers(card({ type: 'tools', status: 'applying' }))).toBeNull();
    expect(chatApprovalAnswers(card({ type: 'tools', status: 'applied' }))).toBeNull();
    expect(chatApprovalAnswers(card({ type: 'tools', status: 'pending' }, 'text'))).toBeNull();
  });
});

test('a card’s state follows the web’s statuses', () => {
  expect(approvalState(card({ status: 'applying' }))).toBe('pending');
  expect(approvalState(card({ status: 'posted' }))).toBe('allowed');
  expect(approvalState(card({ status: 'partial' }))).toBe('allowed');
  expect(approvalState(card({ status: 'released' }))).toBe('allowed');
  expect(approvalState(card({ status: 'discarded' }))).toBe('denied');
  expect(approvalState(card({ status: 'expired' }))).toBe('denied');
});

test('mock mode: an answered card leaves what waits for you', () => {
  const waiting = mockActivity.approvals[0]!;
  expect(mockActivityNow().approvals.map((row) => row.id)).toContain(waiting.id);
  const answered = mockSettle({ ...card({ type: 'tools', status: 'pending' }), id: waiting.id }, 'approve');
  expect(approvalState(answered)).toBe('allowed');
  expect(mockActivityNow().approvals.map((row) => row.id)).not.toContain(waiting.id);
  expect(approvalState(mockSettle(card({ type: 'post', status: 'pending' }), 'discard'))).toBe('denied');
});

test('a run’s question says answered either way: its decision tells which', () => {
  expect(approvalState(card({ type: 'run_decision', status: 'answered', decision: 'allow' }))).toBe('allowed');
  expect(approvalState(card({ type: 'run_decision', status: 'answered', decision: 'deny' }))).toBe('denied');
  expect(approvalState(card({ type: 'run_decision', status: 'closed' }))).toBe('denied');
  expect(approvalState(card({ type: 'computer', status: 'allowed' }))).toBe('allowed');
  expect(approvalState(card({ type: 'computer', status: 'denied' }))).toBe('denied');
});

test('a card answered on the web says why', () => {
  expect(webReason({ type: 'secret' })).toBe('A secret is typed on the web and sealed for your computer.');
  expect(webReason({ type: 'login' })).toBe('You sign in on the web, sealed for your computer.');
  expect(webReason({ type: 'login', purpose: 'human_check' })).toBe('The human check opens on the web.');
  expect(webReason({ type: 'sudo' })).toContain('administrator password');
  expect(webReason({ type: 'media_preview' })).toContain('captures');
  expect(webReason({ type: 'post', request: {} })).toContain('change the request');
  for (const type of ['secret', 'login', 'sudo', 'media_preview', 'post', 'peer_request', 'device_code', 'live', 'other']) {
    expect(webReason({ type })).not.toMatch(/—|--/);
  }
});

test('a settled card says what came of it', () => {
  expect(settledStatus('tools', 'approve')).toBe('applied');
  expect(settledStatus('post', 'approve')).toBe('posted');
  expect(settledStatus('crew_add', 'approve')).toBe('approved');
  expect(settledStatus('disclosure', 'discard')).toBe('declined');
  expect(settledStatus('session', 'discard')).toBe('discarded');
});
