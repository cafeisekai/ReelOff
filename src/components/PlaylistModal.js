import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import VideoFeed from './VideoFeed';
import { useFullscreenAction } from '../utils/fullscreenBridge';

/**
 * The playlist of a split video (its parts), as its own vertical feed on top of the main
 * one: it starts at the part that was tapped, plays the parts in order (each part is
 * followed by the next one when "play next part" is on) and stops at the last part. Close
 * it to return to the main feed where you left it.
 */
export default function PlaylistModal({
  visible,
  asset,
  fetchParts,
  autoNext,
  onClose,
  defaultFit,
  playbackSpeed,
}) {
  const [parts, setParts] = useState(null); // null while loading
  const [focusMode, setFocusMode] = useState(false);
  const fullscreenAction = useFullscreenAction();

  useEffect(() => {
    if (!visible || !asset) {
      setParts(null);
      return undefined;
    }
    let alive = true;
    setParts(null);
    setFocusMode(false);
    fetchParts(asset)
      .then((list) => alive && setParts(list.length ? list : [asset]))
      .catch(() => alive && setParts([asset]));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, asset?.id]);

  // Inside the playlist every part is already in the list, so "the parts of this video"
  // is simply that list.
  const playlist = useMemo(
    () => ({ autoNext, fetchParts: async () => parts || [] }),
    [autoNext, parts]
  );

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {parts ? (
          <VideoFeed
            key={asset?.id}
            videos={parts}
            defaultFit={defaultFit}
            initialVideoId={asset?.id}
            playbackSpeed={playbackSpeed}
            playlist={playlist}
            onFocusModeChange={setFocusMode}
          />
        ) : (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.centerText}>Memuat part…</Text>
          </View>
        )}

        {!focusMode && (
          <SafeAreaView style={styles.topBar} edges={['top']} pointerEvents="box-none">
            <TouchableOpacity style={styles.closeButton} onPress={onClose} activeOpacity={0.8}>
              <Ionicons name="chevron-down" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={styles.titlePill} pointerEvents="none">
              <Ionicons name="list" size={13} color="#8ea1ff" />
              <Text style={styles.titleText} numberOfLines={1}>
                {parts ? `Playlist · ${parts.length} part` : 'Playlist'}
              </Text>
            </View>
          </SafeAreaView>
        )}

        {!focusMode && fullscreenAction && (
          <SafeAreaView style={styles.fsRow} edges={['top']} pointerEvents="box-none">
            <TouchableOpacity
              style={styles.closeButton}
              onPress={fullscreenAction.enter}
              activeOpacity={0.8}>
              <Ionicons name="expand" size={19} color="#fff" />
            </TouchableOpacity>
          </SafeAreaView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36, gap: 14 },
  centerText: { color: '#999', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 8,
    zIndex: 50,
  },
  fsRow: {
    position: 'absolute',
    top: 46,
    left: 0,
    paddingHorizontal: 14,
    paddingTop: 8,
    zIndex: 50,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(30,30,30,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '65%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(30,30,30,0.7)',
  },
  titleText: { color: '#fff', fontSize: 13, fontWeight: '700', flexShrink: 1 },
});
