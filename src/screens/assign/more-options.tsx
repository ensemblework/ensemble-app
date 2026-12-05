import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useToolCatalog } from '@/api/hub/assign';
import { LIMITS, MERGE_CHOICES, type Delivery, type LimitKey, type Outside } from '@/api/hub/assign-rules';
import type { AssignSettings } from '@/api/hub/run-profiles';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import type { CustomForm } from './form-model';
import { Chips, Field, SwitchRow, TextField } from './parts';

const OUTSIDE_HELP = 'Beyond your Ensemble workspace. Read only: reads go ahead, changing a folder asks once. Read and write: both go ahead. No access: reading asks too. Keys and browser data stay private in every case.';

/**
 * "More options" in Assign, folded by default with a one-line summary of what differs: connected apps,
 * instructions for this attempt, a new agent session, git and branch (or a pull request), the sandbox,
 * internet, outside the workspace, limits and moving the task to Done. As the web's dialog.
 */
export function MoreOptions({ model, settings }: { model: CustomForm; settings: AssignSettings | undefined }) {
  const [open, setOpen] = useState(false);
  const { form, patch, codeRun, cloudPick, runSandboxed } = model;
  const tools = useToolCatalog(open && !cloudPick);
  const prOn = codeRun && form.pullRequest !== null;
  const summary = [
    form.instructions.trim() ? 'instructions' : null,
    cloudPick ? null : prOn ? 'pull request' : form.delivery === 'local' ? 'git: local only' : form.delivery === 'commit' ? 'git: no push' : null,
    !prOn && !cloudPick && form.branchMode !== 'as-is' ? `branch: ${form.branch.trim() || form.branchMode}` : null,
    codeRun && !runSandboxed && !cloudPick ? 'no sandbox' : null,
    !form.network && !prOn && !cloudPick ? 'internet off' : null,
    form.outside && !cloudPick ? `outside: ${form.outside}` : null,
    form.toolsOff.length && !cloudPick ? 'some apps off' : null,
  ].filter(Boolean);
  const outside = form.outside ?? (settings?.orchestration.outsideAccess as Outside | undefined) ?? 'read';

  return (
    <View style={{ borderRadius: radius.field, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`More options${summary.length && !open ? `: ${summary.join(', ')}` : ''}`}
        onPress={() => {
          haptics.tap();
          setOpen(!open);
        }}
        style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 14 }}>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} color={colors.mu} />
        <AppText variant="settingLabel">More options</AppText>
        {summary.length && !open ? (
          <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
            {summary.join(' · ')}
          </AppText>
        ) : null}
      </Pressable>
      {open ? (
        <View style={{ gap: 18, paddingHorizontal: 14, paddingTop: space.sm, paddingBottom: space.lg, borderTopWidth: 1, borderTopColor: colors.line }}>
          {!cloudPick && tools.data ? (
            <Field label="Connected apps" note="Which connected apps this run may use. Starts from the run profile; a change here is for this run only.">
              {tools.data.length ? (
                tools.data.map((app) => {
                  const off = form.toolsOff.includes(app.key);
                  const partly = !off && form.toolsOff.some((key) => key.startsWith(`${app.key}/`));
                  return (
                    <SwitchRow
                      key={app.key}
                      label={app.name}
                      detail={app.blocked ?? (partly ? 'Some of its tools are off' : null)}
                      value={!off}
                      disabled={Boolean(app.blocked)}
                      onChange={(on) => patch({ toolsOff: on ? form.toolsOff.filter((key) => key !== app.key) : [...form.toolsOff.filter((key) => !key.startsWith(`${app.key}/`)), app.key] })}
                    />
                  );
                })
              ) : (
                <AppText variant="caption">No apps are connected.</AppText>
              )}
            </Field>
          ) : null}

          <Field label="Instructions for this attempt" optional>
            <TextField
              value={form.instructions}
              onChangeText={(instructions) => patch({ instructions })}
              placeholder="The task's page already goes to the agent. e.g. Run the tests, fix what fails, and write a short report."
              accessibilityLabel="Instructions for this attempt"
              multiline
              maxLength={2000}
              style={{ minHeight: 96, textAlignVertical: 'top' }}
            />
          </Field>

          {codeRun && !cloudPick && model.codeEngine && form.place === 'fresh' && !prOn ? (
            <SwitchRow
              label="Always start a new agent session"
              detail="Without it, the agent may continue one of its sessions on that computer when the task fits it."
              value={form.newSession}
              onChange={(newSession) => patch({ newSession })}
            />
          ) : null}

          {codeRun && !cloudPick ? (
            <>
              <Field label="Git" note="No limits: commit, push and manage pull requests as the task says. Commit: no push. Local only: no commits. Pull request: Ensemble opens one when the run ends.">
                <Chips<Delivery | 'pr'>
                  label="Git"
                  value={prOn ? 'pr' : form.delivery}
                  onChange={(value) => (value === 'pr' ? patch({ pullRequest: form.pullRequest ?? { base: '', merge: 'ask' } }) : patch({ pullRequest: null, delivery: value }))}
                  options={[
                    { id: 'push', text: 'No limits' },
                    { id: 'commit', text: 'Commit' },
                    { id: 'local', text: 'Local only' },
                    { id: 'pr', text: 'Pull request' },
                  ]}
                />
                {prOn || form.delivery !== 'local' ? (
                  <SwitchRow
                    label="Ask me before each commit"
                    detail={form.mode === 'unattended' ? 'Nobody approves in an unattended run.' : null}
                    value={form.askFirst && form.mode !== 'unattended'}
                    disabled={form.mode === 'unattended'}
                    onChange={(askFirst) => patch({ askFirst })}
                  />
                ) : null}
              </Field>

              {prOn && form.pullRequest ? (
                <Field label="Pull request" note="The agent may commit. When the run ends, Ensemble pushes its branch, opens the pull request and merges it as you choose.">
                  {form.place === 'fresh' ? (
                    <TextField value={form.repo} onChangeText={(repo) => patch({ repo })} placeholder="Repository: owner/repo or its GitHub link" accessibilityLabel="Repository" autoCapitalize="none" mono />
                  ) : null}
                  <TextField value={form.pullRequest.base} onChangeText={(base) => patch({ pullRequest: { ...form.pullRequest!, base } })} placeholder="Into branch (the default branch)" accessibilityLabel="Into branch" autoCapitalize="none" mono />
                  <TextField value={form.prBranch} onChangeText={(prBranch) => patch({ prBranch })} placeholder="Branch name (Ensemble names it)" accessibilityLabel="Branch name" autoCapitalize="none" mono />
                  <Chips label="After opening" value={form.pullRequest.merge} onChange={(merge) => patch({ pullRequest: { ...form.pullRequest!, merge } })} options={MERGE_CHOICES.map((row) => ({ id: row.id, text: row.label }))} />
                </Field>
              ) : (
                <Field label="Branch">
                  <Chips
                    label="Branch"
                    value={form.branchMode}
                    onChange={(branchMode) => patch({ branchMode })}
                    options={[
                      { id: 'as-is', text: 'Agent decides' },
                      { id: 'existing', text: 'Existing' },
                      { id: 'new', text: 'New' },
                    ]}
                  />
                  {form.branchMode !== 'as-is' ? (
                    <TextField value={form.branch} onChangeText={(branch) => patch({ branch })} placeholder={form.branchMode === 'new' ? 'ensemble/fix-tests' : 'feature/x'} accessibilityLabel="Branch to use" autoCapitalize="none" mono />
                  ) : null}
                </Field>
              )}

              <View style={{ gap: space.xs }}>
                {model.sandboxSwitch ? (
                  <SwitchRow icon="lock" label="Sandbox (beta)" detail={model.sandboxNote ?? 'The sandbox is being rebuilt and may stop some agents from running.'} value={form.sandbox} onChange={(sandbox) => patch({ sandbox })} />
                ) : (
                  <View style={{ flexDirection: 'row', gap: space.md, minHeight: 44, alignItems: 'center' }}>
                    <Icon name="lock" size={16} color={colors.tx2} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="settingLabel">Sandbox (beta)</AppText>
                      <AppText variant="caption">{model.device && !model.acceptsWeb ? `${model.device.name} decides.` : (model.sandboxNote ?? 'None here: runs directly.')}</AppText>
                    </View>
                  </View>
                )}
                {!runSandboxed ? <AppText variant="caption">Commands run as you. Ensemble still checks every path and command, and keys, system files and its own code stay off limits.</AppText> : null}
                <SwitchRow icon="globe" label="Internet access" value={prOn || form.network} disabled={prOn} onChange={(network) => patch({ network })} />
                {runSandboxed && (!model.device || model.acceptsWeb) ? (
                  <Field label="Outside the workspace" note={OUTSIDE_HELP}>
                    <Chips<Outside>
                      label="Outside the workspace"
                      value={outside}
                      onChange={(value) => patch({ outside: value })}
                      options={[
                        { id: 'read', text: 'Read only' },
                        { id: 'read-write', text: 'Read and write' },
                        { id: 'none', text: 'No access' },
                      ]}
                    />
                  </Field>
                ) : null}
                {!model.device ? (
                  <SwitchRow
                    icon="git"
                    label="Use my git sign-in"
                    detail="Ensemble uses your GitHub sign-in to clone and fetch private repositories. The agent never sees the token."
                    value={form.credentials}
                    onChange={(credentials) => patch({ credentials })}
                  />
                ) : null}
              </View>

              <Field label="Limits" note="Minutes count working time; time waiting for you on Needs me does not use them up.">
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  {(['maxMinutes', 'maxToolCalls', 'maxTurns'] as LimitKey[]).map((key) => (
                    <View key={key} style={{ flex: 1, gap: 4 }}>
                      <AppText variant="label">{LIMITS[key].label}</AppText>
                      <TextField
                        value={form[key] === null ? '' : String(form[key])}
                        onChangeText={(text) => {
                          const digits = text.replace(/[^0-9]/g, '');
                          patch({ [key]: digits ? Number(digits) : null } as Partial<typeof form>);
                        }}
                        placeholder={key === 'maxToolCalls' ? '80' : 'No limit'}
                        accessibilityLabel={LIMITS[key].label}
                        keyboardType="number-pad"
                        maxLength={3}
                      />
                    </View>
                  ))}
                </View>
              </Field>
            </>
          ) : null}

          {cloudPick !== 'claude-code' ? <SwitchRow label="Move the task to Done when it finishes" value={form.markDone} onChange={(markDone) => patch({ markDone })} /> : null}
        </View>
      ) : null}
    </View>
  );
}
