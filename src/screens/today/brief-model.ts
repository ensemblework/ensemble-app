import { lexer, type Token, type Tokens } from 'marked';

/**
 * The morning brief as Today draws it. The brief routine writes Markdown ("Use short sections"):
 * a first line with the most useful next action, then sections with headings and bullets. This
 * turns that into a lead, titled sections and items, so the card can set each part on its own.
 * Plain text (one paragraph, or lines starting with "•") works too.
 */

/** A run of text with the formatting the card keeps: bold, italic, inline code and links. */
export type BriefSpan = { text: string; bold?: boolean; italic?: boolean; code?: boolean; href?: string };

export type BriefBlock =
  | { kind: 'paragraph'; spans: BriefSpan[] }
  /** A list item. `number` for an ordered list, `done` for a ticked task item, `depth` 0 or 1. */
  | { kind: 'item'; spans: BriefSpan[]; number?: number; done?: boolean; depth: number };

export type BriefSection = { title: string; blocks: BriefBlock[] };

export type BriefModel = {
  /** The opening paragraph(s) before the first section: usually the next action. */
  lead: BriefSpan[][];
  sections: BriefSection[];
};

/** "• Thing" and "· Thing" lines become Markdown bullets, so a plain-text brief lists too. */
function normaliseBullets(text: string): string {
  return text.replace(/^([ \t]*)[•·▪◦‣–—][ \t]+/gm, '$1- ');
}

type Flags = Omit<BriefSpan, 'text'>;

function spansOf(tokens: Token[] | undefined, flags: Flags = {}): BriefSpan[] {
  const out: BriefSpan[] = [];
  for (const token of tokens ?? []) {
    switch (token.type) {
      case 'strong':
        out.push(...spansOf((token as Tokens.Strong).tokens, { ...flags, bold: true }));
        break;
      case 'em':
        out.push(...spansOf((token as Tokens.Em).tokens, { ...flags, italic: true }));
        break;
      case 'del':
        out.push(...spansOf((token as Tokens.Del).tokens, flags));
        break;
      case 'link': {
        const link = token as Tokens.Link;
        out.push(...spansOf(link.tokens, { ...flags, href: link.href }));
        break;
      }
      case 'codespan':
        out.push({ ...flags, text: unescape((token as Tokens.Codespan).text), code: true });
        break;
      case 'br':
        out.push({ ...flags, text: '\n' });
        break;
      case 'image': {
        const alt = (token as Tokens.Image).text;
        if (alt) out.push({ ...flags, text: alt });
        break;
      }
      case 'text': {
        const text = token as Tokens.Text;
        if (text.tokens?.length) out.push(...spansOf(text.tokens, flags));
        else out.push({ ...flags, text: unescape(text.text) });
        break;
      }
      case 'escape':
        out.push({ ...flags, text: (token as Tokens.Escape).text });
        break;
      case 'html':
        // Tags dropped, words kept.
        if (token.raw.replace(/<[^>]+>/g, '').trim()) out.push({ ...flags, text: token.raw.replace(/<[^>]+>/g, '') });
        break;
      default:
        if ('text' in token && typeof token.text === 'string') out.push({ ...flags, text: unescape(token.text) });
    }
  }
  return merge(out);
}

/** Neighbouring spans with the same formatting become one. */
function merge(spans: BriefSpan[]): BriefSpan[] {
  const out: BriefSpan[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const last = out[out.length - 1];
    if (last && !!last.bold === !!span.bold && !!last.italic === !!span.italic && !!last.code === !!span.code && last.href === span.href) last.text += span.text;
    else out.push({ ...span });
  }
  return out;
}

function unescape(text: string): string {
  return text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export function plainText(spans: BriefSpan[]): string {
  return spans.map((span) => span.text).join('');
}

/** A heading's words, without a closing colon. */
function titleOf(spans: BriefSpan[]): string {
  return plainText(spans).replace(/\s*:\s*$/, '').trim();
}

/** A paragraph that is only bold words ("**Today's focus**", "**Meetings:**") reads as a heading. */
function boldOnlyTitle(spans: BriefSpan[]): string | null {
  if (!spans.length || !spans.every((span) => span.bold || !span.text.trim())) return null;
  const title = titleOf(spans);
  return title && title.length <= 60 && !title.includes('\n') ? title : null;
}

/** A first H1 that only names the brief ("Morning brief", "Your morning brief") says what the section header already does. */
function namesTheBrief(title: string): boolean {
  return /^(your\s+|today's\s+|the\s+)?(morning\s+)?brief\b/i.test(title) || /^good (morning|afternoon|evening)\b/i.test(title);
}

/** The Markdown brief as a lead and sections. Empty text gives an empty model. */
export function briefModel(source: string): BriefModel {
  const model: BriefModel = { lead: [], sections: [] };
  const text = normaliseBullets(source.trim());
  if (!text) return model;
  let section: BriefSection | null = null;
  let first = true;

  const add = (block: BriefBlock) => {
    if (section) section.blocks.push(block);
    else if (block.kind === 'paragraph') model.lead.push(block.spans);
    else {
      // A list before any heading: a section without a title.
      section = { title: '', blocks: [block] };
      model.sections.push(section);
    }
  };
  const open = (title: string) => {
    section = { title, blocks: [] };
    model.sections.push(section);
  };

  const addList = (list: Tokens.List, depth: number) => {
    const start = typeof list.start === 'number' ? list.start : 1;
    list.items.forEach((item, index) => {
      const nested = item.tokens.filter((token) => token.type === 'list') as Tokens.List[];
      const inline = item.tokens.filter((token) => token.type !== 'list' && token.type !== 'space' && token.type !== 'checkbox');
      const spans = merge(
        inline.flatMap((token, at) => {
          const parts = token.type === 'paragraph' || token.type === 'text' ? spansOf((token as Tokens.Paragraph).tokens ?? [token]) : spansOf([token]);
          return at > 0 && parts.length ? [{ text: ' ' }, ...parts] : parts;
        }),
      );
      if (spans.length) add({ kind: 'item', spans, depth: Math.min(depth, 1), ...(list.ordered ? { number: start + index } : {}), ...(item.task ? { done: !!item.checked } : {}) });
      for (const child of nested) addList(child, depth + 1);
    });
  };

  for (const token of lexer(text)) {
    switch (token.type) {
      case 'heading': {
        const heading = token as Tokens.Heading;
        const title = titleOf(spansOf(heading.tokens));
        if (first && heading.depth === 1 && namesTheBrief(title)) break;
        if (title) open(title);
        break;
      }
      case 'paragraph': {
        const spans = spansOf((token as Tokens.Paragraph).tokens);
        const title = boldOnlyTitle(spans);
        if (title) {
          if (!(first && namesTheBrief(title))) open(title);
        } else if (spans.length) {
          add({ kind: 'paragraph', spans });
        }
        break;
      }
      case 'list':
        addList(token as Tokens.List, 0);
        break;
      case 'blockquote': {
        for (const inner of (token as Tokens.Blockquote).tokens) {
          if (inner.type === 'paragraph') add({ kind: 'paragraph', spans: spansOf((inner as Tokens.Paragraph).tokens) });
        }
        break;
      }
      case 'code':
        add({ kind: 'paragraph', spans: [{ text: (token as Tokens.Code).text, code: true }] });
        break;
      case 'table': {
        // Rare in a brief: each row as an item, its cells joined.
        const table = token as Tokens.Table;
        for (const row of table.rows) add({ kind: 'item', depth: 0, spans: merge(row.flatMap((cell, at) => [...(at > 0 ? [{ text: ' · ' }] : []), ...spansOf(cell.tokens)])) });
        break;
      }
      case 'space':
      case 'hr':
      case 'def':
        break;
      default: {
        const words = token.raw.replace(/<[^>]+>/g, '').trim();
        if (words) add({ kind: 'paragraph', spans: [{ text: words }] });
      }
    }
    if (token.type !== 'space') first = false;
  }
  model.sections = model.sections.filter((part) => part.blocks.length > 0);
  return model;
}

/** How much of the brief shows before "Show full brief": the lead and the first sections, up to this many blocks. */
export const BRIEF_PREVIEW_BLOCKS = 7;

/** The sections that show before the card is opened out, and whether anything is left over. */
export function briefPreview(model: BriefModel, limit = BRIEF_PREVIEW_BLOCKS): { sections: BriefSection[]; more: boolean } {
  let budget = Math.max(0, limit - model.lead.length);
  const sections: BriefSection[] = [];
  for (const section of model.sections) {
    if (budget <= 0) break;
    const blocks = section.blocks.slice(0, budget);
    budget -= blocks.length;
    sections.push({ ...section, blocks });
  }
  const shown = sections.reduce((sum, section) => sum + section.blocks.length, 0);
  const total = model.sections.reduce((sum, section) => sum + section.blocks.length, 0);
  return { sections, more: shown < total };
}

/** A section's mark: an icon and a colour, from words in its title; otherwise by its place. */
export type BriefTone = 'blue' | 'purple' | 'green' | 'red';

const RULES: { match: RegExp; icon: BriefIcon; tone: BriefTone }[] = [
  { match: /focus|priorit|next|top|today/i, icon: 'target', tone: 'blue' },
  { match: /meeting|calendar|schedule|event|class|call/i, icon: 'calendar', tone: 'purple' },
  { match: /wait|need|block|approv|stuck|attention|risk|overdue/i, icon: 'alert', tone: 'red' },
  { match: /deliverable|deadline|due|upcoming|this week|coming up/i, icon: 'flag', tone: 'green' },
  { match: /review|pull request|\bprs?\b|code|github/i, icon: 'pullRequest', tone: 'purple' },
  { match: /agent|run|routine|automat/i, icon: 'run', tone: 'green' },
  { match: /done|finished|shipped|yesterday|progress|win/i, icon: 'check', tone: 'green' },
  { match: /follow|reply|message|mail|inbox/i, icon: 'reply', tone: 'blue' },
];

export type BriefIcon = 'target' | 'calendar' | 'alert' | 'flag' | 'pullRequest' | 'run' | 'check' | 'reply' | 'list';

const CYCLE: BriefTone[] = ['blue', 'purple', 'green'];

export function briefSectionMark(title: string, index: number): { icon: BriefIcon; tone: BriefTone } {
  const rule = RULES.find((candidate) => candidate.match.test(title));
  return rule ? { icon: rule.icon, tone: rule.tone } : { icon: 'list', tone: CYCLE[index % CYCLE.length]! };
}
