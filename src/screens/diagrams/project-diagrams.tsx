import { router } from 'expo-router';

import { useProjectDiagrams } from '@/api/hub/diagrams';
import { useModuleOn } from '@/api/hub/shell';
import { relativeTime } from '@/utils/relative-time';

import { SectionLabel, TreeRow } from '../pages/structure-rows';

/**
 * A project's diagrams (linked to it on the web), as its page lists them: each opens with its ink. Shown with the
 * diagrams module on and once the project has one; nothing while it loads, and a failed read shows nothing
 * either (the rest of the project still shows, and pull to refresh reads it again).
 */
export function ProjectDiagrams({ projectId }: { projectId: string }) {
  const on = useModuleOn('diagrams');
  const links = useProjectDiagrams(projectId, on);
  if (!on || !links.data?.length) return null;
  return (
    <>
      <SectionLabel title="Diagrams" count={links.data.length} />
      {links.data.map((link) => (
        <TreeRow
          key={link.id}
          icon="diagram"
          title={link.diagram.title || 'Untitled diagram'}
          subtitle={`Edited ${relativeTime(link.diagram.updatedAt)}`}
          depth={0}
          twisty="none"
          chevron
          onPress={() => router.push({ pathname: '/pages/diagram/[diagramId]', params: { diagramId: link.diagram.id } })}
        />
      ))}
    </>
  );
}
