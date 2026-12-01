import { useRef } from "react";
import { useFileBrowserFocus } from "../../hooks/useFileBrowserFocus";
import { useFileBrowserHover } from "../../hooks/useFileBrowserHover";
import { useFileBrowserKeyboard } from "../../hooks/useFileBrowserKeyboard";
import { useSelectedEntryScroll } from "../../hooks/useSelectedEntryScroll";
import { FileBrowserEntry } from "./FileBrowserEntry";
import "./FileBrowser.css";

/**
 * Presentational shell of the file browser: loading/error banners and the
 * scrollable list of entries. The interaction details live in the hooks below
 * and in `FileBrowserEntry`; the row itself is a component of its own.
 */
export function FileBrowser({
  currentPath,
  entries,
  selectedIndex,
  loading,
  error,
  onNavigate,
  onSelect,
  onDelete,
  onToggleFullscreen,
}) {
  const listRef = useRef(null);

  // Re-focus the list after the listing is re-created and focus used to be
  // inside it, so keyboard navigation keeps working.
  useFileBrowserFocus(listRef, currentPath, entries);

  const { hoveredIndex, setHoveredIndex } = useFileBrowserHover(entries);

  // The selected row is scrolled into view whenever the selection moves.
  useSelectedEntryScroll(listRef, selectedIndex);

  const handleKeyDown = useFileBrowserKeyboard({
    entries,
    selectedIndex,
    currentPath,
    loading,
    setHoveredIndex,
    onNavigate,
    onSelect,
    onDelete,
    onToggleFullscreen,
  });

  return (
    <div className="file-browser" role="tree" aria-label="File browser">
      {loading && (
        <div className="file-browser-loading" aria-busy="true">
          Loading…
        </div>
      )}

      {error && (
        <div className="file-browser-error" role="alert">
          {error}
        </div>
      )}

      {/* Entry list */}
      <div
        ref={listRef}
        className="file-browser-list"
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        {entries.length === 0 && !loading ? (
          <div className="file-browser-empty">This folder is empty.</div>
        ) : (
          entries.map((entry, index) => (
            <FileBrowserEntry
              key={entry.name}
              entry={entry}
              index={index}
              isSelected={index === selectedIndex}
              isHovered={hoveredIndex === index}
              currentPath={currentPath}
              loading={loading}
              setHoveredIndex={setHoveredIndex}
              onNavigate={onNavigate}
              onSelect={onSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}

export default FileBrowser;
