import { describe, expect, it } from "vitest";
import {
  INPUT_VARIATIONS_KEY,
  expandInputVariations,
  inputVariationLists,
} from "../../../comfyui/workflow-builder/input-variations.mjs";

describe("input-variations.mjs", () => {
  describe("INPUT_VARIATIONS_KEY", () => {
    it("names the block-level key the input YAML uses", () => {
      expect(INPUT_VARIATIONS_KEY).toBe("input-variations");
    });
  });

  describe("inputVariationLists", () => {
    it("returns an empty list for a block without the key", () => {
      expect(inputVariationLists({ inputs: ["a.jpg"] })).toEqual([]);
      expect(inputVariationLists({})).toEqual([]);
    });

    it("returns an empty list when the key carries no value", () => {
      expect(inputVariationLists({ [INPUT_VARIATIONS_KEY]: null })).toEqual([]);
    });

    it("returns an empty list for a null or undefined block", () => {
      expect(inputVariationLists(null)).toEqual([]);
      expect(inputVariationLists(undefined)).toEqual([]);
    });

    it("returns every variation's inputs list in YAML order", () => {
      const block = {
        [INPUT_VARIATIONS_KEY]: [
          { inputs: ["a.jpg"] },
          { inputs: ["b.jpg", "c.png"] },
          { inputs: ["d.webp"] },
        ],
      };
      expect(inputVariationLists(block)).toEqual([
        ["a.jpg"],
        ["b.jpg", "c.png"],
        ["d.webp"],
      ]);
    });
  });

  describe("expandInputVariations", () => {
    it("returns an empty list for an empty input", () => {
      expect(expandInputVariations([])).toEqual([]);
    });

    it("passes blocks without the key through untouched", () => {
      const plain = {
        "base-workflow": "a",
        prompts: [{ prompt: ["x"] }],
      };
      expect(expandInputVariations([plain])).toEqual([plain]);
    });

    it("passes a block whose key carries no value through", () => {
      const block = {
        [INPUT_VARIATIONS_KEY]: null,
        prompts: [{ prompt: ["x"] }],
      };
      expect(expandInputVariations([block])).toEqual([block]);
    });

    it("splits a block into one block per variation, in YAML order", () => {
      const expanded = expandInputVariations([
        {
          "base-workflow": "img2img",
          steps: 20,
          [INPUT_VARIATIONS_KEY]: [
            { inputs: ["a.jpg"] },
            { inputs: ["b.jpg", "c.png"] },
          ],
          prompts: [{ prompt: ["x"] }],
        },
      ]);
      expect(expanded).toEqual([
        {
          "base-workflow": "img2img",
          steps: 20,
          prompts: [{ prompt: ["x"] }],
          inputs: ["a.jpg"],
        },
        {
          "base-workflow": "img2img",
          steps: 20,
          prompts: [{ prompt: ["x"] }],
          inputs: ["b.jpg", "c.png"],
        },
      ]);
      // The key names the whole list, not the images one block runs with, so
      // it is dropped rather than left behind on any expanded block.
      for (const block of expanded) {
        expect(block).not.toHaveProperty(INPUT_VARIATIONS_KEY);
      }
    });

    it("keeps variations grouped where the block sat among plain blocks", () => {
      const expanded = expandInputVariations([
        { id: "plain-1" },
        {
          id: "varied",
          [INPUT_VARIATIONS_KEY]: [
            { inputs: ["a.jpg"] },
            { inputs: ["b.jpg"] },
          ],
        },
        { id: "plain-2" },
      ]);
      expect(expanded.map((block) => block.id)).toEqual([
        "plain-1",
        "varied",
        "varied",
        "plain-2",
      ]);
      expect(expanded[1].inputs).toEqual(["a.jpg"]);
      expect(expanded[2].inputs).toEqual(["b.jpg"]);
    });

    it("leaves the source blocks untouched", () => {
      const source = {
        steps: 4,
        [INPUT_VARIATIONS_KEY]: [{ inputs: ["a.jpg"] }],
      };
      const expanded = expandInputVariations([source]);
      expect(source).toHaveProperty(INPUT_VARIATIONS_KEY);
      expect(source).not.toHaveProperty("inputs");
      // The expanded block carries the variation's list as its own "inputs".
      expect(expanded).toHaveLength(1);
      expect(expanded[0].inputs).toEqual(["a.jpg"]);
    });

    it("passes an empty variation list through (validation rejects it upstream)", () => {
      // validateInputVariations in block-validators.mjs rejects an empty list
      // before expansion ever sees one through the pipeline; this documents
      // the function's own behaviour when called directly.
      const block = {
        [INPUT_VARIATIONS_KEY]: [],
        prompts: [{ prompt: ["x"] }],
      };
      expect(expandInputVariations([block])).toEqual([block]);
    });
  });
});
