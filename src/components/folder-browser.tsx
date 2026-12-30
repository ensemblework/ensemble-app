import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { crumbs, tooOldToBrowse, useBrowse, useMakeFolder, useTrustFolder } from '@/api/hub/folders-browse';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics, withToggleHaptic } from '@/utils/haptics';

export type PickedFolder = { path: string; name: string; label?: string };

type Props = {
  visible: boolean;
  deviceId: string;
  computerName: string;
  title?: string;
  /** The button's verb: "Use folder", "Choose". */
  action?: string;
  /** Also share the folder for task runs on that computer (Assign's "A folder on …"): it comes back with its label. */
  share?: boolean;
  /** What to offer when the computer is on an older Ensemble that cannot browse: the folders it already knows. */
  fallback?: readonly { path: string; name: string }[];
  onPick: (folder: PickedFolder) => void;
  onClose: () => void;
};

/**
 * The folders of a paired computer, browsed from the phone as the web's folder picker does (its places,
 * a path to step back along, the folders in the one open, New folder). It reads the computer's own disk
 * through the Code relay, never the phone's. A folder outside the workspace is trusted once before it is
 * used, and one that is not a git repository can become one as it is picked.
 */
export function FolderBrowserSheet({ visible, onClose, ...rest }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* Android shows this full screen, edge to edge: start below the status bar. */}
      <View style={{ flex: 1, backgroundColor: colors.sheet, paddingTop: process.env.EXPO_OS === 'android' ? insets.top : 0, paddingBottom: Math.max(insets.bottom, space.lg) }}>{visible ? <Body {...rest} onClose={onClose} /> : null}</View>
    </Modal>
  );
}

function Body({ deviceId, computerName, title = 'Choose a folder', action = 'Use folder', share = false, fallback = [], onPick, onClose }: Omit<Props, 'visible'>) {
  const [path, setPathState] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRepo, setNewRepo] = useState(true);
  const [startRepo, setStartRepo] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const browse = useBrowse(deviceId, path);
  const make = useMakeFolder(deviceId);
  const trust = useTrustFolder(deviceId);
  const folder = browse.data?.folder ?? null;
  const steps = folder && browse.data ? crumbs(folder.path, browse.data.places) : [];
  const old = tooOldToBrowse(browse.error);
  const setPath = (next: string | null) => {
    setPathState(next);
    setConfirm(false);
  };

  const use = () => {
    if (!folder || folder.why) return;
    const needsTrust = share || !folder.trusted || (!folder.repo && startRepo);
    if (needsTrust && (share || !folder.trusted) && !confirm) {
      haptics.tap();
      setConfirm(true);
      return;
    }
    if (!needsTrust) {
      haptics.success();
      onPick({ path: folder.path, name: folder.name });
      return;
    }
    trust.mutate(
      { path: folder.path, repo: !folder.repo && startRepo, share },
      {
        onSuccess: (result) => {
          if (share && !result.label) {
            haptics.error();
            return;
          }
          haptics.success();
          onPick({ path: result.path, name: folder.name, ...(result.label ? { label: result.label } : {}) });
        },
        onError: () => haptics.error(),
      },
    );
  };
  const shareTooOld = share && trust.isSuccess && !trust.data?.label;
  const error = (trust.error ?? make.error ?? (old ? null : browse.error)) as Error | null;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.screen, paddingTop: space.xl, paddingBottom: space.md }}>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="sheetTitle" accessibilityRole="header">
            {title}
          </AppText>
          <AppText variant="rowPreview">On {computerName}</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          hitSlop={8}
          style={{ width: 36, height: 36, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={16} />
        </Pressable>
      </View>

      {old ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.screen, gap: space.md }}>
          <AppText variant="callout">{(browse.error as Error).message}</AppText>
          {fallback.map((row) => (
            <FolderRow key={row.path} name={row.name} detail={row.path} onPress={() => !share && onPick({ path: row.path, name: row.name })} disabled={share} />
          ))}
        </ScrollView>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.screen, gap: space.sm, paddingBottom: space.md }}>
            {(browse.data?.places ?? []).map((place) => {
              const on = Boolean(folder && (folder.path === place.path || steps[0]?.path === place.path));
              return (
                <Pressable
                  key={place.path}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${place.name}, ${place.path}`}
                  onPress={() => {
                    haptics.select();
                    setPath(place.path);
                  }}
                  style={{ height: 34, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: radius.capsule, backgroundColor: on ? colors.segmentOn : colors.s1, borderWidth: 1, borderColor: colors.line }}>
                  <Icon name={place.kind === 'home' ? 'computer' : 'folder'} size={14} color={colors.tx2} />
                  <AppText variant="filterLabel">{place.name}</AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.screen, paddingBottom: space.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Up one folder"
              disabled={!folder?.parent}
              onPress={() => folder?.parent && setPath(folder.parent)}
              hitSlop={6}
              style={{ width: 32, height: 32, borderRadius: radius.capsule, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center', opacity: folder?.parent ? 1 : 0.4 }}>
              <Icon name="back" size={15} />
            </Pressable>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 2 }}>
              {steps.map((step, index) => (
                <View key={step.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  {index ? <Icon name="chevronRight" size={11} color={colors.mu2} /> : null}
                  <Pressable accessibilityRole="button" onPress={() => setPath(step.path)} hitSlop={4} style={{ paddingHorizontal: 4, paddingVertical: 4 }}>
                    <AppText variant="small" style={{ color: index === steps.length - 1 ? colors.tx : colors.mu, fontWeight: index === steps.length - 1 ? '600' : '400' }}>
                      {step.name}
                    </AppText>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>

          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.screen, paddingBottom: space.lg }}>
            <View style={{ borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
              {making && folder ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 14, paddingVertical: space.sm }}>
                  <Icon name="folder" size={18} color={colors.blue} />
                  <TextInput
                    autoFocus
                    value={newName}
                    onChangeText={setNewName}
                    placeholder="Folder name"
                    placeholderTextColor={colors.mu2}
                    accessibilityLabel="New folder name"
                    maxLength={100}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[type.field, { flex: 1, height: 40 }]}
                    onSubmitEditing={() => newName.trim() && make.mutate({ parent: folder.path, name: newName.trim(), repo: newRepo }, { onSuccess: (made) => (setMaking(false), setNewName(''), setPath(made.path)) })}
                  />
                  <AppText variant="caption">Git</AppText>
                  <Switch accessibilityLabel="Start a git repository" value={newRepo} onValueChange={withToggleHaptic(setNewRepo)} trackColor={{ false: colors.s3, true: colors.green }} thumbColor={colors.tx} />
                  <Pressable
                    accessibilityRole="button"
                    disabled={!newName.trim() || make.isPending}
                    onPress={() => make.mutate({ parent: folder.path, name: newName.trim(), repo: newRepo }, { onSuccess: (made) => (setMaking(false), setNewName(''), setPath(made.path)) })}
                    style={{ height: 32, paddingHorizontal: 12, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, justifyContent: 'center', opacity: newName.trim() ? 1 : 0.5 }}>
                    {make.isPending ? <ActivityIndicator color={colors.bg} /> : <AppText variant="buttonSmall" style={{ color: colors.buttonLightText }}>Make</AppText>}
                  </Pressable>
                </View>
              ) : null}
              {browse.isPending && !folder ? <ActivityIndicator style={{ paddingVertical: space.xxl }} color={colors.mu} /> : null}
              {(folder?.entries ?? []).map((entry, index) => (
                <FolderRow key={entry.path} first={index === 0 && !making} name={entry.name} detail={entry.repo ? 'repository' : undefined} repo={entry.repo} onPress={() => setPath(entry.path)} />
              ))}
              {folder && !folder.entries.length && !making ? (
                <AppText variant="caption" style={{ textAlign: 'center', paddingVertical: space.xxl }}>
                  No folders here.
                </AppText>
              ) : null}
            </View>
            {folder?.more ? <AppText variant="caption" style={{ paddingTop: space.sm }}>{`${folder.more} more not listed.`}</AppText> : null}
          </ScrollView>

          <View style={{ paddingHorizontal: space.screen, paddingTop: space.md, gap: space.md, borderTopWidth: 1, borderTopColor: colors.line }}>
            {error ? (
              <AppText variant="caption" accessibilityRole="alert" style={{ color: colors.red }}>
                {error.message}
              </AppText>
            ) : shareTooOld ? (
              <AppText variant="caption" accessibilityRole="alert" style={{ color: colors.red }}>
                {`Update Ensemble on ${computerName} to share a picked folder for runs.`}
              </AppText>
            ) : folder?.why ? (
              <AppText variant="caption">{folder.why}</AppText>
            ) : confirm && folder ? (
              <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: space.sm }}>
                <Icon name="lock" size={16} color={colors.tx2} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="itemTitle">{share ? `Share ${folder.name} for runs?` : `Trust ${folder.name}?`}</AppText>
                  <AppText variant="caption">
                    {share ? `Runs on ${computerName} can then change files in it while Change code from the web is on.` : `It is outside the Ensemble workspace. Code and agents can then read and change files in it on ${computerName}.`}
                  </AppText>
                </View>
              </View>
            ) : folder && !folder.repo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <AppText variant="small" style={{ flex: 1 }}>
                  Start a git repository in it
                </AppText>
                <Switch accessibilityLabel="Start a git repository in it" value={startRepo} onValueChange={withToggleHaptic(setStartRepo)} trackColor={{ false: colors.s3, true: colors.green }} thumbColor={colors.tx} />
              </View>
            ) : folder ? (
              <AppText variant="caption" numberOfLines={1} style={{ fontFamily: type.mono.fontFamily }}>
                {folder.path}
              </AppText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {folder && !making && !confirm ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="New folder"
                  onPress={() => setMaking(true)}
                  style={{ height: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.capsule, backgroundColor: colors.s2 }}>
                  <Icon name="add" size={16} />
                  <AppText variant="button">New</AppText>
                </Pressable>
              ) : confirm ? (
                <Pressable accessibilityRole="button" onPress={() => setConfirm(false)} style={{ height: 50, paddingHorizontal: 18, justifyContent: 'center', borderRadius: radius.capsule, backgroundColor: colors.s2 }}>
                  <AppText variant="button">Back</AppText>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !folder || Boolean(folder.why), busy: trust.isPending }}
                disabled={!folder || Boolean(folder.why) || trust.isPending}
                onPress={use}
                style={{ flex: 1, height: 50, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center', opacity: folder && !folder.why ? 1 : 0.5 }}>
                {trust.isPending ? (
                  <ActivityIndicator color={colors.bg} />
                ) : (
                  <AppText variant="button" numberOfLines={1} style={{ color: colors.buttonLightText }}>
                    {confirm ? `${share ? 'Share' : 'Trust'} and ${action.toLowerCase()}` : folder ? `${action}: ${folder.name}` : action}
                  </AppText>
                )}
              </Pressable>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

function FolderRow({ name, detail, repo, first, disabled, onPress }: { name: string; detail?: string; repo?: boolean; first?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${name}, ${detail}. Open` : `${name}. Open`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 14, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.s2 : 'transparent', opacity: disabled ? 0.5 : 1 })}>
      <Icon name="folder" size={18} color={repo ? colors.blue : colors.mu} />
      <AppText variant="settingLabel" numberOfLines={1} style={{ flex: 1 }}>
        {name}
      </AppText>
      {detail ? <AppText variant="caption">{detail}</AppText> : null}
      <Icon name="chevronRight" size={13} color={colors.mu2} />
    </Pressable>
  );
}
