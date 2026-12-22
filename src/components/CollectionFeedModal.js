import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import OriginalButton from './OriginalButton';
import VideoFeed from './VideoFeed';
import { useCollectionFeed } from '../hooks/useCollectionFeed';
import { useCollections } from '../hooks/useCollections';
import { startingAt } from '../utils/collections';
import { useFullscreenAction } from '../utils/fullscreenBridge';
import { useOriginalAction } from '../utils/originalBridge';

/**
 * Plays one collection as a vertical feed on top of everything else. Inside it the menu
 * (⋮) offers "Keluarkan dari koleksi" instead of hiding/deleting the original.
 */
export default function CollectionFeedModal({
  visible,
  collectionId,
  startKey,
  onClose,
  resolve,
  defaultFit,
  playbackSpeed,
}) {
  const { collections, recordsOf, removeItem } = useCollections();
  const collection = collections.find((c) => c.id === collectionId) || null;
  const [focusMode, setFocusMode] = useState(false);
  const fullscreenAction = useFullscreenAction();
  const originalAction = useOriginalAction();

  const active = visible && !!collection;
  const sourceKey = active ? `${collectionId}:${startKey || ''}` : null;

  // Fixed when playback starts, so taking an item out while watching does not reshuffle the feed.
  const records = useMemo(
    () => (active ? startingAt(recordsOf(collectionId), startKey) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceKey]
  );

  const feed = useCollectionFeed({ records, resolve, enabled: active, sourceKey });

  const handleRemove = useCallback(
    (id) => {
      removeItem(collectionId, id);
      feed.removeLocal(id);
    },
    [collectionId, removeItem, feed]
  );

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {feed.items.length > 0 ? (
          <VideoFeed
            key={sourceKey}
            videos={feed.items}
            defaultFit={defaultFit}
            initialVideoId={null}
            playbackSpeed={playbackSpeed}
            collectionName={collection?.name}
            onVideoDeleted={handleRemove}
            onEndReached={feed.loadMore}
            onFocusModeChange={setFocusMode}
          />
        ) : (
          <View style={styles.center}>
            {feed.loading ? (
              <>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.centerText}>Memuat koleksi…</Text>
              </>
            ) : (
              <>
                <Ionicons name="bookmarks-outline" size={44} color="#555" />
                <Text style={styles.centerText}>
                  {feed.skipped > 0
                    ? `${feed.skipped} item tidak bisa dimuat (pesan/file sudah dihapus, atau login Discord/PikPak belum tersambung).`
                    : 'Koleksi ini masih kosong.'}
                </Text>
              </>
            )}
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
              <Ionicons name="bookmark" size={13} color="#ffcc00" />
              <Text style={styles.titleText} numberOfLines={1}>
                {collection?.name}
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
