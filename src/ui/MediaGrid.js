import { Image } from 'expo-image';
import { memo, useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import Avatar from './Avatar';
import { IconButton } from './Header';
import Icon, { KindIcon } from './Icon';
import Txt from './Txt';
import { useTheme } from './theme';
import { OVER, RADIUS, SPACE } from './tokens';
import { albumCount, displayName, kindOf, playlistCount, shortDate } from '../data/items';

// Tanda isi lebih dari satu: album atau daftar putar.
const stackIcon = (item) =>
  albumCount(item) ? 'images' : playlistCount(item) ? 'list-video' : null;

function Poster({ item, small, style }) {
  const uri = (small && item.thumbUri) || item.posterUri || item.thumbUri;
  return (
    <Image
      source={uri ? { uri } : undefined}
      recyclingKey={item.id}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={120}
      style={style}
    />
  );
}

const Tick = ({ on, inline }) => (
  <View style={[styles.tick, on && styles.tickOn, inline && styles.tickInline]}>
    {on && <Icon name="check" size={14} color={OVER.white} />}
  </View>
);

/** Ubin 3:4 tanpa teks (grid 3 kolom). */
function Tile({ item, width, state }) {
  const { c } = useTheme();
  return (
    <View style={{ width, height: (width * 4) / 3, backgroundColor: c.input }}>
      <Poster item={item} small style={[StyleSheet.absoluteFill, state.missing && styles.gone]} />
      {!!stackIcon(item) && (
        <Icon
          name={stackIcon(item)}
          size={16}
          color={OVER.white}
          style={[styles.corner, styles.shadow]}
        />
      )}
      <KindIcon
        type={item.type}
        size={16}
        color={OVER.white}
        style={[styles.kind, styles.shadow]}
      />
      {state.selecting && (
        <View style={[StyleSheet.absoluteFill, state.selected && styles.selected]}>
          <Tick on={state.selected} />
        </View>
      )}
    </View>
  );
}

/** Kartu dengan nama, kreator, dan tanggal (grid 2 kolom). */
function Card({ item, width, state }) {
  const { c } = useTheme();
  const creator = item.creators?.[0];
  return (
    <View style={[styles.card, { width, backgroundColor: c.card }]}>
      <View style={{ height: (width * 4) / 3, backgroundColor: c.input }}>
        <Poster item={item} style={[StyleSheet.absoluteFill, state.missing && styles.gone]} />
        {!!stackIcon(item) && (
          <Icon
            name={stackIcon(item)}
            size={18}
            color={OVER.white}
            style={[styles.corner, styles.shadow]}
          />
        )}
        {state.selecting && (
          <View style={[StyleSheet.absoluteFill, state.selected && styles.selected]}>
            <Tick on={state.selected} />
          </View>
        )}
      </View>
      <View style={styles.cardText}>
        <Txt numberOfLines={2} style={styles.twoLines}>
          {displayName(item)}
        </Txt>
        <View style={styles.by}>
          <Avatar url={creator?.avatarUrl} size={28} />
          <View style={styles.flex}>
            <Txt kind="caption" color="muted" numberOfLines={1}>
              {creator?.name || (item.source === 'local' ? item.channelName : 'Tanpa kreator')}
            </Txt>
            <Txt kind="nav" weight={400} color="muted">
              {shortDate(item.timestamp)}
            </Txt>
          </View>
          {state.liked && <Icon name="heart-isi" size={16} color="accent" />}
        </View>
      </View>
    </View>
  );
}

/** Satu baris (tampilan Daftar). */
function Row({ item, state }) {
  const { c } = useTheme();
  const count = playlistCount(item);
  const album = albumCount(item);
  const sub = [
    item.creators?.[0]?.name || item.channelName,
    count ? `${count} media` : album ? `${album} gambar` : '',
    shortDate(item.timestamp),
  ];
  return (
    <View style={styles.row}>
      <Poster
        item={item}
        small
        style={[styles.rowThumb, { backgroundColor: c.input }, state.missing && styles.gone]}
      />
      <View style={styles.flex}>
        <Txt numberOfLines={2}>{displayName(item)}</Txt>
        <Txt kind="caption" color="muted" numberOfLines={1}>
          {sub.filter(Boolean).join(' · ')}
        </Txt>
      </View>
      {state.selecting ? (
        <Tick on={state.selected} inline />
      ) : (
        <KindIcon type={kindOf(item)} size={18} color="muted" />
      )}
    </View>
  );
}

const Cell = memo(function Cell({
  item,
  index,
  view,
  columns,
  width,
  state,
  onPress,
  onLongPress,
}) {
  const Body = view === 'list' ? Row : columns === 2 ? Card : Tile;
  return (
    <Pressable
      testID="media-cell"
      accessibilityRole="button"
      accessibilityLabel={displayName(item)}
      onPress={() => onPress(item, index)}
      onLongPress={onLongPress && (() => onLongPress(item, index))}>
      <Body item={item} width={width} state={state} />
    </Pressable>
  );
});

/**
 * Satu-satunya grid media. columns: 3 = ubin polos, 2 = kartu bernama. view: 'grid' | 'list'.
 * `selected` (Set id) menyalakan mode pilih; `missing` (Set id) digambar redup.
 * onPress(item, index), onLongPress(item, index).
 */
export default function MediaGrid({
  items,
  columns = 3,
  view = 'grid',
  onPress,
  onLongPress,
  likedKeys,
  selected,
  missing,
  header,
  empty,
  bottomSpace = 0,
  ...listProps
}) {
  const { width: screen } = useWindowDimensions();
  const cols = view === 'list' ? 1 : columns;
  const gap = columns === 2 ? 6 : 1.5;
  const side = columns === 2 && cols > 1 ? 6 : 0;
  const width = (screen - side * 2 - gap * (cols - 1)) / cols;

  const renderItem = useCallback(
    ({ item, index }) => (
      <Cell
        item={item}
        index={index}
        view={view}
        columns={columns}
        width={width}
        onPress={onPress}
        onLongPress={onLongPress}
        state={{
          liked: likedKeys?.has(item.id),
          selecting: !!selected,
          selected: selected?.has(item.id),
          missing: missing?.has(item.id),
        }}
      />
    ),
    [view, columns, width, onPress, onLongPress, likedKeys, selected, missing]
  );

  return (
    <FlatList
      key={`${view}-${cols}`}
      data={items}
      numColumns={cols}
      keyExtractor={(it) => it.id}
      renderItem={renderItem}
      columnWrapperStyle={cols > 1 ? { gap } : undefined}
      contentContainerStyle={{
        gap: view === 'list' ? 0 : gap,
        paddingHorizontal: side,
        paddingBottom: bottomSpace,
        flexGrow: 1,
      }}
      ListHeaderComponent={header}
      ListHeaderComponentStyle={{ marginHorizontal: -side }}
      ListEmptyComponent={empty}
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
      showsVerticalScrollIndicator={false}
      {...listProps}
    />
  );
}

/** Tombol ganti Grid / Daftar. Simpan pilihannya dengan setPref('view…'). */
export const ViewToggle = ({ view, onChange, color }) => (
  <IconButton
    icon={view === 'grid' ? 'list' : 'layout-grid'}
    size={22}
    color={color}
    label={view === 'grid' ? 'Tampilkan sebagai daftar' : 'Tampilkan sebagai grid'}
    onPress={() => onChange(view === 'grid' ? 'list' : 'grid')}
  />
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shadow: { textShadowColor: OVER.textShadow, textShadowRadius: 4 },
  corner: { position: 'absolute', top: 6, right: 6 },
  kind: { position: 'absolute', left: 6, bottom: 6 },
  gone: { opacity: 0.3 },
  selected: { backgroundColor: OVER.select },
  tick: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: OVER.white,
    backgroundColor: OVER.textShadow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: OVER.liked },
  tickInline: { position: 'relative', top: 0, left: 0 },
  card: { borderRadius: RADIUS.s, overflow: 'hidden' },
  cardText: { padding: SPACE.s, gap: 6 },
  twoLines: { minHeight: 40 },
  by: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
  },
  rowThumb: { width: 54, height: 72, borderRadius: RADIUS.s },
});
