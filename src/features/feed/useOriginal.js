import { useCallback, useRef, useState } from 'react';

/**
 * Keadaan versi asli satu gambar: idle, loading, ready, failed, atau tooLarge. `view` untuk
 * OriginalImage, `info` untuk ZoomInfo, `zoom` untuk ZoomableView.
 */
export function useOriginal(first = 'idle') {
  const [state, setState] = useState(first);
  const [size, setSize] = useState(null); // { w, h, real } dari filenya sendiri
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const infoRef = useRef(null);
  const zoomRef = useRef(null);

  const onReady = useCallback(({ width, height, real }) => {
    setSize({ w: width, h: height, real });
    setState('ready');
  }, []);
  const onFailed = useCallback(({ tooLarge }) => setState(tooLarge ? 'tooLarge' : 'failed'), []);
  const onZoom = useCallback((percent, zoomed) => infoRef.current?.show(percent, zoomed), []);
  const onPixel = useCallback((on) => zoomRef.current?.zoomTo(on ? 'pixel' : 1), []);

  const start = useCallback(() => {
    setProgress(null);
    setState('loading');
  }, []);
  const stop = useCallback(() => {
    setBusy(false);
    setState('idle');
  }, []);
  const ready = state === 'ready';
  return {
    state,
    size: ready ? size : null,
    shown: state === 'loading' || ready,
    ready,
    start,
    stop,
    view: { onReady, onFailed, onProgress: setProgress, onBusy: setBusy },
    info: { ref: infoRef, state, size, progress, busy, onPixel: size?.real ? onPixel : undefined },
    zoom: { ref: zoomRef, onZoom },
  };
}
