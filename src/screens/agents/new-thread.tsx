import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRepos } from '@/api/hub/code';
import { deviceAgents, useDevices } from '@/api/hub/devices';
import { useStartThread, type RunMode, type ThreadImage } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { SegmentedControl } from '@/components/segmented-control';
import { colors, radius, space, type } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { AgentMark, engineLabel } from './agent-mark';
import { chosenComputer, useComputerChoice } from './computer-store';
import { PickerSheet } from './picker-sheet';

/**
 * New thread (design/02-agents/05-new-thread-sheet.png): prompt with image
 * thumbnails, repository, optional name, agent and model, run mode, and the
 * orange send (Start thread does the same). Starts on the computer picked on
 * Agents home. Images go up as files attached to the thread.
 *
 * It opens as a page sheet (`presentation: 'modal'`): in a form sheet it
 * drew empty on the iPhone (react-native-screens resizes a form sheet's first
 * scroll view to the sheet's frame). The scroll view and the Start thread bar
 * stack in a plain column, so neither depends on the sheet's size.
 *
 * Not built: the Advanced row (branch, worktree, cloud run).
 */

const MODES: readonly { label: string; mode: RunMode }[] = [
  { label: 'Ask', mode: 'ask' },
  { label: 'Review only', mode: 'review' },
  { label: 'Unattended', mode: 'unattended' },
];

const NEW_FOLDER = '__new-folder';
const MAX_IMAGES = 4;

export function NewThreadScreen() {
  const insets = useSafeAreaInsets();
  const devices = useDevices();
  const deviceId = useComputerChoice((s) => s.deviceId);
  const computer = chosenComputer(devices.data, deviceId);
  const repos = useRepos(computer?.id ?? null);
  const agents = useMemo(() => deviceAgents(computer), [computer]);
  const start = useStartThread();

  const [prompt, setPrompt] = useState('');
  const [title, setTitle] = useState('');
  const [images, setImages] = useState<ThreadImage[]>([]);
  const [folder, setFolder] = useState<string | null | undefined>(undefined);
  const [agentKey, setAgentKey] = useState<string | null>(null);
  const [modeIndex, setModeIndex] = useState(0);
  const [picker, setPicker] = useState<'repo' | 'agent' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // The first repository and the first agent stand in until one is picked.
  const repo = folder === undefined ? (repos.data?.[0] ?? null) : folder === null ? null : (repos.data?.find((row) => row.path === folder) ?? { path: folder, name: folder, branch: null });
  const agentOptions = useMemo(
    () =>
      agents.flatMap((agent) =>
        agent.models.length
          ? agent.models.map((model) => ({ key: `${agent.id}|${model.id}`, engine: agent.id, model: model.id, label: engineLabel(agent.id), detail: model.label, isDefault: model.isDefault }))
          : [{ key: `${agent.id}|`, engine: agent.id, model: '', label: engineLabel(agent.id), detail: 'Default model', isDefault: true }],
      ),
    [agents],
  );
  const agent = agentOptions.find((option) => option.key === agentKey) ?? agentOptions.find((option) => option.isDefault) ?? agentOptions[0] ?? null;

  // Until the folder list has loaded (or the person picked one), sending would start in a new workspace folder they did not choose.
  const folderKnown = folder !== undefined || repos.isSuccess;
  const canStart = Boolean(prompt.trim()) && Boolean(computer) && Boolean(agent) && folderKnown && !start.isPending;

  async function addImages() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_IMAGES - images.length, base64: true, quality: 0.8 });
    if (result.canceled) return;
    const picked = result.assets
      .filter((asset) => asset.base64)
      .map((asset, index) => ({
        uri: asset.uri,
        base64: asset.base64!,
        filename: asset.fileName ?? `image-${Date.now()}-${index}.jpg`,
        mediaType: asset.mimeType ?? 'image/jpeg',
      }));
    setImages((prev) => [...prev, ...picked].slice(0, MAX_IMAGES));
  }

  function send() {
    if (!canStart || !computer || !agent) return;
    setProblem(null);
    start.mutate(
      {
        prompt: prompt.trim(),
        title: title.trim() || null,
        images,
        deviceId: computer.id,
        folder: repo?.path ?? null,
        engine: agent.engine,
        model: agent.model || null,
        mode: MODES[modeIndex]!.mode,
      },
      {
        onSuccess: ({ threadId }) => {
          router.back();
          router.push({ pathname: '/agents/[threadId]', params: { threadId } });
        },
        // The prompt, images and choices stay as they are, to try again.
        onError: (error) => setProblem(error instanceof Error ? error.message : "Couldn't start the thread. Try again."),
      },
    );
  }

  const noComputer = !devices.isPending && !computer;

  return (
    // Android shows the modal full screen, edge to edge, with no swipe down: below the status bar, no grabber.
    <View style={{ flex: 1, backgroundColor: colors.sheet, paddingTop: process.env.EXPO_OS === 'android' ? insets.top : 0 }}>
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
            <AppText variant="rowPreview">
              {computer ? `Start an agent on ${computer.name}.` : noComputer ? 'Pair a computer first, from the account sheet.' : 'Finding your computers…'}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => goBackOr('/agents')}
            hitSlop={8}
            style={{ width: 36, height: 36, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }}>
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
                    onPress={() => setImages((prev) => prev.filter((row) => row.uri !== image.uri))}
                    style={{ position: 'absolute', top: 3, right: 3, width: 18, height: 18, borderRadius: radius.capsule, backgroundColor: colors.dim, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="close" size={10} color={colors.tx} />
                  </Pressable>
                </View>
              ))}
              {images.length < MAX_IMAGES ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add images"
                  hitSlop={6}
                  onPress={() => void addImages()}
                  style={{ width: 32, height: 32, borderRadius: radius.capsule, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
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
                style={{ width: 38, height: 38, borderRadius: radius.capsule, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: canStart || start.isPending ? 1 : 0.55 }}>
                {start.isPending ? <ActivityIndicator color={colors.bg} /> : <Icon name="send" size={18} color={colors.bg} />}
              </Pressable>
            </View>
          </View>
        </Field>

        <Field label="Repository">
          <SelectRow
            label={repo ? repo.name : folder === undefined && repos.isPending && computer ? 'Loading folders…' : folder === undefined && repos.isError ? 'Pick a folder' : 'New folder'}
            detail={repo ? repo.path : folder === undefined && repos.isError ? 'The folders could not be read' : folder === undefined && repos.isPending ? undefined : 'In Ensemble’s workspace'}
            leading={<View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: repo ? colors.blue : colors.mu2 }} />}
            onPress={() => setPicker('repo')}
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
          <SelectRow
            label={agent ? agent.label : computer ? 'No agent on this computer' : 'Agent'}
            detail={agent?.detail}
            leading={agent ? <AgentMark engine={agent.engine} size={26} /> : null}
            onPress={() => setPicker('agent')}
            disabled={!computer}
          />
        </Field>

        <Field label="Run mode">
          <SegmentedControl variant="solid" values={MODES.map((row) => row.label)} selectedIndex={modeIndex} onChange={setModeIndex} />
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
          style={{ height: 54, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center', opacity: canStart || start.isPending ? 1 : 0.5 }}>
          <AppText variant="headline" style={{ color: colors.buttonLightText }}>
            {start.isPending ? 'Starting…' : 'Start thread'}
          </AppText>
        </Pressable>
      </View>

      <PickerSheet
        visible={picker === 'repo'}
        title="Repository"
        selectedKey={repo ? repo.path : NEW_FOLDER}
        empty={repos.isError ? (repos.error instanceof Error ? repos.error.message : 'Folders could not be read.') : undefined}
        options={[
          ...(repos.data ?? []).map((row) => ({ key: row.path, label: row.name, detail: row.branch ? `${row.path} · ${row.branch}` : row.path })),
          { key: NEW_FOLDER, label: 'New folder', detail: 'A new folder in Ensemble’s workspace' },
        ]}
        onPick={(key) => setFolder(key === NEW_FOLDER ? null : key)}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'agent'}
        title="Agent"
        selectedKey={agent?.key}
        empty="This computer has not listed its agents. Update Ensemble there."
        options={agentOptions.map((option) => ({ key: option.key, label: option.label, detail: option.detail, leading: <AgentMark engine={option.engine} size={26} /> }))}
        onPick={setAgentKey}
        onClose={() => setPicker(null)}
      />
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
        {optional ? <AppText variant="meta" color="mu2">Optional</AppText> : null}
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
      onPress={onPress}
      style={{ height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, opacity: disabled ? 0.6 : 1 }}>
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
