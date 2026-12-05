import { Extension, type Editor } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import { Suggestion, type SuggestionOptions, type SuggestionProps } from '@tiptap/suggestion';

import type { PageSuggestion } from './commands';

/**
 * `@` mentions and `/` commands, with the web editor's TipTap suggestion plugin and the same
 * triggers (`apps/hub-web/components/editor/extensions.ts`: `@` with spaces allowed, `/` after a
 * space or at the start of a line). The web draws its menu under the caret; here nothing is
 * drawn in the page. The query goes to native (`onSuggest`), which lists the matches above the
 * keyboard, and the pick comes back through the editor's ref (`applySuggestion`).
 */

export const MENTION_KEY = new PluginKey('entityMention');
export const SLASH_KEY = new PluginKey('slashCommand');

type Kind = PageSuggestion['kind'];

const MAX_MENTION_QUERY = 40;
const MAX_MENTION_WORDS = 3;
const KEYS: Record<Kind, PluginKey> = { mention: MENTION_KEY, slash: SLASH_KEY };

type PluginState = { active: boolean; range: { from: number; to: number }; query: string | null };

/** The suggestion being typed now, read from the plugins' own state (always current). */
export function activeSuggestion(editor: Editor): { kind: Kind; range: { from: number; to: number }; query: string } | null {
  for (const kind of ['mention', 'slash'] as const) {
    const state = KEYS[kind].getState(editor.state) as PluginState | undefined;
    if (state?.active) return { kind, range: state.range, query: state.query ?? '' };
  }
  return null;
}

export type SuggestionReport = (suggestion: PageSuggestion | null) => void;

function plugin(editor: Editor, kind: Kind, report: () => SuggestionReport): ReturnType<typeof Suggestion> {
  let shown = false;
  const send = (props: SuggestionProps<never>) => {
    shown = true;
    report()({ kind, query: props.query, from: props.range.from });
  };
  const options: SuggestionOptions<never> = {
    editor,
    pluginKey: KEYS[kind],
    char: kind === 'mention' ? '@' : '/',
    allowSpaces: kind === 'mention',
    allow: ({ state, range }) => {
      // Code keeps `@` and `/` as typed: paths, decorators and imports are common there.
      if (state.doc.resolve(range.from).parent.type.name === 'codeBlock') return false;
      if (kind !== 'mention') return true;
      // `@` takes spaces for names ("Mira Chen"); a few words on with no pick, the person is just writing.
      const query = state.doc.textBetween(range.from, range.to).slice(1);
      return query.length <= MAX_MENTION_QUERY && query.trim().split(/\s+/).length <= MAX_MENTION_WORDS;
    },
    items: () => [],
    render: () => ({
      onStart: send,
      onUpdate: send,
      onExit: () => {
        if (!shown) return;
        shown = false;
        report()(null);
      },
    }),
  };
  return Suggestion(options);
}

export function pageSuggestions(report: () => SuggestionReport) {
  return Extension.create({
    name: 'phoneSuggestions',
    addProseMirrorPlugins() {
      return [plugin(this.editor, 'slash', report), plugin(this.editor, 'mention', report)];
    },
  });
}
