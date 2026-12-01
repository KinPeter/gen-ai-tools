import { describe, expect, it } from "vitest";
import { clampLoop } from "../../dist-browser/src/utils/clamp-loop.mjs";

describe("clampLoop", () => {
  it("returns the index unchanged for valid range", () => {
    expect(clampLoop(0, 5)).toBe(0);
    expect(clampLoop(1, 5)).toBe(1);
    expect(clampLoop(4, 5)).toBe(4);
  });

  it("wraps index at the upper boundary", () => {
    expect(clampLoop(5, 5)).toBe(0);
    expect(clampLoop(6, 5)).toBe(1);
    expect(clampLoop(9, 5)).toBe(4);
  });

  it("wraps index at the lower boundary", () => {
    expect(clampLoop(-1, 5)).toBe(4);
    expect(clampLoop(-2, 5)).toBe(3);
    expect(clampLoop(-6, 5)).toBe(4);
  });

  it("handles single element", () => {
    expect(clampLoop(0, 1)).toBe(0);
    expect(clampLoop(5, 1)).toBe(0);
    expect(clampLoop(-3, 1)).toBe(0);
  });

  it("handles empty list", () => {
    expect(clampLoop(0, 0)).toBe(0);
    expect(clampLoop(-1, 0)).toBe(0);
  });

  it("handles large positive offsets", () => {
    expect(clampLoop(100, 7)).toBe(2);
    expect(clampLoop(1000, 3)).toBe(1);
  });

  it("handles large negative offsets", () => {
    expect(clampLoop(-100, 7)).toBe(5);
    expect(clampLoop(-1000, 3)).toBe(2);
  });
});
