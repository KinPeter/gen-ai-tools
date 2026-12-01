import { useEffect, useRef } from "react";

/**
 * Custom hook that manages the browser Fullscreen API lifecycle.
 * Requests fullscreen on mount and notifies the parent on exit.
 *
 * @param {() => void} onExit - Callback when fullscreen exits.
 */
export function useFullscreenApi(onExit) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const docEl = document.documentElement;
    try {
      void docEl.requestFullscreen?.();
    } catch {
      // Fullscreen is optional
    }

    const onFullscreenChange = () => {
      if (document.fullscreenElement === null) {
        onExit();
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [onExit]);

  return ref;
}
