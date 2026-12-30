import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';

import { MEMORY_CHARS, memoryEditable, memoryGroups, memoryMarkers, useAddMemory, useChangeMemory, useNodeMemories, type MemoryChange, type NodeMemory } from '@/api/node/memory';
import { useNodeDirectory } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { ActionMenu, type MenuItem } from '@/screens/node-create/action-menu';
import { TextField } from '@/screens/node-create/ui';
import { colors, radius, space } from '@/theme';

import { confirmAction, confirmDiscard, showError } from './confirm';
import { GroupNote, ProfileError, ProfilePage, RowGroup } from './profile-ui';

/**
 * Memory, from the node profile: what the node remembers between chats, as
 * the web lists it. Add one at the top; the list is pinned first, then newest.
 * ••• on a memory edits its words, pins or unpins it, archives it or deletes it
 * (asks first). Archived ones fold away under the list, where they can be
 * restored. A server without memory scopes offers Delete only. Leaving with
 * words typed and not saved (a new memory, or one being edited) asks first.
 */
export function NodeMemoryScreen({ nodeId }: { nodeId: string }) {
  const directory = useNodeDirectory();
  const memories = useNodeMemories(nodeId);
  const add = useAddMemory(nodeId);
  const [text, setText] = useState('');
  const [archivedOpen, setArchivedOpen] = useState(false);
  // Memories being edited with words not saved yet.
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(new Set());
  const onUnsaved = useCallback((id: string, dirty: boolean) => {
    setUnsaved((current) => {
      if (current.has(id) === dirty) return current;
      const next = new Set(current);
      if (dirty) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  usePreventRemove(text.trim().length > 0 || unsaved.size > 0, ({ repeat }) => {
    void confirmDiscard('Discard what you typed?', 'It is not saved yet.').then((discard) => discard && repeat());
  });
  const name = directory.data?.nodes.find((row) => row.id === nodeId)?.name ?? 'This node';
  const { live, archived } = memoryGroups(memories.data ?? []);
  const words = text.trim();

  const submit = () => {
    if (!words || add.isPending) return;
    add.mutate(words, { onSuccess: () => setText(''), onError: (failure) => showError("Couldn't add it", failure) });
  };

  // Pull to refresh: a tick as the pull goes far enough, a softer one when it is in (only the pull spins).
  const pull = usePullRefresh(() => memories.refetch());
  return (
    <ProfilePage title="Memory" refreshControl={<RefreshControl {...pull} />}>
      <AppText variant="note" style={{ marginHorizontal: 4, marginTop: space.xs, marginBottom: space.lg }}>
        {`What ${name} remembers between chats. Pinned ones first.`}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space.lg }}>
        <View style={{ flex: 1 }}>
          <TextField accessibilityLabel="Something to remember" value={text} onChangeText={setText} placeholder="Our docs use British spelling" maxLength={MEMORY_CHARS} returnKeyType="done" onSubmitEditing={submit} />
        </View>
        <SmallButton label="Add" busy={add.isPending} disabled={!words} onPress={submit} />
      </View>
      {memories.isPending ? (
        <LoadingSkeleton height={160} radius={radius.xl} />
      ) : memories.isError ? (
        <ProfileError title="Couldn't load what it remembers" onRetry={() => void memories.refetch()} />
      ) : (
        <View>
          {live.length ? (
            <RowGroup>
              {live.map((memory, index) => (
                <MemoryRow key={memory.id} nodeId={nodeId} memory={memory} first={index === 0} onUnsaved={onUnsaved} />
              ))}
            </RowGroup>
          ) : (
            <AppText variant="callout" style={{ color: colors.mu, marginHorizontal: 4 }}>
              Nothing yet.
            </AppText>
          )}
          {archived.length ? (
            <View style={{ marginTop: space.xl }}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: archivedOpen }}
                accessibilityLabel={`Archived, ${archived.length}`}
                onPress={() => setArchivedOpen(!archivedOpen)}
                hitSlop={8}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginHorizontal: 4, minHeight: 32 }}>
                <AppText variant="itemTitle" style={{ color: colors.tx2 }}>{`Archived (${archived.length})`}</AppText>
                <View style={{ transform: [{ rotate: archivedOpen ? '180deg' : '0deg' }] }}>
                  <Icon name="chevronDown" size={14} color={colors.mu} />
                </View>
              </Pressable>
              {archivedOpen ? (
                <View style={{ marginTop: space.sm }}>
                  <RowGroup>
                    {archived.map((memory, index) => (
                      <MemoryRow key={memory.id} nodeId={nodeId} memory={memory} first={index === 0} onUnsaved={onUnsaved} />
                    ))}
                  </RowGroup>
                  <GroupNote>Kept, but not given to the node.</GroupNote>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      )}
    </ProfilePage>
  );
}

function MemoryRow({ nodeId, memory, first, onUnsaved }: { nodeId: string; memory: NodeMemory; first: boolean; onUnsaved: (id: string, dirty: boolean) => void }) {
  const change = useChangeMemory(nodeId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(memory.content);
  const editable = memoryEditable(memory);
  const markers = memoryMarkers(memory);
  const words = draft.trim();
  const dirty = editing && words !== memory.content.trim();
  useEffect(() => {
    onUnsaved(memory.id, dirty);
    return () => onUnsaved(memory.id, false);
  }, [onUnsaved, memory.id, dirty]);

  const run = (next: MemoryChange, done?: () => void) =>
    change.mutate({ memoryId: memory.id, change: next }, { onSuccess: done, onError: (failure) => showError("Couldn't change it", failure) });

  const remove = async () => {
    const ok = await confirmAction({ title: 'Delete this memory?', message: 'Its earlier versions go too. This cannot be undone.', action: 'Delete', destructive: true });
    if (ok) run('delete');
  };

  const items: MenuItem[] = [
    ...(editable && !memory.archived
      ? [
          { key: 'edit', label: 'Edit', icon: 'pencil' as const, onPress: () => (setDraft(memory.content), setEditing(true)) },
          { key: 'pin', label: memory.pinned ? 'Unpin' : 'Pin', icon: 'pin' as const, onPress: () => run({ pinned: !memory.pinned }) },
        ]
      : []),
    ...(editable ? [{ key: 'archive', label: memory.archived ? 'Restore' : 'Archive', icon: memory.archived ? ('unarchive' as const) : ('archive' as const), onPress: () => run({ archived: !memory.archived }) }] : []),
    { key: 'delete', label: 'Delete', icon: 'trash', destructive: true, onPress: () => void remove() },
  ];

  return (
    <View>
      {first ? null : <View style={{ height: 1, marginLeft: space.lg, backgroundColor: colors.line }} />}
      {editing ? (
        <View style={{ padding: space.md, gap: 10 }}>
          <TextField accessibilityLabel="What it remembers" value={draft} onChangeText={setDraft} multiline minHeight={88} maxLength={MEMORY_CHARS} autoFocus />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <SmallButton label="Cancel" quiet disabled={change.isPending} onPress={() => (setDraft(memory.content), setEditing(false))} />
            <SmallButton label="Save" busy={change.isPending} disabled={!words || words === memory.content} onPress={() => run({ content: words }, () => setEditing(false))} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: space.lg, paddingRight: space.xs, paddingVertical: 10 }}>
          <View style={{ flex: 1, gap: 5, paddingTop: 2 }} accessible accessibilityLabel={[memory.content, ...markers].join('. ')}>
            <AppText variant="body" style={{ color: memory.archived ? colors.mu : colors.tx }}>
              {memory.content}
            </AppText>
            {markers.length ? <AppText variant="caption">{markers.join(' · ')}</AppText> : null}
          </View>
          {change.isPending ? (
            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator color={colors.mu} />
            </View>
          ) : (
            <ActionMenu label="More for this memory" groups={[{ key: 'memory', items }]}>
              <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="more" size={20} color={colors.mu} />
              </View>
            </ActionMenu>
          )}
        </View>
      )}
    </View>
  );
}

function SmallButton({ label, onPress, busy, disabled, quiet }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; quiet?: boolean }) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        height: 40,
        minWidth: 64,
        paddingHorizontal: space.lg,
        borderRadius: radius.capsule,
        backgroundColor: quiet ? 'transparent' : pressed ? colors.s3 : colors.segmentOn,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: off && !busy ? 0.5 : 1,
      })}>
      {busy ? (
        <ActivityIndicator color={colors.tx} />
      ) : (
        <AppText variant="callout" style={{ color: quiet ? colors.mu : colors.tx, fontWeight: '600' }}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}
