import { useCallback, useState } from "react";

/**
 * Custom hook that manages fullscreen viewer state and navigation.
 * Extracted from Layout.jsx to keep the component focused on wiring columns.
 *
 * @param {Array} imageEntries
 * @param {{ selectedEntry: { name: string } | null, selectEntry: (entry: any) => void }} browser
 * @returns {{ fullscreenOpen, fullscreenIndex, openFullscreen, closeFullscreen, onFullscreenNav }}
 */
export function useFullscreenViewer(imageEntries, browser) {
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [fullscreenIndex, setFullscreenIndex] = useState(0);

  const openFullscreen = useCallback(() => {
    if (imageEntries.length === 0) return;

    const selectedIndex = browser.selectedEntry
      ? imageEntries.findIndex((e) => e.name === browser.selectedEntry.name)
      : -1;

    setFullscreenIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setFullscreenOpen(true);
  }, [browser.selectedEntry, imageEntries.length]);

  const closeFullscreen = useCallback(() => {
    const entry = imageEntries[fullscreenIndex];
    if (entry) {
      browser.selectEntry(entry);
    }
    setFullscreenOpen(false);
  }, [fullscreenIndex, imageEntries, browser]);

  const onFullscreenNav = useCallback((newIndex) => {
    setFullscreenIndex(newIndex);
  }, []);

  return {
    fullscreenOpen,
    fullscreenIndex,
    openFullscreen,
    closeFullscreen,
    onFullscreenNav,
  };
}
