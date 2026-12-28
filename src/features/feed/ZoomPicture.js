import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import OriginalImage from './OriginalImage';
import ZoomInfo from './ZoomInfo';
import ZoomableView from './ZoomableView';
import { hasBetterOriginal, originalFor, previewFor } from './imageTiers';
import { clearOriginalAction, setOriginalAction } from './originalBridge';
import { useOriginal } from './useOriginal';
import { isSaving } from '../../data/network';
import Icon from '../../ui/Icon';
import Spinner from '../../ui/Spinner';
import Txt from '../../ui/Txt';
import { OVER, SPACE } from '../../ui/tokens';

// Zooming in past this loads the original by itself.
const AUTO_ORIGINAL_SCALE = 1.5;

/**
 * One picture that can be pinched and dragged, at two quality levels: the feed shows a light
 * preview; the original (full resolution, up to 16K) is loaded when the HD button is used or the
 * picture is zoomed in, and replaces the preview once it has arrived. `image` is
 * { uri, posterUri, width, height, filename }. `onPress(event, zoom)`: `zoom` = ref ZoomableView. While the picture is the one being looked at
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

  const asli = useOriginal();
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const { state, start, stop } = asli;
  const broken = state === 'failed' || state === 'tooLarge';
  const looking = selected && active;

  // Yang tidak sedang dilihat melepas memorinya; filenya tetap ada di cache HP.
  useEffect(() => {
    if (!looking) stop();
  }, [looking, stop]);

  // The HD button, while this is the picture on screen.
  const available = looking && better && !broken;
  const action = useMemo(
    () => ({
      available,
      active: asli.shown,
      loading: state === 'loading',
      toggle: asli.shown ? stop : start,
    }),
    [available, asli.shown, state, start, stop]
  );
  useEffect(() => {
    if (!available) return undefined;
    setOriginalAction(action);
    return () => clearOriginalAction(action);
  }, [available, action]);

  return (
    <View style={styles.fill}>
      <ZoomableView
        {...asli.zoom}
        resetKey={looking}
        onLockChange={onLockChange}
        // The size the user is looking at decides how far zooming goes.
        natural={asli.size || preview}
        exact={!!asli.size?.real}
        cover={contentFit === 'cover'}
        onScale={(s) => {
          // Hemat data: versi asli hanya lewat tombol HD, kecuali filenya sudah di HP.
          const free = !image.originalUri || !isSaving();
          if (s > AUTO_ORIGINAL_SCALE && available && !asli.shown && free) start();
        }}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={(e) => onPress?.(e, asli.zoom.ref.current)}
          onLongPress={onLongPress}
          delayLongPress={400}>
          <Image
            source={{ uri: preview.uri }}
            // Gambar transparan: pratinjau tidak boleh terlihat di belakang yang asli.
            style={[StyleSheet.absoluteFill, asli.ready && styles.hidden]}
            contentFit={contentFit === 'cover' ? 'cover' : 'contain'}
            transition={0}
            onLoad={() => setPreviewLoaded(true)}
            onError={() => setPreviewFailed(true)}
          />
          {asli.shown && (
            <OriginalImage
              image={original}
              contentFit={contentFit === 'cover' ? 'cover' : 'contain'}
              {...asli.view}
            />
          )}
          {!previewLoaded && !previewFailed && (
            <View style={styles.center} pointerEvents="none">
              <Spinner size={36} color={OVER.dim} />
            </View>
          )}
          {previewFailed && !asli.ready && (
            <View style={styles.center} pointerEvents="none">
              <Icon name="image" size={42} color={OVER.dim} />
              <Txt kind="caption" color={OVER.dim} style={styles.errorText}>
                Gambar gagal dimuat.
              </Txt>
            </View>
          )}
        </Pressable>
      </ZoomableView>
      {looking && <ZoomInfo {...asli.info} style={styles.info} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { opacity: 0 },
  info: { top: 96 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  errorText: { marginTop: SPACE.s },
});
