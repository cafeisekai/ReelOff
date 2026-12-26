import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import ProfilePage from './ProfilePage';
import { personMedia } from './pustaka';
import { useData } from '../../data/DataProvider';
import { toPerson } from '../../data/cloudData';
import { useNav } from '../../shell/nav';
import PersonAvatar from '../../ui/PersonAvatar';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { RADIUS, SPACE } from '../../ui/tokens';

const THUMB = 56;

/** Kotak foto besar: mengikuti bentuk fotonya, tetapi tidak lebih dari separuh layar. */
function frame(photo, screen) {
  const ratio = photo.width && photo.height ? photo.width / photo.height : 3 / 4;
  const maxW = Math.min(screen.width - SPACE.xl * 2, 480);
  const height = Math.min(screen.height * 0.45, maxW / ratio);
  return { width: Math.min(maxW, Math.max(height * ratio, 120)), height };
}

/** Foto besar, dan deretan kecil di bawahnya bila fotonya lebih dari satu. */
function Photos({ name, photos }) {
  const { c } = useTheme();
  const { open } = useNav();
  const screen = useWindowDimensions();
  const [at, setAt] = useState(0);
  const index = Math.min(at, photos.length - 1);
  const photo = photos[index];
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={`Buka foto ${index + 1}`}
        onPress={() => open('photo', { photo, name })}
        style={[styles.photo, frame(photo, screen), { backgroundColor: c.photo }]}>
        <Image
          source={{ uri: photo.medium }}
          placeholder={{ uri: photo.small }}
          placeholderContentFit="contain"
          contentFit="contain"
          cachePolicy="memory-disk"
          style={StyleSheet.absoluteFill}
        />
      </Pressable>
      {photos.length > 1 && (
        <View style={styles.thumbs}>
          {photos.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`Foto ${i + 1}`}
              accessibilityState={{ selected: i === index }}
              onPress={() => setAt(i)}
              style={[
                styles.thumb,
                { backgroundColor: c.photo, borderColor: i === index ? c.accent : c.photo },
              ]}>
              <Image
                source={{ uri: p.small }}
                contentFit="cover"
                cachePolicy="memory-disk"
                style={styles.thumbImage}
              />
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

/** Halaman pemeran: foto, nama, nama lain, bio, dan semua medianya. */
export default function PersonScreen({ id }) {
  const { db, series, hidden } = useData();
  const media = useMemo(
    () => (db ? personMedia(db, series, hidden, id) : []),
    [db, series, hidden, id]
  );
  const label = db?.labels[id];
  const person = useMemo(() => (label ? toPerson(label) : null), [label]);
  const name = person?.name || 'Pemeran';
  return (
    <ProfilePage
      name={name}
      picture={
        person?.photos.length ? (
          <Photos name={name} photos={person.photos} />
        ) : (
          <PersonAvatar name={name} url={person?.avatarUrl} size={120} />
        )
      }
      about={
        person && (
          <>
            {person.alias.length > 0 && (
              <Txt kind="caption" color="muted" style={styles.center}>
                Nama lain: {person.alias.join(', ')}
              </Txt>
            )}
            {!!person.bio && (
              <Txt weight={400} style={styles.center}>
                {person.bio}
              </Txt>
            )}
          </>
        )
      }
      media={media}
    />
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  photo: { borderRadius: RADIUS.l, overflow: 'hidden' },
  thumbs: { flexDirection: 'row', gap: SPACE.s },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: RADIUS.m,
    borderWidth: 2,
    overflow: 'hidden',
  },
  thumbImage: { flex: 1 },
});
