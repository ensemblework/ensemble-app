/**
 * Settings › Handwriting mock data: what `GET /api/auth/me` (the switch) and `/api/drawings/style` return, kept in
 * memory so the screen can switch it, save, learn and delete as against the API. Starts switched on, with nothing
 * taught yet and a diagram habit learned.
 */
import type { HandwritingView, Learning } from '@/api/hub/handwriting';
import { defaultStyleProfile, type StyleProfile } from '@/vendor/drawing';

const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 11, day, hour)).toISOString();

const state: { consent: boolean; profile: StyleProfile | null; version: number; learning: Learning } = {
  consent: true,
  profile: null,
  version: 0,
  learning: { last: null, after: null, learned: [], attempt: null, running: false, diagrams: { at: at(9), read: 3, changed: ['direction'] } },
};

function view(): HandwritingView {
  const glyphCount = state.profile ? Object.keys(state.profile.glyphs).length : 0;
  return { profile: state.profile, version: state.version, glyphCount, updatedAt: state.profile ? new Date().toISOString() : null, learning: { ...state.learning } };
}

export const mockHandwriting = {
  get consent() {
    return state.consent;
  },
  view,
  async setConsent(on: boolean) {
    state.consent = on;
    if (!on) {
      state.profile = null;
      state.version = 0;
    }
    return on;
  },
  async save(profile: StyleProfile, version: number): Promise<HandwritingView> {
    if (version !== state.version) throw Object.assign(new Error('Your handwriting changed somewhere else. Reload to see it.'), { status: 409 });
    state.profile = profile;
    state.version += 1;
    return view();
  },
  async remove() {
    state.profile = null;
    state.version = 0;
  },
  async learn() {
    const startedAt = new Date().toISOString();
    state.learning = { ...state.learning, running: true };
    // A pass that finds nothing new, a moment later.
    setTimeout(() => {
      state.learning = { ...state.learning, running: false, attempt: { status: 'nothing', at: new Date().toISOString() } };
    }, 1_500);
    return { ...view(), startedAt };
  },
};

/** A profile with the default habits and a diagram habit learned, for the screen's first look. */
export function mockProfileWithHabits(): StyleProfile {
  const base = defaultStyleProfile();
  return { ...base, diagram: { ...base.diagram, direction: 'right', learned: ['direction'] } };
}
