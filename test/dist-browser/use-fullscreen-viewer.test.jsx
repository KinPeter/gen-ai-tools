// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useFullscreenViewer } from "../../dist-browser/src/hooks/useFullscreenViewer";

// --- Helpers ---

function createBrowser(selectEntry) {
  return {
    selectedEntry: { name: "photo.jpg", type: "file" },
    selectEntry: selectEntry || vi.fn(),
  };
}

function mockImageEntries() {
  return [
    { name: "a.png", type: "file", path: "a.png" },
    { name: "b.jpg", type: "file", path: "b.jpg" },
    { name: "c.png", type: "file", path: "c.png" },
  ];
}

// --- Lifecycle ---

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

// --- Behavior ---

describe("useFullscreenViewer", () => {
  it("starts closed", () => {
    const browser = createBrowser();
    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );
    expect(result.current.fullscreenOpen).toBe(false);
    expect(result.current.fullscreenIndex).toBe(0);
  });

  it("opens fullscreen at the selected entry's index", () => {
    const browser = createBrowser();
    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );

    act(() => {
      result.current.openFullscreen();
    });

    expect(result.current.fullscreenOpen).toBe(true);
    expect(result.current.fullscreenIndex).toBe(0);
  });

  it("opens fullscreen at the correct index for a mid-list image", () => {
    const browser = createBrowser();
    browser.selectedEntry = { name: "b.jpg", type: "file" };
    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );

    act(() => {
      result.current.openFullscreen();
    });

    expect(result.current.fullscreenIndex).toBe(1);
  });

  it("does nothing when there are no image entries", () => {
    const browser = createBrowser();
    const { result } = renderHook(() => useFullscreenViewer([], browser));

    act(() => {
      result.current.openFullscreen();
    });

    expect(result.current.fullscreenOpen).toBe(false);
  });

  it("calls browser.selectEntry with the current index entry on close", () => {
    const selectEntry = vi.fn();
    const browser = createBrowser(selectEntry);
    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );

    act(() => {
      result.current.openFullscreen();
      result.current.onFullscreenNav(2);
    });

    act(() => {
      result.current.closeFullscreen();
    });

    expect(selectEntry).toHaveBeenCalledWith(mockImageEntries()[2]);
  });

  it("sets fullscreenOpen to false on close", () => {
    const browser = createBrowser();
    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );

    act(() => {
      result.current.openFullscreen();
    });
    expect(result.current.fullscreenOpen).toBe(true);

    act(() => {
      result.current.closeFullscreen();
    });
    expect(result.current.fullscreenOpen).toBe(false);
  });

  it("updates fullscreenIndex via onFullscreenNav", () => {
    const browser = createBrowser();
    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );

    act(() => {
      result.current.openFullscreen();
      result.current.onFullscreenNav(2);
    });

    expect(result.current.fullscreenIndex).toBe(2);
  });

  it("uses the selected entry index when opening", () => {
    const selectEntry = vi.fn();
    const browser = createBrowser(selectEntry);
    browser.selectedEntry = { name: "c.png", type: "file" };

    const { result } = renderHook(() =>
      useFullscreenViewer(mockImageEntries(), browser),
    );

    act(() => {
      result.current.openFullscreen();
    });

    expect(result.current.fullscreenIndex).toBe(2);
  });

  it("does not call selectEntry when there are no entries to close onto", () => {
    const selectEntry = vi.fn();
    const { result } = renderHook(() =>
      useFullscreenViewer([], { selectEntry }),
    );

    act(() => {
      result.current.openFullscreen();
      result.current.closeFullscreen();
    });

    expect(selectEntry).not.toHaveBeenCalled();
  });
});
