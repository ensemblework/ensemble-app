import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  placeholder: string;
  /** Called with the trimmed text. The composer clears itself after a send. */
  onSend?: (text: string) => void;
  /** A live run shows Stop instead of Send (Agents threads, Node chats). */
  running?: boolean;
  onStop?: () => void;
  /** `null` hides the + (a thread's steer composer has nothing to attach). */
  onAttach?: (() => void) | null;
  /** Mic is shown on Agents home. Voice input is a later milestone. */
  showMic?: boolean;
  /**
   * While running, typed text shows Send instead of Stop, so a message can
   * steer the run (Agents threads, Node chats). Off: Stop always shows while running.
   */
  sendWhileRunning?: boolean;
  /** Controlled text. With it, the screen clears the text itself (and can keep it when a send fails). */
  value?: string;
  onChangeText?: (text: string) => void;
  /** Send is allowed with no text (attachments are ready). */
  canSendEmpty?: boolean;
  /** Send waits (files still uploading). The text stays. */
  sendDisabled?: boolean;
  /** Why Send waits, for VoiceOver ("Waiting for uploads"). */
  sendDisabledReason?: string;
  /** The empty send button: the waveform (Agents home) or a dimmed arrow (Node chats). */
  idleIcon?: 'waveform' | 'send';
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  /**
   * `node`: a Node chat's composer (DESIGN_SPEC §7): one pill holding `header` (the reply quote, attachment
   * tiles) over the row, 36 pt buttons, Send filled with the chat `tint`, Stop in ink with a square, 15 / 22 text
   * up to six lines, `accessory` (the model chip) left of Send. `default`: the Agents composer, orange Send and Stop.
   */
  variant?: 'default' | 'node';
  tint?: string;
  header?: ReactNode;
  accessory?: ReactNode;
};

/**
 * Capsule composer: + on the left, text, optional mic, send/stop on the
 * right. Place it above the keyboard with react-native-keyboard-controller
 * (see the expo-animation skill).
 */
export function Composer({
  placeholder,
  onSend,
  running,
  onStop,
  onAttach,
  showMic,
  sendWhileRunning,
  value,
  onChangeText,
  canSendEmpty,
  sendDisabled,
  sendDisabledReason,
  idleIcon = 'waveform',
  inputRef,
  variant = 'default',
  tint,
  header,
  accessory,
}: Props) {
  const [own, setOwn] = useState('');
  const [tall, setTall] = useState(false);
  const controlled = value !== undefined;
  const text = controlled ? value : own;
  const setText = (next: string) => {
    if (!controlled) setOwn(next);
    onChangeText?.(next);
  };
  const canSend = (text.trim().length > 0 || Boolean(canSendEmpty)) && !sendDisabled;
  const showStop = running && !(sendWhileRunning && canSend);
  const node = variant === 'node';
  const button = node ? 36 : 46;
  const send = () => {
    haptics.tap();
    onSend?.(text.trim());
    if (!controlled) setOwn('');
  };

  const attach =
    onAttach !== null ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Attach"
        hitSlop={4}
        onPress={
          onAttach
            ? () => {
                haptics.tap();
                onAttach();
              }
            : undefined
        }
        style={({ pressed }) => (node ? { ...round(button, pressed ? colors.s2 : 'transparent') } : round(button, colors.s3))}>
        <Icon name="add" size={20} color={node ? colors.mu : colors.tx} />
      </Pressable>
    ) : null;

  const field = (
    <TextInput
      ref={inputRef}
      value={text}
      onChangeText={setText}
      placeholder={placeholder}
      placeholderTextColor={node ? colors.mu2 : colors.mu}
      multiline
      // The web preview's text area starts two rows tall; the phone's starts at one line and grows.
      numberOfLines={node && process.env.EXPO_OS === 'web' ? 1 : undefined}
      onContentSizeChange={node ? (event) => setTall(event.nativeEvent.contentSize.height > 30) : undefined}
      style={node ? { flex: 1, color: colors.tx, fontSize: 15, lineHeight: 22, maxHeight: 6 * 22 + 12, paddingVertical: 7, paddingHorizontal: 2 } : { flex: 1, color: colors.tx, fontSize: 17, maxHeight: 120, paddingVertical: 8 }}
    />
  );

  const action = showStop ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Stop"
      accessibilityHint={node ? 'Stops all work in this chat: replies, plans and runs' : undefined}
      onPress={() => {
        haptics.tap();
        onStop?.();
      }}
      style={node ? round(button, colors.tx) : round(button, colors.accent)}>
      {node ? <View style={{ width: 12, height: 12, borderRadius: 2.5, backgroundColor: colors.bg }} /> : <Icon name="stop" size={16} color="#000" />}
    </Pressable>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Send"
      accessibilityHint={!canSend && sendDisabledReason ? sendDisabledReason : undefined}
      accessibilityState={{ disabled: !canSend }}
      disabled={!canSend}
      onPress={send}
      style={[round(button, node ? (tint ?? colors.gold) : colors.accent), { opacity: canSend ? 1 : node ? 0.35 : 0.55 }]}>
      <Icon name={canSend || idleIcon === 'send' || node ? 'send' : 'waveform'} size={20} color={node ? colors.onTint : '#000'} />
    </Pressable>
  );

  if (node) {
    return (
      <View
        style={{
          padding: 6,
          gap: 2,
          borderRadius: header || tall || accessory ? radius.xl : radius.capsule,
          borderCurve: 'continuous',
          backgroundColor: colors.s1,
          borderWidth: 1,
          borderColor: colors.line,
        }}>
        {header}
        {accessory ? (
          // With the model chip there is no room for it beside the words on a phone: the words get the whole line,
          // and + , the chip and Send sit under them (the Claude and ChatGPT iPhone apps' composer).
          <>
            <View style={{ minHeight: button, justifyContent: 'center', paddingHorizontal: 8 }}>{field}</View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: button }}>
              {attach}
              <View style={{ flex: 1 }} />
              {accessory}
              {action}
            </View>
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, minHeight: button }}>
            {attach}
            <View style={{ flex: 1, minHeight: button, justifyContent: 'center' }}>{field}</View>
            {action}
          </View>
        )}
      </View>
    );
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: size.composer + 12,
        padding: 6,
        borderRadius: radius.capsule,
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.glassLine,
      }}>
      {attach}
      {field}
      {showMic && !canSend && !running ? <Icon name="mic" size={20} color={colors.tx2} /> : null}
      {action}
    </View>
  );
}

function round(width: number, backgroundColor: string) {
  return { width, height: width, borderRadius: width / 2, backgroundColor, alignItems: 'center', justifyContent: 'center' } as const;
}
