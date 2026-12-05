import { useMemo } from 'react';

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

/** The row's words for a node's tools: "Searched papers 7 times, saved 6 files and 3 more". */
export function toolsLabel(tools: readonly Pick<MessageTool, 'id' | 'name' | 'state' | 'summary'>[], live = false): TraceLabel {
  return traceLabel(toolSteps(tools, live), { live });
}

/** The trace sheet for a node's reply: its tools as a timeline, and the turn's line at the foot. */
export function NodeTraceSheet({ trace, onClose }: { trace: NodeTrace | null; onClose: () => void }) {
  const rows = useMemo(() => (trace ? traceRows(trace.steps) : []), [trace]);
  const line = useNodeTurnTrace(trace?.turnId ?? null);
  return <TraceSheet visible={trace !== null} title={trace?.title ?? ''} rows={rows} footer={line.data ?? null} onClose={onClose} />;
}
