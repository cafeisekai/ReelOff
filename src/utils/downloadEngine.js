// The download engine, modelled on what makes IDM fast, with all I/O passed in (`deps`) so it
// runs the same in the app and in Node tests:
//   - the file is cut into blocks and several connections each take the next free block
//     (a fast connection simply takes more blocks, so nobody waits for the slowest one);
//   - every block is a Range request, retried with a pause, with the link refreshed once if it
//     has expired (Discord links last a day);
//   - finished blocks are remembered (`state.done`), so a pause, a crash or a lost connection
//     only costs the blocks that were in flight;
//   - the parts are put together in order at the end;
//   - a server without Range support, or a small file, is fetched in one piece.
//
// deps:
//   probe(url)                        -> { total, ranges }
//   fetchBlock({ url, block, part, onBytes, onStart }) -> { status, aborted? }   (206/200 = ok)
//   fetchWhole({ url, onBytes, onStart }) -> { status, aborted? }
//   assemble(partPaths)               puts the parts together as the final file
//   partPath(i)                       where block i is kept
//   refreshUrl()                      -> new url or null
//   saveState(state)                  called when blocks finish
//   shouldStop()                      -> null | 'pause' | 'cancel'
//   onProgress(bytes, total)          bytes received so far
//   sleep(ms)
import { MIN_SEGMENT_TOTAL, chooseBlockSize, connectionsFor, planBlocks } from './downloadPlan.js';

const RETRIES = 4;
const EXPIRED = new Set([401, 403, 404, 410]);
const OK = new Set([200, 206]);

class Stopped extends Error {}

export async function downloadFile(task, deps) {
  let url = task.url;
  const control = task.control || {};
  const cancelers = new Set();
  // Pausing or cancelling aborts the requests that are running right now.
  control.abort = () => cancelers.forEach((fn) => fn());
  const onStart = (cancel) => {
    cancelers.add(cancel);
    return () => cancelers.delete(cancel);
  };

  // The link is replaced at most once per expiry: a connection whose request used an older
  // link than the current one just retries with the current one.
  let urlVersion = 0;
  let refreshing = null;
  const refresh = async (seenVersion) => {
    if (seenVersion < urlVersion) return true;
    if (!refreshing) {
      refreshing = (async () => {
        const next = await deps.refreshUrl();
        if (next) {
          url = next;
          urlVersion += 1;
        }
        return !!next;
      })().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  };

  // One request with retries. Returns when it succeeded, throws when it cannot, and throws
  // Stopped when the user paused or cancelled.
  const attempt = async (run) => {
    let refreshed = false;
    let lastStatus = 0;
    for (let n = 0; n < RETRIES; n++) {
      if (deps.shouldStop()) throw new Stopped();
      let res;
      const seen = urlVersion;
      try {
        res = await run(url);
      } catch (e) {
        res = { status: 0, error: e };
      }
      if (res.aborted || deps.shouldStop()) throw new Stopped();
      if (OK.has(res.status)) return res;
      lastStatus = res.status;
      if (EXPIRED.has(res.status) && !refreshed) {
        refreshed = true;
        if (await refresh(seen)) {
          n -= 1; // the new link gets a fresh set of attempts
          continue;
        }
      }
      await deps.sleep(400 * 2 ** n);
    }
    throw new Error(`Gagal mengunduh (HTTP ${lastStatus || 'jaringan'})`);
  };

  // ---- decide how to fetch ---------------------------------------------------------
  let st = task.state;
  if (!st) {
    let info = { total: task.size || 0, ranges: false };
    try {
      const probed = await deps.probe(url);
      if (probed?.total) info = probed;
    } catch (_) {
      /* an unknown size: fetched in one piece */
    }
    const segmented = info.ranges && info.total >= MIN_SEGMENT_TOTAL;
    st = segmented
      ? { mode: 'blocks', total: info.total, blockSize: chooseBlockSize(info.total), done: [] }
      : { mode: 'whole', total: info.total || task.size || 0, done: [] };
    deps.saveState(st);
  }

  try {
    // ---- one piece -----------------------------------------------------------------
    if (st.mode === 'whole') {
      let received = 0;
      await attempt((u) =>
        deps.fetchWhole({
          url: u,
          onStart,
          onBytes: (n) => {
            received = n;
            deps.onProgress(received, st.total);
          },
        })
      );
      deps.onProgress(st.total || received, st.total || received);
      return { status: 'done' };
    }

    // ---- blocks on several connections ---------------------------------------------
    const blocks = planBlocks(st.total, st.blockSize);
    const done = new Set(st.done);
    const doneBytes = () =>
      blocks.filter((b) => done.has(b.i)).reduce((n, b) => n + (b.end - b.start + 1), 0);
    const inflight = new Map(); // block index -> bytes received so far
    const report = () => {
      let live = 0;
      inflight.forEach((v) => {
        live += v;
      });
      deps.onProgress(Math.min(st.total, doneBytes() + live), st.total);
    };
    report();

    const queue = blocks.filter((b) => !done.has(b.i));
    let failure = null;
    const worker = async () => {
      while (queue.length && !failure) {
        if (deps.shouldStop()) return;
        const block = queue.shift();
        try {
          await attempt((u) => {
            inflight.set(block.i, 0);
            return deps.fetchBlock({
              url: u,
              block,
              part: deps.partPath(block.i),
              onStart,
              onBytes: (n) => {
                inflight.set(block.i, n);
                report();
              },
            });
          });
          inflight.delete(block.i);
          done.add(block.i);
          st.done = [...done];
          deps.saveState(st);
          report();
        } catch (e) {
          inflight.delete(block.i);
          if (e instanceof Stopped) return;
          failure = e;
          control.abort(); // one block cannot be had: stop the others too
          return;
        }
      }
    };
    const connections = Math.max(
      1,
      Math.min(task.connections || connectionsFor(st.total), queue.length)
    );
    await Promise.all(Array.from({ length: connections }, worker));

    if (failure) throw failure;
    const stop = deps.shouldStop();
    if (stop || done.size < blocks.length)
      return { status: stop === 'cancel' ? 'cancelled' : 'paused' };

    await deps.assemble(blocks.map((b) => deps.partPath(b.i)));
    return { status: 'done' };
  } catch (e) {
    if (e instanceof Stopped) {
      return { status: deps.shouldStop() === 'cancel' ? 'cancelled' : 'paused' };
    }
    throw e;
  }
}
