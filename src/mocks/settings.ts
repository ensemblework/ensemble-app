/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Settings and account:
 * Settings, the account sheet, sign-in, sign-out and Pair a computer, copied
 * from design/07-settings. The codes use the real alphabets but are examples,
 * not live codes, and there is no key here.
 * Owned by the More + Settings + account area (docs/WORK_SPLIT.md).
 */
import type { PairingCode } from '@/api/hub/pairing';
import type { SettingsResponse } from '@/api/hub/settings';
import type { DeviceCode, SignedInAccount } from '@/auth/device-flow';

export const mockSettings: SettingsResponse = {
  settings: {
    appearance: { theme: 'dark' },
    quietHours: { enabled: true, from: '23:00', until: '07:00' },
    assistant: { model: 'gpt-6.1-sol', reasoningEffort: 'medium' },
    orchestration: { runWithoutAsking: false },
  },
  connectors: [
    { id: 'github', label: 'GitHub', configured: true },
    { id: 'google', label: 'Google', configured: true },
    { id: 'notion', label: 'Notion', configured: false },
  ],
};

/** `POST /api/devices/pair`; the screen gives it a fresh 10-minute expiry. */
export const mockPairing: PairingCode = { code: 'K7NP4H2Q', expiresAt: '2026-12-04T10:10:00.000Z' };

/** `POST /api/cli/auth/start`. Polls every 2 s in mock mode so the flow can be stepped through quickly. */
export const mockDeviceCode: DeviceCode = {
  deviceCode: 'mock-device-code',
  userCode: 'BCDF-GHJK',
  verificationUri: 'https://app.ensemblework.com/link',
  verificationUriComplete: 'https://app.ensemblework.com/link',
  expiresIn: 600,
  interval: 2,
};

export const mockSignedInAccount: SignedInAccount = { name: 'Akash Sharma', email: 'akash@example.com' };
