import { afterPoll, classifyPoll, displayCode, isExpired, phoneName, shortUrl, SLOW_DOWN_STEP_MS, waitingStep, type DeviceCode } from './device-flow';

const code: DeviceCode = {
  deviceCode: 'dev-123',
  userCode: 'BCDF-GHJK',
  verificationUri: 'https://app.ensemblework.com/link',
  verificationUriComplete: 'https://app.ensemblework.com/link?code=BCDF-GHJK',
  expiresIn: 600,
  interval: 5,
};

describe('classifyPoll', () => {
  it('reads the four device-flow errors', () => {
    expect(classifyPoll(400, 'authorization_pending')).toEqual({ type: 'pending' });
    expect(classifyPoll(400, 'slow_down')).toEqual({ type: 'slow-down' });
    expect(classifyPoll(400, 'access_denied')).toEqual({ type: 'denied' });
    expect(classifyPoll(400, 'expired_token')).toEqual({ type: 'expired' });
  });

  it('keeps waiting when there is no answer or the server fails', () => {
    expect(classifyPoll(0, undefined)).toEqual({ type: 'unreachable' });
    expect(classifyPoll(502, 'Bad gateway')).toEqual({ type: 'unreachable' });
  });

  it('slows down on 429', () => {
    expect(classifyPoll(429, 'Too many requests')).toEqual({ type: 'slow-down' });
  });

  it('stops on an unknown refusal and keeps the message', () => {
    expect(classifyPoll(400, 'invalid_request')).toEqual({ type: 'refused', message: 'invalid_request' });
    expect(classifyPoll(403, undefined)).toEqual({ type: 'refused', message: 'Sign-in was refused (403).' });
  });
});

describe('afterPoll', () => {
  const now = 1_000_000;
  const waiting = waitingStep(code, now);

  it('starts with the server interval and the code life', () => {
    expect(waiting.intervalMs).toBe(5_000);
    expect(waiting.expiresAt).toBe(now + 600_000);
  });

  it('never polls faster than once a second', () => {
    expect(waitingStep({ ...code, interval: 0 }, now).intervalMs).toBe(1_000);
  });

  it('waits the same interval while pending or unreachable', () => {
    expect(afterPoll(waiting, { type: 'pending' }, now + 5_000)).toEqual({ step: waiting, delayMs: 5_000 });
    expect(afterPoll(waiting, { type: 'unreachable' }, now + 5_000)).toEqual({ step: waiting, delayMs: 5_000 });
  });

  it('adds 5 s for every slow_down, and keeps it', () => {
    const first = afterPoll(waiting, { type: 'slow-down' }, now + 5_000);
    expect(first.delayMs).toBe(5_000 + SLOW_DOWN_STEP_MS);
    if (first.step.kind !== 'waiting') throw new Error('still waiting');
    const second = afterPoll(first.step, { type: 'slow-down' }, now + 15_000);
    expect(second.delayMs).toBe(5_000 + 2 * SLOW_DOWN_STEP_MS);
    if (second.step.kind !== 'waiting') throw new Error('still waiting');
    expect(afterPoll(second.step, { type: 'pending' }, now + 30_000).delayMs).toBe(15_000);
  });

  it('ends at approved with the key, denied, expired or failed', () => {
    const account = { name: 'Akash Sharma', email: 'akash@example.com' };
    expect(afterPoll(waiting, { type: 'approved', token: 'ens_test', account }, now)).toEqual({ step: { kind: 'approved', account }, token: 'ens_test' });
    expect(afterPoll(waiting, { type: 'denied' }, now).step).toEqual({ kind: 'denied' });
    expect(afterPoll(waiting, { type: 'expired' }, now).step).toEqual({ kind: 'expired' });
    expect(afterPoll(waiting, { type: 'refused', message: 'invalid_request' }, now).step).toEqual({ kind: 'failed', message: 'invalid_request' });
  });

  it('expires on the phone clock even if the server still says pending', () => {
    expect(isExpired(waiting, now + 600_000)).toBe(true);
    expect(afterPoll(waiting, { type: 'pending' }, now + 600_000)).toEqual({ step: { kind: 'expired' } });
    expect(afterPoll(waiting, { type: 'unreachable' }, now + 700_000)).toEqual({ step: { kind: 'expired' } });
  });

  it('gives no delay once the flow has ended', () => {
    expect(afterPoll(waiting, { type: 'denied' }, now).delayMs).toBeUndefined();
  });
});

describe('display helpers', () => {
  it('formats the code as two groups of four', () => {
    expect(displayCode('bcdfghjk')).toBe('BCDF-GHJK');
    expect(displayCode('BCDF-GHJK')).toBe('BCDF-GHJK');
    expect(displayCode('abc')).toBe('ABC');
  });

  it('shortens the approval URL for the caption', () => {
    expect(shortUrl('https://app.ensemblework.com/link?code=BCDF-GHJK')).toBe('app.ensemblework.com/link');
  });

  it('names the phone from the device, then the model, then a default, within 80 characters', () => {
    expect(phoneName("Akash's iPhone", 'iPhone 17')).toBe("Akash's iPhone");
    expect(phoneName('  ', 'iPhone 17')).toBe('iPhone 17');
    expect(phoneName(null, null)).toBe('Phone');
    expect(phoneName('x'.repeat(100), null)).toHaveLength(80);
  });
});
