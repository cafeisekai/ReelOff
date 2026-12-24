import { StyleSheet, View } from 'react-native';

import SavedGrid from './SavedGrid';
import { LIKED_ID } from '../../data/collections';
import Empty from '../../ui/Empty';
import { useTheme } from '../../ui/theme';

const PLAY = { title: 'Disukai' };

/** Tab Disukai di Beranda. Isinya mulai di bawah bilah atas (`topSpace` px). */
export default function LikedTab({ topSpace = 0 }) {
  const { c } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { paddingTop: topSpace, backgroundColor: c.bg }]}>
      <SavedGrid
        id={LIKED_ID}
        viewPref="viewLiked"
        play={PLAY}
        removeLabel="Batal suka"
        empty={
          <Empty
            icon="heart-outline"
            title="Belum ada yang disukai"
            text="Ketuk dua kali media di Feed atau tekan tombol hati."
          />
        }
      />
    </View>
  );
}
