import type { Device } from './devices';
import { defaultComputer, defaultRunProfile, handOffInput, handOffProblem, quickRunProfile, type RunProfile } from './handoff';

const home: Device = { id: '11111111-1111-4111-8111-111111111111', name: 'HomeServer', online: true, lastSeenAt: null, createdAt: '2026-01-01T00:00:00.000Z', folders: ['ensemble'] };
const mac: Device = { id: '22222222-2222-4222-8222-222222222222', name: 'MacBook', online: false, lastSeenAt: null, createdAt: '2026-01-01T00:00:00.000Z', folders: [] };
const TASK = '33333333-3333-4333-8333-333333333333';

const quick = quickRunProfile({ defaultExecution: 'direct', sandboxNetwork: true });
const saved = (fields: Partial<RunProfile>): RunProfile => ({ ...quick, id: 'p1', name: 'Mine', ...fields });

describe('hand off to an agent', () => {
  it('uses the default profile, else the first saved, else Quick', () => {
    expect(defaultRunProfile({ runProfiles: [], defaultRunProfileId: null, orchestration: {} }).name).toBe('Quick');
    const a = saved({ id: 'a', name: 'A' });
    const b = saved({ id: 'b', name: 'B' });
    expect(defaultRunProfile({ runProfiles: [a, b], defaultRunProfileId: 'b', orchestration: {} }).name).toBe('B');
    expect(defaultRunProfile({ runProfiles: [a, b], defaultRunProfileId: null, orchestration: {} }).name).toBe('A');
  });

  it("goes to the profile's computer, else an online one", () => {
    expect(defaultComputer(quick, [mac, home])?.name).toBe('HomeServer');
    expect(defaultComputer(saved({ deviceId: mac.id }), [mac, home])?.name).toBe('MacBook');
    // The profile's computer was unpaired: another one, which the person can change.
    expect(defaultComputer(saved({ deviceId: 'gone' }), [mac, home])?.name).toBe('HomeServer');
    expect(defaultComputer(quick, [])).toBeNull();
  });

  it('always names the paired computer, which the server needs to run it there', () => {
    const body = handOffInput(TASK, quick, { computer: home });
    expect(body).toMatchObject({ taskId: TASK, engine: 'ensemble', deviceId: home.id, useCredentials: false, mode: 'review', delivery: 'push', branchMode: 'as-is', markDone: true, network: true, sandbox: false });
    expect(body).not.toHaveProperty('place');
  });

  it("sends the profile's agent and model, or the agent picked here with its own default", () => {
    const profile = saved({ engine: 'codex', model: 'gpt-6.1-terra', effort: 'high' });
    expect(handOffInput(TASK, profile, { computer: home })).toMatchObject({ engine: 'codex', model: 'gpt-6.1-terra', reasoningEffort: 'high' });
    const picked = handOffInput(TASK, profile, { computer: home, engine: 'claude-code' });
    expect(picked).toMatchObject({ engine: 'claude-code' });
    expect(picked).not.toHaveProperty('model');
    expect(picked).not.toHaveProperty('reasoningEffort');
  });

  it("keeps the profile's folder and credentials only on its own computer", () => {
    const profile = saved({ deviceId: home.id, place: { kind: 'folder', label: 'ensemble' }, useCredentials: true });
    expect(handOffInput(TASK, profile, { computer: home })).toMatchObject({ place: { kind: 'folder', label: 'ensemble' }, useCredentials: true });
    const elsewhere = handOffInput(TASK, profile, { computer: mac });
    expect(elsewhere).not.toHaveProperty('place');
    expect(elsewhere).toHaveProperty('useCredentials', false);
  });

  it('says why it cannot run', () => {
    expect(handOffProblem(saved({ deviceId: 'gone' }), [], null)).toMatch(/no longer paired/);
    expect(handOffProblem(saved({ deviceId: 'gone' }), [home], home)).toBeNull();
    expect(handOffProblem(saved({ place: { kind: 'folder', label: 'ensemble', path: '/srv/ensemble' } }), [home], home)).toMatch(/not on a paired computer/);
    expect(handOffProblem(saved({ engine: 'codex' }), [], null)).toMatch(/Pair a computer/);
    expect(handOffProblem(saved({ deviceId: home.id, place: { kind: 'folder', label: 'other' } }), [home], home)).toMatch(/no longer shares/);
    expect(handOffProblem(quick, [home], home)).toBeNull();
  });
});
