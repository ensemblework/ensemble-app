import { useState } from 'react';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { AgentBubble, NodeBubble, OwnBubble } from '@/components/chat-bubble';
import { AllowCard } from '@/components/allow-card';
import { Avatar } from '@/components/avatar';
import { AgentLogo } from '@/components/agent-logo';
import { BoardCard } from '@/components/board-card';
import { CodeView } from '@/components/code-view';
import { Composer } from '@/components/composer';
import { DatePill } from '@/components/date-pill';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { FileChip } from '@/components/file-chip';
import { GlanceCard } from '@/components/glance-card';
import { HeaderCapsule } from '@/components/header-capsule';
import { ImageStack } from '@/components/image-stack';
import { LinkChip } from '@/components/link-chip';
import { ListRow } from '@/components/list-row';
import { LoadingRows } from '@/components/loading-skeleton';
import { MarkdownView } from '@/components/markdown-view';
import { MemberCluster } from '@/components/member-cluster';
import { FACE_COLORS, FACE_SHAPES, LEGACY_EYES, LEGACY_SHAPE, NodeFace } from '@/components/node-face';
import { PropertyRow } from '@/components/property-row';
import { SegmentedControl } from '@/components/segmented-control';
import { SidebarToggle, SplitPlaceholder } from '@/components/split-view';
import { StepsSummary } from '@/components/steps-summary';
import { ToolCallRow, UsedTools } from '@/components/tool-call-row';
import { traceLabel, traceRows, type TraceStep } from '@/components/trace-model';
import { TraceRow } from '@/components/trace-row';
import { TraceSheet } from '@/components/trace-sheet';
import { AppText } from '@/components/app-text';
import { ModelGallery } from '@/screens/assign/gallery-section';
import { colors, space } from '@/theme';

const CODE = `export function greet(name: string) {
  // View only. Nothing here can be edited.
  return \`Hello, \${name}\`;
}
`;

/** An agent's reply: a table that scrolls sideways, code with Copy, and an Ensemble page as a card. */
const REPLY = `## How the pieces talk

| Piece | Talks to | Over | Notes |
| --- | --- | --- | --- |
| \`ide-shell\` | \`agent-server\` | IPC and WebSocket | Starts the server at launch |
| \`chat-panel\` | \`agent-server\` | WebSocket | Streams replies token by token |

\`\`\`ts
const server = await startAgentServer({ port: 0 });
\`\`\`

The notes are in [Trellis repository map](ensemble://page/pg-map-2026).`;

const MARKDOWN = `# Research notes

## What we found

The phone app is a client of the hub, and a long sentence with **bold words** and *a little emphasis* still wraps as one line of text. Code on the phone is view only.

- Header capsules stay glass
- A board card has one tag
  - Nested items keep their place
- Links open outside the app, like [the hub](https://ensemblework.com)

1. Read the brief
2. Draft the plan

- [x] Check the mockups
- [ ] Ask the owner

> A quote keeps **its formatting**.
>
> And its second paragraph.

| Agent | Status |
| --- | --- |
| Codex | Working |
| Claude Code | Done |

\`pnpm check\` runs the typecheck, the lint and the tests.

\`\`\`ts
export const ready = true;
\`\`\`
`;

const CREW = [
  { id: 'c1', name: 'steam-buy', appearance: { shape: 'spark', color: '#E07A5F', eyes: 'dot' } },
  { id: 'c2', name: 'SWE-1', appearance: { shape: 'hex', color: '#81B29A', eyes: 'dot' } },
  { id: 'c3', name: 'Planner', appearance: { shape: 'leaf', color: '#B39DDB', eyes: 'sleepy' } },
  { id: 'c4', name: 'Docs', appearance: { shape: 'compass', color: '#F2CC8F', eyes: 'dot' } },
];

const COLOUR_NAMES = ['Gold', 'Blue', 'Coral', 'Sage', 'Lavender', 'Sand', 'Teal', 'Pink'] as const;

/** Every shared component, in each state. Development only. */
export function GalleryScreen() {
  const [segment, setSegment] = useState(0);
  const [solid, setSolid] = useState(0);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: space.screen, gap: 32, paddingBottom: 64 }}>
      <AppText variant="largeTitle">Gallery</AppText>
      <AppText variant="callout">Shared components, matched to the mockups.</AppText>

      <Section id="faces-shapes" title="Shapes">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FACE_SHAPES.map((shape) => (
            <FaceTile key={shape} label={shape} shape={shape} color="#E8A3B5" eyes="dot" />
          ))}
        </View>
      </Section>

      <Section id="faces-colours" title="Colours">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FACE_COLORS.map((color, index) => (
            <FaceTile key={color} label={COLOUR_NAMES[index] ?? color} shape="orb" color={color} eyes="dot" />
          ))}
          <FaceTile label="#88AACC" shape="orb" color="#88AACC" eyes="dot" />
        </View>
      </Section>

      <Section id="faces-eyes" title="Eyes">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <FaceTile label="dot" shape="gumdrop" color="#E07A5F" eyes="dot" />
          <FaceTile label="happy" shape="gumdrop" color="#E07A5F" eyes="happy" />
          <FaceTile label="sleepy" shape="gumdrop" color="#E07A5F" eyes="sleepy" />
        </View>
      </Section>

      <Section id="faces-states" title="States">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <FaceTile label="idle" shape="bloom" color="#E8A3B5" eyes="happy" state="idle" />
          <FaceTile label="thinking" shape="orb" color="#7FB3D5" eyes="dot" state="thinking" />
          <FaceTile label="working" shape="hex" color="#81B29A" eyes="dot" state="working" />
          <FaceTile label="error" shape="spark" color="#E07A5F" eyes="dot" state="error" />
          <FaceTile label="sleeping" shape="pebble" color="#D7B56F" eyes="sleepy" state="sleeping" />
        </View>
      </Section>

      <Section id="faces-legacy" title="Legacy looks">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {Object.entries(LEGACY_SHAPE).map(([stored, drawn]) => (
            <FaceTile key={stored} label={`${stored} to ${drawn}`} shape={stored} color="#B39DDB" eyes="dot" />
          ))}
          {Object.entries(LEGACY_EYES).map(([stored, drawn]) => (
            <FaceTile key={stored} label={`${stored} to ${drawn}`} shape="square" color="#5FB4A2" eyes={stored} />
          ))}
        </View>
      </Section>

      <Section id="headers" title="Header capsules">
        <HeaderCapsule title="Summarise repo" status="working" face={{ shape: 'spark', color: '#E07A5F', eyes: 'dot' }} />
        <HeaderCapsule title="Researcher" subtitle="@researcher" face={{ shape: 'bloom', color: '#E8A3B5', eyes: 'happy' }} />
        <HeaderCapsule title="Needs a look" status="needs-you" face={{ shape: 'pebble', color: '#F2CC8F', eyes: 'dot' }} />
      </Section>

      <Section id="rows" title="List rows">
        <ListRow
          leading={<NodeFace appearance={{ shape: 'bloom', color: '#E8A3B5', eyes: 'happy' }} size={52} animated={false} />}
          title="Researcher"
          subtitle="Reading the brief"
          badge={2}
          badgeTone="accent"
        />
        <ListRow
          leading={<AgentLogo engine="codex" size={52} status="needs-you" />}
          title="Summarise repo"
          subtitle="Waiting on you"
          subtitleTone="amber"
          badge={1}
        />
        <ListRow
          leading={<AgentLogo engine="cursor-agent" size={52} status="working" />}
          title="Fix the tab icon"
          subtitle="Editing node-face"
          actionLabel="Allow"
        />
      </Section>

      <Section id="segments" title="Segmented control">
        <SegmentedControl values={['Chat', 'Changes']} selectedIndex={segment} onChange={setSegment} />
        <SegmentedControl variant="solid" values={['All', 'Unread', 'Groups']} selectedIndex={solid} onChange={setSolid} />
      </Section>

      <Section id="bubbles" title="Bubbles">
        <DatePill label="Today" />
        <OwnBubble text="Summarise the repo" time="09:41" />
        <NodeBubble time="09:41">
          Ensemble keeps tasks, pages and the agents that work on them in one place. The phone is for reading that work, and for answering when something needs you.
        </NodeBubble>
        <AgentBubble mine>Summarise repo</AgentBubble>
        <AgentBubble>Ensemble is the work hub. This thread is view only, including the patch.</AgentBubble>
        <OwnBubble text="Ship it, the notes look right." time="09:42" />
      </Section>

      <Section id="tools" title="Tool calls">
        <UsedTools count={3} summary="Read 2 files" />
        <ToolCallRow title="Read" detail="docs/PLAN.md" />
        <ToolCallRow title="Search" detail="node face" />
      </Section>

      <Section id="steps" title="Steps">
        <StepsSummary count={6} detail="Read 5 files · Searched 2" current="Reading docs/DESIGN_SYSTEM.md" />
        <StepsSummary count={2} detail="Edited 1 file" />
      </Section>

      <Section id="allow" title="Allow card">
        <AllowCard
          title="Allow Codex to run a command?"
          command="pnpm install --frozen-lockfile"
          cwd="in ~/code/ensemble"
          onAllow={() => undefined}
          onDeny={() => undefined}
          onAllowSession={() => undefined}
        />
      </Section>

      <Section id="files" title="File chips">
        <FileChip name="PLAN.md" meta="Markdown · 12 KB" />
        <FileChip kind="pdf" name="Q1 goals.pdf" meta="PDF · 240 KB" />
      </Section>

      <Section id="links" title="Link chip">
        <LinkChip label="ensemblework.com" />
      </Section>

      <Section id="glance" title="Glance cards">
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <GlanceCard icon="target" title="Q1 goals" />
          <GlanceCard icon="device" title="iPhone app research" />
          <GlanceCard icon="puzzle" title="Peek tap feedback" />
        </View>
      </Section>

      <Section id="board" title="Board card">
        <BoardCard title="Board columns swipe one at a time" tag="mobile" tagTone="purple" avatar={{ kind: 'agent', agent: 'codex' }} status="Codex is working" statusLive date="Fri" />
        <BoardCard title="Settings as a grouped list" tag="mobile" tagTone="purple" avatar={{ kind: 'agent', agent: 'copilot' }} status="Copilot · PR #268" date="Mon" />
      </Section>

      <Section id="properties" title="Property rows">
        <PropertyRow icon="circle" label="Status" tag="In progress" tagTone="blue" />
        <PropertyRow icon="person" label="Owner" value="Akash" />
        <PropertyRow icon="flag" label="Priority" value="High" />
        <PropertyRow icon="calendar" label="Due" value="Friday" />
        <PropertyRow icon="tag" label="Labels" tag="mobile" tagTone="purple" />
        <PropertyRow icon="git" label="GitHub" value="ensemble-app" />
      </Section>

      <Section id="markdown" title="Markdown">
        <MarkdownView source={MARKDOWN} />
      </Section>

      <Section id="code" title="Code">
        <CodeView code={CODE} language="ts" />
      </Section>

      <Section id="empty" title="Empty">
        <EmptyState
          title="All clear"
          body="Your agents are working without you. We'll tell you here, and with a notification, when one needs an answer."
        />
      </Section>

      <Section id="error" title="Error">
        <ErrorState onRetry={() => undefined} />
      </Section>

      <Section id="loading" title="Loading">
        <LoadingRows />
      </Section>

      <Section id="composer" title="Composer">
        <Composer placeholder="Message Researcher" showMic onAttach={() => undefined} onSend={() => undefined} />
        <Composer placeholder="Steer this thread" running onStop={() => undefined} />
      </Section>

      <Section id="cluster" title="Member cluster">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 24 }}>
          <MemberCluster members={CREW} size={54} faceSize={36} />
          <MemberCluster members={CREW} size={40} faceSize={24} />
          <MemberCluster members={CREW.slice(0, 2)} size={54} faceSize={36} />
        </View>
        <MemberCluster members={CREW} size={120} faceSize={68} label="EnsembleWork crew" />
      </Section>

      <Section id="image-stack" title="Image stack">
        <ImageStack images={[{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }]} caption="Screenshots · Codex" onPress={() => undefined} />
        <ImageStack images={[{ key: 'a' }, { key: 'b' }]} caption="Photos" />
        <ImageStack images={[{ key: 'a' }]} label="1 image" caption="receipt.png" />
      </Section>

      <Section id="person-avatars" title="Person avatars">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
          <Avatar kind="person" initial="AS" avatar="dots.3.teal.hills" size={56} />
          <Avatar kind="person" initial="AS" avatar="dots.11.lilac.garden" size={40} />
          <Avatar kind="person" initial="AS" avatar="dots.9.apricot.grove" size={40} />
          <Avatar kind="person" initial="AS" avatar="engineer.m.3" size={40} />
          <Avatar kind="person" initial="AS" avatar={null} size={40} />
          <Avatar kind="person" initial="AS" avatar="unknown" size={40} />
          <Avatar kind="person" initial="AS" avatar="dots.6.moss.valley" size={20} />
        </View>
      </Section>

      <Section id="agent-logos" title="Agent logos">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {['claude-code', 'codex', 'cursor-agent', 'copilot-cli', 'gemini-cli', 'grok-cli', 'opencode', 'qwen-code', 'kimi-code', 'mistral-vibe', 'antigravity', 'ensemble', 'new-agent'].map((engine) => (
            <AgentLogo key={engine} engine={engine} size={44} accessibilityLabel={engine} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <AgentLogo engine="claude-code" size={50} status="needs-you" />
          <AgentLogo engine="codex" size={50} status="working" />
          <AgentLogo engine={null} kind="routine" size={50} status="needs-you" />
        </View>
      </Section>

      <Section id="markdown-reply" title="Markdown reply">
        <MarkdownView source={REPLY} variant="reply" />
      </Section>

      <Section id="model-picker" title="Model picker, thinking and context">
        <ModelGallery />
      </Section>

      <Section id="traces" title="Traces">
        <TraceGallery />
      </Section>

      <Section id="ipad" title="iPad: list beside its detail">
        <AppText variant="caption">The detail with nothing open, and its sidebar button (SplitView, docs/SYSTEM_DESIGN.md §3).</AppText>
        <View style={{ height: 140, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
          <SplitPlaceholder title="No chat open" body="Choose a chat, or make a node or crew with +." />
        </View>
        <SidebarToggle tab="node" />
      </Section>
    </ScrollView>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <View testID={id} style={{ gap: 12 }}>
      <AppText variant="section">{title}</AppText>
      {children}
    </View>
  );
}

function FaceTile({ label, shape, color, eyes, state = 'idle' }: { label: string; shape: string; color: string; eyes: string; state?: string }) {
  return (
    <View style={{ width: 84, alignItems: 'center', gap: 6 }}>
      <NodeFace appearance={{ shape, color, eyes }} state={state} size={64} animated={false} time={0.4} label={label} />
      <AppText variant="caption" numberOfLines={2} style={{ textAlign: 'center' }}>
        {label}
      </AppText>
    </View>
  );
}

const GALLERY_TRACE: TraceStep[] = [
  { type: 'thought', key: 't1', text: '**Comparing shuttle vectors**\n\nCheck the literature for vectors that work in both hosts.' },
  { type: 'tool', key: 'w1', name: 'WebSearch', input: { query: 'mycobacterial shuttle vector dual reporter' }, state: 'ok' },
  { type: 'tool', key: 'r1', name: 'Read', input: { file_path: 'src/screens/agents/thread.tsx' }, state: 'ok' },
  { type: 'tool', key: 'b1', name: 'Bash', input: { command: 'pnpm test', description: 'Run the tests' }, state: 'failed' },
  { type: 'note', key: 'n1', text: 'Remote index: queued ensemblework/trellis for indexing' },
];

/** The inline row (finished, running) and the sheet it opens. */
function TraceGallery() {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <TraceRow label={traceLabel(GALLERY_TRACE)} onPress={() => setOpen(true)} />
      <TraceRow label={traceLabel(GALLERY_TRACE, { durationMs: 158_000 })} onPress={() => setOpen(true)} />
      <TraceRow label={traceLabel([{ type: 'tool', key: 'x', name: 'Read', input: { path: 'docs/16_CODE_TAB.md' }, state: 'running' }], { live: true })} />
      <TraceSheet visible={open} title={traceLabel(GALLERY_TRACE).text} rows={traceRows(GALLERY_TRACE)} footer="gpt-5-mini · 40 s · 12.4k tokens" onClose={() => setOpen(false)} />
    </View>
  );
}
