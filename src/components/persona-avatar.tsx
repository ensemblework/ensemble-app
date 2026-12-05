import { memo } from 'react';
import { View } from 'react-native';

import { avatarDots, avatarScenery, type AvatarParts } from '@/utils/person-avatar';

/**
 * A person's picture avatar, drawn as Ensemble's web draws it
 * (`apps/hub-web/components/avatars/persona.tsx`): the palette's paper, the
 * scenery squares, then the character's dots, on a 72-unit canvas scaled to
 * `size`. Plain Views, so it runs the same on iOS, Android and the web.
 */
export const PersonaAvatar = memo(function PersonaAvatar({ parts, size }: { parts: AvatarParts; size: number }) {
  const k = size / 72;
  const { palette } = parts;
  const dot = 2.35 * k;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: palette.paper }}>
      {avatarScenery(parts.character, parts.scenery).map((pixel) => (
        <View
          key={`s${pixel.x}:${pixel.y}`}
          style={{ position: 'absolute', left: pixel.x * k, top: pixel.y * k, width: 6 * k, height: 6 * k, backgroundColor: pixel.related ? palette.related : palette.ink, opacity: pixel.opacity }}
        />
      ))}
      {avatarDots(parts.character).map((point) => (
        <View
          key={`d${point.x}:${point.y}`}
          style={{
            position: 'absolute',
            left: point.x * k - dot,
            top: point.y * k - dot,
            width: dot * 2,
            height: dot * 2,
            borderRadius: dot,
            backgroundColor: point.tone === 'a' ? palette.accent : point.tone === 'o' ? palette.related : palette.ink,
          }}
        />
      ))}
    </View>
  );
});
