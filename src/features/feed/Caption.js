import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { fitTags } from './feedMath';
import { PLAYLIST_BOX, SHADOW } from './layout';
import { displayName, hashtagsOf, kindOf, playlistCount } from '../../data/items';
import { partLabel } from '../../data/playlist';
import { useBack, useNav } from '../../shell/nav';
import Icon, { KindIcon } from '../../ui/Icon';
import Sheet, { SheetRow } from '../../ui/Sheet';
import Spinner from '../../ui/Spinner';
import Txt from '../../ui/Txt';
import { OVER, SIZE, SPACE } from '../../ui/tokens';

const GAP = SPACE.s;
const MORE = '… lainnya';

function Tag({ tag, onPress, shrink }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onPress(tag)}
      hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
      style={shrink ? styles.shrink : null}>
      <Txt color={OVER.white} weight={600} numberOfLines={1} style={SHADOW}>
        {tag.text}
      </Txt>
    </Pressable>
  );
}

/** Satu baris tagar; yang tidak muat diganti "… lainnya". */
function TagLine({ tags, onTag, onMore }) {
  const [available, setAvailable] = useState(0);
  const [widths, setWidths] = useState({});
  const measure = (key) => (e) => {
    const { width } = e.nativeEvent.layout;
    setWidths((prev) => (prev[key] === width ? prev : { ...prev, [key]: width }));
  };
  const ready = available > 0 && widths.more > 0 && tags.every((t) => widths[t.key] > 0);
  const count = ready
    ? fitTags(
        tags.map((t) => widths[t.key]),
        available,
        widths.more,
        GAP
      )
    : tags.length;

  return (
    <View onLayout={(e) => setAvailable(e.nativeEvent.layout.width)}>
      {/* Salinan tak terlihat, hanya untuk mengukur lebar tiap tagar. */}
      <View style={styles.ruler} pointerEvents="none" aria-hidden>
        {tags.map((t) => (
          <View key={t.key} onLayout={measure(t.key)}>
            <Txt weight={600}>{t.text}</Txt>
          </View>
        ))}
        <View onLayout={measure('more')}>
          <Txt weight={700}>{MORE}</Txt>
        </View>
      </View>
      <View style={styles.line}>
        {tags.slice(0, count).map((t) => (
          <Tag key={t.key} tag={t} onPress={onTag} shrink={count === 1} />
        ))}
        {count < tags.length && (
          <Pressable accessibilityRole="button" onPress={onMore} hitSlop={12}>
            <Txt color={OVER.dim} weight={700} style={SHADOW}>
              {MORE}
            </Txt>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Daftar part (di layar daftar putar): pilih part lain. */
function PartSheet({ asset, playlist, visible, onClose }) {
  const [parts, setParts] = useState(null);
  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    playlist
      .fetchParts(asset)
      .then((list) => alive && setParts(list))
      .catch(() => alive && setParts([]));
    return () => {
      alive = false;
    };
  }, [visible, asset, playlist]);

  return (
    <Sheet visible={visible} onClose={onClose} title="Daftar Putar">
      {!parts && <Spinner style={styles.spinner} color={OVER.dim} />}
      {parts?.map((p) => (
        <SheetRow
          key={p.id}
          title={partLabel(p)}
          checked={p.id === asset.id}
          onPress={() => {
            onClose();
            playlist.playPart(asset, p);
          }}
        />
      ))}
    </Sheet>
  );
}

/**
 * Keterangan bawah: nama, tagar, dan kotak Daftar Putar. Tagar yang panjang dibuka menjadi panel
 * (paling tinggi setengah halaman) yang mendorong nama ke atas.
 */
export default function Caption({
  asset,
  playlist,
  pageHeight,
  bottom,
  expanded,
  onExpand,
  onHeight,
}) {
  const { open } = useNav();
  const [picking, setPicking] = useState(false);
  const tags = hashtagsOf(asset);
  const count = playlist ? playlistCount(asset) : 0;
  const close = () => onExpand(false);
  useBack(expanded, close);

  const onTag = (tag) => {
    onExpand(false);
    if (tag.folder !== undefined) open('localFolder', { path: tag.folder, name: tag.name });
    else if (tag.person !== undefined) open('person', { id: tag.person });
    else open('search', tag.filter);
  };

  return (
    <>
      {expanded && (
        <Pressable accessibilityLabel="Tutup keterangan" style={styles.backdrop} onPress={close} />
      )}
      <LinearGradient
        colors={[OVER.shade0, OVER.shade1]}
        style={[styles.shade, expanded && { height: pageHeight * 0.65 }]}
        pointerEvents="none"
      />
      <View
        style={[styles.box, { bottom }]}
        pointerEvents="box-none"
        onLayout={(e) => !expanded && onHeight(e.nativeEvent.layout.height)}>
        <View style={styles.text} pointerEvents="box-none">
          <View style={styles.name} pointerEvents="none">
            <KindIcon type={kindOf(asset)} size={18} color={OVER.white} style={SHADOW} />
            <Txt kind="title" color={OVER.white} numberOfLines={1} style={[styles.shrink, SHADOW]}>
              {displayName(asset)}
            </Txt>
          </View>
          {tags.length > 0 &&
            (expanded ? (
              <ScrollView
                testID="tag-panel"
                nestedScrollEnabled
                style={{ maxHeight: pageHeight / 2 - 80 }}
                contentContainerStyle={styles.wrapTags}>
                {tags.map((t) => (
                  <Tag key={t.key} tag={t} onPress={onTag} />
                ))}
              </ScrollView>
            ) : (
              <TagLine tags={tags} onTag={onTag} onMore={() => onExpand(true)} />
            ))}
        </View>
        {count > 1 && (
          <Pressable
            accessibilityRole="button"
            style={styles.playlist}
            onPress={() => (playlist.onOpen ? playlist.onOpen(asset) : setPicking(true))}>
            <Icon name="list-video" size={22} color={OVER.white} />
            <Txt weight={600} color={OVER.white} numberOfLines={1} style={styles.playlistText}>
              Daftar Putar • {count} media
            </Txt>
            <Icon name="chevron-right" size={18} color={OVER.white} />
          </Pressable>
        )}
      </View>
      {count > 1 && !playlist.onOpen && (
        <PartSheet
          asset={asset}
          playlist={playlist}
          visible={picking}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, zIndex: 140 },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 240, zIndex: 110 },
  box: { position: 'absolute', left: 0, right: 0, zIndex: 150, gap: SPACE.s },
  text: { paddingLeft: SPACE.m, paddingRight: SIZE.rail, gap: SPACE.s },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  ruler: {
    position: 'absolute',
    opacity: 0,
    width: 4000,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: GAP, overflow: 'hidden' },
  wrapTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: GAP,
    rowGap: SPACE.m,
    paddingVertical: SPACE.xs,
  },
  playlist: {
    height: PLAYLIST_BOX,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingHorizontal: SPACE.m,
    backgroundColor: OVER.box,
  },
  playlistText: { flex: 1 },
  spinner: { padding: SPACE.xl },
});
