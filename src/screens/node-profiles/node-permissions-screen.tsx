import { View } from 'react-native';

import { permissionsOf, useNodeDirectory, useUpdateNode, type Autonomy, type NodeInfo } from '@/api/node/nodes';
import { nodePermissionMode, PERMISSION_MODES, useSetPermissionMode } from '@/api/node/permission-mode';
import { AppText } from '@/components/app-text';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { FormError } from '@/screens/node-create/ui';
import { SettingSwitch } from '@/screens/settings/rows';
import { space } from '@/theme';

import { helperChoices, helperLabel } from './node-settings-view';
import { ChoiceRow, GroupNote, GroupTitle, ProfileError, ProfileGone, ProfileLoading, ProfilePage, ProfileRow, RowGroup } from './profile-ui';

/**
 * Permissions, from the node profile: what the node may do on its own, in
 * the web's words and order. The agent permission mode first (the three
 * modes), then work on your computer, read-only file access, posting in
 * rooms with other people, new nodes and crews, and helpers at once. Each
 * saves as it changes (`PATCH /api/node/nodes/:id`, `autonomy`) and goes
 * back with the reason if the server refuses.
 */
export function NodePermissionsScreen({ nodeId }: { nodeId: string }) {
  const directory = useNodeDirectory();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  return (
    <ProfilePage title="Permissions">
      {node ? (
        <Permissions node={node} />
      ) : directory.isPending ? (
        <ProfileLoading />
      ) : directory.isError ? (
        <ProfileError title="Couldn't load this node" onRetry={() => void directory.refetch()} />
      ) : (
        <ProfileGone title="This node is gone" body="It may have been deleted." />
      )}
    </ProfilePage>
  );
}

/**
 * One setting's save: shown at once, put back if refused, busy only on its own
 * rows. Its rows take no tap while it is on its way (`pending`).
 */
function useSetting(node: NodeInfo) {
  const update = useUpdateNode({ optimistic: true });
  return {
    pending: update.isPending,
    save: (autonomy: Autonomy) => {
      if (!update.isPending) update.mutate({ id: node.id, changes: { autonomy } });
    },
    busy: (autonomy: Autonomy) => update.isPending && JSON.stringify(update.variables?.changes.autonomy) === JSON.stringify(autonomy),
    error: update.error ? `Couldn't save: ${update.error.message}` : null,
  };
}

function Permissions({ node }: { node: NodeInfo }) {
  const now = permissionsOf(node);
  const mode = nodePermissionMode(node);
  const setMode = useSetPermissionMode();
  const work = useSetting(node);
  const files = useSetting(node);
  const rooms = useSetting(node);
  const create = useSetting(node);
  const helpers = useSetting(node);

  return (
    <View>
      <AppText variant="note" style={{ marginHorizontal: 4, marginTop: space.xs }}>
        These save as soon as you change them.
      </AppText>
      <GroupTitle title="Permission mode" />
      <RowGroup>
        {PERMISSION_MODES.map((option, index) => (
          <ChoiceRow key={option.id} first={index === 0} title={option.title} hint={option.hint} selected={mode === option.id} busy={setMode.pending === option.id} disabled={setMode.isPending} onPress={() => mode !== option.id && setMode.set(node, option.id)} />
        ))}
      </RowGroup>
      <GroupNote>How this node treats a tool call and a decision. Review only is the default, including for a node that has never chosen. The chat&apos;s model chip changes it too.</GroupNote>
      <FormError text={setMode.error ? `Couldn't save: ${setMode.error.message}` : null} />

      <GroupTitle title="Work on your computer" />
      <RowGroup>
        <ChoiceRow
          first
          title="When I ask"
          hint="It runs your coding agents (Claude Code, Codex, Copilot…) on your computer right away, and you can stop it any time."
          selected={now.computerWork === 'auto'}
          busy={work.busy({ computerWork: 'auto' })}
          disabled={work.pending}
          onPress={() => now.computerWork !== 'auto' && work.save({ computerWork: 'auto' })}
        />
        <ChoiceRow
          title="Ask me first"
          hint="Each new piece of work waits for your approval card."
          selected={now.computerWork === 'ask'}
          busy={work.busy({ computerWork: 'ask' })}
          disabled={work.pending}
          onPress={() => now.computerWork !== 'ask' && work.save({ computerWork: 'ask' })}
        />
      </RowGroup>
      <GroupNote>Requests from other people in a room always wait for you.</GroupNote>
      <FormError text={work.error} />

      <View style={{ height: space.xxl }} />
      <RowGroup>
        <View style={{ minHeight: 52, paddingHorizontal: space.lg, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <AppText variant="body">Read-only file access</AppText>
            <AppText variant="caption" style={{ lineHeight: 17 }}>
              Read-only, in shared folders and private chats only.
            </AppText>
          </View>
          <SettingSwitch label="Read-only file access" value={now.computerFiles} disabled={files.pending} onValueChange={(on) => files.save({ computerFiles: on })} />
        </View>
      </RowGroup>
      <GroupNote>
        {`Off by default. When on, ${node.name} may look at files on your paired computer: read-only, and only inside the folders that computer shares with Ensemble, in chats with just you. It never reads keys, secrets or .git. The computer must allow it: run “ensemble browse on” there.`}
      </GroupNote>
      <FormError text={files.error} />

      <GroupTitle title="Posting in shared rooms" />
      <RowGroup>
        <ChoiceRow
          first
          title="Ask me first"
          hint="You approve every message it sends for you in a room with other people."
          selected={now.sharedRooms === 'ask'}
          busy={rooms.busy({ sharedRooms: 'ask' })}
          disabled={rooms.pending}
          onPress={() => now.sharedRooms !== 'ask' && rooms.save({ sharedRooms: 'ask' })}
        />
        <ChoiceRow
          title="Post on its own"
          hint="Changes to your workspace and computer still wait for you."
          selected={now.sharedRooms === 'auto'}
          busy={rooms.busy({ sharedRooms: 'auto' })}
          disabled={rooms.pending}
          onPress={() => now.sharedRooms !== 'auto' && rooms.save({ sharedRooms: 'auto' })}
        />
      </RowGroup>
      <FormError text={rooms.error} />

      <GroupTitle title="New nodes and crews" />
      <RowGroup>
        <ChoiceRow
          first
          title="Ask me first"
          hint="It proposes a node or a crew on a card, and you make it or discard it."
          selected={now.createNodes === 'ask'}
          busy={create.busy({ createNodes: 'ask' })}
          disabled={create.pending}
          onPress={() => now.createNodes !== 'ask' && create.save({ createNodes: 'ask' })}
        />
        <ChoiceRow
          title="Make them on its own"
          hint="It makes the nodes and crews it needs, and tells you."
          selected={now.createNodes === 'auto'}
          busy={create.busy({ createNodes: 'auto' })}
          disabled={create.pending}
          onPress={() => now.createNodes !== 'auto' && create.save({ createNodes: 'auto' })}
        />
      </RowGroup>
      <FormError text={create.error} />

      <View style={{ height: space.xxl }} />
      <RowGroup>
        <ActionMenu
          stretch
          label={`Helpers at once, ${helperLabel(now.helpers)}`}
          groups={[
            {
              key: 'helpers',
              items: helperChoices(now.helpers).map((count) => ({
                key: String(count),
                label: helperLabel(count),
                checked: count === now.helpers,
                onPress: () => count !== now.helpers && helpers.save({ helpers: count }),
              })),
            },
          ]}>
          <ProfileRow first label="Helpers at once" value={helperLabel(now.helpers)} busy={helpers.busy({ helpers: now.helpers })} chevron />
        </ActionMenu>
      </RowGroup>
      <GroupNote>Temporary helpers it may have working at the same time. Your account allows twice this in all.</GroupNote>
      <FormError text={helpers.error} />
    </View>
  );
}
