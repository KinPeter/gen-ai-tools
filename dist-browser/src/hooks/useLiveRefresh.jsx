import { useCallback, useEffect, useRef, useState } from "react";

/** Milliseconds between two live-refresh polls while the toggle is on. */
export const POLL_INTERVAL_MS = 5000;

/**
 * On/off toggle for the live refresh: while enabled, `poll` runs immediately
 * and then every `POLL_INTERVAL_MS`, refreshing the listing of the folder that
 * is open. The toggle is not persisted — the browser always starts with the
 * live refresh off.
 *
 * `poll` is read through a ref so its identity (which changes with the
 * listing state) never restarts the interval, and every poll refreshes the
 * folder that is open at that moment.
 *
 * @param {() => void} poll - Silent directory refresh; keeps the selection.
 * @returns {{ liveRefresh: boolean, toggleLiveRefresh: () => void }}
 */
export function useLiveRefresh(poll) {
  const [liveRefresh, setLiveRefresh] = useState(false);

  const pollRef = useRef(poll);
  pollRef.current = poll;

  useEffect(() => {
    if (!liveRefresh) return undefined;

    // An immediate refresh when the toggle turns on, so the user sees the
    // current state without waiting for the first interval tick.
    pollRef.current();
    const timer = setInterval(() => pollRef.current(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [liveRefresh]);

  const toggleLiveRefresh = useCallback(
    () => setLiveRefresh((value) => !value),
    [],
  );

  return { liveRefresh, toggleLiveRefresh };
}

export default useLiveRefresh;
