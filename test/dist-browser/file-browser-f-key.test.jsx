// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { useFileBrowserKeyboard } from "../../dist-browser/src/hooks/useFileBrowserKeyboard";

// --- Helpers ---

const image = (name) => ({ name, type: "file", ext: name.split(".").pop() });
const folder = (name) => ({ name, type: "folder", ext: "" });

const listing = [
  folder("random"),
  image("a.png"),
  image("b.jpg"),
  image("c.png"),
];

// --- Lifecycle ---

afterEach(() => cleanup());

// --- F key tests ---

describe("useFileBrowserKeyboard - F key", () => {
  it("calls onToggleFullscreen when F is pressed on an image", async () => {
    const onToggleFullscreen = vi.fn();
    const { result } = renderHook(() =>
      useFileBrowserKeyboard({
        entries: listing,
        selectedIndex: 1,
        currentPath: "",
        loading: false,
        setHoveredIndex: vi.fn(),
        onNavigate: vi.fn(),
        onSelect: vi.fn(),
        onDelete: vi.fn(),
        onToggleFullscreen,
      }),
    );

    await waitFor(() => {
      result.current({ key: "F", preventDefault: vi.fn() });
      expect(onToggleFullscreen).toHaveBeenCalled();
    });
  });

  it("calls onToggleFullscreen on lowercase f", async () => {
    const onToggleFullscreen = vi.fn();
    const { result } = renderHook(() =>
      useFileBrowserKeyboard({
        entries: listing,
        selectedIndex: 1,
        currentPath: "",
        loading: false,
        setHoveredIndex: vi.fn(),
        onNavigate: vi.fn(),
        onSelect: vi.fn(),
        onDelete: vi.fn(),
        onToggleFullscreen,
      }),
    );

    await waitFor(() => {
      result.current({ key: "f", preventDefault: vi.fn() });
      expect(onToggleFullscreen).toHaveBeenCalled();
    });
  });

  it("does nothing when F is pressed on a folder", async () => {
    const onToggleFullscreen = vi.fn();
    const { result } = renderHook(() =>
      useFileBrowserKeyboard({
        entries: listing,
        selectedIndex: 0,
        currentPath: "",
        loading: false,
        setHoveredIndex: vi.fn(),
        onNavigate: vi.fn(),
        onSelect: vi.fn(),
        onDelete: vi.fn(),
        onToggleFullscreen,
      }),
    );

    await waitFor(() => {
      result.current({ key: "F", preventDefault: vi.fn() });
      expect(onToggleFullscreen).not.toHaveBeenCalled();
    });
  });

  it("does not trigger fullscreen when onToggleFullscreen is undefined", () => {
    const { result } = renderHook(() =>
      useFileBrowserKeyboard({
        entries: listing,
        selectedIndex: 1,
        currentPath: "",
        loading: false,
        setHoveredIndex: vi.fn(),
        onNavigate: vi.fn(),
        onSelect: vi.fn(),
        onDelete: vi.fn(),
        onToggleFullscreen: undefined,
      }),
    );

    const preventDefault = vi.fn();
    result.current({ key: "F", preventDefault });

    // preventDefault is still called to prevent browser default behavior,
    // but onToggleFullscreen is not called
    expect(preventDefault).toHaveBeenCalled();
  });

  it("does not trigger fullscreen when loading is true", async () => {
    const onToggleFullscreen = vi.fn();
    const { result } = renderHook(() =>
      useFileBrowserKeyboard({
        entries: listing,
        selectedIndex: 1,
        currentPath: "",
        loading: true,
        setHoveredIndex: vi.fn(),
        onNavigate: vi.fn(),
        onSelect: vi.fn(),
        onDelete: vi.fn(),
        onToggleFullscreen,
      }),
    );

    await waitFor(() => {
      result.current({ key: "F", preventDefault: vi.fn() });
      expect(onToggleFullscreen).not.toHaveBeenCalled();
    });
  });

  it("prevents default when F triggers fullscreen", async () => {
    const preventDefault = vi.fn();
    const onToggleFullscreen = vi.fn();
    const { result } = renderHook(() =>
      useFileBrowserKeyboard({
        entries: listing,
        selectedIndex: 1,
        currentPath: "",
        loading: false,
        setHoveredIndex: vi.fn(),
        onNavigate: vi.fn(),
        onSelect: vi.fn(),
        onDelete: vi.fn(),
        onToggleFullscreen,
      }),
    );

    await waitFor(() => {
      result.current({ key: "F", preventDefault });
      expect(preventDefault).toHaveBeenCalled();
    });
  });
});
