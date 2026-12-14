import { describe, expect, it } from "vitest";
import {
  expandPrompts,
  expandBraceVariants,
  normalizeJoinedPrompt,
} from "../../../comfyui/workflow-builder/prompts.mjs";

describe("prompts.mjs", () => {
  describe("expandPrompts", () => {
    it("returns empty array for empty input", () => {
      expect(expandPrompts([])).toEqual([]);
    });

    it("throws when item is missing prompts", () => {
      expect(() => expandPrompts([{ foo: "bar" }])).toThrow('"prompts" list');
    });

    it("throws when prompts is not an array", () => {
      expect(() => expandPrompts([{ prompts: "not-an-array" }])).toThrow(
        '"prompts" list',
      );
    });

    it("expands multiple prompt entries", () => {
      const result = expandPrompts([
        {
          prompts: [{ prompt: ["a"] }, { prompt: ["b"] }],
        },
      ]);
      expect(result).toHaveLength(2);
      expect(result[0].prompt).toEqual(["a"]);
      expect(result[1].prompt).toEqual(["b"]);
    });

    it("inherits parent-level fields into prompt entries", () => {
      const result = expandPrompts([
        {
          prompts: [{ prompt: ["a"] }],
          "base-workflow": "test",
          steps: 10,
        },
      ]);
      expect(result[0]["base-workflow"]).toBe("test");
      expect(result[0].steps).toBe(10);
      expect(result[0].prompt).toEqual(["a"]);
    });

    it("entry-level fields override parent-level fields", () => {
      const result = expandPrompts([
        {
          prompts: [{ prompt: ["a"], steps: 20 }],
          "base-workflow": "test",
          steps: 10,
        },
      ]);
      expect(result[0].steps).toBe(20);
    });

    it("validates prompt is a list", () => {
      expect(() =>
        expandPrompts([{ prompts: [{ prompt: "not-an-array" }] }]),
      ).toThrow('"prompt" must be a list');
    });

    it("validates negative-prompt is a list", () => {
      expect(() =>
        expandPrompts([{ prompts: [{ "negative-prompt": "not-an-array" }] }]),
      ).toThrow('"negative-prompt" must be a list');
    });

    // expandPrompts revalidates the merged per-prompt values through the
    // shared field validators, so an invalid value fails on the block level
    // and on the prompt entry alike.
    it("revalidates clip-skip on the merged block and entry values", () => {
      expect(() =>
        expandPrompts([{ prompts: [{ prompt: ["x"], "clip-skip": "2" }] }]),
      ).toThrow('"clip-skip" must be a finite number');
      expect(() =>
        expandPrompts([{ "clip-skip": "2", prompts: [{ prompt: ["x"] }] }]),
      ).toThrow('"clip-skip" must be a finite number');
    });

    it("revalidates loras on the merged block and entry values", () => {
      expect(() =>
        expandPrompts([{ prompts: [{ prompt: ["x"], loras: [] }] }]),
      ).toThrow('"loras" must contain at least one entry');
      expect(() =>
        expandPrompts([{ prompts: [{ prompt: ["x"], loras: "detail" }] }]),
      ).toThrow('"loras" must be a list');
      expect(() =>
        expandPrompts([{ loras: [], prompts: [{ prompt: ["x"] }] }]),
      ).toThrow('"loras" must contain at least one entry');
    });

    it("revalidates tries and seed on the merged block and entry values", () => {
      expect(() =>
        expandPrompts([{ prompts: [{ prompt: ["x"], tries: 0 }] }]),
      ).toThrow('"tries" must be an integer >= 1');
      expect(() =>
        expandPrompts([{ tries: 1.5, prompts: [{ prompt: ["x"] }] }]),
      ).toThrow('"tries" must be an integer >= 1');
      expect(() =>
        expandPrompts([{ prompts: [{ prompt: ["x"], seed: "abc" }] }]),
      ).toThrow('"seed" must be a finite number or "random"');
    });

    it("keeps valid per-prompt overrides", () => {
      const result = expandPrompts([
        {
          prompts: [
            {
              prompt: ["x"],
              "clip-skip": 2,
              loras: [{ name: "detail.safetensors", strength: 0.5 }],
              tries: 2,
              seed: 7,
            },
          ],
        },
      ]);
      expect(result).toHaveLength(1);
      expect(result[0]["clip-skip"]).toBe(2);
      expect(result[0].loras).toEqual([
        { name: "detail.safetensors", strength: 0.5 },
      ]);
      expect(result[0].tries).toBe(2);
      expect(result[0].seed).toBe(7);
    });

    it("expands an input-variations block into one item per variation", () => {
      const result = expandPrompts([
        {
          "base-workflow": "img2img",
          steps: 20,
          "input-variations": [
            { inputs: ["a.jpg"] },
            { inputs: ["b.jpg", "c.png"] },
          ],
          prompts: [{ prompt: ["x"] }],
        },
      ]);
      expect(result).toHaveLength(2);
      expect(result[0].inputs).toEqual(["a.jpg"]);
      expect(result[1].inputs).toEqual(["b.jpg", "c.png"]);
      // The key names the whole list, not the images one block runs with, so
      // it never reaches a built item; the block's other settings ride along.
      for (const item of result) {
        expect(item).not.toHaveProperty("input-variations");
        expect(item["base-workflow"]).toBe("img2img");
        expect(item.steps).toBe(20);
      }
    });

    it("keeps variations the outer loop across prompt entries", () => {
      const result = expandPrompts([
        {
          "input-variations": [{ inputs: ["a.jpg"] }, { inputs: ["b.jpg"] }],
          prompts: [{ prompt: ["first"] }, { prompt: ["second"] }],
        },
      ]);
      // Variation 1's prompt entries all come before variation 2's.
      expect(result.map((item) => item.prompt)).toEqual([
        ["first"],
        ["second"],
        ["first"],
        ["second"],
      ]);
      expect(result.map((item) => item.inputs)).toEqual([
        ["a.jpg"],
        ["a.jpg"],
        ["b.jpg"],
        ["b.jpg"],
      ]);
    });

    it("expands brace variants inside every variation", () => {
      const result = expandPrompts([
        {
          "input-variations": [{ inputs: ["a.jpg"] }, { inputs: ["b.jpg"] }],
          prompts: [{ prompt: ["{red, blue} ball"] }],
        },
      ]);
      expect(result).toHaveLength(4);
      expect(result.map((item) => item.prompt)).toEqual([
        ["red ball"],
        ["blue ball"],
        ["red ball"],
        ["blue ball"],
      ]);
    });

    it("never validates a per-prompt input-variations key", () => {
      // Like the other block-level keys, a per-prompt entry merges over the
      // block's and is never validated; the key is not an override either.
      const result = expandPrompts([
        { prompts: [{ prompt: ["x"], "input-variations": "garbage" }] },
      ]);
      expect(result).toHaveLength(1);
      expect(result[0]["input-variations"]).toBe("garbage");
    });

    it("lets a per-prompt inputs entry override a variation's list", () => {
      const result = expandPrompts([
        {
          "input-variations": [{ inputs: ["a.jpg"] }, { inputs: ["b.jpg"] }],
          prompts: [{ prompt: ["x"], inputs: ["override.jpg"] }],
        },
      ]);
      // The per-prompt entry merges over the variation's list, so every
      // variation's item carries the override instead.
      expect(result).toHaveLength(2);
      expect(result[0].inputs).toEqual(["override.jpg"]);
      expect(result[1].inputs).toEqual(["override.jpg"]);
    });
  });

  describe("expandBraceVariants", () => {
    it("returns single variant when no brace groups", () => {
      const result = expandBraceVariants({ prompt: ["hello world"] });
      expect(result).toEqual([{ prompt: ["hello world"] }]);
    });

    it("expands single brace group: 2 options", () => {
      const result = expandBraceVariants({ prompt: ["{red, blue} ball"] });
      expect(result).toHaveLength(2);
      expect(result[0].prompt).toEqual(["red ball"]);
      expect(result[1].prompt).toEqual(["blue ball"]);
    });

    it("expands multi-group brace: cartesian product", () => {
      const result = expandBraceVariants({
        prompt: ["{red, blue} {ball, cube}"],
      });
      expect(result).toHaveLength(4);
      expect(result[0].prompt).toEqual(["red ball"]);
      expect(result[1].prompt).toEqual(["red cube"]);
      expect(result[2].prompt).toEqual(["blue ball"]);
      expect(result[3].prompt).toEqual(["blue cube"]);
    });

    it("handles unbalanced braces gracefully", () => {
      const result = expandBraceVariants({ prompt: ["literal {unbalanced"] });
      expect(result).toHaveLength(1);
      expect(result[0].prompt).toEqual(["literal {unbalanced"]);
    });

    it("deletes fixed seed when multiple brace variants produced", () => {
      const result = expandBraceVariants({
        prompt: ["{red, blue} ball"],
        seed: 123,
      });
      expect(result).toHaveLength(2);
      expect(result[0].seed).toBeUndefined();
      expect(result[1].seed).toBeUndefined();
    });

    it("keeps seed when only one variant", () => {
      const result = expandBraceVariants({
        prompt: ["no braces"],
        seed: 123,
      });
      expect(result).toHaveLength(1);
      expect(result[0].seed).toBe(123);
    });

    it("handles mixed text with and without braces", () => {
      const result = expandBraceVariants({
        prompt: ["base", "{red, blue} {hat, scarf}"],
      });
      expect(result).toHaveLength(4);
      expect(result[0].prompt).toEqual(["base", "red hat"]);
      expect(result[1].prompt).toEqual(["base", "red scarf"]);
      expect(result[2].prompt).toEqual(["base", "blue hat"]);
      expect(result[3].prompt).toEqual(["base", "blue scarf"]);
    });

    it("handles braces in only one prompt part", () => {
      const result = expandBraceVariants({
        prompt: ["always this", "{red, blue}"],
      });
      expect(result).toHaveLength(2);
      expect(result[0].prompt).toEqual(["always this", "red"]);
      expect(result[1].prompt).toEqual(["always this", "blue"]);
    });

    it("handles empty brace group options", () => {
      const result = expandBraceVariants({ prompt: ["{,}"] });
      expect(result).toHaveLength(2);
      expect(result[0].prompt).toEqual([""]);
      expect(result[1].prompt).toEqual([""]);
    });

    it("handles nested brace syntax literally (not recursive)", () => {
      // The regex \{([^{}]*)\} matches the inner {c, d} (not the outer {b, {c, d}}
      // because [^{}]* can't cross brace boundaries).
      const result = expandBraceVariants({ prompt: ["a {b, {c, d}} e"] });
      expect(result).toHaveLength(2);
      expect(result[0].prompt).toEqual(["a {b, c} e"]);
      expect(result[1].prompt).toEqual(["a {b, d} e"]);
    });

    it("preserves non-prompt fields across variants", () => {
      const result = expandBraceVariants({
        prompt: ["{red, blue}"],
        steps: 20,
        "base-workflow": "test",
      });
      expect(result).toHaveLength(2);
      expect(result[0].steps).toBe(20);
      expect(result[0]["base-workflow"]).toBe("test");
      expect(result[1].steps).toBe(20);
      expect(result[1]["base-workflow"]).toBe("test");
    });
  });

  describe("normalizeJoinedPrompt", () => {
    it("collapses '.,' into a space (dusk., next)", () => {
      expect(normalizeJoinedPrompt("dusk., A cracked bridge")).toBe(
        "dusk. A cracked bridge",
      );
    });

    it("collapses '!,' into a space", () => {
      expect(normalizeJoinedPrompt("sun set!, no banners.")).toBe(
        "sun set! no banners.",
      );
    });

    it("collapses '??,' into a space", () => {
      expect(normalizeJoinedPrompt("...??, What is left?")).toBe(
        "...?? What is left?",
      );
    });

    it("collapses '.!,' using the trailing punctuation", () => {
      expect(normalizeJoinedPrompt("dusk.!, next")).toBe("dusk.! next");
    });

    it("leaves normal comma lists untouched", () => {
      const list = "glossy, warm colors, 1girl, rover";
      expect(normalizeJoinedPrompt(list)).toBe(list);
    });

    it("leaves decimals/initials with a lowercase preceding letter untouched", () => {
      expect(normalizeJoinedPrompt("a.b, c")).toBe("a.b, c");
    });

    it("is a no-op for strings without sentence punctuation", () => {
      const text = "some plain text, here";
      expect(normalizeJoinedPrompt(text)).toBe(text);
    });

    it("returns an empty string for empty input", () => {
      expect(normalizeJoinedPrompt("")).toBe("");
    });
  });
});
