import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStartCodeThread } from '@/api/hub/assign';
import { MODES } from '@/api/hub/assign-rules';
import { repoName, useRepos } from '@/api/hub/code';
import { useDevices } from '@/api/hub/devices';
import { useSubscriptions } from '@/api/hub/models';
import { agentOptions, fitChoice, isCodeEngine, modelOf, pickerEngineModel, type AgentChoice } from '@/api/hub/models-view';
import { useRoles } from '@/api/hub/roles';
import { teamToSend, type TeamChoice } from '@/api/hub/roles-model';
import { defaultProfile, profileAgent, quickProfile, useAssignSettings, type RunMode, type RunProfile } from '@/api/hub/run-profiles';
import { useEnsembleSkills } from '@/api/hub/thread-skills';
import { keptThreadSkills, type ThreadSkills } from '@/api/hub/thread-skills-model';
import type { ThreadImage } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { EffortField, EffortSheet, hasTuning } from '@/components/effort-picker';
import { FolderBrowserSheet } from '@/components/folder-browser';
import { Icon } from '@/components/icon';
import { ModelField, ModelPickerSheet } from '@/components/model-picker';
import { pressFeedback } from '@/components/press-feedback';
import { SegmentedControl } from '@/components/segmented-control';
import { openInTab } from '@/components/split-view';
import { colors, radius, space, type } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { sameFolder } from '@/utils/folder-key';
import { haptics } from '@/utils/haptics';

import { chosenComputer, useComputerChoice } from './computer-store';
import { NewThreadFolderSheet } from './new-thread-folder';
import { useRecentFolders } from './new-thread-recent';
import { useTeamMemory } from './team-memory';
import { SkillsField, SkillsSheet } from './skills-sheet';
import { TeamField, TeamSheet } from './team-sheet';

/**
 * New thread (design/02-agents/05-new-thread-sheet.png), as the web's Code tab starts one: prompt with
 * image thumbnails, the run profile it starts from, the folder (one used lately, the folders Code can
 * use, any folder on the computer through the folder browser, or a new one), an optional name, the agent
 * and model with its thinking and context, the run mode, and the orange send (Start thread does the
 * same). Starts on the computer picked on Agents home (changeable here). Images go up as files attached
 * to the thread. The profile gives the run its sandbox, internet, git, limits and instructions.
 *
 * It opens as a page sheet (`presentation: 'modal'`): in a form sheet it drew empty on the iPhone
 * (react-native-screens resizes a form sheet's first scroll view to the sheet's frame).
 */

const MAX_IMAGES = 4;
const RUN_MODES: readonly { label: string; mode: RunMode }[] = [
  { label: 'Ask', mode: 'ask' },
  { label: 'Review only', mode: 'review' },
  { label: 'Unattended', mode: 'unattended' },
];

export function NewThreadScreen() {
  const insets = useSafeAreaInsets();
  const devices = useDevices();
  const deviceId = useComputerChoice((s) => s.deviceId);
  const pickComputer = useComputerChoice((s) => s.pick);
  const computer = chosenComputer(devices.data, deviceId);
  const repos = useRepos(computer?.id ?? null);
  const subscriptions = useSubscriptions();
  const settings = useAssignSettings();
  const recentByDevice = useRecentFolders((s) => s.byDevice);
  const rememberFolder = useRecentFolders((s) => s.remember);
  const start = useStartCodeThread();
  const roles = useRoles();
  const roleList = roles.data ?? [];
  const lastTeam = useTeamMemory((s) => s.last);
  const rememberTeam = useTeamMemory((s) => s.remember);

  const [prompt, setPrompt] = useState('');
  const [title, setTitle] = useState('');
  const [images, setImages] = useState<ThreadImage[]>([]);
  // undefined: not picked yet (the newest recent folder, else the first one Code can use, stands in); null: a new folder.
  const [folder, setFolder] = useState<string | null | undefined>(undefined);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [picked, setPicked] = useState<AgentChoice | null>(null);
  const [mode, setMode] = useState<RunMode | null>(null);
  const [picker, setPicker] = useState<'folder' | 'agent' | 'tuning' | 'computer' | 'team' | 'skills' | null>(null);
  // undefined: not changed here (the team this phone started its last thread with, else the profile's).
  const [teamPick, setTeamPick] = useState<TeamChoice | undefined>(undefined);
  // undefined: not changed here (the profile's choice); null: as Ensemble picks them.
  const [skillsPick, setSkillsPick] = useState<ThreadSkills | null | undefined>(undefined);
  const ensembleSkills = useEnsembleSkills();
  const [browsing, setBrowsing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // The run profile: the one picked here, else the default (Quick while none is saved).
  const saved = settings.data?.runProfiles ?? [];
  const quick = useMemo(() => quickProfile(settings.data?.orchestration), [settings.data?.orchestration]);
  // Settings that cannot be read leave the built-in Quick profile, so a thread can still start.
  const fallbackProfile = settings.data ? defaultProfile(saved, settings.data.defaultRunProfileId, quick) : settings.isError ? quick : null;
  const profile: RunProfile | null = saved.find((row) => row.id === profileId) ?? fallbackProfile;

  // The coding agents on this computer, with their models as it reported them.
  const planComputer = subscriptions.data?.find((row) => row.id === computer?.id) ?? null;
  const agents = useMemo(() => agentOptions({ computer: planComputer, capabilities: computer?.capabilities, keys: false }), [planComputer, computer?.capabilities]);
  // The agent: picked here, else the profile's when it is a coding agent ready here, else the first ready one on its default model.
  const fromProfile = profile ? profileAgent(profile) : null;
  const fallbackAgent: AgentChoice | null =
    fromProfile && isCodeEngine(fromProfile.provider) && agents.some((row) => row.id === fromProfile.provider && row.ready)
      ? fromProfile
      : (() => {
          const ready = agents.find((row) => row.ready);
          return ready ? { provider: ready.id, model: '', effort: 'default' } : null;
        })();
  const choice = picked && agents.some((row) => row.id === picked.provider) ? picked : fallbackAgent;
  const chosenModel = modelOf(agents, choice);
  const runMode: RunMode = mode ?? profile?.mode ?? 'review';
  // The team: picked here, else the profile's when it has one on, else the one this phone used last.
  const profileTeam = profile?.team?.on && profile.team.roleIds.length ? { on: true, roleIds: [...profile.team.roleIds] } : null;
  const team: TeamChoice = teamPick ?? profileTeam ?? lastTeam;
  const teamShown = roleList.length > 0;
  // The skills: picked here, else the profile's. No Skills row where the space has the Skills module off.
  const skills: ThreadSkills | null = skillsPick !== undefined ? skillsPick : keptThreadSkills(profile?.skills ?? null);
  const skillsShown = Boolean(ensembleSkills.data);

  const recent = computer ? (recentByDevice[computer.id] ?? []) : [];
  const profileFolder = profile?.place?.kind === 'folder' && profile.deviceId === computer?.id ? (profile.place.path ?? null) : null;
  const standIn = recent[0] ?? profileFolder ?? repos.data?.[0]?.path ?? null;
  const folderPath = folder === undefined ? standIn : folder;
  const folderRow = folderPath ? (repos.data?.find((row) => sameFolder(row.path, folderPath)) ?? { path: folderPath, name: repoName(folderPath), branch: null }) : null;
  // Until the folder list has loaded (or the person picked one), sending would start in a new workspace folder they did not choose.
  const folderKnown = folder !== undefined || repos.isSuccess || repos.isError || recent.length > 0;
  const canStart = Boolean(prompt.trim()) && Boolean(computer) && Boolean(choice) && Boolean(profile) && folderKnown && !start.isPending;

  async function addImages() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_IMAGES - images.length, base64: true, quality: 0.8 });
    if (result.canceled) return;
    const pickedImages = result.assets
      .filter((asset) => asset.base64)
      .map((asset, index) => ({
        uri: asset.uri,
        base64: asset.base64!,
        filename: asset.fileName ?? `image-${Date.now()}-${index}.jpg`,
        mediaType: asset.mimeType ?? 'image/jpeg',
      }));
    if (pickedImages.length) haptics.select();
    setImages((prev) => [...prev, ...pickedImages].slice(0, MAX_IMAGES));
  }

  function applyProfile(next: RunProfile) {
    haptics.select();
    setProfileId(next.id);
    // The profile's agent, mode and folder (its own computer's) take over from earlier picks.
    setPicked(null);
    setMode(null);
    // The profile's skills take over from a choice made here.
    setSkillsPick(undefined);
    // A profile with a team brings it; one without leaves the team as it was.
    if (next.team?.on && next.team.roleIds.length) setTeamPick(undefined);
    if (next.place?.kind === 'folder' && next.deviceId === computer?.id && next.place.path) setFolder(next.place.path);
  }

  function send() {
    if (!canStart || !computer || !choice || !profile) return;
    setProblem(null);
    haptics.tap();
    start.mutate(
      {
        prompt: prompt.trim(),
        title: title.trim() || null,
        images,
        deviceId: computer.id,
        folder: folderPath,
        choice: fitChoice(choice, chosenModel),
        view: pickerEngineModel(chosenModel),
        mode: runMode,
        profile,
        ...(teamShown ? { team: teamToSend(team, roleList) } : {}),
        ...(skillsShown ? { skills } : {}),
      },
      {
        onSuccess: ({ threadId }) => {
          haptics.success();
          if (folderPath) rememberFolder(computer.id, folderPath);
          if (teamShown) rememberTeam(teamToSend(team, roleList));
          const href = { pathname: '/agents/[threadId]', params: { threadId } } as const;
          // On an iPad the new thread replaces the open one beside the list (openInTab).
          openInTab(href, () => {
            router.back();
            router.push(href);
          });
        },
        // The prompt, images and choices stay as they are, to try again.
        onError: (error) => {
          haptics.error();
          setProblem(error instanceof Error ? error.message : "Couldn't start the thread. Try again.");
        },
      },
    );
  }

  const noComputer = !devices.isPending && !computer;
  const many = (devices.data?.length ?? 0) > 1;

  return (
    // Android shows the modal full screen with no swipe down, so no grabber (the root layout leaves room for the status bar).
    <View style={{ flex: 1, backgroundColor: colors.sheet }}>
      {process.env.EXPO_OS === 'android' ? null : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignItems: 'center', paddingTop: space.xs }}>
          <View style={{ width: 36, height: 5, borderRadius: radius.capsule, backgroundColor: colors.s3 }} />
        </View>
      )}
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: space.xxl, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md }}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="sheetTitle" accessibilityRole="header">
              New thread
            </AppText>
            {computer && many ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Start an agent on ${computer.name}. Change computer`}
                onPress={() => {
                  haptics.tap();
                  setPicker('computer');
                }}
                hitSlop={6}
                style={(state) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }, pressFeedback(state)]}>
                <AppText variant="rowPreview">Start an agent on {computer.name}.</AppText>
                <Icon name="chevronDown" size={12} color={colors.mu} />
              </Pressable>
            ) : (
              <AppText variant="rowPreview">{computer ? `Start an agent on ${computer.name}.` : noComputer ? 'Pair a computer first, from the account sheet.' : 'Finding your computers…'}</AppText>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => goBackOr('/agents')}
            hitSlop={8}
            style={(state) => [{ width: 36, height: 36, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }, pressFeedback(state)]}>
            <Icon name="close" size={16} />
          </Pressable>
        </View>

        <Field label="Prompt">
          <View style={{ minHeight: 122, borderRadius: radius.xl, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, padding: 14, paddingTop: 12, borderCurve: 'continuous' }}>
            <TextInput
              value={prompt}
              onChangeText={setPrompt}
              placeholder="What should the agent do?"
              placeholderTextColor={colors.mu}
              accessibilityLabel="Prompt"
              autoFocus
              multiline
              maxLength={8000}
              style={[type.body, { minHeight: 44, maxHeight: 180, textAlignVertical: 'top' }]}
            />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 10 }}>
              {images.map((image, index) => (
                <View key={image.uri} style={{ width: 54, height: 54, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassLine, overflow: 'hidden' }}>
                  <Image source={{ uri: image.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel={`Image ${index + 1}`} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove image ${index + 1}`}
                    hitSlop={8}
                    onPress={() => {
                      haptics.tap();
                      setImages((prev) => prev.filter((row) => row.uri !== image.uri));
                    }}
                    style={(state) => [{ position: 'absolute', top: 3, right: 3, width: 18, height: 18, borderRadius: radius.capsule, backgroundColor: colors.dim, alignItems: 'center', justifyContent: 'center' }, pressFeedback(state)]}>
                    <Icon name="close" size={10} color={colors.tx} />
                  </Pressable>
                </View>
              ))}
              {images.length < MAX_IMAGES ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add images"
                  hitSlop={6}
                  onPress={() => {
                    haptics.tap();
                    void addImages();
                  }}
                  style={(state) => [{ width: 32, height: 32, borderRadius: radius.capsule, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }, pressFeedback(state)]}>
                  <Icon name="add" size={16} color={colors.tx2} />
                </Pressable>
              ) : null}
              <View style={{ flex: 1 }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Start thread"
                accessibilityState={{ disabled: !canStart, busy: start.isPending }}
                disabled={!canStart}
                onPress={send}
                style={(state) => [{ width: 38, height: 38, borderRadius: radius.capsule, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: canStart || start.isPending ? 1 : 0.55 }, pressFeedback(state)]}>
                {start.isPending ? <ActivityIndicator color={colors.bg} /> : <Icon name="send" size={18} color={colors.bg} />}
              </Pressable>
            </View>
          </View>
        </Field>

        {saved.length ? (
          <Field label="Run profile">
            <View accessibilityRole="radiogroup" accessibilityLabel="Run profile" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {saved.map((row) => {
                const on = row.id === profile?.id;
                return (
                  <Pressable
                    key={row.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => !on && applyProfile(row)}
                    style={(state) => [{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: on ? colors.segmentOn : colors.s1, borderWidth: 1, borderColor: on ? colors.glassLine : colors.line }, pressFeedback(state)]}>
                    <AppText variant="filterLabel" style={{ color: on ? colors.tx : colors.tx2 }}>
                      {row.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </Field>
        ) : null}

        <Field label="Folder">
          <SelectRow
            label={folderRow ? folderRow.name : folder === undefined && repos.isPending && computer ? 'Loading folders…' : 'New folder'}
            detail={folderRow ? folderRow.path : folder === undefined && repos.isPending ? undefined : 'In Ensemble’s workspace'}
            leading={<View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: folderRow ? colors.blue : colors.mu2 }} />}
            onPress={() => setPicker('folder')}
            disabled={!computer}
          />
        </Field>

        <Field label="Thread name" optional>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Auto from prompt"
            placeholderTextColor={colors.mu2}
            accessibilityLabel="Thread name, optional"
            maxLength={200}
            style={[type.field, { fontWeight: '400', height: 50, borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 }]}
          />
        </Field>

        <Field label="Agent">
          <ModelField agents={agents} value={choice} onPress={() => setPicker('agent')} disabled={!computer} placeholder={computer ? (subscriptions.isPending ? 'Loading agents…' : 'No agent is signed in here') : 'Agent'} />
        </Field>

        {choice && hasTuning(chosenModel) ? (
          <Field label="Thinking and context">
            <EffortField value={choice} model={chosenModel} onPress={() => setPicker('tuning')} />
          </Field>
        ) : null}

        {teamShown || roles.isPending ? (
          <Field label="Team" optional>
            <TeamField value={team} roles={roleList} loading={roles.isPending} onPress={() => setPicker('team')} />
          </Field>
        ) : null}

        {skillsShown ? (
          <Field label="Skills" optional>
            <SkillsField value={skills} onPress={() => setPicker('skills')} />
          </Field>
        ) : null}

        <Field label="Run mode">
          <SegmentedControl
            variant="solid"
            values={RUN_MODES.map((row) => row.label)}
            selectedIndex={RUN_MODES.findIndex((row) => row.mode === runMode)}
            onChange={(index) => {
              haptics.select();
              setMode(RUN_MODES[index]!.mode);
            }}
          />
          <AppText variant="caption" style={{ paddingHorizontal: 2 }}>
            {MODES.find((row) => row.id === runMode)?.text}
          </AppText>
        </Field>

        {problem ? (
          <AppText variant="callout" accessibilityRole="alert" style={{ color: colors.red }}>
            {problem}
          </AppText>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 18, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.lg) + space.xs, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.sheet }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canStart, busy: start.isPending }}
          disabled={!canStart}
          onPress={send}
          style={(state) => [{ height: 54, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center', opacity: canStart || start.isPending ? 1 : 0.5 }, pressFeedback(state)]}>
          <AppText variant="headline" style={{ color: colors.buttonLightText }}>
            {start.isPending ? 'Starting…' : 'Start thread'}
          </AppText>
        </Pressable>
      </View>

      {computer ? (
        <NewThreadFolderSheet
          visible={picker === 'folder'}
          computerName={computer.name}
          repos={repos.data}
          reposError={repos.isError ? (repos.error instanceof Error ? repos.error.message : 'Folders could not be read.') : null}
          recent={recent}
          value={folderPath}
          onPick={setFolder}
          onBrowse={() => setBrowsing(true)}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {computer ? (
        <FolderBrowserSheet
          visible={browsing}
          deviceId={computer.id}
          computerName={computer.name}
          title="Pick a folder for the agent"
          action="Use folder"
          fallback={repos.data?.map((row) => ({ path: row.path, name: row.name }))}
          onPick={(pickedFolder) => {
            setFolder(pickedFolder.path);
            setBrowsing(false);
          }}
          onClose={() => setBrowsing(false)}
        />
      ) : null}
      <ModelPickerSheet visible={picker === 'agent'} agents={agents} value={choice} subtitle={computer ? `On ${computer.name}` : undefined} onPick={(next) => next && setPicked(next)} onClose={() => setPicker(null)} />
      {choice ? <EffortSheet visible={picker === 'tuning'} value={choice} model={chosenModel} subtitle={chosenModel?.label} onChange={setPicked} onClose={() => setPicker(null)} /> : null}
      <TeamSheet visible={picker === 'team'} value={team} roles={roleList} scope="new" loading={roles.isPending} onChange={setTeamPick} onClose={() => setPicker(null)} />
      <SkillsSheet visible={picker === 'skills'} value={skills} scope="new" onChange={setSkillsPick} onClose={() => setPicker(null)} />
      <ChoiceSheet visible={picker === 'computer'} title="Computer" onClose={() => setPicker(null)}>
        {(devices.data ?? []).map((row, index) => (
          <ChoiceRow
            key={row.id}
            first={index === 0}
            title={row.name}
            detail={row.online ? 'Online' : 'Offline: the thread starts when it is back'}
            leading={<View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: row.online ? colors.green : colors.mu2 }} />}
            selected={row.id === computer?.id}
            onPress={() => {
              haptics.select();
              pickComputer(row.id);
              // Another computer has its own folders and agents.
              setFolder(undefined);
              setPicked(null);
              setPicker(null);
            }}
          />
        ))}
      </ChoiceSheet>
    </View>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 2 }}>
        <AppText variant="meta" style={{ fontWeight: '500' }}>
          {label}
        </AppText>
        {optional ? (
          <AppText variant="meta" color="mu2">
            Optional
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function SelectRow({ label, detail, leading, onPress, disabled }: { label: string; detail?: string; leading?: React.ReactNode; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}. Change` : `${label}. Change`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={(state) => [{ height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, opacity: disabled ? 0.6 : 1 }, pressFeedback(state)]}>
      {leading}
      <AppText variant="field" numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
      {detail ? (
        <AppText variant="rowPreview" numberOfLines={1} style={{ flex: 1, color: colors.mu2 }}>
          {detail}
        </AppText>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </Pressable>
  );
}
