// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { FullscreenViewer } from "../../dist-browser/src/components/FullscreenViewer/FullscreenViewer.jsx";

// --- Helpers ---

function createImageEntries(count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    name: `${String.fromCharCode(97 + i)}.png`,
    type: "file",
    path: `${String.fromCharCode(97 + i)}.png`,
  }));
}

function renderViewer(props = {}) {
  const { entries = createImageEntries() } = props;
  const defaultProps = {
    imageEntries: entries,
    imagePath: entries[0]?.path ?? "",
    alt: entries[0]?.name ?? "",
    currentIndex: props.currentIndex ?? 0,
    onIndexChange: vi.fn(),
    onExit: vi.fn(),
    ...props,
  };
  return render(<FullscreenViewer {...defaultProps} />);
}

// --- Lifecycle ---

afterEach(() => cleanup());

// --- Rendering ---

describe("FullscreenViewer rendering", () => {
  it("renders the dialog with a close button", () => {
    const { getByRole } = renderViewer();
    expect(getByRole("dialog")).toBeTruthy();
    expect(getByRole("button", { name: "Exit full screen" })).toBeTruthy();
  });

  it("renders the current image with a unique src URL", () => {
    const { container } = renderViewer();
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img).toBeTruthy();
    expect(img.src).toContain("?cb=0");
  });

  it("renders the halo background image", () => {
    const { container } = renderViewer();
    expect(
      container.querySelector(".fullscreen-viewer-halo-image"),
    ).toBeTruthy();
  });

  it("shows the filename from the current entry", () => {
    const { container } = renderViewer();
    expect(
      container.querySelector(".fullscreen-viewer-filename").textContent,
    ).toBe("a.png");
  });

  it("falls back to alt when the current entry has no name", () => {
    const { container } = renderViewer({
      imageEntries: [{}],
      currentIndex: 0,
      alt: "Fallback Name",
    });
    expect(
      container.querySelector(".fullscreen-viewer-filename").textContent,
    ).toBe("Fallback Name");
  });
});

// --- Navigation ---

describe("FullscreenViewer navigation", () => {
  it("goes to the next image on the next button click", () => {
    const { getByRole, container } = renderViewer();
    fireEvent.click(getByRole("button", { name: "Next image" }));
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img.src).toContain("?cb=1");
    expect(
      container.querySelector(".fullscreen-viewer-filename").textContent,
    ).toBe("b.png");
  });

  it("goes to the previous image on the prev button click", () => {
    const { getByRole, container } = renderViewer({ currentIndex: 2 });
    fireEvent.click(getByRole("button", { name: "Previous image" }));
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img.src).toContain("?cb=1");
  });

  it("loops from last to first when pressing next", () => {
    const { getByRole, container } = renderViewer({ currentIndex: 2 });
    fireEvent.click(getByRole("button", { name: "Next image" }));
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img.src).toContain("?cb=0");
  });

  it("loops from first to last when pressing previous", () => {
    const { getByRole, container } = renderViewer({ currentIndex: 0 });
    fireEvent.click(getByRole("button", { name: "Previous image" }));
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img.src).toContain("?cb=2");
  });

  it("calls onIndexChange when navigating", () => {
    const onIndexChange = vi.fn();
    const { getByRole } = renderViewer({ onIndexChange });
    fireEvent.click(getByRole("button", { name: "Next image" }));
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it("hides navigation buttons when there is only one image", () => {
    const { container } = renderViewer({
      imageEntries: [{ name: "single.png", type: "file", path: "single.png" }],
      currentIndex: 0,
    });
    expect(container.querySelector(".fullscreen-viewer-nav")).toBeFalsy();
  });

  it("shows navigation buttons when there are two or more images", () => {
    const { container } = renderViewer();
    expect(container.querySelector(".fullscreen-viewer-nav")).toBeTruthy();
  });
});

// --- Keyboard navigation ---

describe("FullscreenViewer keyboard navigation", () => {
  it("goes to the next image on ArrowRight", () => {
    const { container } = renderViewer();
    const dialog = container.querySelector(".fullscreen-viewer");
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img.src).toContain("?cb=1");
  });

  it("goes to the previous image on ArrowLeft", () => {
    const { container } = renderViewer({ currentIndex: 2 });
    const dialog = container.querySelector(".fullscreen-viewer");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    const img = container.querySelector(".fullscreen-viewer-image");
    expect(img.src).toContain("?cb=1");
  });

  it("does not navigate on unrelated keys", () => {
    const onIndexChange = vi.fn();
    const { container } = renderViewer({ onIndexChange });
    const dialog = container.querySelector(".fullscreen-viewer");
    fireEvent.keyDown(dialog, { key: "a" });
    // onIndexChange is called once on mount; unrelated keys should not call it again
    expect(onIndexChange).toHaveBeenCalledTimes(1);
  });
});

// --- Exit ---

describe("FullscreenViewer exit", () => {
  it("renders the exit button", () => {
    const { getByRole } = renderViewer();
    expect(getByRole("button", { name: "Exit full screen" })).toBeTruthy();
  });
});

// --- Image index tracking ---

describe("FullscreenViewer index tracking", () => {
  it("calls onIndexChange on mount with the initial index", () => {
    const onIndexChange = vi.fn();
    renderViewer({ currentIndex: 1, onIndexChange });
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });
});
