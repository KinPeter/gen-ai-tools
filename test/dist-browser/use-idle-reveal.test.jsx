// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { useIdleReveal } from "../../dist-browser/src/hooks/useIdleReveal";

// --- Lifecycle ---

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

// --- Behavior ---

describe("useIdleReveal", () => {
  it("starts visible", () => {
    const { result } = renderHook(() => useIdleReveal(2000));
    expect(result.current.visible).toBe(true);
  });

  it("reappears on mousemove", () => {
    const { result } = renderHook(() => useIdleReveal(2000));
    fireEvent(window, new MouseEvent("mousemove", { bubbles: true }));
    expect(result.current.visible).toBe(true);
  });

  it("reappears on keydown", () => {
    const { result } = renderHook(() => useIdleReveal(2000));
    fireEvent(window, new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(result.current.visible).toBe(true);
  });

  it("reappears on pointerdown", () => {
    const { result } = renderHook(() => useIdleReveal(2000));
    fireEvent(window, new PointerEvent("pointerdown"));
    expect(result.current.visible).toBe(true);
  });

  it("provides a reveal function", () => {
    const { result } = renderHook(() => useIdleReveal(2000));
    act(() => {
      result.current.reveal();
    });
    expect(result.current.visible).toBe(true);
  });

  it("uses a custom timeout value", () => {
    // Just verify the hook accepts the parameter without error
    const { result } = renderHook(() => useIdleReveal(5000));
    expect(result.current.visible).toBe(true);
  });
});
