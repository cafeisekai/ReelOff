import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { creatorTarget, sortCreators } from './feedMath';
import { AVATAR_BOX, RAIL_BUTTON, RAIL_WIDTH, SHADOW } from './layout';
import { downloadMedia, shareMedia } from './mediaActions';
import { displayName } from '../../data/items';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import Avatar from '../../ui/Avatar';
import Icon from '../../ui/Icon';
import Sheet, { SheetRow } from '../../ui/Sheet';
import Spinner from '../../ui/Spinner';
import Txt from '../../ui/Txt';
import { toast } from '../../ui/toast';
import { OVER, SIZE, SPACE } from '../../ui/tokens';
import { formatBytes } from '../downloads/downloadPlan';
import CollectionSaveSheet from '../library/CollectionSaveSheet';

function RailButton({ label, icon, color = OVER.white, size = 36, onPress, selected }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Icon name={icon} size={size} color={color} style={SHADOW} />
    </Pressable>
  );
}

function Info({ label, value }) {
  return (
    <View style={styles.info}>
      <Txt kind="caption" color="muted">
        {label}
      </Txt>
      <Txt>{value}</Txt>
    </View>
  );
}

/**
 * Tombol kanan feed: foto kreator, suka, simpan, bagikan, menu. `hidden` menyembunyikan tombolnya
 * tanpa menutup lembar yang sedang terbuka.
 */
export default function SideButtons({
  item,
  hidden,
  bottom,
  onRemove,
  collectionName,
  getSlideIndex,
  getParts,
}) {
  const { open } = useNav();
  const { likedKeys, savedKeys, toggleLike } = useCollections();
  // { name: 'menu' | 'info' | 'download' | 'creators', item, ... }; item dikunci saat dibuka.
  const [sheet, setSheet] = useState(null);
  const [saving, setSaving] = useState(null);
  const [busy, setBusy] = useState(false);
  const close = () => setSheet((s) => s && { ...s, closed: true });
  const liked = likedKeys.has(item.id);
  const saved = savedKeys.has(item.id);
  const target = sheet?.item;
  const creators = sortCreators(item.creators);

  const tapCreator = () => {
    const to = creatorTarget(item);
    if (to.choose) setSheet({ name: 'creators', item, creators: to.choose });
    else open(to.screen, to.params);
  };

  const slideOf = (asset) => {
    const n = asset.images?.length || 0;
    return n > 1 ? Math.min(Math.max(getSlideIndex?.() ?? 0, 0), n - 1) : 0;
  };

  const download = async () => {
    if (busy) return;
    setBusy(true);
    const choice = await downloadMedia(target, slideOf(target), getParts);
    setBusy(false);
    if (choice) setSheet({ name: 'download', item: target, choice });
    else close();
  };

  const remove = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    close();
    onRemove(target.id);
    // Di dalam koleksi hanya dikeluarkan; di feed hanya disembunyikan. Media tidak dihapus.
    toast(collectionName ? `Dikeluarkan dari “${collectionName}”` : 'Disembunyikan');
  };

  const media = target && (target.images?.length > 1 ? target.images[slideOf(target)] : target);

  return (
    <>
      {!hidden && (
        <View style={[styles.rail, { bottom }]} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kreator"
            onPress={tapCreator}
            style={styles.avatar}>
            <View style={styles.avatarRing}>
              <Avatar url={creators[0]?.avatarUrl} size={SIZE.avatar - 2} />
            </View>
            <View style={styles.plus}>
              <Icon name="plus" size={16} color={OVER.white} />
            </View>
          </Pressable>
          <RailButton
            label="Suka"
            icon="heart-isi"
            selected={liked}
            color={liked ? OVER.liked : OVER.white}
            size={40}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              toggleLike(item);
            }}
          />
          <RailButton
            label="Simpan"
            icon="bookmark-isi"
            selected={saved}
            color={saved ? OVER.saved : OVER.white}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSaving(item);
            }}
          />
          <RailButton
            label="Bagikan"
            icon="bagikan"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              shareMedia(item.images?.[slideOf(item)] || item);
            }}
          />
          <RailButton
            label="Menu"
            icon="ellipsis-isi"
            size={32}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSheet({ name: 'menu', item });
            }}
          />
        </View>
      )}

      {saving && <CollectionSaveSheet visible item={saving} onClose={() => setSaving(null)} />}

      <Sheet
        visible={!!sheet && !sheet.closed}
        onClose={close}
        title={
          sheet?.name === 'creators'
            ? 'Kreator'
            : sheet?.name === 'download'
              ? 'Unduh'
              : target && displayName(target)
        }>
        {sheet?.name === 'menu' && (
          <>
            {target.source !== 'local' && (
              <SheetRow
                icon="circle-arrow-down"
                title="Unduh"
                onPress={download}
                right={busy ? <Spinner color={OVER.dim} /> : null}
              />
            )}
            <SheetRow
              icon="info"
              title="Info file"
              onPress={() => setSheet({ name: 'info', item: target })}
            />
            {onRemove && (
              <SheetRow
                icon={collectionName ? 'bookmark' : 'eye-off'}
                title={collectionName ? 'Keluarkan dari koleksi' : 'Sembunyikan'}
                sub={target.source === 'local' ? 'File di HP tidak dihapus' : undefined}
                onPress={remove}
              />
            )}
          </>
        )}
        {sheet?.name === 'info' && (
          <>
            <Info label="Nama file" value={media.filename || 'tidak diketahui'} />
            <Info label="Folder" value={target.channelName || 'tidak diketahui'} />
            <Info
              label="Dimensi"
              value={
                media.width && media.height ? `${media.width} × ${media.height}` : 'tidak diketahui'
              }
            />
            <Info
              label="Ukuran file"
              value={media.size ? formatBytes(media.size) : 'tidak diketahui'}
            />
          </>
        )}
        {sheet?.name === 'download' && (
          <>
            <Txt color="muted" weight={400} style={styles.message}>
              {sheet.choice.message}
            </Txt>
            {sheet.choice.options.map((o) => (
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
          </>
        )}
        {sheet?.name === 'creators' &&
          sheet.creators.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              style={styles.creator}
              onPress={() => {
                close();
                open('creator', { id: c.id });
              }}>
              <Avatar url={c.avatarUrl} size={40} />
              <Txt>{c.name}</Txt>
            </Pressable>
          ))}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  rail: {
    position: 'absolute',
    right: SPACE.xs,
    width: RAIL_WIDTH,
    alignItems: 'center',
    gap: SPACE.m,
  },
  button: {
    minWidth: SIZE.touch + 8,
    height: RAIL_BUTTON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  avatar: {
    width: SIZE.avatar,
    height: AVATAR_BOX,
    alignItems: 'center',
    marginBottom: SPACE.s,
  },
  avatarRing: {
    width: SIZE.avatar,
    height: SIZE.avatar,
    borderRadius: SIZE.avatar / 2,
    borderWidth: 1,
    borderColor: OVER.white,
    overflow: 'hidden',
  },
  plus: {
    position: 'absolute',
    bottom: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: OVER.liked,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  message: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.s },
  creator: {
    minHeight: SIZE.touch + 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
  },
});
