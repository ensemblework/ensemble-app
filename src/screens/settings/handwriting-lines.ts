import type { HandwritingView, Learning } from '@/api/hub/handwriting';

/** Settings › Handwriting's status lines (the web's learning notes), in plain words. */

const HABIT_NAMES: Record<string, string> = { direction: 'layout', edge: 'edges', labels: 'labels', shapes: 'block shapes' };

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** What learning last did, in a line (the web's learning note). */
export function learningLine(learning: Learning | null): string {
  if (!learning) return 'Ensemble learns from your notes each week once your handwriting is saved.';
  if (learning.running) return 'Learning from your notes and diagrams…';
  const last = learning.last;
  const attempt = learning.attempt;
  if (attempt?.status === 'retry') return `Your handwriting could not be read last time: ${attempt.why ?? 'no model answered'}.`;
  if (last) {
    const words = last.words.length ? ` Words: ${last.words.slice(0, 6).join(', ')}${last.words.length > 6 ? '…' : ''}.` : '';
    return `Learned ${day(last.at)} from ${last.read} line${last.read === 1 ? '' : 's'} of your notes.${words}`;
  }
  return 'Nothing learned from your notes yet. Write in your notes, then Learn now.';
}

/** What learning last found in the person's diagrams (the web's `learnedNote`). */
export function diagramLine(view: HandwritingView): string | null {
  const last = view.learning?.diagrams;
  if (!last) return null;
  if (!last.read) return `On ${day(last.at)} Ensemble found no diagrams you made yourself to learn from.`;
  const changed = last.changed.map((habit) => HABIT_NAMES[habit] ?? habit);
  return `Learned ${day(last.at)} from ${last.read} diagram${last.read === 1 ? '' : 's'} you made${changed.length ? `: ${changed.join(', ')}` : ', nothing new'}.`;
}

