// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import {
  POLL_INTERVAL_MS,
  useLiveRefresh,
} from "../../dist-browser/src/hooks/useLiveRefresh";

// --- Helpers ---

function renderLive(poll) {
  return renderHook(({ pollProp }) => useLiveRefresh(pollProp), {
    initialProps: { pollProp: poll },
  });
}

/** Advances the fake clock inside act, flushing the promises it queues. */
async function tick(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

// --- Lifecycle ---

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// --- Tests ---

describe("useLiveRefresh", () => {
  it("uses a 5-second interval", () => {
    expect(POLL_INTERVAL_MS).toBe(5000);
  });

  it("starts off and never polls while it is off", () => {
    const poll = vi.fn();
    const { result } = renderLive(poll);

    expect(result.current.liveRefresh).toBe(false);
    expect(poll).not.toHaveBeenCalled();
  });

  it("polls immediately when the toggle turns on", () => {
    const poll = vi.fn();
    const { result } = renderLive(poll);

    act(() => result.current.toggleLiveRefresh());

    expect(result.current.liveRefresh).toBe(true);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("polls every 5 seconds while on", async () => {
    const poll = vi.fn();
    const { result } = renderLive(poll);
    act(() => result.current.toggleLiveRefresh());
    expect(poll).toHaveBeenCalledTimes(1); // the immediate poll on enable

    await tick(POLL_INTERVAL_MS);
    expect(poll).toHaveBeenCalledTimes(2);

    await tick(POLL_INTERVAL_MS);
    expect(poll).toHaveBeenCalledTimes(3);
  });

  it("does not poll before the interval has elapsed", async () => {
    const poll = vi.fn();
    const { result } = renderLive(poll);
    act(() => result.current.toggleLiveRefresh());

    await tick(POLL_INTERVAL_MS - 1);

    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("stops polling when the toggle turns off", async () => {
    const poll = vi.fn();
    const { result } = renderLive(poll);
    act(() => result.current.toggleLiveRefresh());
    act(() => result.current.toggleLiveRefresh());

    expect(result.current.liveRefresh).toBe(false);
    await tick(POLL_INTERVAL_MS * 3);

    // Only the immediate poll from the first "on" ever ran.
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("stops polling on unmount", async () => {
    const poll = vi.fn();
    const { result, unmount } = renderLive(poll);
    act(() => result.current.toggleLiveRefresh());
    unmount();

    await tick(POLL_INTERVAL_MS * 3);

    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("keeps polling with the latest poll function when its identity changes", async () => {
    const pollA = vi.fn();
    const pollB = vi.fn();
    const { result, rerender } = renderLive(pollA);
    act(() => result.current.toggleLiveRefresh());
    expect(pollA).toHaveBeenCalledTimes(1);

    // A new poll identity (which the listing state produces) must not
    // restart the interval: the next tick uses pollB and pollA is never
    // called again.
    rerender({ pollProp: pollB });
    await tick(POLL_INTERVAL_MS);

    expect(pollB).toHaveBeenCalledTimes(1);
    expect(pollA).toHaveBeenCalledTimes(1);
  });

  it("rebuilds the interval after an off/on cycle without leaking one", async () => {
    const poll = vi.fn();
    const { result } = renderLive(poll);
    act(() => result.current.toggleLiveRefresh());
    act(() => result.current.toggleLiveRefresh());
    act(() => result.current.toggleLiveRefresh());

    expect(result.current.liveRefresh).toBe(true);
    await tick(POLL_INTERVAL_MS);

    // Two "on" activations (two immediate polls) plus one interval tick —
    // a leaked interval would have produced more.
    expect(poll).toHaveBeenCalledTimes(3);
  });
});
