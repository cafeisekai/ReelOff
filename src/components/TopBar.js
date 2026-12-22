import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import OriginalButton from './OriginalButton';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * TikTok-style top bar: a small action on the left, two tabs in the middle
 * ("Koleksi" | current feed) and settings on the right. The Fullscreen icon sits
 * right under the left action and only exists while a landscape video is playing
 * (`onFullscreen` is undefined otherwise).
 */
export default function TopBar({
  feedLabel,
  onOpenCollections,
  onOpenSettings,
  leftIcon,
  leftLoading,
  onLeftPress,
  onFullscreen,
  sync,
  onSyncPress,
  onSearch,
  downloads,
  onDownloadsPress,
  original,
}) {
  return (
    <SafeAreaView style={styles.wrap} edges={['top']} pointerEvents="box-none">
      <View style={styles.row} pointerEvents="box-none">
        <View style={styles.side}>
          {leftIcon && (
            <TouchableOpacity
              style={styles.iconButton}
              onPress={onLeftPress}
              disabled={leftLoading}
              hitSlop={8}>
              {leftLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name={leftIcon} size={24} color="#fff" style={styles.shadow} />
              )}
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.tabs}>
          <TouchableOpacity onPress={onOpenCollections} hitSlop={8} activeOpacity={0.7}>
            <Text style={[styles.tab, styles.tabIdle]}>Koleksi</Text>
          </TouchableOpacity>
          <View style={styles.divider} />
          <View>
            <Text style={[styles.tab, styles.tabActive]}>{feedLabel}</Text>
            <View style={styles.underline} />
          </View>
        </View>

        <View style={[styles.side, styles.sideRight]}>
          {onSearch && (
            <TouchableOpacity style={styles.iconButton} onPress={onSearch} hitSlop={8}>
              <Ionicons name="search" size={23} color="#fff" style={styles.shadow} />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.iconButton} onPress={onOpenSettings} hitSlop={8}>
            <Ionicons name="settings-outline" size={23} color="#fff" style={styles.shadow} />
          </TouchableOpacity>
        </View>
      </View>

      {(sync?.visible || downloads?.active || onFullscreen || original?.available) && (
        <View style={styles.belowRow} pointerEvents="box-none">
          {sync?.visible && (
            <TouchableOpacity style={styles.syncButton} onPress={onSyncPress} hitSlop={8}>
              <Text style={[styles.syncText, styles.shadow]}>
                {Math.floor(sync.fraction * 100)}%
              </Text>
              <View style={styles.syncTrack}>
                <View style={[styles.syncFill, { width: `${Math.floor(sync.fraction * 100)}%` }]} />
              </View>
            </TouchableOpacity>
          )}
          {downloads?.active && (
            <TouchableOpacity style={styles.syncButton} onPress={onDownloadsPress} hitSlop={8}>
              <View style={styles.dlRow}>
                <Ionicons name="arrow-down" size={11} color="#fff" style={styles.shadow} />
                <Text style={[styles.syncText, styles.shadow]}>
                  {Math.floor(downloads.fraction * 100)}%
                </Text>
              </View>
              <View style={styles.syncTrack}>
                <View
                  style={[styles.syncFill, { width: `${Math.floor(downloads.fraction * 100)}%` }]}
                />
              </View>
            </TouchableOpacity>
          )}
          {/* A picture offers HD (the original) where a landscape video offers Fullscreen. */}
          <OriginalButton action={original} />
          {onFullscreen && (
            <TouchableOpacity
              style={styles.iconButton}
              onPress={onFullscreen}
              hitSlop={8}
              activeOpacity={0.7}>
              <Ionicons name="expand" size={22} color="#fff" style={styles.shadow} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 11 },
  row: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  // Same left padding as `row`, so the icon lines up exactly under the left action.
  syncButton: { width: 40, height: 34, alignItems: 'center', justifyContent: 'center', gap: 3 },
  syncText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  syncTrack: {
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  dlRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  syncFill: { height: '100%', backgroundColor: '#fff' },
  belowRow: { paddingHorizontal: 12, alignItems: 'flex-start' },
  side: { width: 88, alignItems: 'flex-start' },
  sideRight: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  tabs: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  tab: {
    fontSize: 17,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  tabIdle: { color: 'rgba(255,255,255,0.62)' },
  tabActive: { color: '#fff' },
  divider: {
    width: 1,
    height: 14,
    marginHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  underline: {
    alignSelf: 'center',
    marginTop: 3,
    width: 26,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#fff',
  },
  shadow: {
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
});
