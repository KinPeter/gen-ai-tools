import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Auto-hide overlay with 2-second idle timeout.
 *
 * Modeled on the `slydr` player chrome: visible on mount and on any
 * activity (mouse move, keypress), hidden after 2 seconds of inactivity.
 * The timeout is cancelled and restarted on each activity event.
 *
 * @returns {{ visible: boolean, reveal: () => void }}
 */
export function useIdleReveal(timeoutMs = 2000) {
  const [visible, setVisible] = useState(true);
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const reveal = useCallback(() => {
    clearTimer();
    setVisible(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setVisible(false);
    }, timeoutMs);
  }, [clearTimer, timeoutMs]);

  useEffect(() => {
    const onActivity = () => reveal();
    window.addEventListener("mousemove", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity, { passive: true });
    window.addEventListener("pointerdown", onActivity, { passive: true });
    return () => {
      clearTimer();
      window.removeEventListener("mousemove", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("pointerdown", onActivity);
    };
  }, [clearTimer, reveal]);

  return { visible, reveal };
}

export default useIdleReveal;
