import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { RunState } from '@/api/hub/runs-view';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

/** The state in words, for screen readers. */
export const RUN_STATE_LABEL: Record<RunState, string> = { running: 'Running', done: 'Finished', failed: 'Failed', stopped: 'Stopped', waiting: 'Waiting on you' };

/** The 20 pt status mark at the start of a run row: blue ring while running, green check, red cross, amber when it waits on you. */
export function RunStatusMark({ state, size = 20 }: { state: RunState; size?: number }) {
  if (state === 'running') return <Spinner size={size} />;
  const tone = state === 'done' ? colors.green : state === 'waiting' ? colors.amber : colors.red;
  return (
    <View
      accessibilityLabel={RUN_STATE_LABEL[state]}
      accessible
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: tone, alignItems: 'center', justifyContent: 'center' }}>
      {state === 'done' ? <Icon name="check" size={size * 0.55} color={tone} /> : null}
      {state === 'failed' || state === 'stopped' ? <Icon name="close" size={size * 0.5} color={tone} /> : null}
      {state === 'waiting' ? <View style={{ width: size * 0.3, height: size * 0.3, borderRadius: size, backgroundColor: tone }} /> : null}
    </View>
  );
}

function Spinner({ size }: { size: number }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1, false));
  }, [turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <Animated.View
      accessible
      accessibilityLabel={RUN_STATE_LABEL.running}
      style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: `${colors.blue}38`, borderTopColor: colors.blue }, spin]}
    />
  );
}
