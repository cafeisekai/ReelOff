import { useEffect, useState } from 'react';

/**
 * The picture on screen offers an "HD" action (load the original); the button that shows it
 * lives elsewhere (the top bar, or the close column of a playlist screen). The picture
 * registers its action here while it is the one being looked at, and the buttons subscribe
 * with `useOriginalAction`. An action is { available, active, loading, toggle }.
 */
let current = null;
const listeners = new Set();

export function setOriginalAction(action) {
  current = action;
  listeners.forEach((listener) => listener(current));
}

// Only clears when `action` is still the registered one (a picture going away never wipes the
// action of the picture that replaced it).
export function clearOriginalAction(action) {
  if (current === action) setOriginalAction(null);
}

export function useOriginalAction() {
  const [action, setAction] = useState(current);
  useEffect(() => {
    listeners.add(setAction);
    setAction(current);
    return () => listeners.delete(setAction);
  }, []);
  return action;
}
