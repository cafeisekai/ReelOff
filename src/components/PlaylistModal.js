import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import OriginalButton from './OriginalButton';
import VideoFeed from './VideoFeed';
import { stubsToResolve } from '../utils/catalogSearch';
import { useFullscreenAction } from '../utils/fullscreenBridge';
import { useOriginalAction } from '../utils/originalBridge';

/**
 * The playlist of a split video (its parts), as its own vertical feed on top of the main
 * one: it starts at the part that was tapped, plays the parts in order (each part is
 * followed by the next one when "play next part" is on) and stops at the last part. Close
 * it to return to the main feed where you left it.
 * With `items` (a ready-made list, e.g. a search result) it shows that list instead of
 * looking up the parts of `asset`; `title` then names it and `startId` is where it opens.
 * Items of such a list may be stubs (no link yet): `resolveStubs(stubs)` gives a Map of
 * id -> real item, asked for the ones close to the screen as the list is scrolled.
 */
export default function PlaylistModal({
  visible,
  asset,
  items,
  title,
  startId: startIdProp,
  resolveStubs,
  fetchParts,
  autoNext,
  onClose,
  defaultFit,
  playbackSpeed,
}) {
  const [parts, setParts] = useState(null); // null while loading
  const [focusMode, setFocusMode] = useState(false);
  const fullscreenAction = useFullscreenAction();
  const originalAction = useOriginalAction();

  const startId = startIdProp ?? asset?.id ?? items?.[0]?.id;
  const partsRef = useRef(null);
  partsRef.current = parts;
  const asking = useRef(new Set());

  // Stubs around the item on screen get their links; a stub whose message is gone is marked.
  const ensureNear = useCallback(
    (item) => {
      const list = partsRef.current;
      if (!resolveStubs || !list || !item) return;
      const at = list.findIndex((p) => p.id === item.id);
      if (at < 0) return;
      const need = stubsToResolve(list, at, asking.current);
      if (!need.length) return;
      need.forEach((s) => asking.current.add(s.id));
      resolveStubs(need)
        .then((found) => {
          const asked = new Set(need.map((s) => s.id));
          setParts((prev) =>
            prev
              ? prev.map((p) => found.get(p.id) || (asked.has(p.id) ? { ...p, failed: true } : p))
              : prev
          );
        })
        .catch(() => {
          /* offline or rate limited: the stubs stay, and are asked for again when scrolled */
        })
        .finally(() => need.forEach((s) => asking.current.delete(s.id)));
    },
    [resolveStubs]
  );

  useEffect(() => {
    if (!visible || (!asset && !items)) {
      setParts(null);
      return undefined;
    }
    if (items) {
      asking.current = new Set();
      setParts(items);
      setFocusMode(false);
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
  }, [visible, asset?.id, items]);

  // Inside the playlist every part is already in the list, so "the parts of this video"
  // is simply that list.
  // (A list of search results has no "parts of this video", so it gets no playlist behaviour.)
  const playlist = useMemo(
    () => (items ? undefined : { autoNext, fetchParts: async () => parts || [] }),
    [autoNext, parts, items]
  );

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {parts ? (
          <VideoFeed
            key={startId}
            videos={parts}
            defaultFit={defaultFit}
            initialVideoId={startId}
            playbackSpeed={playbackSpeed}
            playlist={playlist}
            onActiveItemChange={ensureNear}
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
            {/* Close and Fullscreen share one column, so they can never overlap. */}
            <View style={styles.leftColumn}>
              <TouchableOpacity style={styles.closeButton} onPress={onClose} activeOpacity={0.8}>
                <Ionicons name="chevron-down" size={22} color="#fff" />
              </TouchableOpacity>
              {fullscreenAction && (
                <TouchableOpacity
                  style={[styles.closeButton, styles.stacked]}
                  onPress={fullscreenAction.enter}
                  activeOpacity={0.8}>
                  <Ionicons name="expand" size={19} color="#fff" />
                </TouchableOpacity>
              )}
              <OriginalButton action={originalAction} variant="glass" />
            </View>
            <View style={styles.titlePill} pointerEvents="none">
              <Ionicons name="list" size={13} color="#8ea1ff" />
              <Text style={styles.titleText} numberOfLines={1}>
                {title || (parts ? `Playlist · ${parts.length} part` : 'Playlist')}
              </Text>
            </View>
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
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 8,
    zIndex: 50,
  },
  leftColumn: { gap: 8 },
  stacked: { marginTop: 0 },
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
    height: 40,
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
