import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import ProfilePage from './ProfilePage';
import { toPerson } from '../../data/cloudData';
import { useNav } from '../../shell/nav';
import PersonAvatar, { CreatorBadge } from '../../ui/PersonAvatar';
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
function Photos({ name, photos, square }) {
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
        {square && <CreatorBadge size={32} style={styles.badge} />}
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

/**
 * Halaman satu pemeran atau kreator: foto, nama, nama lain, bio, dan semua medianya.
 * square = bentuk kreator. `cast` = pemeran yang tampil di media kreator. `picture` menggantikan foto bila labelnya memang tidak ada.
 */
export default function LabelProfile({ label, name, media, cast, square, picture }) {
  const person = useMemo(() => (label ? toPerson(label) : null), [label]);
  return (
    <ProfilePage
      name={name}
      picture={
        person?.photos.length ? (
          <Photos name={name} photos={person.photos} square={square} />
        ) : (
          picture || <PersonAvatar name={name} url={person?.avatarUrl} size={120} square={square} />
        )
      }
      about={
        person && (
          <>
            {person.alias.length > 0 && (
              <Txt kind="caption" color="muted" style={styles.center}>
                {person.alias.map((a) => `@${a}`).join(' ')}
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
      cast={cast}
    />
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  photo: { borderRadius: RADIUS.l, overflow: 'hidden' },
  badge: { right: SPACE.s, bottom: SPACE.s },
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
