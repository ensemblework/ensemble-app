import { useLocalSearchParams } from 'expo-router';

import { DiagramScreen } from '@/screens/diagrams/diagram-screen';

/** `/pages/diagram/:diagramId`: a block diagram with its pen ink, beside the Pages list on an iPad. */
export default function DiagramRoute() {
  const { diagramId } = useLocalSearchParams<{ diagramId: string }>();
  return <DiagramScreen key={diagramId} diagramId={diagramId} />;
}
