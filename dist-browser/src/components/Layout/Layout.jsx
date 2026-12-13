import { useCallback, useState } from "react";
import { useColumnResize } from "../../hooks/useColumnResize";
import { useFileBrowserState } from "../../hooks/useFileBrowserState";
import { useFolderPath } from "../../hooks/useFolderPath";
import { useImageLog } from "../../hooks/useImageLog";
import { useFullscreenViewer } from "../../hooks/useFullscreenViewer";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { TopBar } from "../TopBar/TopBar";
import { Column } from "../Column/Column";
import { ResizeHandle } from "../ResizeHandle/ResizeHandle";
import { FileBrowser } from "../FileBrowser/FileBrowser";
import { ImageViewer } from "../ImageViewer/ImageViewer";
import { LogViewer } from "../LogViewer/LogViewer";
import { FullscreenViewer } from "../FullscreenViewer/FullscreenViewer";
import "./Layout.css";

/**
 * Three-column shell of the dist browser. All of the listing, selection and
 * delete logic lives in hooks; the columns themselves are components, so this
 * file only wires them together.
 */
export function Layout() {
  const { widths, startDrag, minWidths } = useColumnResize(3);
  const { currentPath, navigateTo } = useFolderPath();
  const browser = useFileBrowserState(currentPath, navigateTo);

  const [refreshKey, setRefreshKey] = useState(0);
  const log = useImageLog(browser.selectedImagePath, refreshKey);

  // Fullscreen viewer state (extracted to custom hook)
  const {
    fullscreenOpen,
    fullscreenIndex,
    openFullscreen,
    closeFullscreen,
    onFullscreenNav,
  } = useFullscreenViewer(browser.imageEntries, browser);

  // Handle refresh: re-fetch the directory listing and re-look-up the log for
  // the image that is still selected, in the same event so React batches them.
  const handleRefresh = useCallback(() => {
    browser.refresh();
    setRefreshKey((key) => key + 1);
  }, [browser]);

  // Live refresh: while the toggle is on, the open folder is polled silently
  // every few seconds. The same silent refresh the toggle uses is the manual
  // refresh, so both keep the selection.
  const { liveRefresh, toggleLiveRefresh } = useLiveRefresh(browser.refresh);

  return (
    <div className="app-layout">
      <TopBar
        onRefresh={handleRefresh}
        currentPath={currentPath}
        liveRefresh={liveRefresh}
        onToggleLiveRefresh={toggleLiveRefresh}
      />
      <div className="columns-container">
        <Column
          label="File Browser"
          flexBasis={widths[0]}
          style={{ minWidth: minWidths[0] }}
        >
          <FileBrowser
            currentPath={currentPath}
            entries={browser.entries}
            selectedIndex={browser.selectedIndex}
            loading={browser.loading}
            error={browser.error}
            onNavigate={navigateTo}
            onSelect={browser.selectEntry}
            onDelete={browser.deleteEntry}
            onToggleFullscreen={
              browser.selectedEntry ? openFullscreen : undefined
            }
          />
        </Column>
        <ResizeHandle index={0} width={widths[0]} onStartDrag={startDrag} />
        <Column
          label="Image Viewer"
          flexBasis={widths[1]}
          style={{ minWidth: minWidths[1] }}
        >
          <ImageViewer
            imagePath={browser.selectedImagePath}
            alt={browser.selectedEntry?.name}
            onToggleFullscreen={
              browser.selectedEntry ? openFullscreen : undefined
            }
          />
        </Column>
        <ResizeHandle index={1} width={widths[1]} onStartDrag={startDrag} />
        <Column
          label="Log Viewer"
          flexBasis="auto"
          style={{
            flex: 1,
            minWidth: minWidths[2],
          }}
        >
          <LogViewer log={log} />
        </Column>
      </div>

      {/* ── Fullscreen overlay ─────────────────────────────────────────── */}
      {fullscreenOpen && (
        <FullscreenViewer
          imageEntries={browser.imageEntries}
          imagePath={browser.selectedImagePath}
          alt={browser.selectedEntry?.name}
          currentIndex={fullscreenIndex}
          onIndexChange={onFullscreenNav}
          onExit={closeFullscreen}
        />
      )}
    </div>
  );
}

export default Layout;
