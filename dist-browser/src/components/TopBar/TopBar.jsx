import { useTheme } from "../../context/ThemeContext";
import { buildTitle } from "../../utils/title.mjs";
import { LiveIcon, MoonIcon, RefreshIcon, SunIcon } from "../icons";
import "./TopBar.css";

export function TopBar({
  onRefresh,
  currentPath = "",
  liveRefresh = false,
  onToggleLiveRefresh,
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="topbar">
      <div className="topbar-leading">
        <button
          className="topbar-button"
          onClick={onRefresh}
          aria-label="Refresh"
          title="Refresh"
        >
          <RefreshIcon />
        </button>
        <button
          className={`topbar-button${liveRefresh ? " topbar-button--active" : ""}`}
          onClick={onToggleLiveRefresh}
          aria-label="Live refresh"
          aria-pressed={liveRefresh}
          title={liveRefresh ? "Stop live refresh" : "Start live refresh"}
        >
          <LiveIcon />
        </button>
        <div className="topbar-title">{buildTitle(currentPath)}</div>
      </div>
      <div className="topbar-actions">
        <button
          className="topbar-button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          aria-pressed={theme === "dark"}
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
        >
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </div>
  );
}

export default TopBar;
