import { useLocalSearchParams } from 'expo-router';

import { ProjectScreen } from '@/screens/pages/project-screen';

/** `/pages/project/:projectId`: a project, its tasks and deliverables. */
export default function ProjectRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  return <ProjectScreen key={projectId} projectId={projectId} />;
}
