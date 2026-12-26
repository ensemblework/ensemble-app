import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { TEAM_OFF, type TeamChoice } from '@/api/hub/roles-model';

/**
 * The team New thread started with last (saved on this phone): the next new thread starts with it,
 * as the web's new threads start with their project's team. Off until a team is picked.
 */
type TeamMemory = {
  last: TeamChoice;
  remember: (team: TeamChoice) => void;
};

export const useTeamMemory = create<TeamMemory>()(
  persist(
    (set) => ({
      last: TEAM_OFF,
      remember: (team) => set({ last: { on: team.on, roleIds: [...team.roleIds] } }),
    }),
    { name: 'ensemble.agents.last-team', storage: createJSONStorage(() => Storage), version: 1 },
  ),
);
