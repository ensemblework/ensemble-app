import type { Bootstrap, NodeActivity, NodeRoom, RoomMember } from '@/api/node/bootstrap';
import type { NodeMessage } from '@/api/node/messages-schema';
import type { SearchResult } from '@/api/node/search';

/**
 * Node chats as drawn in design/04-node (01 to 10 and 15): Researcher,
 * steam-buy, Flight-booking, browse-amazon, the EnsembleWork crew, and nodes
 * with no messages yet. Avatars use the Node face system. Times have no
 * offset, so they read as drawn in any time zone.
 */

const ME = 'me';

const face = (shape: string, color: string, eyes = 'dot') => ({ shape, color, eyes });

const NODES = {
  researcher: { id: 'n1', slug: 'researcher', name: 'Researcher', role: 'researcher', avatar: face('bloom', '#E8A3B5') },
  steam: { id: 'n2', slug: 'steam-buy', name: 'steam-buy', role: 'shopper', avatar: face('spark', '#E07A5F') },
  flight: { id: 'n5', slug: 'flight-booking', name: 'Flight-booking', role: 'travel', avatar: face('pebble', '#B39DDB', 'sleepy') },
  amazon: { id: 'n4', slug: 'browse-amazon', name: 'browse-amazon', role: 'shopper', avatar: face('spark', '#E07A5F') },
  techlead: { id: 'n6', slug: 'techlead', name: 'TechLead', role: 'techlead', avatar: face('spark', '#E07A5F') },
  swe1: { id: 'n3', slug: 'swe-1', name: 'SWE-1', role: 'software developer', avatar: face('hex', '#81B29A') },
  swe2: { id: 'n7', slug: 'swe-2', name: 'SWE-2', role: 'software developer', avatar: face('pebble', '#B39DDB', 'sleepy') },
  docs: { id: 'n8', slug: 'docs', name: 'Docs', role: 'technical writer', avatar: face('compass', '#F2CC8F') },
  issues: { id: 'n9', slug: 'issue-maintainer', name: 'issue-maintainer', role: 'issue triage', avatar: face('hex', '#D7B56F') },
} as const;

type MockNode = (typeof NODES)[keyof typeof NODES];

const meMember: RoomMember = { id: 'm-me', kind: 'person', handle: 'akash', name: 'Akash sharma', me: true };
const nodeMember = (node: MockNode, lead = false): RoomMember => ({ id: `m-${node.id}`, kind: 'node', handle: node.slug, lead, node: { ...node, status: 'active' } });

let seq = 0;
function message(roomId: string, at: string, fields: Partial<NodeMessage> & Pick<NodeMessage, 'body'>): NodeMessage {
  seq += 1;
  return {
    id: `msg-${roomId}-${seq}`,
    roomId,
    seq,
    authorKind: 'human',
    authorAccountId: ME,
    authorNodeId: null,
    kind: 'text',
    data: {},
    private: false,
    clientId: null,
    createdAt: at,
    ...fields,
  };
}
const fromNode = (node: MockNode, roomId: string, at: string, body: string, data: Record<string, unknown> = {}, kind = 'text') =>
  message(roomId, at, { authorKind: 'node', authorNodeId: node.id, body, data, kind });
const fromMe = (roomId: string, at: string, body: string, data: Record<string, unknown> = {}) => message(roomId, at, { body, data });

const tool = (id: string, name: string, summary: string, state = 'ok') => ({ id, name, state, summary });

const RESEARCH_TOOLS = [
  tool('t1', 'Deep research', 'Read 2 sources on “Find research papers and authoritative surveys”'),
  tool('t2', 'Deep research', 'Read 2 sources on “Find research papers and authoritative surveys”'),
  tool('t3', 'Search papers', '6 papers, by relevance.'),
  tool('t4', 'Search papers', 'No papers found. Try other words, or fewer.'),
  tool('t5', 'Search papers', '2 papers, by relevance.'),
  tool('t6', 'Search papers', '1 paper, by relevance.'),
  tool('t7', 'Save file', 'Saved “Lewis_et_al_2020_Retrieval-Augmented_Generation.pdf” (375 KB) to Ensemble Files.'),
  tool('t8', 'Save file', 'Saved “Karpukhin_et_al_2020_DPR.pdf” (409 KB) to Ensemble Files.'),
  tool('t9', 'Save file', 'Saved “Guu_et_al_2020_REALM.pdf” (409 KB) to Ensemble Files.'),
  tool('t10', 'Save file', 'Saved “Feng_et_al_2020_CodeBERT.pdf” (1.3 MB) to Ensemble Files.'),
  tool('t11', 'Save file', 'Saved “Guo_et_al_2020_GraphCodeBERT.pdf” (1.2 MB) to Ensemble Files.'),
  tool('t12', 'Save file', 'Saved “Zeng_et_al_2024_RAG_privacy.pdf” (603 KB) to Ensemble Files.'),
  tool('t13', 'Search papers', '3 papers, by relevance.'),
  tool('t14', 'Read page', 'arxiv.org/abs/2005.11401'),
  tool('t15', 'Read page', 'arxiv.org/abs/2004.04906'),
  tool('t16', 'Search papers', '4 papers, by relevance.'),
];

const pdf = (id: string, name: string, size: number) => ({ id, name, kind: 'pdf', size });

/** Ids match Node create's fixtures (`src/mocks/node-create.ts`), so a profile opened from a chat finds its node or crew. */
const ROOM = { researcher: 'r1', steam: 'r2', crew: 'r3', amazon: 'r4', flight: 'r5', techlead: 'r6', swe1: 'r7', swe2: 'r8', docs: 'r9', issues: 'r10' } as const;

const researcherMessages: NodeMessage[] = [
  fromMe(ROOM.researcher, '2026-11-30T15:49:00', 'hi can get me the papers related to the knowledge base usage for coding agents ? -- its a ML research/websearch task'),
  fromNode(
    NODES.researcher,
    ROOM.researcher,
    '2026-11-30T16:02:00',
    [
      'Partial — I collected the core retrieval papers that directly show how external knowledge indexes are used with generation (useful for coding agents), but I could not complete a broader grab of code-specific grounding papers.',
      '',
      '#### What I found and saved here (evidence)',
      '',
      '- Retrieval-Augmented Generation (RAG). Lewis et al., NeurIPS 2020. Link: [arxiv.org/abs/2005.11401](https://arxiv.org/abs/2005.11401) (I read the arXiv page.)',
      '- Dense Passage Retrieval (DPR). Karpukhin et al., EMNLP 2020. Link: [arxiv.org/abs/2004.04906](https://arxiv.org/abs/2004.04906)',
    ].join('\n'),
    { turnId: 'turn-r1', tools: RESEARCH_TOOLS.slice(0, 6) },
  ),
  fromMe(ROOM.researcher, '2026-11-30T16:20:00', 'Yes, fetch the PDFs for the core items and save them to my Files.'),
  fromNode(
    NODES.researcher,
    ROOM.researcher,
    '2026-11-30T16:31:00',
    [
      'Done — I fetched PDFs for the core items I listed and saved them into your Ensemble Files. Each saved file is below.',
      '',
      '#### What I could not finish and why',
      '',
      'Some paper index searches hit rate limits, so I stopped re-querying.',
      '',
      '**Which do you want next?**',
      '',
      '- Continue the search and save more papers',
      '- Make an annotated bibliography saved as markdown in Files',
    ].join('\n'),
    {
      turnId: 'turn-r2',
      tools: RESEARCH_TOOLS,
      files: [
        pdf('f-lewis', 'Lewis_et_al_2020_Retrieval-Augmented_Generation.pdf', 384_000),
        pdf('f-dpr', 'Karpukhin_et_al_2020_DPR.pdf', 418_800),
        pdf('f-realm', 'Guu_et_al_2020_REALM.pdf', 418_800),
        pdf('f-codebert', 'Feng_et_al_2020_CodeBERT.pdf', 1_363_000),
        pdf('f-graphcodebert', 'Guo_et_al_2020_GraphCodeBERT.pdf', 1_258_000),
      ],
    },
  ),
];

const steamMessages: NodeMessage[] = [
  fromMe(ROOM.steam, '2026-12-01T09:12:00', 'Is the Hades sale still on? Buy it if it is under ₹600.'),
  fromNode(NODES.steam, ROOM.steam, '2026-12-01T09:14:00', 'I checked: only the Hades store tab is open and nothing is in the cart yet. The sale price is ₹549. Shall I add it to the cart?', { turnId: 'turn-s1', tools: [tool('s1', 'Open tab', 'store.steampowered.com/app/1145360'), tool('s2', 'Read page', 'Hades: ₹549, sale ends 6 Dec')] }),
];

/**
 * An earlier, long Flight-booking conversation (long replies with headings,
 * lists, links and tools), to check that a long chat scrolls without rows
 * moving or overlapping, and that nothing runs past the screen's edge.
 */
const flightEarlier: NodeMessage[] = [
  fromMe(ROOM.flight, '2026-11-29T13:02:00', 'Check flight prices for Bengaluru to Delhi on 4 December on every site with offers for my Axis My Zone card. Do not pay for anything.'),
  fromNode(
    NODES.flight,
    ROOM.flight,
    '2026-11-29T13:04:00',
    [
      'Here is how I will check it. A few things to know first:',
      '',
      '- I will not pay. I stop at the payment page and read only the final amount the site shows.',
      '- Card offers (Axis Bank / Visa) often show only after I choose the card type, or after I type the first 6 digits (BIN) of the card. I won’t enter full card details.',
      '- UPI offers usually show as a coupon you apply. I can apply it and read the price.',
      '- Some sites may show a human check or block my automated browser. Then I’ll show you that check on a card, or skip that site and tell you.',
      '- Dummy passenger details are fine for the price check, but some sites may want a real name, phone or email before the payment page. I’d use your name and email only if you say so.',
      '',
      '**Order I’d check:** Cleartrip, MakeMyTrip, Goibibo, ixigo, then Flipkart and Amazon, plus the Air India and IndiGo sites for comparison. I’ll report a table of final price per site, the offer used, and screenshots.',
      '',
      'Should I start without logins? Tell me if you’d like me to use your name and email at traveller details, and which flight to price: Air India 4 Dec 1:00 PM, or 3 Dec 6:00 AM.',
    ].join('\n'),
    { turnId: 'turn-f0' },
  ),
  message(ROOM.flight, '2026-11-29T13:29:00', { id: 'msg-flight-go', body: 'sure, please go ahead I can give you only first 6 digits of my card (right now not full)' }),
  fromNode(
    NODES.flight,
    ROOM.flight,
    '2026-11-29T13:30:00',
    [
      'I checked Cleartrip fully. I couldn’t read MakeMyTrip, and ixigo failed. I didn’t get as far as a payment page on any site, and I paid for nothing.',
      '',
      '#### Cleartrip, 4 Dec, Air India 1:00 PM → 3:55 PM (AI-2486)',
      '',
      '- Its list page shows about ₹10,338 for the Air India flight, about ₹310 more than Google Flights’ ₹10,028.',
      '- Cleartrip’s cheapest nonstop that day is Akasa at ₹9,870, but it leaves at 9:40 PM.',
      '- Cleartrip’s listed card offers are for Flipkart Axis (CTFKAXIS) and HSBC; neither is your card.',
      '- The Flipkart Axis offer won’t apply to your card. The page: https://www.cleartrip.com/offers/india/flipkart-axis-bank-credit-card-flight-offer-terms-and-conditions',
      '',
      '#### Other sites',
      '',
      '- **MakeMyTrip:** it refused my browser, so I got no prices. `ERR_HTTP2_PROTOCOL_ERROR` on https://www.makemytrip.com/flight/search?itinerary=BLR-DEL-04/12/2026&tripType=O&paxType=A-1_C-0_I-0',
      '- **ixigo:** the results page errored. I haven’t retried it.',
      '- **Goibibo, Flipkart, Amazon:** not checked yet. Flipkart and Amazon list the same airlines through their travel partners.',
      '',
      '| Site | Fare | Offer |',
      '| --- | --- | --- |',
      '| Google Flights | ₹10,028 | none |',
      '| Cleartrip | ₹10,338 | not for your card |',
      '',
      '**Where this leaves you:** the Google Flights fare of ₹10,028 for the Air India 1:00 PM flight is still the best price I’ve seen. Cleartrip looks about ₹300 higher for it, with no discount for your card.',
      '',
      'Your Axis My Zone card is the one to try at checkout. Give me its first 6 digits and I’ll test them on Goibibo, ixigo and the Air India site, if you want me to keep going.',
    ].join('\n'),
    {
      turnId: 'turn-f00',
      tools: [
        tool('fb1', 'browser_open', 'cleartrip.com'),
        tool('fb2', 'browser_open', 'makemytrip.com', 'failed'),
        tool('fb3', 'Read page', 'Cleartrip results, 4 Dec'),
        tool('fb4', 'Screenshot', 'cleartrip-ai2486.png'),
      ],
    },
  ),
  fromMe(ROOM.flight, '2026-11-29T13:31:00', 'ok wait, try https://www.airindia.com/in/en/book/flight-search.html?from=BLR&to=DEL&date=2026-12-04&adults=1&class=economy&promo=AXISMYZONE first'),
  fromNode(NODES.flight, ROOM.flight, '2026-11-29T13:36:00', 'The Air India site shows ₹10,112 for AI-2486 with no card offer before the payment page. I stopped there, as you asked.', { turnId: 'turn-f01', tools: [tool('fb5', 'browser_open', 'airindia.com'), tool('fb6', 'Read page', 'AI-2486 · ₹10,112')] }),
];

const flightMessages: NodeMessage[] = [
  fromMe(ROOM.flight, '2026-11-30T17:40:00', 'Find the cheapest nonstop from Bengaluru to Delhi on 12 December, one way.'),
  fromNode(NODES.flight, ROOM.flight, '2026-11-30T17:52:00', 'Cheapest Air India or IndiGo nonstops, one way, are below. Which should I hold?\n\n- IndiGo 6E 2131 · 06:10 · ₹5,412\n- Air India AI 804 · 08:40 · ₹5,890', { turnId: 'turn-f1' }),
  fromNode(NODES.flight, ROOM.flight, '2026-11-30T17:53:00', 'Hold a seat on IndiGo 6E 2131 with your saved details', { type: 'tools', status: 'pending' }, 'approval'),
];

const amazonLogin = (): NodeMessage =>
  message(ROOM.amazon, '2026-11-22T11:12:00', {
    id: 'card-amazon-login',
    authorKind: 'node',
    authorNodeId: NODES.amazon.id,
    kind: 'approval',
    body: '@browse-amazon needs you to sign in to amazon.in',
    data: { type: 'login', status: 'pending', origin: 'https://www.amazon.in/ap/signin', computer: 'Akash’s-HomeServer' },
    private: true,
  });

const amazonMessages: NodeMessage[] = [
  fromMe(ROOM.amazon, '2026-11-22T11:02:00', 'Compare the print editions of the three papers on Amazon and send me screenshots.'),
  fromNode(NODES.amazon, ROOM.amazon, '2026-11-22T11:05:00', 'Open amazon.in and read the product pages', { type: 'tools', status: 'approved' }, 'approval'),
  fromNode(NODES.amazon, ROOM.amazon, '2026-11-22T11:09:00', 'Approvals are in. Capturing price screenshots for the papers now.', {
    turnId: 'turn-a1',
    files: [
      { id: 'img-1', name: 'amazon-realm.png', kind: 'image', size: 284_000 },
      { id: 'img-2', name: 'amazon-dpr.png', kind: 'image', size: 301_000 },
      { id: 'img-3', name: 'amazon-rag.png', kind: 'image', size: 296_000 },
      { id: 'img-4', name: 'amazon-cart.png', kind: 'image', size: 190_000 },
    ],
  }),
  amazonLogin(),
];

const crewMessages: NodeMessage[] = [
  fromNode(NODES.techlead, ROOM.crew, '2026-11-26T14:30:00', 'list_issues from io.github.github/github-mcp-server · Once', { type: 'tools', status: 'approved', calls: [{ name: 'list_issues' }] }, 'approval'),
  fromNode(
    NODES.techlead,
    ROOM.crew,
    '2026-11-26T14:30:30',
    [
      '- **Issues:** done. @issue-maintainer opened [#334](https://github.com/ensemblework/ensemble/issues/334) and [#335](https://github.com/ensemblework/ensemble/issues/335).',
      '- **SWE-2 (#322):** Copilot session running on Akash’s-HomeServer. No PR yet.',
      '- **SWE-1 (#334):** retry starts when this turn ends.',
      '- **My reviews and** @docs: waiting on the two builds.',
      '',
      'Should I stop the old SWE-1 job still queued on #334?',
    ].join('\n'),
    {
      turnId: 'turn-c1',
      tools: [
        tool('c1', 'List agent options', 'Claude Code, Codex, Copilot'),
        tool('c2', 'List activity', '4 plans running'),
        tool('c3', 'Plan review', 'Waiting on 2 builds'),
        tool('c4', 'Read issue', '#334 Retry the import job'),
        tool('c5', 'Start session', 'The computer did not answer.', 'failed'),
      ],
    },
  ),
  fromMe(ROOM.crew, '2026-11-26T14:44:00', 'Stop everything'),
  message(ROOM.crew, '2026-11-26T14:44:05', { authorKind: 'system', kind: 'status', body: 'Stopped 4 plans. What was already done stays.', private: true }),
];

/**
 * What waits on you in the chats, matching Needs me's fixtures (`src/mocks/needs-me.ts`): SWE-1's computer
 * question (decision `d4`), a run's permission in SWE-2's chat (decision `d5`), and a sign-in the web answers.
 */
export const MOCK_CARDS = { computer: 'card-swe1-computer', run: 'card-swe2-run', login: 'card-amazon-login' } as const;

const card = (id: string, node: MockNode, roomId: string, at: string, body: string, data: Record<string, unknown>): NodeMessage =>
  message(roomId, at, { id, authorKind: 'node', authorNodeId: node.id, kind: 'approval', body, data, private: true });

const swe1Messages: NodeMessage[] = [
  fromMe(ROOM.swe1, '2026-11-21T09:58:00', 'Fix the flaky import test in ensemble and open a PR.'),
  fromNode(NODES.swe1, ROOM.swe1, '2026-11-21T09:59:00', 'On it. I need to run the import tests on your computer first.', { turnId: 'turn-s1' }),
  card(MOCK_CARDS.computer, NODES.swe1, ROOM.swe1, '2026-11-21T09:59:30', '@swe-1 wants to run commands in ensemble on Akash’s-HomeServer', {
    type: 'computer',
    status: 'pending',
    decisionId: 'd4',
    capability: 'run',
    label: 'ensemble',
    scope: 'folder',
    deviceName: 'Akash’s-HomeServer',
    call: 'Run: pnpm test --filter import',
    options: ['Once', 'This mission', 'Always for this folder'],
  }),
];

const swe2Messages: NodeMessage[] = [
  fromMe(ROOM.swe2, '2026-11-21T09:40:00', 'Start a Copilot run to update the lockfile on the release branch.'),
  fromNode(NODES.swe2, ROOM.swe2, '2026-11-21T09:41:00', 'Started a Copilot run on Akash’s-HomeServer. It will ask before it installs anything.', { turnId: 'turn-s2' }),
  card(MOCK_CARDS.run, NODES.swe2, ROOM.swe2, '2026-11-21T09:46:00', 'GitHub Copilot wants to run a command', {
    type: 'run_decision',
    status: 'pending',
    decisionId: 'd5',
    jobId: 'job-5',
    event: 'permission',
    title: 'Run pnpm install --frozen-lockfile',
    command: 'pnpm install --frozen-lockfile',
    cwd: '~/code/ensemble',
    runTitle: 'Update the lockfile',
    options: [],
    allowCustom: false,
    agent: 'GitHub Copilot',
    computer: 'Akash’s-HomeServer',
  }),
];

/** TechLead's direct chat: a reply with steps, a table and a code block, the files its turn changed, and a turn that failed. */
const techleadMessages: NodeMessage[] = [
  fromMe(ROOM.techlead, '2026-11-20T10:02:00', 'Why is the import test flaky? Fix it if you can.'),
  fromNode(
    NODES.techlead,
    ROOM.techlead,
    '2026-11-20T10:04:00',
    [
      'The test reads the clock twice, so a run that crosses a second boundary fails. I pinned the clock and the test now passes 200 times in a row.',
      '',
      '| Run | Before | After |',
      '| --- | ---: | ---: |',
      '| Local, 200 times | 7 failed | 0 failed |',
      '| CI, 50 times | 2 failed | 0 failed |',
      '| Duration | 41 s | 39 s |',
      '',
      '```diff',
      '-  const started = Date.now();',
      '+  const started = clock.now();',
      '   await importFile(path);',
      '-  expect(Date.now() - started).toBeLessThan(1000);',
      '+  expect(clock.now() - started).toBeLessThan(1000);',
      '```',
    ].join('\n'),
    {
      turnId: 'turn-tl1',
      tools: [
        tool('tl1', 'Read', 'apps/hub-api/src/imports/import.test.ts'),
        tool('tl2', 'Bash', 'pnpm test --filter import'),
        tool('tl3', 'Edit', 'apps/hub-api/src/imports/import.test.ts'),
        tool('tl4', 'Write', 'apps/hub-api/src/imports/fake-clock.ts'),
        tool('tl5', 'Bash', 'pnpm test --filter import --repeat 200'),
        tool('tl6', 'Bash', 'pnpm lint', 'failed'),
      ],
    },
  ),
  message(ROOM.techlead, '2026-11-20T10:04:10', {
    authorKind: 'node',
    authorNodeId: NODES.techlead.id,
    kind: 'files',
    body: '',
    private: true,
    data: {
      deviceId: 'dev-mac',
      sources: [
        {
          fileId: 'f1',
          path: 'apps/hub-api/src/imports/import.test.ts',
          folder: '~/code/ensemble',
          added: 2,
          removed: 2,
          diff: '@@ -12,6 +12,6 @@\n-  const started = Date.now();\n+  const started = clock.now();\n   await importFile(path);\n-  expect(Date.now() - started).toBeLessThan(1000);\n+  expect(clock.now() - started).toBeLessThan(1000);',
        },
        { fileId: 'f2', path: 'apps/hub-api/src/imports/fake-clock.ts', folder: '~/code/ensemble', created: true, added: 18, removed: 0 },
        { fileId: 'f3', path: 'apps/hub-api/src/imports/old-timer.ts', folder: '~/code/ensemble', deleted: true, added: 0, removed: 12 },
      ],
    },
  }),
  fromMe(ROOM.techlead, '2026-11-20T10:06:00', 'Great. Now open the pull request.'),
  message(ROOM.techlead, '2026-11-20T10:06:40', {
    authorKind: 'node',
    authorNodeId: NODES.techlead.id,
    kind: 'error',
    body: 'TechLead couldn’t finish: the model did not answer.',
    private: true,
  }),
];

const MESSAGES: Record<string, NodeMessage[]> = {
  [ROOM.techlead]: techleadMessages,
  [ROOM.swe1]: swe1Messages,
  [ROOM.swe2]: swe2Messages,
  [ROOM.researcher]: researcherMessages,
  [ROOM.steam]: steamMessages,
  [ROOM.flight]: [...flightEarlier, ...flightMessages],
  [ROOM.amazon]: amazonMessages,
  [ROOM.crew]: crewMessages,
};

/** A room's messages in mock mode, oldest first. Rooms not listed have none yet (the empty chat). */
export function mockMessages(roomId: string): NodeMessage[] {
  return (MESSAGES[roomId] ?? []).slice();
}

const last = (roomId: string) => {
  const list = MESSAGES[roomId];
  return list?.length ? list[list.length - 1]! : null;
};

function dm(id: string, node: MockNode, unread = 0): NodeRoom {
  const latest = last(id);
  return {
    id,
    kind: 'dm',
    title: node.name,
    lastSeq: latest?.seq ?? 0,
    lastMessageAt: latest?.createdAt ?? null,
    leadNodeIds: [node.id],
    pinned: [],
    members: [meMember, nodeMember(node)],
    unread,
    // The list shows the last message people can read: not a card waiting in a plan.
    last: latest?.kind === 'approval' ? (MESSAGES[id]?.[MESSAGES[id]!.length - 2] ?? null) : latest,
  };
}

const crewLast = last(ROOM.crew);

export const mockBootstrap: Bootstrap = {
  me: { id: ME, name: 'Akash sharma', email: 'akash@example.com', verified: true },
  nodes: Object.values(NODES).map((node) => ({ ...node, status: 'active' })),
  rooms: [
    dm(ROOM.steam, NODES.steam),
    { ...dm(ROOM.flight, NODES.flight), pinned: ['msg-flight-go'] },
    dm(ROOM.researcher, NODES.researcher, 2),
    {
      id: ROOM.crew,
      kind: 'crew',
      title: 'EnsembleWork',
      lastSeq: crewLast?.seq ?? 0,
      lastMessageAt: crewLast?.createdAt ?? null,
      leadNodeIds: [NODES.techlead.id],
      pinned: [],
      members: [meMember, nodeMember(NODES.techlead, true), nodeMember(NODES.swe1), nodeMember(NODES.swe2), nodeMember(NODES.docs), nodeMember(NODES.issues)],
      unread: 0,
      last: crewLast,
    },
    dm(ROOM.amazon, NODES.amazon),
    dm(ROOM.swe1, NODES.swe1),
    dm(ROOM.swe2, NODES.swe2),
    dm(ROOM.docs, NODES.docs),
    dm(ROOM.issues, NODES.issues),
    dm(ROOM.techlead, NODES.techlead),
  ],
  limits: { reactions: ['👍', '❤️', '😂', '🎉', '👀', '✅', '🙏', '🔥'] },
};

/** Flight-booking's tools card (answered in Needs me too). */
export const mockFlightCard = flightMessages[2]!;

/** What waits for an answer: Flight-booking's tools, SWE-1's computer, SWE-2's run, browse-amazon's sign-in. */
export const mockActivity: NodeActivity = {
  approvals: [
    { id: mockFlightCard.id, roomId: ROOM.flight, createdAt: mockFlightCard.createdAt, data: { type: 'tools' } },
    { id: MOCK_CARDS.computer, roomId: ROOM.swe1, createdAt: swe1Messages[2]!.createdAt, data: { type: 'computer', decisionId: 'd4' } },
    { id: MOCK_CARDS.run, roomId: ROOM.swe2, createdAt: swe2Messages[2]!.createdAt, data: { type: 'run_decision', decisionId: 'd5', jobId: 'job-5' } },
    { id: MOCK_CARDS.login, roomId: ROOM.amazon, createdAt: '2026-11-22T11:12:00', data: { type: 'login' } },
  ],
  runs: [],
};

const titleOf = (roomId: string) => mockBootstrap.rooms.find((room) => room.id === roomId)?.title ?? null;

/** Every mock message as a search hit; `filterMockResults` keeps those with the query's words. */
export const mockSearchResults: SearchResult[] = Object.entries(MESSAGES)
  .flatMap(([roomId, list]) => list.filter((row) => row.kind === 'text').map((row) => ({ message: row, room: { id: roomId, title: titleOf(roomId), kind: roomId === ROOM.crew ? 'crew' : 'dm' } })))
  .sort((a, b) => b.message.createdAt.localeCompare(a.message.createdAt));

/** The reply a mock room streams back after you send: the room's node, or the crew's lead. */
export function mockReplyFor(roomId: string, text: string): { nodeId: string; text: string; tools: { name: string; summary: string }[] } | null {
  const room = mockBootstrap.rooms.find((row) => row.id === roomId);
  if (!room) return null;
  const nodeId = room.leadNodeIds[0];
  if (!nodeId) return null;
  if (roomId === ROOM.researcher) {
    return {
      nodeId,
      tools: [
        { name: 'Read file', summary: 'Lewis_et_al_2020_Retrieval-Augmented_Generation.pdf' },
        { name: 'Save file', summary: 'Saved “Annotated_bibliography.md” (6 KB) to Ensemble Files.' },
      ],
      text: [
        'Done. I wrote an annotated bibliography of the five papers and saved it as **Annotated_bibliography.md** in your Files.',
        '',
        '- **Lewis et al. 2020 (RAG):** pairs a retriever with a generator; the base pattern for grounding a coding agent in docs.',
        '- **Karpukhin et al. 2020 (DPR):** dense retrieval that beats keyword search on open questions.',
        '- **Guu et al. 2020 (REALM):** trains the retriever with the language model.',
        '',
        'Want me to add the code-specific papers next?',
      ].join('\n'),
    };
  }
  return {
    nodeId,
    tools: [{ name: 'List activity', summary: 'Nothing running' }],
    text: `On it. You said: “${text.slice(0, 80)}”. I will start now and tell you here when it is done.`,
  };
}
