import type { Bootstrap } from '@/api/node/bootstrap';

/** Node chats as drawn in design/04-node/01-chats.png. Avatars use the Node face system. */
export const mockBootstrap: Bootstrap = {
  nodes: [
    { id: 'n1', slug: 'researcher', name: 'Researcher', role: 'researcher', avatar: { shape: 'bloom', color: '#E8A3B5', eyes: 'dot' } },
    { id: 'n2', slug: 'steam-buy', name: 'steam-buy', role: 'assistant', avatar: { shape: 'spark', color: '#E07A5F', eyes: 'dot' } },
    { id: 'n3', slug: 'swe-1', name: 'SWE-1', role: 'software developer', avatar: { shape: 'hex', color: '#81B29A', eyes: 'dot' } },
  ],
  rooms: [
    { id: 'r1', kind: 'dm', title: 'Researcher' },
    { id: 'r2', kind: 'dm', title: 'steam-buy' },
    { id: 'r3', kind: 'crew', title: 'EnsembleWork' },
  ],
};
