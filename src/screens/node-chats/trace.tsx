import { useMemo } from 'react';

import { useRoomDrafts } from '@/api/node/messages';
import type { MessageTool } from '@/api/node/messages-schema';
import { useNodeTurnTrace } from '@/api/node/messages-trace';
import { traceLabel, traceRows, type TraceLabel, type TraceStep } from '@/components/trace-model';
import { TraceSheet } from '@/components/trace-sheet';

/** A node reply's tools, or a draft's, as the trace sheet opens them. */
export type NodeTrace = {
  title: string;
  steps: TraceStep[];
  /** The turn, when you own the node: the sheet's foot reads its model, time and tokens. */
  turnId: string | null;
  /** A reply still being written: the sheet follows its tools as they run. */
  draftId?: string;
};

const RUNNING = new Set(['running', 'started', 'pending', 'active', 'calling']);
const FAILED = new Set(['failed', 'error', 'denied']);

/** A node's tools (`data.tools`, or a draft's) as trace steps. `live`: a tool with no result yet is running. */
export function toolSteps(tools: readonly Pick<MessageTool, 'id' | 'name' | 'state' | 'summary'>[], live = false): TraceStep[] {
  return tools.map((tool, index) => {
    const state = (tool.state ?? '').toLowerCase();
    return {
      type: 'tool',
      key: `${tool.id}-${index}`,
      name: tool.name,
      summary: tool.summary,
      state: FAILED.has(state) ? 'failed' : live && (RUNNING.has(state) || !state) ? 'running' : 'ok',
    };
  });
}

/**
 * The steps row's words (DESIGN_SPEC §4.4), the same on the web: "Worked for 38s · 6 steps" when the time is
 * known, else "6 steps"; a failure is said after them in red. The message carries no time yet, so it is the count.
 */
export function stepsWords(tools: readonly Pick<MessageTool, 'id' | 'name' | 'state' | 'summary'>[], live = false, durationMs?: number | null): { text: string; failed: number } {
  const steps = toolSteps(tools, live);
  const failed = steps.filter((step) => step.type === 'tool' && step.state === 'failed').length;
  const count = `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`;
  if (durationMs && durationMs > 0) return { text: `${traceLabel([], { durationMs }).text} · ${count}`, failed };
  return { text: count, failed };
}

/** The row's words for a node's tools: "Searched papers 7 times, saved 6 files and 3 more". */
export function toolsLabel(tools: readonly Pick<MessageTool, 'id' | 'name' | 'state' | 'summary'>[], live = false): TraceLabel {
  return traceLabel(toolSteps(tools, live), { live });
}

/** The trace sheet for a node's reply: its tools as a timeline, and the turn's line at the foot. */
export function NodeTraceSheet({ roomId, trace, visible, onClose }: { roomId: string; trace: NodeTrace | null; visible: boolean; onClose: () => void }) {
  const drafts = useRoomDrafts(roomId);
  const draft = trace?.draftId ? drafts.find((row) => row.id === trace.draftId) : undefined;
  const rows = useMemo(() => {
    if (draft) return traceRows(toolSteps(draft.tools.map((tool) => ({ id: tool.id, name: tool.name, state: tool.state, summary: tool.summary ?? null })), draft.endedAt === undefined));
    return trace ? traceRows(trace.steps) : [];
  }, [draft, trace]);
  const line = useNodeTurnTrace(trace?.turnId ?? null);
  return <TraceSheet visible={visible && trace !== null} title={trace?.title ?? ''} rows={rows} footer={line.data ?? null} onClose={onClose} />;
}
