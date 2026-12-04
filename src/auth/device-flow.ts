/**
 * Phone sign-in: the device flow with a `mobile` key (docs/SYSTEM_DESIGN.md,
 * section 4, "Stage 2"). Pure logic only, so it can be tested without timers
 * or a server: what each poll answer means, and how long to wait next.
 *
 * The hook that runs it is `use-device-sign-in.ts`; the calls are in
 * `device-flow-api.ts`.
 */

/** The answer to `POST /api/cli/auth/start`. */
export type DeviceCode = {
  deviceCode: string;
  /** What the person confirms on the web, e.g. `BCDF-GHJK`. */
  userCode: string;
  verificationUri: string;
  /** The approval page with the code filled in. */
  verificationUriComplete: string;
  /** Seconds the code lasts (600). */
  expiresIn: number;
  /** Seconds between polls (5). */
  interval: number;
};

export type SignedInAccount = { name: string; email: string };

/** What the sign-in screen shows. */
export type SignInStep =
  | { kind: 'start'; error?: string }
  | { kind: 'starting' }
  | { kind: 'waiting'; code: DeviceCode; intervalMs: number; expiresAt: number }
  | { kind: 'approved'; account: SignedInAccount }
  | { kind: 'expired' }
  | { kind: 'denied' }
  | { kind: 'failed'; message: string };

/** One poll of `POST /api/cli/auth/token`, classified. */
export type PollResult =
  | { type: 'pending' }
  | { type: 'slow-down' }
  | { type: 'denied' }
  | { type: 'expired' }
  | { type: 'approved'; token: string; account: SignedInAccount }
  /** No answer (offline, timeout, 5xx): keep waiting, the code is still good. */
  | { type: 'unreachable' }
  /** A refusal the flow does not know: stop and say what the server said. */
  | { type: 'refused'; message: string };

/** RFC 8628: on `slow_down`, wait 5 s longer for every poll after it. */
export const SLOW_DOWN_STEP_MS = 5_000;
/** Never poll faster than this, whatever the server says. */
export const MIN_INTERVAL_MS = 1_000;

export function waitingStep(code: DeviceCode, now: number): Extract<SignInStep, { kind: 'waiting' }> {
  return {
    kind: 'waiting',
    code,
    intervalMs: Math.max(MIN_INTERVAL_MS, Math.round(code.interval * 1000)),
    expiresAt: now + code.expiresIn * 1000,
  };
}

/** Is the code past its life on this phone's clock? */
export function isExpired(step: Extract<SignInStep, { kind: 'waiting' }>, now: number): boolean {
  return now >= step.expiresAt;
}

/**
 * Turn a poll's HTTP answer into a `PollResult`. `status` is 0 when the
 * request never got an answer. `error` is the body's `error` field.
 */
export function classifyPoll(status: number, error: string | undefined): PollResult {
  if (status === 429) return { type: 'slow-down' };
  if (status === 0 || status >= 500) return { type: 'unreachable' };
  switch (error) {
    case 'authorization_pending':
      return { type: 'pending' };
    case 'slow_down':
      return { type: 'slow-down' };
    case 'access_denied':
      return { type: 'denied' };
    case 'expired_token':
      return { type: 'expired' };
    default:
      return { type: 'refused', message: error && error.length < 200 ? error : `Sign-in was refused (${status}).` };
  }
}

/**
 * The next screen after a poll, and how long to wait before the next poll
 * (`delayMs` only while still waiting). The local clock also ends the wait:
 * a code past its life is expired even if the server has not said so yet.
 */
export function afterPoll(
  step: Extract<SignInStep, { kind: 'waiting' }>,
  result: PollResult,
  now: number,
): { step: SignInStep; delayMs?: number; token?: string } {
  switch (result.type) {
    case 'approved':
      return { step: { kind: 'approved', account: result.account }, token: result.token };
    case 'denied':
      return { step: { kind: 'denied' } };
    case 'expired':
      return { step: { kind: 'expired' } };
    case 'refused':
      return { step: { kind: 'failed', message: result.message } };
    case 'slow-down': {
      if (isExpired(step, now)) return { step: { kind: 'expired' } };
      const slower = { ...step, intervalMs: step.intervalMs + SLOW_DOWN_STEP_MS };
      return { step: slower, delayMs: slower.intervalMs };
    }
    case 'pending':
    case 'unreachable':
      if (isExpired(step, now)) return { step: { kind: 'expired' } };
      return { step, delayMs: step.intervalMs };
  }
}

/** Format a code the way the mockup shows it: `BCDF-GHJK`. The server already sends the dash. */
export function displayCode(code: string): string {
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : code.toUpperCase();
}

/** "app.ensemblework.com/link": the approval page without the scheme and query, for the caption. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, '');
}

/** The phone's name for Settings → Signed-in phones (1 to 80 characters). */
export function phoneName(deviceName: string | null | undefined, modelName: string | null | undefined): string {
  const name = (deviceName ?? '').trim() || (modelName ?? '').trim() || 'Phone';
  return name.slice(0, 80);
}
