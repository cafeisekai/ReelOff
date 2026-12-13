import { useEffect, useState } from 'react';

/**
 * Fullscreen state lives inside the active video (it owns the player), but the
 * button that starts it sits in the top bar. The active landscape video registers
 * its "enter fullscreen" action here while it can be used, and the top bar (or the
 * collection player's own bar) subscribes with `useFullscreenAction`.
 */
let current = null;
const listeners = new Set();

export function setFullscreenAction(action) {
  current = action;
  listeners.forEach((listener) => listener(current));
}

// Only clears when `action` is still the registered one, so a video that is going
// away never wipes the action of the video that replaced it.
export function clearFullscreenAction(action) {
  if (current === action) setFullscreenAction(null);
}

export function useFullscreenAction() {
  const [action, setAction] = useState(current);
  useEffect(() => {
    listeners.add(setAction);
    setAction(current);
    return () => listeners.delete(setAction);
  }, []);
  return action;
}
