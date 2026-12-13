import { useCallback, useEffect, useRef, useState } from "react";
import { parentEntry, sameEntries, sortEntries } from "../utils/entries";
import { writeLastFolder } from "../utils/last-folder";

/**
 * The listing of one folder: fetching (with abort of a request that is made
 * obsolete by a new one), the loading/error state, and the fallback to the
 * dist root when the folder is gone (404) or rejected (403).
 *
 * `onListingLoaded` is called with every fresh listing so the caller can
 * settle its selection in the same React update batch as the entries: a
 * reset in a later effect would run after the delete flow has already
 * re-selected the row that follows the trashed one. The third argument tells
 * the caller whether the fetch was silent (a live poll or a refresh): a
 * silent load keeps the current selection instead of resetting it.
 *
 * @param {string} currentPath - Folder being listed.
 * @param {(path: string) => void} navigateTo - Moves the layout to another path.
 * @param {(entries: Array<object>, listingPath: string, options: { silent: boolean }) => void} onListingLoaded
 * @returns {object} Listing state plus `refresh` and `fetchDirectory`.
 */
export function useDirectoryListing(currentPath, navigateTo, onListingLoaded) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const abortRef = useRef(null);
  // Mirror of the last applied listing, for the silent fetch's change
  // detection.
  const appliedEntriesRef = useRef([]);

  // `navigateTo` is memoised by Layout, but it is read through a ref so a
  // caller that hands over a new function every render cannot change
  // fetchDirectory's identity and re-run the load effect on every render.
  const navigateToRef = useRef(navigateTo);
  navigateToRef.current = navigateTo;

  // Fetch a directory listing. `options.silent` marks a live poll or a
  // refresh: it leaves the current list on screen (no loading banner), and
  // skips the update entirely when the listing is unchanged.
  const fetchDirectory = useCallback(
    async (path, options = {}) => {
      const { silent = false } = options;

      // Abort any in-flight request
      if (abortRef.current) {
        abortRef.current.abort();
      }

      const controller = new AbortController();
      abortRef.current = controller;

      if (!silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const url = path
          ? `/api/dist-browser/fs/${encodeURIComponent(path)}`
          : "/api/dist-browser/fs/";
        const response = await fetch(url, {
          signal: controller.signal,
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          const requestError = new Error(
            data?.error || `HTTP ${response.status}`,
          );
          requestError.status = response.status;
          throw requestError;
        }

        const data = await response.json();

        // Sort: folders first (alphabetical, case-insensitive), then files,
        // then prepend the virtual ".." parent entry (after sorting).
        const sorted = sortEntries(data.entries);
        const parent = parentEntry(currentPath);
        const allEntries = parent ? [parent, ...sorted] : sorted;

        // An unchanged listing must not re-render anything: the live poll
        // runs every few seconds, and re-creating an identical list would
        // drop the hover highlight and re-run every effect keyed on it.
        if (silent && sameEntries(allEntries, appliedEntriesRef.current)) {
          return allEntries;
        }

        appliedEntriesRef.current = allEntries;
        setEntries(allEntries);
        onListingLoaded?.(allEntries, data.path, { silent });

        return allEntries;
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to load directory");
          // The folder we asked for cannot be used: it is gone (404) or the
          // path was rejected by the server (403). Fall back to the dist root
          // and clear the entry here so a reload does not repeat the failure.
          // Transient errors (5xx, network) keep the entry so the user can
          // retry the same folder.
          if (path && (err.status === 404 || err.status === 403)) {
            writeLastFolder("");
            navigateToRef.current("");
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [currentPath, onListingLoaded],
  );

  // Initial load and path change
  useEffect(() => {
    fetchDirectory(currentPath);
  }, [currentPath, fetchDirectory]);

  // A refresh is a silent re-fetch: it keeps the current list and selection
  // on screen while the request is in flight, and the caller's
  // `onListingLoaded` re-points the selection at the entries' new indices.
  const refresh = useCallback(
    () => fetchDirectory(currentPath, { silent: true }),
    [fetchDirectory, currentPath],
  );

  return { entries, loading, error, setError, refresh, fetchDirectory };
}

export default useDirectoryListing;
