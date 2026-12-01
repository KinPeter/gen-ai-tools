import { useCallback, useEffect } from "react";

/**
 * Custom hook for keyboard navigation (Escape, Arrow keys).
 *
 * @param {() => void} onExit - Called on Escape key.
 * @param {() => void} onPrev - Called on ArrowLeft key.
 * @param {() => void} onNext - Called on ArrowRight key.
 */
export function useKeyboardNav(onExit, onPrev, onNext) {
  const exit = useCallback(() => {
    void document.exitFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      switch (e.key) {
        case "Escape":
          exit();
          e.preventDefault();
          break;
        case "ArrowLeft":
          onPrev();
          e.preventDefault();
          break;
        case "ArrowRight":
          onNext();
          e.preventDefault();
          break;
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [exit, onPrev, onNext]);

  return exit;
}
