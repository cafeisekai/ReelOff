import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { FlatList, StyleSheet, Dimensions, View } from 'react-native';

import { useCollections } from '../hooks/useCollections';
import { nextPart } from '../utils/playlist';
import FloatingPill from './FloatingPill';
import VaultSkeleton from './VaultSkeleton';
import VideoItem from './VideoItem';

const { height } = Dimensions.get('window');
const LAST_VIDEO_ID_KEY = '@offreel_last_video_id';

export default function VideoFeed({
  videos,
  defaultFit,
  initialVideoId,
  playbackSpeed,
  onVideoDeleted,
  onFocusModeChange,
  onEndReached,
  onMediaError,
  suspended = false,
  collectionName = null,
  channelPicker = undefined,
  playlist = undefined,
  onActiveItemChange,
}) {
  const flatListRef = useRef(null);
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  // A pinch or a zoomed picture: the feed must not page while the picture is being moved.
  const [zoomLock, setZoomLock] = useState(false);
  // The slide the user is on in the active album (read when downloading).
  const slideRef = useRef(0);
  const onSlideChange = useCallback((i) => {
    slideRef.current = i;
  }, []);
  useEffect(() => {
    slideRef.current = 0;
    setZoomLock(false);
  }, [activeVideoIndex]);
  // Lets the screen know which item is showing (the search starts in that item's channel).
  useEffect(() => {
    onActiveItemChange?.(videos[activeVideoIndex] || null);
  }, [videos, activeVideoIndex, onActiveItemChange]);
  const [feedHeight, setFeedHeight] = useState(height);
  const { likedKeys, like } = useCollections();
  // Focus mode: hold on the video to hide every button/caption, hold again to bring
  // them back. It stays on while scrolling between videos.
  const [focusMode, setFocusMode] = useState(false);
  const focusRef = useRef(false);
  const toggleFocus = useCallback(() => {
    const next = !focusRef.current;
    focusRef.current = next;
    setFocusMode(next);
    onFocusModeChange?.(next);
  }, [onFocusModeChange]);

  // A freshly mounted feed always starts with everything visible.
  useEffect(() => {
    onFocusModeChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track if we've stabilized at our starting position
  const [isReadyForSaving, setIsReadyForSaving] = useState(false);

  // PRE-CALCULATE STARTING INDEX: This is the most robust way to resume.
  // We determine the index BEFORE the FlatList mounts.
  const startingIndex = useMemo(() => {
    const source = videos;
    if (!initialVideoId || source.length === 0) return 0;
    const idx = source.findIndex((v) => v.id === initialVideoId);
    return idx >= 0 ? idx : 0;
  }, [videos, initialVideoId]);

  // Synchronize the active index state with our calculated starting index on mount
  useEffect(() => {
    if (activeVideoIndex === 0 && startingIndex > 0) {
      setActiveVideoIndex(startingIndex);
    }

    // Give the UI a moment to breathe before we start recording new positions
    const timer = setTimeout(() => {
      setIsReadyForSaving(true);
    }, 1000);
    return () => clearTimeout(timer);
  }, [startingIndex, activeVideoIndex]);

  // SAVE POSITION: Only trigger after the initial resume window is closed
  useEffect(() => {
    if (!isReadyForSaving) return;

    const saveCurrentPos = async () => {
      if (videos[activeVideoIndex]) {
        const currentId = videos[activeVideoIndex].id;
        await AsyncStorage.setItem(LAST_VIDEO_ID_KEY, currentId);
      }
    };
    saveCurrentPos().catch(console.error);
  }, [activeVideoIndex, isReadyForSaving, videos]);

  // ---- Playlist (inside the playlist screen): jump to another part ---------
  // All parts are in the list there, so playing a part is just scrolling to it.
  const playPart = useCallback(
    (_from, part) => {
      const at = videos.findIndex((v) => v.id === part.id);
      if (at >= 0) flatListRef.current?.scrollToIndex({ index: at, animated: true });
    },
    [videos]
  );

  const playlistProps = useMemo(
    () =>
      playlist
        ? {
            autoNext: playlist.autoNext,
            fetchParts: playlist.fetchParts,
            // Set in the main feed: the Part chip then opens the playlist screen.
            onOpen: playlist.onOpen,
            // How many parts the video of `asset` has, when the catalog knows.
            partCount: playlist.partCount,
            completeAlbum: playlist.completeAlbum,
            playPart,
            // The part after `asset`, or null (last part, or the parts could not be read).
            findNext: async (asset) => {
              try {
                return nextPart(await playlist.fetchParts(asset), asset);
              } catch (_) {
                return null;
              }
            },
          }
        : undefined,
    [playlist, playPart]
  );

  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setActiveVideoIndex(viewableItems[0].index);
    }
  }, []);

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 80,
  }).current;

  const getItemLayout = useCallback(
    (data, index) => ({
      length: feedHeight,
      offset: feedHeight * index,
      index,
    }),
    [feedHeight]
  );

  const renderItem = useCallback(
    ({ item, index }) => {
      const isVisible = Math.abs(index - activeVideoIndex) <= 1;
      return (
        <VideoItem
          asset={item}
          isActive={!suspended && index === activeVideoIndex}
          isVisible={isVisible}
          feedHeight={feedHeight}
          defaultFit={defaultFit}
          isLiked={likedKeys.has(item.id)}
          onDoubleTapLike={() => like(item)}
          playbackSpeed={playbackSpeed}
          onMediaError={onMediaError}
          hideOverlay={focusMode}
          channelPicker={channelPicker}
          playlist={playlistProps}
          focusMode={focusMode}
          onToggleFocus={toggleFocus}
          onSlideChange={onSlideChange}
          onZoomLock={setZoomLock}
        />
      );
    },
    [
      activeVideoIndex,
      feedHeight,
      defaultFit,
      likedKeys,
      like,
      suspended,
      playbackSpeed,
      onMediaError,
      focusMode,
      toggleFocus,
      channelPicker,
      playlistProps,
      onSlideChange,
    ]
  );

  // One swipe = one video. A hard fling used to carry the list past the next page, so a
  // video was skipped. `disableIntervalMomentum` stops at the neighbouring page, and this
  // is the safety net: if the list still lands more than one page away from where the
  // finger started, it is pulled back to the neighbour.
  const dragStartIndex = useRef(null);
  const onScrollBeginDrag = useCallback(
    (e) => {
      dragStartIndex.current = Math.round(e.nativeEvent.contentOffset.y / feedHeight);
    },
    [feedHeight]
  );
  const onMomentumScrollEnd = useCallback(
    (e) => {
      const start = dragStartIndex.current;
      dragStartIndex.current = null;
      if (start === null) return; // a scroll we started ourselves, not a swipe
      const landed = Math.round(e.nativeEvent.contentOffset.y / feedHeight);
      if (Math.abs(landed - start) > 1) {
        flatListRef.current?.scrollToIndex({
          index: start + Math.sign(landed - start),
          animated: true,
        });
      }
    },
    [feedHeight]
  );

  const onFeedLayout = useCallback((e) => {
    const { width: measuredWidth, height: measuredHeight } = e.nativeEvent.layout;
    // The custom Fullscreen briefly rotates the app to landscape. Keep the portrait
    // page size so the scroll position (and the playing video) do not change.
    if (measuredHeight > 0 && measuredHeight >= measuredWidth) {
      setFeedHeight(measuredHeight);
    }
  }, []);

  if (!videos || videos.length === 0) return <VaultSkeleton />;

  return (
    <View style={styles.container} onLayout={onFeedLayout}>
      <FlatList
        ref={flatListRef}
        data={videos}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={feedHeight}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        scrollEnabled={!zoomLock}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={2}
        removeClippedSubviews
        updateCellsBatchingPeriod={50}
        getItemLayout={getItemLayout}
        // Infinite feed for remote sources: ask for more ~3 screens before the end.
        onEndReached={onEndReached}
        onEndReachedThreshold={3}
        // NATIVE RESUME: This is the secret sauce.
        // It skips the 'Index 0' flash and starts exactly where we need to be.
        initialScrollIndex={startingIndex}
        onScrollToIndexFailed={(info) => {
          // Fallback if the list isn't ready for this index yet
          setTimeout(() => {
            flatListRef.current?.scrollToIndex({ index: info.index, animated: false });
          }, 100);
        }}
      />

      {!focusMode && (
        <FloatingPill
          activeAsset={videos[activeVideoIndex]}
          getSlideIndex={() => slideRef.current}
          getParts={playlist?.fetchParts}
          collectionName={collectionName}
          onDeleteVideo={(videoId) => {
            onVideoDeleted?.(videoId);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
});
