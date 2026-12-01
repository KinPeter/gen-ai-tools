// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { useKeyboardNav } from "../../dist-browser/src/hooks/useKeyboardNav";

// --- Helpers ---

function ExitButton({ onExit, onPrev, onNext }) {
  const exit = useKeyboardNav(onExit, onPrev, onNext);
  return (
    <button onClick={exit} data-testid="exit-btn">
      Exit
    </button>
  );
}

// --- Lifecycle ---

afterEach(() => cleanup());

// --- Behavior ---

describe("useKeyboardNav", () => {
  it("provides an exit function", () => {
    render(<ExitButton onExit={vi.fn()} onPrev={vi.fn()} onNext={vi.fn()} />);
    const button = document.querySelector("button");
    expect(button).toBeTruthy();
  });

  it("exit function calls document.exitFullscreen", () => {
    const mockExitFullscreen = vi.fn().mockResolvedValue(undefined);
    document.exitFullscreen = mockExitFullscreen;

    render(<ExitButton onExit={vi.fn()} onPrev={vi.fn()} onNext={vi.fn()} />);

    const button = document.querySelector("button");
    fireEvent.click(button);
    expect(mockExitFullscreen).toHaveBeenCalled();
  });

  it("handles exitFullscreen rejection gracefully", () => {
    document.exitFullscreen = vi
      .fn()
      .mockRejectedValue(new Error("Not in fullscreen"));

    render(<ExitButton onExit={vi.fn()} onPrev={vi.fn()} onNext={vi.fn()} />);

    const button = document.querySelector("button");
    expect(() => fireEvent.click(button)).not.toThrow();
  });
});
