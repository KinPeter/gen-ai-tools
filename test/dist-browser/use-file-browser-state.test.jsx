// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useFileBrowserState } from "../../dist-browser/src/hooks/useFileBrowserState";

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
 * Renders the hook against a mutable in-memory listing, so a test can change
 * the "server" between fetches and drive the silent refresh that the live
 * poll and the Refresh button use.
 */
function renderState(initialPath = "") {
  const state = {
    listings: {
      "": [image("img1.png"), image("img2.jpg"), image("img3.jpg")],
      sub: [image("sub1.png")],
    },
  };
  const navigateTo = vi.fn();

  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url) => {
      const requestUrl = String(url);

      if (requestUrl === "/api/dist-browser/trash") {
        return apiResponse({ ok: true, errors: [] });
      }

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
    ({ path }) => useFileBrowserState(path, navigateTo),
    { initialProps: { path: initialPath } },
  );

  return { ...result, state, navigateTo, fetchSpy };
}

/** Waits until the initial listing has loaded. */
async function loaded(result) {
  await waitFor(() => expect(result.current.entries.length).toBeGreaterThan(0));
  return result.current;
}

/** Runs one silent refresh — what the live poll and the Refresh button call. */
async function silentRefresh(result) {
  await act(async () => {
    await result.current.refresh();
  });
}

// --- Lifecycle ---

afterEach(() => cleanup());

// --- Tests ---

describe("useFileBrowserState selection across refreshes", () => {
  it("a silent refresh re-points the selection at the entry's new index", async () => {
    const { result, state } = renderState();
    await loaded(result);

    act(() => {
      result.current.selectEntry(image("img2.jpg"));
    });
    expect(result.current.selectedIndex).toBe(1);
    expect(result.current.selectedImagePath).toBe("img2.jpg");

    // A folder and an image that both sort above the selection appear.
    state.listings[""] = [
      folder("aaa"),
      image("img0.png"),
      image("img1.png"),
      image("img2.jpg"),
      image("img3.jpg"),
    ];

    await silentRefresh(result);

    // The selection survived by name and now points at the new index, so the
    // highlighted row, the viewer and the log all still agree on img2.
    expect(result.current.selectedIndex).toBe(3);
    expect(result.current.selectedEntry?.name).toBe("img2.jpg");
    expect(result.current.selectedImagePath).toBe("img2.jpg");
  });

  it("a silent refresh whose selected entry vanished selects the row at its old index", async () => {
    const { result, state } = renderState();
    await loaded(result);

    act(() => {
      result.current.selectEntry(image("img2.jpg"));
    });

    // The entry is trashed while the poll is off…
    state.listings[""] = [image("img1.png"), image("img3.jpg")];

    await silentRefresh(result);

    // …and the poll hands the selection to the row that took its place,
    // mirroring the delete flow.
    expect(result.current.selectedIndex).toBe(1);
    expect(result.current.selectedEntry?.name).toBe("img3.jpg");
    expect(result.current.selectedImagePath).toBe("img3.jpg");
  });

  it("clamps to the last row when the listing shrank below the index", async () => {
    const { result, state } = renderState();
    await loaded(result);

    act(() => {
      result.current.selectEntry(image("img3.jpg"));
    });
    expect(result.current.selectedIndex).toBe(2);

    state.listings[""] = [image("img1.png")];

    await silentRefresh(result);

    expect(result.current.selectedIndex).toBe(0);
    expect(result.current.selectedEntry?.name).toBe("img1.png");
  });

  it("a silent load with nothing selected keeps the empty viewer", async () => {
    const { result, state } = renderState();
    await loaded(result);
    expect(result.current.selectedEntry).toBeNull();

    state.listings[""] = [image("img1.png"), image("img9.png")];

    await silentRefresh(result);

    expect(result.current.selectedEntry).toBeNull();
    expect(result.current.selectedImagePath).toBeNull();
    expect(result.current.selectedIndex).toBe(0);
  });

  it("a folder navigation starts over on the first row with an empty viewer", async () => {
    const { result, rerender } = renderState();
    await loaded(result);

    act(() => {
      result.current.selectEntry(image("img2.jpg"));
    });
    expect(result.current.selectedImagePath).toBe("img2.jpg");

    rerender({ path: "sub" });

    await waitFor(() =>
      expect(result.current.entries.map((entry) => entry.name)).toContain(
        "sub1.png",
      ),
    );

    expect(result.current.selectedIndex).toBe(0);
    expect(result.current.selectedEntry).toBeNull();
    expect(result.current.selectedImagePath).toBeNull();
  });

  it("trashing re-selects the row that follows the deleted entry", async () => {
    const { result, state } = renderState();
    await loaded(result);

    act(() => {
      result.current.selectEntry(image("img2.jpg"));
    });

    // The delete takes the entry out of the "server", then the post-trash
    // (non-silent) refresh re-lists the folder.
    state.listings[""] = [image("img1.png"), image("img3.jpg")];

    await act(async () => {
      await result.current.deleteEntry(image("img2.jpg"));
    });

    expect(result.current.selectedIndex).toBe(1);
    expect(result.current.selectedEntry?.name).toBe("img3.jpg");
  });
});
