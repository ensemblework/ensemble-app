import { meOf, ShellSchema, type Shell } from './shell';

const base: Shell = { needsMe: 0, user: { id: 'u1', email: 'akash.sharma@example.com', name: 'Akash Sharma' } };

describe('meOf', () => {
  it('is null until the shell loads', () => {
    expect(meOf(undefined)).toBeNull();
  });

  it('gives the picture and two-letter initials', () => {
    expect(meOf({ ...base, user: { ...base.user, avatar: 'dots.3.teal.hills' } })).toEqual({ name: 'Akash Sharma', email: 'akash.sharma@example.com', avatar: 'dots.3.teal.hills', initials: 'AS' });
  });

  it('falls back to the email, then to A', () => {
    expect(meOf({ ...base, user: { ...base.user, name: '' } })?.initials).toBe('AS');
    expect(meOf({ ...base, user: { ...base.user, name: '', email: '' } })?.initials).toBe('A');
    expect(meOf(base)?.avatar).toBeNull();
  });
});

describe('ShellSchema', () => {
  it('accepts a user with no avatar, a null one or a picture id', () => {
    expect(ShellSchema.safeParse({ needsMe: 1, user: { id: 'u', email: 'e', name: 'n' } }).success).toBe(true);
    expect(ShellSchema.safeParse({ needsMe: 1, user: { id: 'u', email: 'e', name: 'n', avatar: null } }).success).toBe(true);
    expect(ShellSchema.parse({ needsMe: 1, user: { id: 'u', email: 'e', name: 'n', avatar: 'dots.1.blue.none' } }).user.avatar).toBe('dots.1.blue.none');
  });
});
