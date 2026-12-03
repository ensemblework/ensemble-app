/**
 * Where the app talks to. One backend serves both Ensemble and Ensemble Node:
 * the hub API on the home server (`api.ensemblework.com`, via Cloudflare Tunnel).
 *
 * Set these in `.env.local` (never committed). See `.env.example`.
 */
export const config = {
  /** Hub API base URL. Node routes live under `/api/node/*` on the same API. */
  apiUrl: (process.env.EXPO_PUBLIC_ENSEMBLE_API ?? 'https://api.ensemblework.com').replace(/\/$/, ''),
  /** Web app, used for links out and for the web sign-in hand-off. */
  webUrl: (process.env.EXPO_PUBLIC_ENSEMBLE_WEB ?? 'https://app.ensemblework.com').replace(/\/$/, ''),
  /**
   * Mock mode: screens read the fixtures in `src/mocks` and nothing calls the
   * API. On by default so the app runs with no account or server.
   */
  useMocks: process.env.EXPO_PUBLIC_USE_MOCKS !== '0',
} as const;
