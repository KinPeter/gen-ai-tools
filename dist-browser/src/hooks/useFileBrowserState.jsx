import { useCallback, useRef, useState } from "react";
import { entryImagePath } from "../utils/entries";
import { isImageFile } from "../utils/is-image";
import { useDirectoryListing } from "./useDirectoryListing";
import { useTrashHandler } from "./useTrashHandler";

/**
 * Selection and delete (trash) wiring for the folder the layout is showing.
 * The listing itself — fetch, abort, loading and error state — is in
 * `useDirectoryListing`.
 */
export function useFileBrowserState(currentPath, navigateTo) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [selectedImagePath, setSelectedImagePath] = useState(null);

  // Mirror of the current selection for the listing-load callback: reading
  // the selection state directly would give `onListingLoaded` a new identity
  // on every selection and re-run the fetch effect with it.
  const selectionRef = useRef({ name: null, index: 0 });

  // Single place that keeps selectedIndex, selectedEntry and selectedImagePath
  // in sync. selectedEntry is only ever an image, so the highlighted list row,
  // the viewer and the log column always agree. The ref mirror is updated
  // here, so it never drifts from the state.
  const applySelection = useCallback(
    (entry, index) => {
      const safeIndex = Math.max(0, index);
      setSelectedIndex(safeIndex);
      setSelectedEntry(isImageFile(entry) ? entry : null);
      setSelectedImagePath(entryImagePath(currentPath, entry));
      selectionRef.current = { name: entry?.name ?? null, index: safeIndex };
    },
    [currentPath],
  );

  // Keep the selection coherent when a fresh listing arrives:
  //
  // - a listing for a different folder than the one asked for, or any
  //   non-silent load (initial, folder navigation, trash), starts over on the
  //   first row with an empty viewer;
  // - a silent load (live poll or refresh) keeps the selected entry and
  //   re-points the selection at its current index — a new file may have
  //   sorted above it;
  // - when the selected entry vanished (e.g. trashed while polling), the
  //   clamp mirrors the trash flow: the row that now sits at its index is
  //   selected instead.
  const onListingLoaded = useCallback(
    (freshEntries, listingPath, { silent = false } = {}) => {
      if (!silent || listingPath !== currentPath) {
        applySelection(null, 0);
        return;
      }

      const { name, index } = selectionRef.current;
      if (name === null) {
        applySelection(null, 0);
        return;
      }

      const newIndex = freshEntries.findIndex((entry) => entry.name === name);
      if (newIndex >= 0) {
        applySelection(freshEntries[newIndex], newIndex);
        return;
      }

      const clampedIndex = Math.max(
        0,
        Math.min(index, freshEntries.length - 1),
      );
      applySelection(freshEntries[clampedIndex] ?? null, clampedIndex);
    },
    [currentPath, applySelection],
  );

  const { entries, loading, error, setError, refresh, fetchDirectory } =
    useDirectoryListing(currentPath, navigateTo, onListingLoaded);

  const selectEntry = useCallback(
    (entry) => {
      if (!entry) return;

      const index = entries.findIndex((e) => e.name === entry.name);
      if (index < 0) return;

      applySelection(entry, index);
    },
    [entries, applySelection],
  );

  // Empties the viewer without touching the highlighted row.
  const clearSelectedImage = useCallback(() => {
    setSelectedEntry(null);
    setSelectedImagePath(null);
  }, []);

  const deleteEntry = useTrashHandler({
    currentPath,
    entries,
    selectedIndex,
    selectedImagePath,
    applySelection,
    clearSelectedImage,
    fetchDirectory,
    setError,
  });

  // Derive the list of image entries in file-list order (preserves the order
  // the directory listing returns, minus folders and the ".." row).
  // Attach a `path` property (relative to dist root) to each entry so that
  // consumers like FullscreenViewer can compute the image URL without
  // relying on a stale `imagePath` prop from the file-browser selection.
  const imageEntries = entries.filter(isImageFile).map((entry) => ({
    ...entry,
    path: entryImagePath(currentPath, entry),
  }));

  return {
    entries,
    imageEntries,
    loading,
    error,
    selectedIndex,
    selectedEntry,
    selectedImagePath,
    selectEntry,
    deleteEntry,
    refresh,
  };
}

export default useFileBrowserState;
