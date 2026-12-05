import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchPageImage } from '@/api/hub/pages';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import type { ImageSource } from '@/components/markdown-model';
import { colors, radius, space } from '@/theme';

/** The tallest an image stands in a reply before it is scaled down to fit. */
const MAX_HEIGHT = 420;

/** An image's address to draw: a web address as is, a file in Ensemble read with the signed-in key. */
function useImageUri(source: ImageSource): { uri: string | null; failed: boolean } {
  const file = useQuery({
    queryKey: ['markdown-image', source.kind === 'file' ? source.id : ''],
    enabled: source.kind === 'file',
    queryFn: () => fetchPageImage(source.kind === 'file' ? source.id : ''),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (source.kind === 'uri') return { uri: source.uri, failed: false };
  if (source.kind === 'file') return { uri: file.data ?? null, failed: file.isError };
  return { uri: null, failed: false };
}

/**
 * An image in a reply or a page: as wide as the text, at its own shape, up to
 * 420 pt tall. Tap opens it full screen, where it zooms and can be shared.
 * A path on the agent's computer cannot load here: it says so instead.
 */
export function MarkdownImage({ source, alt }: { source: ImageSource; alt: string }) {
  const { uri, failed } = useImageUri(source);
  const [aspect, setAspect] = useState<number | null>(null);
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);
  const name = alt.trim() || (source.kind === 'local' ? source.name : 'Image');

  if (source.kind === 'local' || failed || broken) {
    return (
      <View
        accessible
        accessibilityLabel={`${name}. ${source.kind === 'local' ? 'This image is on the computer' : "This image couldn't load"}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: 12, borderRadius: radius.lg, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous' }}>
        <View style={{ width: 38, height: 38, borderRadius: radius.iconBox, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="photo" size={18} color={colors.mu} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="itemTitle" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="caption">{source.kind === 'local' ? 'Image on the computer' : "Couldn't load the image"}</AppText>
        </View>
      </View>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={`${name}. Opens full screen`}
        onPress={() => uri && setOpen(true)}
        disabled={!uri}
        style={{ alignSelf: 'stretch' }}>
        <View style={{ width: '100%', aspectRatio: aspect ?? 16 / 10, maxHeight: MAX_HEIGHT, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.s1, borderCurve: 'continuous' }}>
          {uri ? (
            <Image
              source={{ uri }}
              style={{ width: '100%', height: '100%' }}
              contentFit={aspect && aspect < 0.6 ? 'contain' : 'cover'}
              transition={150}
              onLoad={(event) => {
                const { width, height } = event.source;
                if (width > 0 && height > 0) setAspect(width / height);
              }}
              onError={() => setBroken(true)}
            />
          ) : null}
        </View>
      </Pressable>
      {uri ? <ImageViewer visible={open} uri={uri} name={name} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Hands the picture to the system share sheet (Save Image, Files, other apps). */
async function shareImage(uri: string, name: string) {
  try {
    const safe = name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'image';
    let target: File;
    if (uri.startsWith('data:')) {
      const [head, data] = uri.split(',', 2);
      const ext = /image\/(\w+)/.exec(head ?? '')?.[1] ?? 'png';
      target = new File(Paths.cache, /\.\w{2,4}$/.test(safe) ? safe : `${safe}.${ext}`);
      if (target.exists) target.delete();
      target.create();
      target.write(data ?? '', { encoding: 'base64' });
    } else if (/^https?:/.test(uri)) {
      target = await File.downloadFileAsync(uri, Paths.cache, { idempotent: true });
    } else {
      target = new File(uri);
    }
    await Sharing.shareAsync(target.uri);
  } catch (error) {
    Alert.alert("Couldn't share the image", error instanceof Error ? error.message : 'Try again.');
  }
}

/** Full screen on black: pinch to zoom (iPhone), Share and Close in the corners. */
export function ImageViewer({ visible, uri, name, onClose }: { visible: boolean; uri: string; name: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={visible} animationType="fade" presentationStyle="overFullScreen" transparent={false} supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScrollView
          maximumZoomScale={4}
          minimumZoomScale={1}
          centerContent
          bouncesZoom
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={{ uri }} style={{ width, height }} contentFit="contain" accessibilityLabel={name} />
        </ScrollView>
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + space.xs, left: space.lg, right: space.lg, flexDirection: 'row', justifyContent: 'space-between' }}>
          <GlassButton icon="close" label="Close" onPress={onClose} />
          <GlassButton icon="share" label="Share image" onPress={() => void shareImage(uri, name)} />
        </View>
      </View>
    </Modal>
  );
}
