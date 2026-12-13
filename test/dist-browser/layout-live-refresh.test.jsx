// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Layout } from "../../dist-browser/src/components/Layout/Layout.jsx";
import { ThemeProvider } from "../../dist-browser/src/context/ThemeContext.jsx";

// --- Fixtures ---

const image = (name) => ({ name, type: "file", ext: name.split(".").pop() });

// --- API mock (mirrors the tools-hub dist-browser API responses) ---

function apiResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

/**
 * Delays a log reply and rejects it when the request's signal is aborted, the
 * way a real `fetch` behaves. Without this a lookup superseded by a new
 * selection would still resolve and overwrite the cleared log state.
 */
function settleReply(reply, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(reply), 5);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(
        Object.assign(new Error("The operation was aborted"), {
          name: "AbortError",
        }),
      );
    });
  });
}

/**
 * Mocks `/api/dist-browser/fs/<path>` and `/api/logging/find-log` against an
 * in-memory listing and log map — no file on disk is ever read — so a test
 * can add or remove files between poll cycles. Every fs URL is recorded in
 * `state.fsUrls`, which is how the polling cadence is asserted.
 */
function mockApi({ listings, logEntries = {} }) {
  const state = {
    listings: { ...listings },
    logEntries: { ...logEntries },
    fsUrls: [],
  };

  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options = {}) => {
      const requestUrl = String(url);

      if (requestUrl.startsWith("/api/logging/find-log")) {
        const filename =
          new URL(requestUrl, "http://localhost").searchParams.get(
            "filename",
          ) || "";
        const basename = filename
          .split("/")
          .pop()
          .replace(/\.[^.]+$/, "");
        const entry = state.logEntries[basename];
        return settleReply(
          entry
            ? apiResponse(entry)
            : apiResponse({ error: `No log entry for: ${filename}` }, 404),
          options.signal,
        );
      }

      if (requestUrl.startsWith("/api/dist-browser/fs/")) {
        state.fsUrls.push(requestUrl);
        const path = decodeURIComponent(
          requestUrl.slice("/api/dist-browser/fs/".length),
        );
        return apiResponse({ path, entries: state.listings[path] ?? [] });
      }

      throw new Error(`Unexpected request: ${requestUrl}`);
    });

  return { state, fetchMock };
}

// --- Helpers ---

function renderLayout(listings, options = {}) {
  const mocked = mockApi({ listings, ...options });
  const result = render(
    <ThemeProvider>
      <Layout />
    </ThemeProvider>,
  );
  return { ...result, ...mocked };
}

function itemByName(container, name) {
  return container.querySelector(`.file-browser-item[aria-label="${name}"]`);
}

function selectedItemNames(container) {
  return [...container.querySelectorAll(".file-browser-item--selected")].map(
    (item) => item.getAttribute("aria-label"),
  );
}

function viewerSrc(container) {
  const img = container.querySelector(".image-viewer-image");
  return img ? img.getAttribute("src") : null;
}

function liveButton(container) {
  return container.querySelector('.topbar-button[aria-label="Live refresh"]');
}

function clickLive(container) {
  fireEvent.click(liveButton(container));
}

function clickRefresh(container) {
  fireEvent.click(
    container.querySelector('.topbar-button[aria-label="Refresh"]'),
  );
}

/** Flushes the promises the render (and any poll) started, inside act. */
async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
}

/** Advances the fake clock by `ms` inside act. */
async function tick(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** Selects an image and flushes the selection, the image and the log lookup. */
async function selectImage(container, name) {
  fireEvent.click(itemByName(container, name));
  await flush();
}

// --- Lifecycle ---

beforeAll(() => {
  // jsdom does not implement scrollIntoView
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// --- Tests ---

describe("Layout live refresh", () => {
  it("polls immediately when the toggle turns on", async () => {
    const { container, state } = renderLayout({ "": [image("img1.png")] });
    await flush();
    expect(state.fsUrls).toHaveLength(1); // the initial load only

    clickLive(container);
    await flush();

    expect(state.fsUrls).toHaveLength(2); // the immediate poll
    expect(liveButton(container).getAttribute("aria-pressed")).toBe("true");
  });

  it("polls every 5 seconds while on", async () => {
    const { container, state } = renderLayout({ "": [image("img1.png")] });
    await flush();
    clickLive(container);
    await flush();
    const afterEnable = state.fsUrls.length;

    await tick(5000);
    expect(state.fsUrls).toHaveLength(afterEnable + 1);

    await tick(5000);
    expect(state.fsUrls).toHaveLength(afterEnable + 2);
  });

  it("does not poll before the interval has elapsed", async () => {
    const { container, state } = renderLayout({ "": [image("img1.png")] });
    await flush();
    clickLive(container);
    // Settle the immediate poll's fetch without advancing the fake clock,
    // so the interval's 5-second budget is measured from the toggle itself.
    await act(async () => {});
    expect(state.fsUrls).toHaveLength(2); // the initial load + the immediate poll

    await tick(4999);
    expect(state.fsUrls).toHaveLength(2); // still only the immediate poll

    await tick(1);
    expect(state.fsUrls).toHaveLength(3); // the interval fires at exactly 5 s
  });

  it("refreshes the list when a poll finds new files", async () => {
    const { container, state } = renderLayout({ "": [image("img1.png")] });
    await flush();
    clickLive(container);
    await flush();
    expect(itemByName(container, "img2.png")).toBeNull();

    state.listings[""] = [image("img1.png"), image("img2.png")];
    await tick(5000);

    // The new row appears without any user action, and no loading banner
    // blinked while the poll ran.
    expect(itemByName(container, "img2.png")).toBeInTheDocument();
    expect(container.querySelector(".file-browser-loading")).toBeNull();
  });

  it("refreshes the list when a poll finds the file gone", async () => {
    const { container, state } = renderLayout({
      "": [image("img1.png"), image("img2.png")],
    });
    await flush();
    clickLive(container);
    await flush();

    state.listings[""] = [image("img1.png")];
    await tick(5000);

    expect(itemByName(container, "img2.png")).toBeNull();
  });

  it("keeps the selection, the image and the log across a poll", async () => {
    const { container, state } = renderLayout(
      { "": [image("img1.png"), image("img2.jpg")] },
      {
        logEntries: {
          img2: { filename: "img2", prompt: { text: "a dog" } },
        },
      },
    );
    await flush();
    await selectImage(container, "img2.jpg");

    expect(viewerSrc(container)).toBe("/api/dist-browser/images/img2.jpg");
    expect(container.querySelector(".log-viewer-content")).toBeInTheDocument();
    const imgNode = container.querySelector(".image-viewer-image");

    // A poll brings a new file that sorts above the selection.
    state.listings[""] = [
      image("img0.png"),
      image("img1.png"),
      image("img2.jpg"),
    ];
    await tick(5000);

    // The same row is still selected, the very same <img> node is still on
    // screen (nothing reloaded or flashed) and the log is untouched.
    expect(selectedItemNames(container)).toEqual(["img2.jpg"]);
    expect(container.querySelector(".image-viewer-image")).toBe(imgNode);
    expect(viewerSrc(container)).toBe("/api/dist-browser/images/img2.jpg");
    expect(container.querySelector(".log-viewer-content")).toBeInTheDocument();
  });

  it("continues keyboard navigation over newly added items", async () => {
    const { container, state } = renderLayout({ "": [image("img1.png")] });
    await flush();
    clickLive(container);
    await flush();
    await selectImage(container, "img1.png");

    // A poll adds a file that sorts above the selection.
    state.listings[""] = [image("img0.png"), image("img1.png")];
    await tick(5000);
    expect(itemByName(container, "img0.png")).toBeInTheDocument();

    // ArrowUp walks straight into the new row; the viewer follows it.
    fireEvent.keyDown(container.querySelector(".file-browser-list"), {
      key: "ArrowUp",
    });

    expect(selectedItemNames(container)).toEqual(["img0.png"]);
    expect(viewerSrc(container)).toBe("/api/dist-browser/images/img0.png");
  });

  it("stops polling when the toggle turns off", async () => {
    const { container, state } = renderLayout({ "": [image("img1.png")] });
    await flush();
    clickLive(container);
    await flush();
    clickLive(container);
    expect(liveButton(container).getAttribute("aria-pressed")).toBe("false");
    const afterOff = state.fsUrls.length;

    await tick(15000);

    expect(state.fsUrls).toHaveLength(afterOff);
  });

  it("keeps the selection when the manual Refresh button is used", async () => {
    const { container } = renderLayout(
      { "": [image("img1.png"), image("img2.jpg")] },
      { logEntries: { img2: { filename: "img2", prompt: { text: "a dog" } } } },
    );
    await flush();
    await selectImage(container, "img2.jpg");

    clickRefresh(container);
    await flush();

    // Refresh is a silent re-fetch: the selection, the image and the log all
    // survive it.
    expect(selectedItemNames(container)).toEqual(["img2.jpg"]);
    expect(viewerSrc(container)).toBe("/api/dist-browser/images/img2.jpg");
    expect(container.querySelector(".log-viewer-content")).toBeInTheDocument();
    expect(container.querySelector(".file-browser-loading")).toBeNull();
  });
});
