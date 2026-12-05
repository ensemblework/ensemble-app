import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { canAddProfile, profilePlaceLine, QUICK_PROFILE_ID, type RunProfile } from '@/api/hub/run-profiles';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { showActionSheet } from '@/screens/more/web';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { agentsFor, autoText, profileAgentText, type AssignData } from './data';
import { CloseButton } from './parts';

type Props = {
  data: AssignData;
  taskTitle: string | null;
  /** The profile being assigned with, while the request is out. */
  pendingId: string | null;
  error: string | null;
  onAssign: (profile: RunProfile) => void;
  onCustom: () => void;
  onNew: () => void;
  onEdit: (profile: RunProfile) => void;
  onMakeDefault: (profile: RunProfile) => void;
  onDelete: (profile: RunProfile) => void;
  /** A profile change is being saved. */
  saving: boolean;
  onClose: () => void;
};

/**
 * Step 1 of Assign: the saved run profiles (up to three, as on the web), each assigned with one tap;
 * "New profile" makes another; Custom opens every option (step 2).
 */
export function ProfilesStep({ data, taskTitle, pendingId, error, onAssign, onCustom, onNew, onEdit, onMakeDefault, onDelete, saving, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const settings = data.settings.data;
  const devices = data.runners.data?.devices ?? [];
  const canAdd = canAddProfile(settings?.rawProfiles ?? []);
  // A tap needs the computers to know where the run goes.
  const busy = pendingId !== null || !data.runners.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.sheet }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.xl, paddingBottom: Math.max(insets.bottom, space.lg) + space.lg, gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="sheetTitle" accessibilityRole="header">
              Assign to an agent
            </AppText>
            <AppText variant="rowPreview" numberOfLines={2}>
              {taskTitle ?? (data.task.isPending ? 'Loading the task…' : 'Choose how it runs.')}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {canAdd && settings ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New profile"
                onPress={() => {
                  haptics.tap();
                  onNew();
                }}
                hitSlop={8}
                style={{ width: 36, height: 36, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="add" size={18} />
              </Pressable>
            ) : null}
            <CloseButton onPress={onClose} />
          </View>
        </View>

        <AppText variant="section">Run profiles</AppText>

        {data.failed ? (
          <View style={{ gap: space.sm }}>
            <AppText variant="callout" accessibilityRole="alert" style={{ color: colors.red }}>
              {data.failed.message}
            </AppText>
            <Pressable accessibilityRole="button" onPress={() => (void data.settings.refetch(), void data.runners.refetch())} style={{ alignSelf: 'flex-start', height: 36, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: colors.s2, justifyContent: 'center' }}>
              <AppText variant="buttonSmall">Try again</AppText>
            </Pressable>
          </View>
        ) : !settings ? (
          <View style={{ gap: space.sm }}>
            {[0, 1].map((row) => (
              <View key={row} style={{ height: 104, borderRadius: radius.lg, backgroundColor: colors.s1, opacity: 0.6 }} />
            ))}
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            {data.profiles.map((profile) => {
              const device = devices.find((row) => row.id === profile.deviceId) ?? null;
              const agents = agentsFor({ catalog: data.catalog.data, computers: data.subscriptions.data }, device);
              const auto = autoText(settings, data.complexity, agents);
              const agent = profileAgentText(profile, agents, auto);
              const isDefault = profile.id === data.defaultChoice.id;
              const builtIn = profile.id === QUICK_PROFILE_ID && !settings.runProfiles.length;
              const where = profilePlaceLine(profile, device?.name ?? (profile.deviceId ? 'a computer no longer paired' : null));
              const pending = pendingId === profile.id;
              return (
                <View key={profile.id} style={{ flexDirection: 'row', alignItems: 'stretch', borderRadius: radius.lg, backgroundColor: colors.s1, borderWidth: 1, borderColor: isDefault ? colors.glassLine : colors.line, overflow: 'hidden', borderCurve: 'continuous' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Assign with ${profile.name}${isDefault ? ', the default' : ''}: ${agent.title}${agent.tuning ? `, ${agent.tuning}` : ''}. ${where}`}
                    accessibilityState={{ disabled: busy, busy: pending }}
                    disabled={busy}
                    onPress={() => {
                      haptics.tap();
                      onAssign(profile);
                    }}
                    style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: space.md, padding: 14, backgroundColor: pressed ? colors.s2 : 'transparent', opacity: pendingId !== null && !pending ? 0.5 : 1 })}>
                    <AgentLogo engine={agent.engine} size={40} />
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <AppText variant="cardTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
                          {profile.name}
                        </AppText>
                        {isDefault ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.capsule, backgroundColor: colors.s3 }}>
                            <Icon name="star" size={10} color={colors.tx2} />
                            <AppText variant="badge">Default</AppText>
                          </View>
                        ) : null}
                      </View>
                      <AppText variant="small" numberOfLines={1}>
                        {agent.title}
                      </AppText>
                      {agent.tuning ? (
                        <AppText variant="caption" numberOfLines={1}>
                          {agent.engine === 'ensemble' && agent.title === 'Auto' ? agent.tuning : `Thinking: ${agent.tuning}`}
                        </AppText>
                      ) : null}
                      <AppText variant="caption" numberOfLines={2}>
                        {where}
                      </AppText>
                      {builtIn ? <AppText variant="caption" style={{ color: colors.mu2 }}>Built in. Save your own with +.</AppText> : null}
                    </View>
                    {pending ? <ActivityIndicator color={colors.mu} /> : <Icon name="send" size={16} color={colors.mu} />}
                  </Pressable>
                  {!builtIn ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`More for ${profile.name}`}
                      disabled={busy || saving}
                      onPress={() => {
                        haptics.tap();
                        showActionSheet({
                          title: profile.name,
                          actions: [
                            { label: 'Edit', onPress: () => onEdit(profile) },
                            ...(isDefault ? [] : [{ label: 'Make default', onPress: () => onMakeDefault(profile) }]),
                            { label: 'Delete', destructive: true, onPress: () => onDelete(profile) },
                          ],
                        });
                      }}
                      style={({ pressed }) => ({ width: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: colors.line, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
                      <Icon name="more" size={18} color={colors.tx2} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {!canAdd ? <AppText variant="caption">Three profiles saved. Change one, or delete one to make another.</AppText> : null}
          </View>
        )}

        {error ? (
          <AppText variant="callout" accessibilityRole="alert" style={{ color: colors.red }}>
            {error}
          </AppText>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Custom: choose the agent, where it works, the mode and more"
          disabled={!settings || busy}
          onPress={() => {
            haptics.tap();
            onCustom();
          }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: 14, borderRadius: radius.lg, backgroundColor: pressed ? colors.s2 : colors.s1, borderWidth: 1, borderColor: colors.line, opacity: settings ? 1 : 0.5 })}>
          <View style={{ width: 40, height: 40, borderRadius: radius.capsule, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="settings" size={18} color={colors.tx2} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="cardTitle">Custom</AppText>
            <AppText variant="caption">Agent and model, thinking, where it runs and works, mode and more.</AppText>
          </View>
          <Icon name="chevronRight" size={14} color={colors.mu2} />
        </Pressable>
      </ScrollView>
    </View>
  );
}
