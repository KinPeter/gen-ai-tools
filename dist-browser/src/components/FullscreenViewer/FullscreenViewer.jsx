import { useCallback, useEffect, useState } from "react";
import { buildImageUrl } from "../../utils/image-url.mjs";
import { clampLoop } from "../../utils/clamp-loop.mjs";
import { ExitIcon, ChevronLeftIcon, ChevronRightIcon } from "../icons";
import "./FullscreenViewer.css";
import { useFullscreenApi } from "../../hooks/useFullscreenApi";
import { useKeyboardNav } from "../../hooks/useKeyboardNav.jsx";
import { useIdleReveal } from "../../hooks/useIdleReveal";

/**
 * Full-screen image viewer with halo background, overlay controls,
 * and keyboard navigation.  Uses the browser Fullscreen API to request
 * actual full-monitor fullscreen.
 *
 * @param {object}   props
 * @param {string[]} props.imageEntries - Image entries (same as `browser.entries`
 *   filtered to images, in the same order the file browser shows them).
 * @param {string}   props.imagePath    - Path of the currently selected image,
 *   used as a fallback when `imageEntries[index]` has no `path` property.
 * @param {string}   props.alt          - Display name for the current image,
 *   used as a fallback when `imageEntries[index].name` is missing.
 * @param {number}   props.currentIndex - Position of the currently displayed
 *   image in `imageEntries`.
 * @param {(index: number) => void} props.onIndexChange - Called when the index
 *   changes (navigation, initial open). The parent uses this to track which
 *   image is currently viewed so the correct entry is selected on exit.
 * @param {() => void}  props.onExit     - Called when the user exits fullscreen.
 *   The normal UI state is preserved; the viewer simply hides.
 */
export function FullscreenViewer({
  imageEntries,
  imagePath,
  alt,
  currentIndex,
  onIndexChange,
  onExit,
}) {
  const [index, setIndex] = useState(
    clampLoop(currentIndex, imageEntries.length),
  );

  // Sync local index when the parent updates currentIndex while open.
  useEffect(() => {
    setIndex(clampLoop(currentIndex, imageEntries.length));
  }, [currentIndex, imageEntries.length]);

  // Sync the parent whenever our index changes (initial open + navigation).
  useEffect(() => {
    onIndexChange?.(index);
  }, [index, onIndexChange]);

  const total = imageEntries.length;

  // ── Fullscreen API & keyboard ──────────────────────────────────────────

  const ref = useFullscreenApi(onExit);
  const { visible: overlayVisible, reveal: revealOverlay } =
    useIdleReveal(2000);

  const goPrev = useCallback(
    () => setIndex((i) => clampLoop(i - 1, total)),
    [total],
  );
  const goNext = useCallback(
    () => setIndex((i) => clampLoop(i + 1, total)),
    [total],
  );
  const exit = useKeyboardNav(onExit, goPrev, goNext);

  // ── Derived ───────────────────────────────────────────────────────────

  // Entries from the directory API only have { name, type } — no `path`
  // property. Fall back to the parent's imagePath (which is computed by
  // entryImagePath(currentPath, entry) in the file browser state hook).
  // Append ?cb=index to the URL so the browser treats each image as a
  // distinct resource instead of serving a cached response for the same URL.
  const currentEntry = total > 0 ? imageEntries[index] : null;
  const currentName = currentEntry?.name ?? alt ?? "";
  const currentPath = currentEntry?.path ?? imagePath ?? "";
  const imageSrc = currentPath
    ? `${buildImageUrl(currentPath)}?cb=${index}`
    : null;

  return (
    <div
      ref={ref}
      className="fullscreen-viewer"
      onClick={exit}
      role="dialog"
      aria-label="Full-screen image viewer"
    >
      {/* ── Halo background ──────────────────────────────────────────── */}
      <div className="fullscreen-viewer-halo" aria-hidden="true">
        <div className="fullscreen-viewer-halo-flat" />
        {currentPath && imageSrc && (
          <img
            key={index}
            className="fullscreen-viewer-halo-image"
            src={imageSrc}
            alt=""
            aria-hidden="true"
          />
        )}
      </div>

      {/* ── Foreground image ─────────────────────────────────────────── */}
      <div
        className="fullscreen-viewer-image-layer"
        onClick={(e) => e.stopPropagation()}
      >
        {imageSrc ? (
          <img
            key={index}
            src={imageSrc}
            alt={currentName}
            className="fullscreen-viewer-image"
          />
        ) : (
          <div className="fullscreen-viewer-empty">No image</div>
        )}
      </div>

      {/* ── Bottom overlay ───────────────────────────────────────────── */}
      <div
        className="fullscreen-viewer-bottom"
        onClick={(e) => e.stopPropagation()}
        onPointerEnter={revealOverlay}
        data-visible={overlayVisible ? "true" : "false"}
        aria-hidden={!overlayVisible}
        role="toolbar"
        aria-label="Image navigation"
      >
        <span className="fullscreen-viewer-filename">{currentName}</span>
        {total > 1 && (
          <div className="fullscreen-viewer-nav">
            <button
              className="fullscreen-viewer-nav-btn"
              onClick={goPrev}
              aria-label="Previous image"
            >
              <ChevronLeftIcon />
            </button>
            <button
              className="fullscreen-viewer-nav-btn"
              onClick={goNext}
              aria-label="Next image"
            >
              <ChevronRightIcon />
            </button>
          </div>
        )}
        <button
          className="fullscreen-viewer-exit"
          onClick={exit}
          aria-label="Exit full screen"
        >
          <ExitIcon />
        </button>
      </div>
    </div>
  );
}

export default FullscreenViewer;
