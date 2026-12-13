// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useDirectoryListing } from "../../dist-browser/src/hooks/useDirectoryListing";

// --- Fixtures ---

const folder = (name) => ({ name, type: "folder", ext: "" });
const image = (name) => ({ name, type: "file", ext: name.split(".").pop() });

function apiResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// --- Harness ---

/**
 * Renders the hook against a mutable in-memory listing (`state.listings`
 * maps a folder path to its entries), so a test can change the "server"
 * between fetches without touching any file on disk.
 */
function renderListing(initialPath = "") {
  const state = {
    listings: {
      "": [folder("archive"), image("img1.png"), image("img2.jpg")],
      archive: [image("old.png")],
    },
    fsUrls: [],
  };
  const navigateTo = vi.fn();
  const onListingLoaded = vi.fn();

  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url) => {
      const requestUrl = String(url);
      state.fsUrls.push(requestUrl);
      const path =
        requestUrl === "/api/dist-browser/fs/"
          ? ""
          : decodeURIComponent(
              requestUrl.slice("/api/dist-browser/fs/".length),
            );
      const entries = state.listings[path];
      return entries
        ? apiResponse({ path, entries })
        : apiResponse({ error: "Directory not found" }, 404);
    });

  const result = renderHook(
    ({ path }) => useDirectoryListing(path, navigateTo, onListingLoaded),
    { initialProps: { path: initialPath } },
  );

  return { ...result, state, navigateTo, onListingLoaded, fetchSpy };
}

/** Waits until the current load has settled. */
async function loaded(result) {
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result.current;
}

// --- Lifecycle ---

afterEach(() => cleanup());

// --- Tests ---

describe("useDirectoryListing", () => {
  it("loads the listing of currentPath", async () => {
    const { result } = renderListing("");
    await loaded(result);

    expect(result.current.error).toBeNull();
    expect(result.current.entries.map((entry) => entry.name)).toEqual([
      "archive",
      "img1.png",
      "img2.jpg",
    ]);
  });

  it("reports the initial load as non-silent", async () => {
    const { result, onListingLoaded } = renderListing("");
    await loaded(result);

    expect(onListingLoaded).toHaveBeenCalledWith(expect.any(Array), "", {
      silent: false,
    });
  });

  it("a folder navigation re-raises the loading state", async () => {
    const { result, rerender, fetchSpy, state } = renderListing("");
    await loaded(result);

    // Hold the navigation's reply so the in-flight state is observable.
    let releaseFetch;
    fetchSpy.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseFetch = resolve;
        }),
    );

    rerender({ path: "archive" });
    expect(result.current.loading).toBe(true);

    await act(async () => {
      releaseFetch(
        apiResponse({ path: "archive", entries: state.listings.archive }),
      );
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.entries.map((entry) => entry.name)).toEqual([
      "..",
      "old.png",
    ]);
  });

  it("a silent refresh never raises the loading state", async () => {
    const { result, fetchSpy, state } = renderListing("");
    await loaded(result);
    expect(result.current.loading).toBe(false);

    // Hold the silent reply so the in-flight state is observable: a silent
    // fetch must not flip the loading banner on — the list stays on screen
    // and the keyboard stays live while it is in flight.
    let releaseFetch;
    fetchSpy.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseFetch = resolve;
        }),
    );

    act(() => {
      result.current.refresh();
    });
    expect(result.current.loading).toBe(false);

    await act(async () => {
      releaseFetch(apiResponse({ path: "", entries: state.listings[""] }));
    });

    expect(result.current.loading).toBe(false);
  });

  it("an unchanged silent refresh re-renders nothing", async () => {
    const { result, onListingLoaded } = renderListing("");
    await loaded(result);
    const entriesBefore = result.current.entries;
    onListingLoaded.mockClear();

    await act(async () => {
      await result.current.refresh();
    });

    // Same entries → no new state, no callback: nothing re-rendered, so the
    // hover highlight and every effect keyed on `entries` are left alone.
    expect(result.current.entries).toBe(entriesBefore);
    expect(onListingLoaded).not.toHaveBeenCalled();
  });

  it("a changed silent refresh applies the new listing", async () => {
    const { result, state, onListingLoaded } = renderListing("");
    await loaded(result);

    state.listings[""] = [
      folder("archive"),
      image("img1.png"),
      image("img2.jpg"),
      image("img3.png"),
    ];

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.entries.map((entry) => entry.name)).toContain(
      "img3.png",
    );

    const silentCall = onListingLoaded.mock.calls.find(
      (call) => call[2]?.silent === true,
    );
    expect(silentCall).toBeTruthy();
    expect(silentCall[0].map((entry) => entry.name)).toContain("img3.png");
    expect(silentCall[1]).toBe("");
  });

  it("a failed silent refresh reports the error but keeps the old listing", async () => {
    const { result, fetchSpy } = renderListing("");
    await loaded(result);
    const entriesBefore = result.current.entries;

    fetchSpy.mockImplementationOnce(() =>
      Promise.resolve(apiResponse({ error: "Server exploded" }, 500)),
    );

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.error).toBe("Server exploded");
    // The poll failed, but the list on screen is untouched.
    expect(result.current.entries).toBe(entriesBefore);
  });
});
