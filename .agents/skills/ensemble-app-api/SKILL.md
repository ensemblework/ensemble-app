---
name: ensemble-app-api
description: Add or change how the Ensemble phone app talks to the hub API (Ensemble /api/* and Ensemble Node /api/node/*) - a new endpoint, query hook, mutation, live-event refresh, or mock fixture. Use whenever a screen needs data or an action, or an API response shape changes.
---

# Add an API call in ensemble-app

The app has one backend: the hub API in `ensemblework/ensemble` (`apps/hub-api`). Ensemble routes are `/api/*`, Node routes `/api/node/*`. There is no backend in this repo.

## 1. Find the endpoint on the server

- Start from `docs/SYSTEM_DESIGN.md` section 8 (feature → endpoints) and `docs/SCREENS.md`.
- Confirm it in the server code: `apps/hub-api/src/routes/*.ts`, `src/node/*.ts`, `src/devices/*.ts` (all routes: `apps/hub-api/scripts/route-inventory.json`). If you can't see that repo, use the GitHub copy of `ensemblework/ensemble`.
- Response types to copy fields from: `packages/shared-types/src/` (ensemble) and `apps/node-web/lib/types.ts` (ensemble-node). **Copy** the fields; don't import those packages.
- If the route refuses bearer keys (browser session only) or doesn't exist, stop: it is a server change (S1 to S5 in SYSTEM_DESIGN.md section 13).

## 2. Write the module

One file per area: `src/api/hub/<area>.ts` or `src/api/node/<area>.ts`. Follow `src/api/hub/decisions.ts`:

```ts
export const ThingSchema = z.object({ id: z.string(), title: z.string() }).loose(); // only fields the app reads
export type Thing = z.infer<typeof ThingSchema>;

export const thingKeys = {
  all: ['things'] as const,
  detail: (id: string) => [...thingKeys.all, id] as const,
};

export function useThing(id: string) {
  return useQuery({
    queryKey: thingKeys.detail(id),
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockThing) : apiFetch(`/api/things/${id}`, { schema: ThingSchema, signal }),
  });
}

export function useRenameThing() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => apiFetch(`/api/things/${id}`, { method: 'PATCH', body: { title } }),
    onSettled: () => client.invalidateQueries({ queryKey: thingKeys.all }),
  });
}
```

Rules:

- `apiFetch` adds the bearer key, parses `{error, code}` into `ApiError`, and validates with the schema. Never call `fetch` elsewhere.
- Schema: `.loose()`, and only the fields the screen uses. Nullable where the server can send `null`.
- Query keys come from the module's key factory; never inline arrays in screens.
- Mutations invalidate the keys they affect. Use optimistic updates only for chat sends (with `clientId`) and simple toggles.
- Guarded saves: records with `_base` answer `409 SAVE_CONFLICT`; pages send the `revision` they loaded and answer a plain 409. Either way keep the user's draft and offer reload (`src/api/hub/pages-draft.ts`).

## 3. Mock it

Add a fixture to your area's mock file (`src/mocks/…`; docs/WORK_SPLIT.md lists which, for example Node chats uses `node.ts`) with values from the mockup, typed with the module's type. No emoji icons in fixtures. Mock mode is on only when `EXPO_PUBLIC_USE_MOCKS=1` (Expo Go with no account). It is off otherwise. Screens must still work from the fixtures.

## 4. Live refresh

If a server-sent event changes this data, add it to your area's map in `src/api/events/<area>.ts` (`hub` for `/api/events`, `node` for `/api/node/events`); `src/api/live-events.ts` merges the areas into `HUB_EVENTS` and `NODE_EVENTS`. Event names: SYSTEM_DESIGN.md section 6. Streaming Node replies (`node.frame`) patch the in-progress message in the cache instead of invalidating.

## 5. Test

- Pure transforms (formatting, merging frames, diff parsing) get a `*.test.ts` beside them.
- `pnpm check`.
- With a real key (mock mode left off), check the call once against the API and say so in the PR, or say you couldn't.
