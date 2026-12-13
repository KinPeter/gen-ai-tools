// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { ThemeProvider } from "../../dist-browser/src/context/ThemeContext.jsx";
import { TopBar } from "../../dist-browser/src/components/TopBar/TopBar.jsx";

// --- Helpers ---

function renderTopBar(props = {}) {
  return render(
    <ThemeProvider>
      <TopBar onRefresh={() => {}} currentPath="" {...props} />
    </ThemeProvider>,
  );
}

function liveButton(container) {
  return container.querySelector('.topbar-button[aria-label="Live refresh"]');
}

// --- Lifecycle ---

afterEach(() => cleanup());

// --- Tests ---

describe("TopBar live-refresh toggle", () => {
  it("renders a 'Live refresh' toggle that starts unpressed", () => {
    const { container } = renderTopBar();
    const button = liveButton(container);

    expect(button).toBeInTheDocument();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.className).not.toContain("topbar-button--active");
    expect(button.getAttribute("title")).toBe("Start live refresh");
  });

  it("sits immediately after the Refresh button", () => {
    const { container } = renderTopBar();
    const refresh = container.querySelector(
      '.topbar-button[aria-label="Refresh"]',
    );

    expect(liveButton(container).previousElementSibling).toBe(refresh);
  });

  it("shows the pressed state and the active style when on", () => {
    const { container } = renderTopBar({
      liveRefresh: true,
      onToggleLiveRefresh: () => {},
    });
    const button = liveButton(container);

    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.className).toContain("topbar-button--active");
    expect(button.getAttribute("title")).toBe("Stop live refresh");
  });

  it("calls onToggleLiveRefresh on click", () => {
    const onToggle = vi.fn();
    const { container } = renderTopBar({ onToggleLiveRefresh: onToggle });

    fireEvent.click(liveButton(container));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
