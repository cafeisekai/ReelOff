import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LabelChips from './LabelChips';
import LabelList from './LabelList';
import LabelSheet from './LabelSheet';
import SearchBar from './SearchBar';
import SortBar from './SortBar';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { toFeedItem } from '../../data/cloudData';
import {
  enoughToSearch,
  getIndex,
  initialSelected,
  matchLabels,
  playItems,
  search,
  selectedName,
  viewMode,
} from '../../data/pencarian';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import Empty from '../../ui/Empty';
import MediaGrid from '../../ui/MediaGrid';
import { useTheme } from '../../ui/theme';
import Locked from '../kunci/Locked';

const DEBOUNCE_MS = 200;
const PAGE = 40; // kartu yang disiapkan sekali jalan

export default function SearchScreen({ labelId, dim, none }) {
  const { c } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const nav = useNav();
  const { db, series, hidden, locked } = useData();
  const { prefs, setPref } = usePrefs();
  const { likedKeys } = useCollections();

  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => initialSelected({ labelId, dim, none }));
  const [sort, setSort] = useState('relevance');
  const [type, setType] = useState('all');
  const [sheet, setSheet] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const grid = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const index = useMemo(() => (db ? getIndex(db, series, hidden) : null), [db, series, hidden]);
  const mode = viewMode(query, selected);
  // Kata yang masih terlalu pendek diabaikan (hanya label terpilih yang berlaku).
  const words = enoughToSearch(query) ? query.trim() : '';
  const found = useMemo(
    () =>
      index && mode === 'results'
        ? search(index, { query: words, selected, type, sort })
        : { results: [], counts: new Map() },
    [index, mode, words, selected, type, sort]
  );
  const { results } = found;

  // Pencarian baru mulai dari atas lagi.
  useEffect(() => {
    setLimit(PAGE);
    grid.current?.scrollToOffset({ offset: 0, animated: false });
  }, [words, selected, type, sort]);

  // Item feed hanya dibuat untuk kartu yang akan digambar, dan dipakai ulang.
  const made = useMemo(() => (index ? new Map() : null), [index]);
  const items = useMemo(
    () =>
      results.slice(0, limit).map((u) => {
        if (!made.has(u.id)) made.set(u.id, toFeedItem(db, u.first, series));
        return made.get(u.id);
      }),
    [results, limit, made, db, series]
  );

  const clearText = () => {
    setText('');
    setQuery('');
  };
  const clearAll = () => {
    clearText();
    setSelected([]);
    setType('all');
  };
  const toggle = useCallback(
    (key) =>
      setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key])),
    []
  );
  const pick = (key) => {
    Keyboard.dismiss();
    clearText();
    toggle(key);
  };

  const { open } = nav;
  const play = useCallback(
    (item) => {
      Keyboard.dismiss();
      open('player', {
        items: playItems(db, series, results),
        startId: item.id,
        title: `Hasil · ${results.length}`,
      });
    },
    [open, db, series, results]
  );

  const empty = (
    <Empty icon="search" title="Tidak ada yang cocok" action="Hapus saringan" onAction={clearAll} />
  );

  return (
    <View style={[styles.root, { backgroundColor: c.bg, paddingTop: top }]}>
      <SearchBar
        text={text}
        onText={setText}
        chips={index ? selected.map((key) => ({ key, name: selectedName(index, key) })) : []}
        onRemove={toggle}
        onClear={clearAll}
        onBack={nav.back}
        onMore={
          mode === 'results'
            ? () => {
                Keyboard.dismiss();
                setSheet(true);
              }
            : null
        }
      />
      {locked ? (
        <Locked />
      ) : !index ? (
        <Empty loading />
      ) : mode === 'chips' ? (
        <LabelChips
          groups={index.groups}
          labels={db.labels}
          onPick={pick}
          onOpen={(screen, id) => {
            Keyboard.dismiss();
            nav.open(screen, { id });
          }}
          bottomSpace={bottom}
        />
      ) : mode === 'labels' ? (
        <LabelList
          labels={matchLabels(index, query, selected)}
          all={db.labels}
          onPick={pick}
          empty={empty}
          bottomSpace={bottom}
        />
      ) : (
        <>
          <SortBar
            sort={sort}
            onSort={setSort}
            type={type}
            onType={setType}
            view={prefs.viewSearch}
            onView={(v) => setPref('viewSearch', v)}
          />
          <View style={[styles.grid, { backgroundColor: c.bgSoft }]}>
            <MediaGrid
              ref={grid}
              items={items}
              columns={2}
              view={prefs.viewSearch}
              likedKeys={likedKeys}
              onPress={play}
              empty={empty}
              bottomSpace={bottom + 6}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onEndReachedThreshold={1.5}
              onEndReached={() => setLimit((n) => (n < results.length ? n + PAGE : n))}
            />
          </View>
        </>
      )}
      {index && (
        <LabelSheet
          visible={sheet}
          onClose={() => setSheet(false)}
          index={index}
          counts={found.counts}
          selected={selected}
          onToggle={toggle}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grid: { flex: 1, paddingTop: 6 },
});
