import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  placeholder: string;
  /** Called with the trimmed text. The composer clears itself after a send. */
  onSend?: (text: string) => void;
  /** A live run shows an orange Stop instead of Send (Agents threads, crew chats). */
  running?: boolean;
  onStop?: () => void;
  /** `null` hides the + (a thread's steer composer has nothing to attach). */
  onAttach?: (() => void) | null;
  /** Mic is shown in Node chats and on Agents home. Voice input is a later milestone. */
  showMic?: boolean;
  /**
   * While running, typed text shows Send instead of Stop, so a message can
   * steer the run (Agents threads). Off: Stop always shows while running.
   */
  sendWhileRunning?: boolean;
  /** Controlled text. With it, the screen clears the text itself (and can keep it when a send fails). */
  value?: string;
  onChangeText?: (text: string) => void;
  /** Send is allowed with no text (attachments are ready). */
  canSendEmpty?: boolean;
  /** Send waits (files still uploading). The text stays. */
  sendDisabled?: boolean;
  /** The empty send button: the waveform (Agents home) or a dimmed arrow (Node chats). */
  idleIcon?: 'waveform' | 'send';
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
};

/**
 * Capsule composer: + on the left, text, optional mic, orange send/stop on the
 * right. Orange is reserved for send and stop. Place it above the keyboard
 * with react-native-keyboard-controller (see the expo-animation skill).
 */
export function Composer({ placeholder, onSend, running, onStop, onAttach, showMic, sendWhileRunning, value, onChangeText, canSendEmpty, sendDisabled, idleIcon = 'waveform', inputRef }: Props) {
  const [own, setOwn] = useState('');
  const controlled = value !== undefined;
  const text = controlled ? value : own;
  const setText = (next: string) => {
    if (!controlled) setOwn(next);
    onChangeText?.(next);
  };
  const canSend = (text.trim().length > 0 || Boolean(canSendEmpty)) && !sendDisabled;
  const showStop = running && !(sendWhileRunning && canSend);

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
      {onAttach !== null ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Attach" onPress={
            onAttach
              ? () => {
                  haptics.tap();
                  onAttach();
                }
              : undefined
          }
          style={roundButton(colors.s3)}>
          <Icon name="add" size={20} />
        </Pressable>
      ) : null}
      <TextInput
        ref={inputRef}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.mu}
        multiline
        style={{ flex: 1, color: colors.tx, fontSize: 17, maxHeight: 120, paddingVertical: 8 }}
      />
      {showMic && !canSend && !running ? <Icon name="mic" size={20} color={colors.tx2} /> : null}
      {showStop ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Stop"
          onPress={() => {
            haptics.tap();
            onStop?.();
          }}
          style={roundButton(colors.accent)}>
          <Icon name="stop" size={16} color="#000" />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!canSend}
          onPress={() => {
            haptics.tap();
            onSend?.(text.trim());
            if (!controlled) setOwn('');
          }}
          style={[roundButton(colors.accent), { opacity: canSend ? 1 : 0.55 }]}>
          <Icon name={canSend || idleIcon === 'send' ? 'send' : 'waveform'} size={20} color="#000" />
        </Pressable>
      )}
    </View>
  );
}

function roundButton(backgroundColor: string) {
  return { width: 46, height: 46, borderRadius: 23, backgroundColor, alignItems: 'center', justifyContent: 'center' } as const;
}
