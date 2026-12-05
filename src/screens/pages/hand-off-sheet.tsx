import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { deviceAgents, useDevices, type Device } from '@/api/hub/devices';
import { defaultComputer, defaultRunProfile, handOffInput, handOffProblem, useHandOff, useRunProfiles, type HandOffResult } from '@/api/hub/handoff';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { PropertyRow } from '@/components/property-row';
import { engineLabel } from '@/screens/agents/agent-mark';
import { ActionMenu, type MenuGroup } from '@/screens/node-create/action-menu';
import { colors, radius, space } from '@/theme';

import { PageSheet, SheetButton } from './page-sheet';

type Props = {
  visible: boolean;
  taskId: string;
  onClose: () => void;
  /** Saves the page's last edits, so the agent reads the page as it is now; says why not when it cannot. */
  beforeSend: () => Promise<string | null>;
};

const MODE: Record<string, string> = { ask: 'Asks before each command', review: 'Review only', unattended: 'Runs unattended' };

/**
 * "Hand off to an agent" (the web's Quick assign with its default run profile): which paired
 * computer and which agent, picked here when there is a choice, then a clear "Handed off" with
 * where to follow it. Opens from the task page's bottom bar.
 */
export function HandOffSheet({ visible, taskId, onClose, beforeSend }: Props) {
  const profiles = useRunProfiles();
  const devices = useDevices();
  const handOff = useHandOff(taskId);
  const [computerId, setComputerId] = useState<string | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  // Closed while the page was still saving: nothing is sent.
  const closed = useRef(false);
  const [done, setDone] = useState<{ result: HandOffResult; agent: string; computer: Device | null } | null>(null);

  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    // Each opening starts from the defaults.
    if (visible) {
      setComputerId(null);
      setEngine(null);
      setDone(null);
      setSaveProblem(null);
    }
  }
  // And without the last attempt's error.
  const resetHandOff = handOff.reset;
  useEffect(() => {
    closed.current = !visible;
    if (visible) resetHandOff();
  }, [visible, resetHandOff]);

  const loading = profiles.isPending || devices.isPending;
  const failed = profiles.isError || devices.isError;
  const profile = profiles.data ? defaultRunProfile(profiles.data) : null;
  const list = devices.data ?? [];
  const computer = profile ? (list.find((device) => device.id === computerId) ?? defaultComputer(profile, list)) : null;
  const agents = deviceAgents(computer).filter((agent) => agent.signedIn !== false);
  const chosenEngine = engine && agents.some((agent) => agent.id === engine) ? engine : null;
  const agentName = (id: string) => (id === 'ensemble' ? "Ensemble's agent" : engineLabel(id));
  const agent = agentName(chosenEngine ?? profile?.engine ?? 'ensemble');
  const problem = profile ? handOffProblem(profile, list, computer) : null;
  const busy = saving || handOff.isPending;

  async function send() {
    if (!profile || problem || busy) return;
    setSaving(true);
    setSaveProblem(null);
    let unsaved: string | null;
    try {
      unsaved = await beforeSend();
    } finally {
      setSaving(false);
    }
    if (closed.current) return;
    if (unsaved) return setSaveProblem(unsaved);
    const sentTo = computer;
    handOff.mutate(handOffInput(taskId, profile, { computer: sentTo, engine: chosenEngine }), {
      onSuccess: (result) => setDone({ result, agent, computer: sentTo }),
    });
  }

  if (done) {
    const later = done.computer && !done.computer.online;
    return (
      <PageSheet visible={visible} title="Handed off" onClose={onClose}>
        <View style={{ alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm }} accessibilityLiveRegion="polite">
          <View style={{ width: 56, height: 56, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenSoft, borderWidth: 1, borderColor: colors.greenLine }}>
            <Icon name="check" size={26} color={colors.green} />
          </View>
          <AppText variant="callout" style={{ textAlign: 'center' }}>
            {done.computer ? `${done.agent} has it on ${done.computer.name}.` : `${done.agent} has it.`}{' '}
            {later ? `${done.computer!.name} is offline: the run starts when it is back.` : 'Follow it on this page or in Runs.'}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm, padding: space.lg }}>
          {done.result.threadId ? (
            <SheetButton
              label="Open thread"
              onPress={() => {
                onClose();
                router.push({ pathname: '/agents/[threadId]', params: { threadId: done.result.threadId! } }, { withAnchor: true });
              }}
            />
          ) : (
            <SheetButton
              label="Open Runs"
              onPress={() => {
                onClose();
                router.push('/more/runs', { withAnchor: true });
              }}
            />
          )}
          <SheetButton label="Done" primary onPress={onClose} />
        </View>
      </PageSheet>
    );
  }

  const computerGroups: MenuGroup[] = [
    {
      key: 'computers',
      items: list.map((device) => ({
        key: device.id,
        label: device.online ? device.name : `${device.name} · offline`,
        icon: 'computer' as const,
        checked: device.id === computer?.id,
        onPress: () => setComputerId(device.id),
      })),
    },
  ];
  const agentGroups: MenuGroup[] = [
    { key: 'profile', items: [{ key: 'profile', label: `${agentName(profile?.engine ?? 'ensemble')} (profile)`, checked: !chosenEngine, onPress: () => setEngine(null) }] },
    ...(agents.length
      ? [{ key: 'agents', title: computer ? `On ${computer.name}` : undefined, items: agents.filter((row) => row.id !== profile?.engine).map((row) => ({ key: row.id, label: engineLabel(row.id), checked: chosenEngine === row.id, onPress: () => setEngine(row.id) })) }]
      : []),
  ].filter((group) => group.items.length > 0);

  return (
    <PageSheet visible={visible} title="Hand off to an agent" subtitle={profile ? `With your “${profile.name}” run profile · ${MODE[profile.mode] ?? profile.mode}` : undefined} onClose={onClose}>
      {loading ? (
        <ActivityIndicator color={colors.mu} style={{ marginVertical: space.xxl }} />
      ) : failed ? (
        <AppText variant="callout" style={{ paddingHorizontal: space.lg + 2, paddingVertical: space.lg }}>
          Couldn&apos;t load your computers and run profiles. Check the connection and try again.
        </AppText>
      ) : (
        <View style={{ paddingHorizontal: space.lg + 2 }}>
          {list.length > 1 ? (
            <ActionMenu label={`Computer: ${computer?.name ?? 'none'}. Change computer`} groups={computerGroups} stretch>
              <PropertyRow icon="computer" label="Computer" trailing={<Choice text={computer?.name ?? 'None'} dot={computer ? (computer.online ? colors.green : colors.mu2) : undefined} />} />
            </ActionMenu>
          ) : (
            <PropertyRow icon="computer" label="Computer" trailing={<Choice text={computer?.name ?? 'No paired computer'} dot={computer ? (computer.online ? colors.green : colors.mu2) : undefined} still />} />
          )}
          {agentGroups.length > 1 || (agentGroups[0]?.items.length ?? 0) > 1 ? (
            <ActionMenu label={`Agent: ${agent}. Change agent`} groups={agentGroups} stretch>
              <PropertyRow icon="sparkle" label="Agent" trailing={<Choice text={agent} />} />
            </ActionMenu>
          ) : (
            <PropertyRow icon="sparkle" label="Agent" trailing={<Choice text={agent} still />} />
          )}
          {problem || saveProblem || handOff.error ? (
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm, padding: space.md, borderRadius: radius.sm, backgroundColor: colors.redSoft }} accessibilityLiveRegion="polite">
              <Icon name="alert" size={16} color={colors.red} />
              <AppText variant="caption" style={{ flex: 1, color: colors.tx2 }}>
                {problem ?? saveProblem ?? handOff.error?.message ?? 'Try again.'}
              </AppText>
            </View>
          ) : computer && !computer.online ? (
            <AppText variant="caption" style={{ marginTop: space.sm }}>
              {computer.name} is offline. The run starts when Ensemble is running there again.
            </AppText>
          ) : null}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: space.sm, padding: space.lg }}>
        <SheetButton
          label="Cancel"
          onPress={() => {
            closed.current = true;
            onClose();
          }}
        />
        <SheetButton label={saving ? 'Saving the page…' : handOff.isPending ? 'Handing off…' : handOff.isError ? 'Try again' : 'Hand off'} primary disabled={loading || failed || !profile || Boolean(problem) || busy} onPress={() => void send()} />
      </View>
    </PageSheet>
  );
}

/** A picked value: its name, a dot for a computer's online state, and the chevron when it opens a menu. */
function Choice({ text, dot, still = false }: { text: string; dot?: string; still?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1 }}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: dot }} /> : null}
      <AppText variant="property" numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </AppText>
      {still ? null : <Icon name="chevronUpDown" size={13} color={colors.mu} />}
    </View>
  );
}
