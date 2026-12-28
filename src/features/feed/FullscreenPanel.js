import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { speedLabel } from './fullscreenMath';
import { downloadMedia, shareMedia } from './mediaActions';
import { clock, displayName } from '../../data/items';
import { partLabel } from '../../data/playlist';
import { useCollections } from '../../data/useCollections';
import { IconButton } from '../../ui/Header';
import Icon from '../../ui/Icon';
import { SheetRow } from '../../ui/Sheet';
import Toggle from '../../ui/Toggle';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { OVER, RADIUS, SIZE, SPACE } from '../../ui/tokens';
import { formatBytes } from '../downloads/downloadPlan';

const ROW = 76;
const SESSION_SPEEDS = [0.5, 1, 1.25, 1.5, 2, 3];
const TITLES = { menu: 'Pintasan', list: 'Daftar Putar', info: 'Info file', download: 'Unduh' };

/** Daftar putar; yang sedang diputar ditandai dan langsung terlihat. */
function PartList({ parts, index, onPick }) {
  const { c } = useTheme();
  return (
    <FlatList
      testID="fs-daftar"
      data={parts}
      keyExtractor={(p) => p.id}
      initialScrollIndex={Math.max(0, Math.min(index - 1, parts.length - 4))}
      getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
      renderItem={({ item, index: i }) => {
        const on = i === index;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(item)}
            style={({ pressed }) => [styles.part, (on || pressed) && { backgroundColor: c.input }]}>
            <View style={[styles.thumb, { backgroundColor: c.bg }]}>
              <Image
                source={{ uri: item.thumbUri || item.posterUri }}
                contentFit="cover"
                style={StyleSheet.absoluteFill}
              />
              {item.duration > 0 && (
                <Txt kind="nav" weight={600} color={OVER.white} style={styles.length}>
                  {clock(item.duration)}
                </Txt>
              )}
            </View>
            <View style={styles.flex}>
              <Txt numberOfLines={2} weight={on ? 700 : 500}>
                {displayName(item)}
              </Txt>
              <Txt kind="caption" color={on ? 'accent' : 'muted'}>
                {on ? `${partLabel(item)} · Sedang diputar` : partLabel(item)}
              </Txt>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

function Shortcut({ icon, text, on, onPress }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
      <View style={[styles.circle, { backgroundColor: c.input }]}>
        <Icon name={icon} size={22} color={on ? 'accent' : 'text'} />
      </View>
      <Txt kind="nav" numberOfLines={1}>
        {text}
      </Txt>
    </Pressable>
  );
}

function Option({ title, value, onPress }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value }}
      onPress={onPress}
      style={styles.option}>
      <Txt style={styles.flex}>{title}</Txt>
      <Toggle value={value} />
    </Pressable>
  );
}

/**
 * Panel kanan layar penuh. `page`: 'menu' | 'list' | 'info' | 'download' | null (tertutup).
 * `session` = setelan yang hanya berlaku selama layar penuh ini: { speed, fit, muted, follow, repeat }.
 */
export default function FullscreenPanel({
  page,
  setPage,
  item,
  parts,
  index,
  onPart,
  getParts,
  session,
  setSession,
  onSave,
}) {
  const { c } = useTheme();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(400, screen * 0.5);
  const { likedKeys, savedKeys, toggleLike } = useCollections();
  const [choice, setChoice] = useState(null);
  const slide = useRef(new Animated.Value(0)).current;
  // Isinya tetap terlihat selama panel bergeser keluar.
  const last = useRef(page);
  if (page) last.current = page;
  const now = page || last.current;

  useEffect(() => {
    Animated.timing(slide, { toValue: page ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [page, slide]);

  const close = () => setPage(null);
  const change = (patch) => {
    Haptics.selectionAsync();
    setSession((s) => ({ ...s, ...patch }));
  };
  const download = async () => {
    const options = await downloadMedia(item, 0, getParts);
    if (!options) return close();
    setChoice(options);
    return setPage('download');
  };

  const many = parts.length > 1;
  const cover = session.fit === 'cover';
  const size = item.width && item.height ? `${item.width} × ${item.height}` : 'tidak diketahui';

  return (
    <View style={styles.layer} pointerEvents={page ? 'auto' : 'none'}>
      {page && (
        <Pressable
          accessibilityLabel="Tutup panel"
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
      )}
      <Animated.View
        testID="fs-panel"
        style={[
          styles.panel,
          { width, backgroundColor: c.sheet, opacity: slide },
          {
            transform: [
              { translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) },
            ],
          },
        ]}>
        <View style={styles.head}>
          {now === 'info' || now === 'download' ? (
            <IconButton
              icon="arrow-left"
              label="Kembali ke pintasan"
              onPress={() => setPage('menu')}
            />
          ) : null}
          <Txt kind="title" style={styles.headText}>
            {TITLES[now]}
          </Txt>
          <IconButton icon="x" label="Tutup" onPress={close} />
        </View>

        {now === 'list' && (
          <PartList
            parts={parts}
            index={index}
            onPick={(part) => {
              close();
              onPart(part);
            }}
          />
        )}

        {now === 'menu' && (
          <ScrollView contentContainerStyle={styles.menu}>
            <View style={styles.grid}>
              {many && (
                <Shortcut icon="list-video" text="Daftar putar" onPress={() => setPage('list')} />
              )}
              <Shortcut
                icon="proportions"
                text={cover ? 'Rasio penuh' : 'Rasio asli'}
                on={cover}
                onPress={() => change({ fit: cover ? 'contain' : 'cover' })}
              />
              <Shortcut
                icon={session.muted ? 'volume-x' : 'volume-2'}
                text={session.muted ? 'Dibisukan' : 'Suara'}
                on={session.muted}
                onPress={() => change({ muted: !session.muted })}
              />
              <Shortcut
                icon={likedKeys.has(item.id) ? 'heart-isi' : 'heart'}
                text="Suka"
                on={likedKeys.has(item.id)}
                onPress={() => {
                  Haptics.selectionAsync();
                  toggleLike(item);
                }}
              />
              <Shortcut
                icon={savedKeys.has(item.id) ? 'bookmark-isi' : 'bookmark'}
                text="Simpan"
                on={savedKeys.has(item.id)}
                onPress={onSave}
              />
              {item.source !== 'local' && (
                <Shortcut icon="circle-arrow-down" text="Unduh" onPress={download} />
              )}
              <Shortcut icon="bagikan" text="Bagikan" onPress={() => shareMedia(item)} />
              <Shortcut icon="info" text="Info file" onPress={() => setPage('info')} />
            </View>

            <Txt kind="caption" color="muted" style={styles.label}>
              Kecepatan
            </Txt>
            <View style={styles.speeds}>
              {SESSION_SPEEDS.map((speed) => {
                const on = speed === session.speed;
                return (
                  <Pressable
                    key={speed}
                    accessibilityRole="button"
                    accessibilityLabel={`Kecepatan ${speedLabel(speed)}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => change({ speed })}
                    style={[styles.speed, { backgroundColor: on ? c.accent : c.input }]}>
                    <Txt kind="caption" weight={600} color={on ? OVER.white : 'text'}>
                      {speedLabel(speed)}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>

            {many ? (
              <Option
                title="Lanjut otomatis"
                value={session.follow}
                onPress={() => change({ follow: !session.follow })}
              />
            ) : (
              <Option
                title="Ulangi video"
                value={session.repeat}
                onPress={() => change({ repeat: !session.repeat })}
              />
            )}
          </ScrollView>
        )}

        {now === 'info' && (
          <ScrollView contentContainerStyle={styles.info}>
            {[
              ['Nama file', item.filename || 'tidak diketahui'],
              ['Folder', item.channelName || 'tidak diketahui'],
              ['Dimensi', size],
              ['Ukuran file', item.size ? formatBytes(item.size) : 'tidak diketahui'],
            ].map(([label, value]) => (
              <View key={label}>
                <Txt kind="caption" color="muted">
                  {label}
                </Txt>
                <Txt>{value}</Txt>
              </View>
            ))}
          </ScrollView>
        )}

        {now === 'download' && choice && (
          <ScrollView>
            <Txt color="muted" weight={400} style={styles.message}>
              {choice.message}
            </Txt>
            {choice.options.map((o) => (
              <SheetRow
                key={o.text}
                icon="circle-arrow-down"
                title={o.text}
                onPress={() => {
                  close();
                  o.run();
                }}
              />
            ))}
          </ScrollView>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 330, overflow: 'hidden' },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    paddingRight: SPACE.xl, // lubang kamera dan sudut layar
    borderTopLeftRadius: RADIUS.l,
    borderBottomLeftRadius: RADIUS.l,
    overflow: 'hidden',
  },
  head: { height: 52, flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE.xs },
  headText: { flex: 1, paddingLeft: SPACE.m },
  part: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
  },
  thumb: { width: 100, height: 56, borderRadius: RADIUS.s, overflow: 'hidden' },
  length: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    paddingHorizontal: 4,
    borderRadius: 3,
    backgroundColor: OVER.scrim,
    overflow: 'hidden',
  },
  menu: { paddingHorizontal: SPACE.s, paddingBottom: SPACE.l },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  shortcut: { width: '25%', alignItems: 'center', gap: SPACE.xs, paddingVertical: SPACE.s },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  label: { paddingHorizontal: SPACE.s, paddingTop: SPACE.m },
  speeds: { flexDirection: 'row', gap: SPACE.s, padding: SPACE.s },
  speed: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {
    minHeight: SIZE.touch + 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.s,
  },
  info: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.l, gap: SPACE.l },
  message: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.s },
});
