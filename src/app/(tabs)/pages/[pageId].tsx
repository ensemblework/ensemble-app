import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { pageTargetOf } from '@/screens/pages/links';
import { PageScreen } from '@/screens/pages/page-screen';

/**
 * `/pages/:id` opens a page of its own; `?kind=task` opens a task's page (its id is the task's),
 * `?kind=project` a project's page, its notes (its id is the project's), and `?kind=meeting` a meeting's
 * notes (its id is the meeting's).
 * `?focus=title`: a page just made (a board's +, New page): the title is ready to type.
 */
export default function PageRoute() {
  const { pageId, kind, focus } = useLocalSearchParams<{ pageId: string; kind?: string; focus?: string }>();
  const target = useMemo(() => pageTargetOf(pageId, kind), [kind, pageId]);
  return <PageScreen key={`${target.kind}:${target.id}`} target={target} focusTitle={focus === 'title'} />;
}
