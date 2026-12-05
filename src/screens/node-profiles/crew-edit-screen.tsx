import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { useNodeDirectory } from '@/api/node/nodes';
import { colors, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { SheetTitle } from '@/screens/node-create/ui';

import { findCrew } from './crew-profile-screen';
import { CrewSettingsFields } from './crew-settings-fields';
import { ProfileError, ProfileGone, ProfileLoading } from './profile-ui';

/**
 * Edit crew (design/04-node/17-crew-edit.png), a sheet over the crew
 * profile: Name with Save, and Group answers (Coordinated / Independent).
 */
export function CrewEditScreen({ roomId }: { roomId: string }) {
  const directory = useNodeDirectory();
  const room = findCrew(directory.data, roomId);
  const close = () => goBackOr({ pathname: '/node/crew/[roomId]', params: { roomId } });

  return (
    <KeyboardAwareScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: 18, paddingBottom: 32, gap: 16 }} keyboardShouldPersistTaps="handled">
      <SheetTitle title="Edit crew" size="medium" onClose={close} />
      {room ? (
        <CrewSettingsFields key={room.id} room={room} />
      ) : directory.isPending ? (
        <ProfileLoading cluster />
      ) : directory.isError ? (
        <ProfileError title="Couldn't load this crew" onRetry={() => void directory.refetch()} />
      ) : (
        <View>
          <ProfileGone title="This crew is gone" body="It may have been deleted." />
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}
