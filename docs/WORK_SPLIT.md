# Work split (parallel building)

How several agent sessions build the app at the same time without stepping on each other. Each **area** below is built by one session on its own branch and lands as its own pull request to `main`.

## Areas and the files each one owns

| Area | Screens (see SCREENS.md) | Owns |
| --- | --- | --- |
| **Today + Needs me** | Today (all sections), Needs me list, detail, all-clear | `src/app/(tabs)/today/**`, `src/app/needs-me/**`, `src/screens/today/**`, `src/screens/needs-me/**`, `src/api/hub/{today*,decisions*,shell*}.ts`, `src/mocks/{today,needs-me}.ts` |
| **Agents** | Agents home, thread (live, finished), Changes review, terminal, New thread | `src/app/(tabs)/agents/**`, `src/app/new-thread.tsx`, `src/screens/agents/**`, `src/api/hub/{threads,devices,code}*.ts`, `src/mocks/agents.ts` |
| **Node chats** | Chats, Search, node chat, crew chat (streaming, tools, files, menus, reply) | `src/app/(tabs)/node/{index,search,[roomId]}.tsx`, `src/screens/node-chats/**`, `src/api/node/{bootstrap,messages,search,frames}*.ts`, `src/mocks/node.ts` |
| **Node create + profiles** | Create (Node, Crew), node profile, crew profile, edit, members | `src/app/create/**`, `src/app/(tabs)/node/{node-profile,crew}/**`, `src/screens/node-create/**`, `src/screens/node-profiles/**`, `src/api/node/{nodes,crews}*.ts`, `src/mocks/node-create.ts` |
| **Pages & Boards** | Pages list, page (editor), board | `src/app/(tabs)/pages/**`, `src/screens/pages/**`, `src/dom/**` (the TipTap DOM component), `src/api/hub/{pages,boards,labels}*.ts`, `src/mocks/pages.ts` |
| **More + Settings + account** | More, Runs, Routines, Metrics, Weekly recap, Files, file viewer, Settings, account sheet, sign-in (phone flow), sign-out, pair a computer | `src/app/(tabs)/more/**`, `src/app/{settings,account,sign-in}.tsx`, `src/app/file/**`, `src/screens/{more,settings,account,sign-in}/**`, `src/auth/**`, `src/api/hub/{runs,routines,metrics,recap,documents,settings}*.ts`, `src/mocks/{more,settings}.ts` |

## Shared files: small, additive edits only

- `src/components/*`: the design system. Fix a bug or add a prop if you must; don't restyle. A **new** shared component gets a new file. If it might clash with another area, keep it in your own `src/screens/<area>/` folder first.
- `src/components/icon.tsx`: add icon names only at the end of the map, under a `// <area>` comment.
- `src/api/live-events.ts` and `src/api/events/*`: add your events in your area's own file.
- `src/theme/*`: add a token only if the mockup needs one that doesn't exist; never change existing values.
- `docs/SCREENS.md`: change only your area's rows.
- `package.json`: new libraries only with `npx expo install`, and only if they run in Expo Go.

Before opening the PR: `git fetch origin && git rebase origin/main`, fix conflicts, run the checks again.

## Memory: use the gate for every heavy command

This machine also runs the production Ensemble API. Wrap heavy commands with `/home/akash/codes/ensemble-app-heavy.sh`:

```bash
/home/akash/codes/ensemble-app-heavy.sh job pnpm check
```

```bash
/home/akash/codes/ensemble-app-heavy.sh job npx expo export --platform ios --platform android --output-dir /tmp/<area>-export
```

```bash
/home/akash/codes/ensemble-app-heavy.sh web npx expo start --web --port <your port>
```

Stop the web server as soon as the screenshots are taken. Never run more than one dev server per session.

| Area | Web preview port |
| --- | --- |
| Today + Needs me | 8101 |
| Agents | 8102 |
| Node chats | 8103 |
| Node create + profiles | 8104 |
| Pages & Boards | 8105 |
| More + Settings + account | 8106 |

## Checking work

- `pnpm check` (through the gate) must pass.
- `npx expo export` for iOS and Android must bundle (through the gate).
- Screenshots of every screen you built, in `pnpm web` at 393 × 852, compared side by side with the design PNG. Attach them to the PR (or save under `/tmp` and describe them). Web is only a rough look; say so.
- The app must still run in Expo Go: no new native modules.
- Mock mode (`EXPO_PUBLIC_USE_MOCKS=1`) shows every screen fully; real mode calls the API through `src/api` hooks.
