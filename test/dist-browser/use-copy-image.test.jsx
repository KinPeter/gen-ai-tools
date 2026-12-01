// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCopyImage } from "../../dist-browser/src/hooks/useCopyImage";

// ── Helpers ───────────────────────────────────────────────────────────────

/**
 * Sets up DOM mocks for the canvas/Image/URL pipeline.
 * Returns helpers to simulate the async image load and toBlob callbacks.
 */
function setupPipeline() {
  const drawImage = vi.fn();
  const toBlobCallbacks = [];
  const objectUrls = [];
  const revokedUrls = [];

  // ── document.createElement("canvas") ───────────────────────────────────
  // Capture the real createElement before spying to avoid recursion
  const realCreateElement = document.createElement.bind(document);

  const createElSpy = vi
    .spyOn(document, "createElement")
    .mockImplementation((tag) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ drawImage }),
          toBlob: (cb) => toBlobCallbacks.push(cb),
        };
      }
      return realCreateElement(tag);
    });

  // ── URL.createObjectURL ────────────────────────────────────────────────
  const createUrlSpy = vi
    .spyOn(globalThis.URL, "createObjectURL")
    .mockImplementation(() => {
      objectUrls.push("blob:test");
      return "blob:test";
    });

  // ── URL.revokeObjectURL ───────────────────────────────────────────────
  const revokeUrlSpy = vi
    .spyOn(globalThis.URL, "revokeObjectURL")
    .mockImplementation((url) => {
      revokedUrls.push(url);
    });

  // ── Image constructor ─────────────────────────────────────────────────
  const instances = [];
  const ImageSpy = vi.fn(function () {
    const self = {
      naturalWidth: 10,
      naturalHeight: 10,
      onload: null,
      onerror: null,
    };
    instances.push(self);
    return self;
  });
  global.Image = ImageSpy;
  window.Image = ImageSpy;

  return {
    drawImage,
    toBlobCallbacks,
    revokedUrls,
    /** Get the Image instance created by the most recent call. */
    getImage: () => instances.at(-1),
    teardown: () => {
      createElSpy.mockRestore();
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
    },
  };
}

// Flush microtasks to let the async chain progress
function flushMicrotasks() {
  return Promise.resolve();
}

// ── Lifecycle ─────────────────────────────────────────────────────────────

afterEach(() => {
  vi.restoreAllMocks();
});

// ── Behaviour ─────────────────────────────────────────────────────────────

describe("useCopyImage", () => {
  it("fetches the image and copies it to the clipboard", async () => {
    const m = setupPipeline();

    const fetchSpy = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        blob: () =>
          Promise.resolve(new Blob([1, 2, 3], { type: "image/jpeg" })),
      }),
    );
    global.fetch = fetchSpy;
    global.navigator.clipboard = {
      write: vi.fn().mockResolvedValue(undefined),
    };

    const copyImage = useCopyImage("test.png");
    const promise = copyImage();

    // Let fetch + blob resolve (microtask flush)
    await flushMicrotasks();
    await flushMicrotasks();

    // Simulate the image loading and canvas conversion
    const img = m.getImage();
    if (img && img.onload) img.onload();
    m.toBlobCallbacks.forEach((cb) =>
      cb(new Blob([1, 2, 3], { type: "image/png" })),
    );

    await promise;

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/dist-browser/images/test.png",
    );
    expect(m.drawImage).toHaveBeenCalled();
    expect(global.navigator.clipboard.write).toHaveBeenCalled();

    m.teardown();
  });

  it("does nothing when imagePath is null", async () => {
    global.fetch = vi.fn();
    global.navigator.clipboard = { write: vi.fn() };

    const copyImage = useCopyImage(null);
    await copyImage();

    expect(global.fetch).not.toHaveBeenCalled();
    expect(global.navigator.clipboard.write).not.toHaveBeenCalled();
  });

  it("does nothing when the fetch response is not ok", async () => {
    setupPipeline();

    global.fetch = vi
      .fn()
      .mockImplementation(() => Promise.resolve({ ok: false }));
    global.navigator.clipboard = { write: vi.fn() };

    const copyImage = useCopyImage("test.png");
    await copyImage();

    expect(global.navigator.clipboard.write).not.toHaveBeenCalled();
  });

  it("URL-encodes the path", async () => {
    const m = setupPipeline();

    const fetchSpy = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob()),
      }),
    );
    global.fetch = fetchSpy;
    global.navigator.clipboard = {
      write: vi.fn().mockResolvedValue(undefined),
    };

    const copyImage = useCopyImage("my folder/my image.png");
    const promise = copyImage();

    await flushMicrotasks();
    await flushMicrotasks();

    const img = m.getImage();
    if (img && img.onload) img.onload();
    m.toBlobCallbacks.forEach((cb) =>
      cb(new Blob([1, 2, 3], { type: "image/png" })),
    );

    await promise;

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/dist-browser/images/my%20folder%2Fmy%20image.png",
    );

    m.teardown();
  });

  it("revokes the object URL after conversion", async () => {
    const m = setupPipeline();

    const fetchSpy = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob()),
      }),
    );
    global.fetch = fetchSpy;
    global.navigator.clipboard = {
      write: vi.fn().mockResolvedValue(undefined),
    };

    const copyImage = useCopyImage("test.png");
    const promise = copyImage();

    await flushMicrotasks();
    await flushMicrotasks();

    const img = m.getImage();
    if (img && img.onload) img.onload();
    m.toBlobCallbacks.forEach((cb) =>
      cb(new Blob([1, 2, 3], { type: "image/png" })),
    );

    await promise;

    expect(m.revokedUrls).toContain("blob:test");

    m.teardown();
  });

  it("does not call clipboard when toBlob returns null", async () => {
    const m = setupPipeline();

    const fetchSpy = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob()),
      }),
    );
    global.fetch = fetchSpy;
    global.navigator.clipboard = {
      write: vi.fn().mockResolvedValue(undefined),
    };

    const copyImage = useCopyImage("test.png");
    const promise = copyImage();

    await flushMicrotasks();
    await flushMicrotasks();

    const img = m.getImage();
    if (img && img.onload) img.onload();
    m.toBlobCallbacks.forEach((cb) => cb(null));

    await promise;

    expect(global.navigator.clipboard.write).not.toHaveBeenCalled();

    m.teardown();
  });
});
