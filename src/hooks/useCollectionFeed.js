import { useCallback, useEffect, useRef, useState } from 'react';

const CHUNK = 8; // records looked up per load
const PARALLEL = 3; // lookups running at the same time

/**
 * Plays a collection as a feed. Saved records hold no playable URL (those expire), so each
 * record is looked up again with `resolve(record) -> feed item | null` a few at a time as the
 * viewer scrolls. Records that can no longer be found (deleted message, expired login) are
 * skipped and counted in `skipped`.
 *
 * `sourceKey` identifies what is being played; the feed restarts when it changes (and only then,
 * so removing an item while watching does not reload everything).
 */
export function useCollectionFeed({ records, resolve, enabled, sourceKey }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [skipped, setSkipped] = useState(0);

  const cursor = useRef(0);
  const generation = useRef(0);
  const busy = useRef(false);
  const recordsRef = useRef(records);
  const resolveRef = useRef(resolve);
  recordsRef.current = records;
  resolveRef.current = resolve;

  const loadChunk = useCallback(async (reset) => {
    if (busy.current && !reset) return;
    const mine = reset ? ++generation.current : generation.current;
    if (reset) {
      cursor.current = 0;
      setItems([]);
      setSkipped(0);
      setHasMore(false);
    }
    busy.current = true;
    setLoading(true);
    try {
      const list = recordsRef.current;
      let added = 0;
      // Keep going until this load produced something playable (or the list ends).
      while (added === 0 && cursor.current < list.length) {
        const slice = list.slice(cursor.current, cursor.current + CHUNK);
        cursor.current += slice.length;

        const out = new Array(slice.length).fill(null);
        let next = 0;
        const worker = async () => {
          while (next < slice.length) {
            const at = next++;
            try {
              out[at] = await resolveRef.current(slice[at]);
            } catch (_) {
              out[at] = null;
            }
          }
        };
        await Promise.all(Array.from({ length: PARALLEL }, worker));
        if (mine !== generation.current) return;

        const ok = out.filter(Boolean);
        added = ok.length;
        setSkipped((n) => n + slice.length - ok.length);
        if (ok.length) {
          setItems((prev) => {
            const known = new Set(prev.map((p) => p.id));
            return [...prev, ...ok.filter((o) => !known.has(o.id))];
          });
        }
      }
      if (mine === generation.current) setHasMore(cursor.current < list.length);
    } finally {
      if (mine === generation.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (enabled) {
      loadChunk(true);
    } else {
      generation.current++;
      busy.current = false;
      setItems([]);
      setLoading(false);
      setHasMore(false);
    }
  }, [enabled, sourceKey, loadChunk]);

  const loadMore = useCallback(() => {
    if (hasMore && !busy.current) loadChunk(false);
  }, [hasMore, loadChunk]);

  const removeLocal = useCallback(
    (id) => setItems((prev) => prev.filter((it) => it.id !== id)),
    []
  );

  return { items, loading, hasMore, skipped, loadMore, removeLocal };
}
