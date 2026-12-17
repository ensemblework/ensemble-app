/**
 * Focus now's meta line ("Due Fri · High", "Overdue · 1d") as small tags, each with a tone:
 * overdue is red, due today blue, high priority purple, anything else neutral.
 */
export type FocusTone = 'red' | 'blue' | 'purple' | 'neutral';

export type FocusTag = { label: string; tone: FocusTone; icon?: 'flag' | 'clock' };

export function focusTags(meta: string): FocusTag[] {
  const parts = meta
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);
  const tags: FocusTag[] = [];
  for (const part of parts) {
    // "1d", "3h": how long overdue, kept with the tag before it.
    const previous = tags[tags.length - 1];
    if (previous && /^\d+\s?[hdwm]$/i.test(part)) {
      previous.label = `${previous.label} ${part}`;
      continue;
    }
    if (/^overdue/i.test(part)) tags.push({ label: part, tone: 'red', icon: 'clock' });
    else if (/^due today/i.test(part)) tags.push({ label: part, tone: 'blue', icon: 'clock' });
    else if (/^(high|critical|urgent)$/i.test(part)) tags.push({ label: part, tone: 'purple', icon: 'flag' });
    else tags.push({ label: part, tone: 'neutral', icon: /^due\b/i.test(part) ? 'clock' : undefined });
  }
  return tags;
}

/** The ring's colour on a Focus row: the most pressing of its tags. */
export function focusTone(tags: FocusTag[]): FocusTone {
  if (tags.some((tag) => tag.tone === 'red')) return 'red';
  if (tags.some((tag) => tag.tone === 'blue')) return 'blue';
  return 'neutral';
}
