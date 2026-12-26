import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { earlierRunLabel } from '@/api/hub/assign';
import { CLOUD_OFFERS, MODES, SERVER, teamWorks } from '@/api/hub/assign-rules';
import { useRoles } from '@/api/hub/roles';
import { teamIsOn, TEAM_OFF } from '@/api/hub/roles-model';
import { useRepos } from '@/api/hub/code';
import { canAddProfile, newProfileId, saveProfilePatch, useSaveProfiles, type RunProfile } from '@/api/hub/run-profiles';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { EffortField, EffortSheet, hasTuning } from '@/components/effort-picker';
import { FolderBrowserSheet } from '@/components/folder-browser';
import { Icon, type IconName } from '@/components/icon';
import { ModelField, ModelPickerSheet } from '@/components/model-picker';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import type { AssignData } from './data';
import { useCustomForm } from './form-model';
import { MoreOptions } from './more-options';
import { TeamField, TeamSheet } from '../agents/team-sheet';
import { Chips, CloseButton, Field, FooterButtons, SelectRow, SwitchRow, TextField, Tiles } from './parts';

export type CustomMode = { kind: 'custom' } | { kind: 'new' } | { kind: 'edit'; profileId: string };

const MODE_ICON: Record<string, IconName> = { ask: 'help', review: 'person', unattended: 'run' };

type Props = {
  data: AssignData;
  mode: CustomMode;
  /** The profile the form starts from. */
  profile: RunProfile;
  taskId: string;
  taskTitle: string | null;
  onBack: () => void;
  onClose: () => void;
  /** Send the request; the screen shows the result. */
  onAssign: (body: Record<string, unknown>, where: string | null) => void;
  assigning: boolean;
  assignError: string | null;
  /** A profile was saved (new or edited): back to the list. */
  onSaved: (name: string) => void;
};

/**
 * Step 2: the web's "Assign to agent" options. Also how a run profile is made or changed (`mode` new
 * or edit): the same options, a name, and Save profile instead of Assign.
 */
export function CustomStep({ data, mode: initialMode, profile, taskId, taskTitle, onBack, onClose, onAssign, assigning, assignError, onSaved }: Props) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<CustomMode>(initialMode);
  const model = useCustomForm(data, { profile, taskId });
  const { form, patch } = model;
  const [name, setName] = useState(initialMode.kind === 'edit' ? profile.name : '');
  const [picker, setPicker] = useState<'agent' | 'tuning' | 'earlier' | 'shared' | 'starter' | 'team' | null>(null);
  const roles = useRoles();
  const roleList = roles.data ?? [];
  const [browsing, setBrowsing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSaveProfiles();
  const repos = useRepos(browsing && model.device ? model.device.id : null);
  const settings = data.settings.data;
  const saved = settings?.runProfiles ?? [];
  const savingProfile = mode.kind !== 'custom';
  const device = model.device;

  const saveProfile = (id: string, profileName: string) => {
    if (!settings) return;
    setProblem(null);
    try {
      const next: RunProfile = { ...model.fields, id, name: profileName.trim() } as RunProfile;
      save.mutate(saveProfilePatch(settings, next), {
        onSuccess: () => {
          haptics.success();
          if (mode.kind === 'custom') patch({ profileId: id });
          else onSaved(profileName.trim());
        },
        onError: (error) => {
          haptics.error();
          setProblem(error instanceof Error ? error.message : "Couldn't save the profile. Try again.");
        },
      });
    } catch (error) {
      haptics.error();
      setProblem(error instanceof Error ? error.message : "Couldn't save the profile.");
    }
  };

  const primary = () => {
    if (savingProfile) {
      if (!name.trim()) {
        haptics.warning();
        setProblem('Name the profile.');
        return;
      }
      saveProfile(mode.kind === 'edit' ? mode.profileId : newProfileId(), name);
      return;
    }
    if (model.blocker) {
      haptics.warning();
      setProblem(model.blocker.text);
      return;
    }
    setProblem(null);
    onAssign(model.request(), model.cloudAgent ? (model.starter?.name ?? null) : (device?.name ?? null));
  };

  const title = mode.kind === 'new' ? 'New profile' : mode.kind === 'edit' ? `Edit “${profile.name}”` : 'Custom';
  const runOnOptions = [
    ...(model.serverRunner ? [{ id: SERVER, text: 'This server', leading: <Icon name="computer" size={15} color={colors.tx2} /> }] : []),
    ...(!model.serverRunner && !model.codeEngine ? [{ id: SERVER, text: 'Ensemble', detail: 'research and writing, no folder', leading: <AgentLogo engine="ensemble" size={18} /> }] : []),
    ...model.devices.map((row) => ({
      id: row.id,
      text: row.name,
      detail: row.online ? 'online' : 'offline: starts when it is back',
      leading: <View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: row.online ? colors.green : colors.mu2 }} />,
    })),
    {
      id: 'agent-cloud',
      text: model.cloudEngine ? CLOUD_OFFERS[model.cloudEngine].name : "Agent's cloud",
      detail: model.cloudEngine ? `In ${CLOUD_OFFERS[model.cloudEngine].name}, on your plan. Keeps going when your computer is off.` : 'In Codex cloud, Copilot cloud, Cursor or Claude Code cloud, on your plan.',
      leading: <AgentLogo engine={model.cloudEngine ?? 'codex'} size={18} />,
    },
  ];
  const runOnValue = model.cloudPick ? 'agent-cloud' : form.runOn;
  const earlierRows = model.earlier.data ?? [];
  const chosenEarlier = earlierRows.find((row) => row.jobId === form.continueFrom);
  const sharedFolders = device?.folders ?? [];
  const blockerText = !savingProfile && model.blocker ? model.blocker.text : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.sheet }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.screen, paddingTop: space.lg }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to profiles" onPress={onBack} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 }}>
          <Icon name="back" size={18} color={colors.tx2} />
          <AppText variant="small">Profiles</AppText>
        </Pressable>
        <View style={{ flex: 1 }} />
        <CloseButton onPress={onClose} />
      </View>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.sm, paddingBottom: space.xxl, gap: 18 }}>
        <View style={{ gap: 4 }}>
          <AppText variant="sheetTitle" accessibilityRole="header" numberOfLines={2}>
            {title}
          </AppText>
          {taskTitle && !savingProfile ? (
            <AppText variant="rowPreview" numberOfLines={2}>
              {taskTitle}
            </AppText>
          ) : savingProfile ? (
            <AppText variant="rowPreview">A saved set of these options, to assign with one tap.</AppText>
          ) : null}
        </View>

        {savingProfile ? (
          <Field label="Name">
            <TextField value={name} onChangeText={setName} placeholder="Name the profile" accessibilityLabel="Profile name" maxLength={40} autoFocus={mode.kind === 'new'} />
          </Field>
        ) : (
          <Field label="Profile" note={!canAddProfile(settings?.rawProfiles ?? []) ? 'Three profiles saved. Save changes to one, or delete one to make another.' : null}>
            <Chips
              label="Profile"
              value={form.profileId}
              onChange={(id) => {
                if (id === '__new') {
                  // Save these options as a new profile, as the web's "New profile".
                  setName('');
                  setMode({ kind: 'new' });
                  return;
                }
                const next = data.profiles.find((row) => row.id === id);
                if (next) model.applyProfile(next);
              }}
              options={[
                ...data.profiles.map((row) => ({ id: row.id, text: row.id === form.profileId && model.modified ? `${row.name} · changed` : row.name })),
                ...(canAddProfile(settings?.rawProfiles ?? []) ? [{ id: '__new', text: '+ New profile' }] : []),
              ]}
            />
          </Field>
        )}

        <Field label="Agent" note={model.agentNote} warn={Boolean(model.agentNote)}>
          <ModelField agents={model.agents} value={form.agent} auto={{ text: model.auto.text, choice: model.auto.choice }} onPress={() => setPicker('agent')} />
        </Field>

        {form.agent && hasTuning(model.chosenModel) ? (
          <Field label="Thinking and context">
            <EffortField value={form.agent} model={model.chosenModel} onPress={() => setPicker('tuning')} />
          </Field>
        ) : null}

        <Field label="Runs on" note={model.devices.length ? null : 'Pair a computer to run your own coding agent: from the account sheet, Pair a computer.'}>
          <Chips label="Runs on" value={runOnValue} onChange={model.pickRunOn} options={runOnOptions} />
          {model.cloudPick && model.starters.length > 1 ? (
            <SelectRow label={`Starts from ${model.starter?.name ?? 'a computer'}`} detail="The computer that starts the cloud run" onPress={() => setPicker('starter')} />
          ) : null}
        </Field>

        {model.cloudPick ? (
          <Field label="Where it works">
            {model.cloudPick === 'codex' ? (
              <TextField
                value={form.cloudPlace.environment ?? ''}
                onChangeText={(environment) => patch({ cloudPlace: { ...form.cloudPlace, environment } })}
                placeholder="Codex environment (matches the repository)"
                accessibilityLabel="Codex environment"
                autoCapitalize="none"
              />
            ) : null}
            {CLOUD_OFFERS[model.cloudPick].where !== 'folder' ? (
              <TextField value={form.repo} onChangeText={(repo) => patch({ repo })} placeholder="Repository: owner/repo (optional)" accessibilityLabel="Repository" autoCapitalize="none" mono />
            ) : null}
            <TextField
              value={form.cloudPlace.base ?? ''}
              onChangeText={(base) => patch({ cloudPlace: { ...form.cloudPlace, base } })}
              placeholder="Starting branch (the folder's, else the default)"
              accessibilityLabel="Starting branch"
              autoCapitalize="none"
              mono
            />
            {model.cloudPick === 'cursor-agent' ? (
              <SwitchRow label="Open a pull request when it finishes" value={form.cloudPlace.pullRequest !== false} onChange={(pullRequest) => patch({ cloudPlace: { ...form.cloudPlace, pullRequest } })} />
            ) : null}
            <SelectRow
              label={form.folderLabel || (CLOUD_OFFERS[model.cloudPick].where === 'folder' ? 'Choose a shared folder' : 'No folder')}
              detail={`Folder on ${model.starter?.name ?? 'your computer'}${CLOUD_OFFERS[model.cloudPick].where === 'folder' ? ': its branch must be on GitHub' : ', optional'}`}
              leading={<Icon name="folder" size={17} color={colors.tx2} />}
              onPress={() => setPicker('shared')}
            />
          </Field>
        ) : model.codeRun ? (
          <Field label="Where it works">
            <Tiles
              label="Where it works"
              value={form.place}
              onChange={(place) => {
                patch({ place });
                if (place === 'folder' && device && !sharedFolders.length && device.online) setBrowsing(true);
              }}
              options={[
                { id: 'fresh', title: 'Its own checkout', text: 'A new folder in your Ensemble workspace; the agent clones or creates what the task needs.' },
                { id: 'continue', title: 'Continue an earlier task', text: 'That folder, and the same agent picks up its own conversation from it.' },
                { id: 'folder', title: `A folder on ${device?.name ?? (form.runOn !== SERVER ? 'a computer no longer paired' : 'this server')}` },
              ]}
            />
            {form.place === 'continue' ? (
              <SelectRow
                label={chosenEarlier ? earlierRunLabel(chosenEarlier, taskId).title : model.earlier.isPending ? 'Loading earlier tasks…' : model.earlier.isError ? 'Could not load earlier tasks' : earlierRows.length ? 'Choose an earlier task' : `No earlier code task ${device ? `on ${device.name}` : 'here'}`}
                detail={chosenEarlier ? earlierRunLabel(chosenEarlier, taskId).detail : model.earlier.isError ? (model.earlier.error as Error).message : null}
                disabled={!earlierRows.length}
                onPress={() => setPicker('earlier')}
              />
            ) : form.place === 'folder' ? (
              device ? (
                <View style={{ gap: space.sm }}>
                  <SelectRow
                    label={form.folderLabel || (sharedFolders.length ? `Choose a folder ${device.name} shares` : `${device.name} has not shared a folder yet`)}
                    detail={form.folderLabel && !sharedFolders.includes(form.folderLabel) ? 'Not shared any more' : null}
                    leading={<Icon name="folder" size={17} color={colors.tx2} />}
                    disabled={!sharedFolders.length && !form.folderLabel}
                    onPress={() => setPicker('shared')}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={!device.online}
                    onPress={() => {
                      haptics.tap();
                      setBrowsing(true);
                    }}
                    style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: colors.s2, opacity: device.online ? 1 : 0.5 }}>
                    <Icon name="folder" size={15} />
                    <AppText variant="buttonSmall">{device.online ? 'Choose another folder…' : `${device.name} is offline`}</AppText>
                  </Pressable>
                </View>
              ) : (
                <View style={{ gap: 6 }}>
                  <TextField
                    value={form.folder}
                    onChangeText={(folder) => {
                      patch({ folder });
                      model.setFolderCheck(null);
                    }}
                    placeholder="/Users/you/projects/my-app"
                    accessibilityLabel="Folder"
                    autoCapitalize="none"
                    mono
                  />
                  {model.folderCheck ? (
                    <AppText variant="caption" style={{ color: model.folderCheck.ok ? colors.green : colors.red }}>
                      {model.folderCheck.text}
                    </AppText>
                  ) : null}
                </View>
              )
            ) : null}
          </Field>
        ) : null}

        {model.codeRun && !model.cloudPick ? (
          <Field label="Mode" note={device && !model.acceptsWeb ? `${device.name} accepts only narrowing settings from here: it asks before each commit, uses its own internet setting, and runs in Ask mode. Change that on ${device.name}.` : null} warn={Boolean(device && !model.acceptsWeb)}>
            <Tiles label="Mode" value={form.mode} onChange={(mode) => patch({ mode })} options={MODES.map((row) => ({ id: row.id, title: row.title, text: row.text, icon: MODE_ICON[row.id] }))} />
          </Field>
        ) : null}

        {model.codeRun && !model.cloudPick && roleList.length ? (
          <Field
            label="Team"
            note={
              teamIsOn(form.team, roleList) && !teamWorks(form, { device: model.device, codeEngine: model.codeEngine })
                ? 'A team works with your own coding agent on a computer, in a folder chosen under Where it works, and without a pull request. This run goes without it.'
                : 'The lead plans the task and hands steps to these roles, each in its own thread on the same computer. Only this run; Save keeps it in the profile.'
            }
            warn={teamIsOn(form.team, roleList) && !teamWorks(form, { device: model.device, codeEngine: model.codeEngine })}>
            <TeamField value={form.team ?? TEAM_OFF} roles={roleList} loading={roles.isPending} onPress={() => setPicker('team')} />
          </Field>
        ) : null}

        <MoreOptions model={model} settings={settings} />
      </ScrollView>

      <View style={{ paddingHorizontal: 18, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.lg) + space.xs, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.sheet }}>
        {problem || assignError || blockerText ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Icon name="alert" size={14} color={problem || assignError ? colors.red : colors.tx2} />
            <AppText variant="caption" accessibilityRole="alert" style={{ flex: 1, color: problem || assignError ? colors.red : colors.tx2 }}>
              {problem ?? assignError ?? blockerText}
            </AppText>
          </View>
        ) : null}
        {savingProfile ? (
          <FooterButtons primary={save.isPending ? 'Saving…' : 'Save profile'} onPrimary={primary} primaryDisabled={!name.trim() || save.isPending} busy={save.isPending} />
        ) : (
          <FooterButtons
            primary={assigning ? 'Assigning…' : 'Assign'}
            onPrimary={primary}
            primaryDisabled={Boolean(model.blocker) || assigning}
            busy={assigning}
            secondary={model.modified && model.activeProfile && saved.some((row) => row.id === model.activeProfile!.id) ? 'Save changes' : null}
            secondaryDisabled={save.isPending}
            onSecondary={() => model.activeProfile && saveProfile(model.activeProfile.id, model.activeProfile.name)}
          />
        )}
        {save.isPending && !savingProfile ? <ActivityIndicator color={colors.mu} /> : null}
      </View>

      <TeamSheet visible={picker === 'team'} value={form.team ?? TEAM_OFF} roles={roleList} scope="new" loading={roles.isPending} onChange={(team) => patch({ team })} onClose={() => setPicker(null)} />
      <ModelPickerSheet
        visible={picker === 'agent'}
        agents={model.agents}
        value={form.agent}
        auto={{ text: model.auto.text, choice: model.auto.choice }}
        subtitle={device ? `On ${device.name}` : undefined}
        onPick={model.pickAgent}
        onClose={() => setPicker(null)}
      />
      {form.agent ? (
        <EffortSheet visible={picker === 'tuning'} value={form.agent} model={model.chosenModel} onChange={(agent) => patch({ agent })} onClose={() => setPicker(null)} subtitle={model.chosenModel?.label} />
      ) : null}
      <ChoiceSheet visible={picker === 'earlier'} title="Continue an earlier task" onClose={() => setPicker(null)}>
        {earlierRows.map((row, index) => {
          const label = earlierRunLabel(row, taskId);
          return (
            <ChoiceRow
              key={row.jobId}
              first={index === 0}
              title={label.title}
              detail={label.detail}
              selected={row.jobId === form.continueFrom}
              onPress={() => {
                haptics.select();
                patch({ continueFrom: row.jobId });
                setPicker(null);
              }}
            />
          );
        })}
      </ChoiceSheet>
      <ChoiceSheet visible={picker === 'shared'} title="Shared folder" subtitle={`Folders ${model.cloudPick ? (model.starter?.name ?? 'the computer') : (device?.name ?? 'the computer')} shares for runs`} onClose={() => setPicker(null)}>
        {model.cloudPick && CLOUD_OFFERS[model.cloudPick].where !== 'folder' ? (
          <ChoiceRow first title="No folder" detail="The repository, or the one linked to the task" selected={!form.folderLabel} onPress={() => (patch({ folderLabel: '' }), setPicker(null))} />
        ) : null}
        {(model.cloudPick ? (model.starter?.folders ?? []) : sharedFolders).map((label, index) => (
          <ChoiceRow
            key={label}
            first={index === 0 && !(model.cloudPick && CLOUD_OFFERS[model.cloudPick].where !== 'folder')}
            title={label}
            leading={<Icon name="folder" size={17} color={colors.tx2} />}
            selected={label === form.folderLabel}
            onPress={() => {
              haptics.select();
              patch({ folderLabel: label, folder: '' });
              setPicker(null);
            }}
          />
        ))}
      </ChoiceSheet>
      <ChoiceSheet visible={picker === 'starter'} title="Starts from" onClose={() => setPicker(null)}>
        {model.starters.map((row, index) => (
          <ChoiceRow
            key={row.id}
            first={index === 0}
            title={row.name}
            detail={[row.online ? 'online' : 'offline: starts when it is back', row.state && !row.state.ready ? (row.state.problem ?? 'cannot start it yet') : null].filter(Boolean).join(' · ')}
            selected={row.id === form.runOn}
            onPress={() => {
              haptics.select();
              patch({ runOn: row.id, folderLabel: '' });
              setPicker(null);
            }}
          />
        ))}
      </ChoiceSheet>
      {device ? (
        <FolderBrowserSheet
          visible={browsing}
          deviceId={device.id}
          computerName={device.name}
          title="Choose where it works"
          action="Choose"
          share
          fallback={repos.data?.map((row) => ({ path: row.path, name: row.name }))}
          onPick={(picked) => {
            patch({ folder: picked.path, folderLabel: picked.label ?? picked.name });
            setBrowsing(false);
          }}
          onClose={() => setBrowsing(false)}
        />
      ) : null}
    </View>
  );
}
