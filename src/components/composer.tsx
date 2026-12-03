import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { colors, radius, size, space } from '@/theme';

type Props = {
  placeholder: string;
  /** Called with the trimmed text. The composer clears itself after a send. */
  onSend?: (text: string) => void;
  /** A live run shows an orange Stop instead of Send (Agents threads, crew chats). */
  running?: boolean;
  onStop?: () => void;
  onAttach?: () => void;
  /** Mic is shown in Node chats and on Agents home. Voice input is a later milestone. */
  showMic?: boolean;
};

/**
 * Capsule composer: + on the left, text, optional mic, orange send/stop on the
 * right. Orange is reserved for send and stop. Place it above the keyboard
 * with react-native-keyboard-controller (see the expo-animation skill).
 */
export function Composer({ placeholder, onSend, running, onStop, onAttach, showMic }: Props) {
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0;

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
      <Pressable accessibilityRole="button" accessibilityLabel="Attach" onPress={onAttach} style={roundButton(colors.s3)}>
        <Icon name="add" size={20} />
      </Pressable>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.mu}
        multiline
        style={{ flex: 1, color: colors.tx, fontSize: 17, maxHeight: 120, paddingVertical: 8 }}
      />
      {showMic && !canSend && !running ? <Icon name="mic" size={20} color={colors.tx2} /> : null}
      {running ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Stop" onPress={onStop} style={roundButton(colors.accent)}>
          <Icon name="stop" size={16} color="#000" />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!canSend}
          onPress={() => {
            onSend?.(text.trim());
            setText('');
          }}
          style={[roundButton(colors.accent), { opacity: canSend ? 1 : 0.55 }]}>
          <Icon name={canSend ? 'send' : 'waveform'} size={20} color="#000" />
        </Pressable>
      )}
    </View>
  );
}

function roundButton(backgroundColor: string) {
  return { width: 46, height: 46, borderRadius: 23, backgroundColor, alignItems: 'center', justifyContent: 'center' } as const;
}
