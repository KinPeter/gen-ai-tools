// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import {
  ExitIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "../../dist-browser/src/components/icons";

// --- Lifecycle ---

afterEach(() => cleanup());

// --- Behavior ---

describe("icons", () => {
  describe("ExitIcon", () => {
    it("renders an SVG element", () => {
      const { container } = render(<ExitIcon />);
      const svg = container.querySelector("svg");
      expect(svg).toBeTruthy();
      expect(svg.tagName).toBe("svg");
    });
  });

  describe("ChevronLeftIcon", () => {
    it("renders an SVG element", () => {
      const { container } = render(<ChevronLeftIcon />);
      expect(container.querySelector("svg")).toBeTruthy();
    });
  });

  describe("ChevronRightIcon", () => {
    it("renders an SVG element", () => {
      const { container } = render(<ChevronRightIcon />);
      expect(container.querySelector("svg")).toBeTruthy();
    });
  });
});
