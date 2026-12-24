import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import ZoomableView from './ZoomableView';
import { hasBetterOriginal, originalFor, previewFor } from './imageTiers';
import { clearOriginalAction, setOriginalAction } from './originalBridge';
import { isSaving } from '../../data/network';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { OVER, SPACE } from '../../ui/tokens';

// Zooming in past this loads the original by itself.
const AUTO_ORIGINAL_SCALE = 1.5;

/**
 * One picture that can be pinched and dragged, at two quality levels: the feed shows a light
 * preview; the original (full resolution) is loaded when the HD button is used or the picture
 * is zoomed in, and fades in over the preview once it has arrived. `image` is
 * { uri, posterUri, width, height, filename }. While the picture is the one being looked at
 * (`selected` and `active`), its HD action is available to the buttons (originalBridge).
 */
export default function ZoomPicture({
  image,
  contentFit,
  selected = true,
  active = true,
  onPress,
  onLongPress,
  onLockChange,
}) {
  const preview = useMemo(() => previewFor(image), [image]);
  const original = useMemo(() => originalFor(image), [image]);
  const better = useMemo(() => hasBetterOriginal(image), [image]);

  const [wantOriginal, setWantOriginal] = useState(false);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [originalLoaded, setOriginalLoaded] = useState(false);
  const [originalFailed, setOriginalFailed] = useState(false);

  // The size the user is looking at decides how far zooming goes.
  const showing = wantOriginal && originalLoaded ? original : preview;

  // The HD button, while this is the picture on screen.
  const looking = selected && active && better && !originalFailed;
  const action = useMemo(
    () => ({
      available: looking,
      active: wantOriginal,
      loading: wantOriginal && !originalLoaded,
      toggle: () => setWantOriginal((v) => !v),
    }),
    [looking, wantOriginal, originalLoaded]
  );
  useEffect(() => {
    if (!looking) return undefined;
    setOriginalAction(action);
    return () => clearOriginalAction(action);
  }, [looking, action]);

  return (
    <ZoomableView
      resetKey={selected && active}
      onLockChange={onLockChange}
      natural={{ w: showing.w, h: showing.h }}
      onScale={(s) => {
        // Hemat data: versi asli hanya lewat tombol HD.
        if (s > AUTO_ORIGINAL_SCALE && better && !originalFailed && !isSaving()) {
          setWantOriginal(true);
        }
      }}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={400}>
        <Image
          source={{ uri: preview.uri }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit === 'cover' ? 'cover' : 'contain'}
          transition={0}
          onLoad={() => setPreviewLoaded(true)}
          onError={() => setPreviewFailed(true)}
        />
        {wantOriginal && !originalFailed && (
          <Image
            source={{ uri: original.uri }}
            style={[StyleSheet.absoluteFill, { opacity: originalLoaded ? 1 : 0 }]}
            contentFit={contentFit === 'cover' ? 'cover' : 'contain'}
            allowDownscaling={!original.fullDecode}
            transition={150}
            onLoad={() => setOriginalLoaded(true)}
            onError={() => setOriginalFailed(true)}
          />
        )}
        {!previewLoaded && !previewFailed && (
          <View style={styles.center} pointerEvents="none">
            <ActivityIndicator size="large" color={OVER.dim} />
          </View>
        )}
        {previewFailed && (
          <View style={styles.center} pointerEvents="none">
            <Icon name="image-outline" size={42} color={OVER.dim} />
            <Txt kind="caption" color={OVER.dim} style={styles.errorText}>
              Gambar gagal dimuat.
            </Txt>
          </View>
        )}
      </Pressable>
    </ZoomableView>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  errorText: { marginTop: SPACE.s },
});
