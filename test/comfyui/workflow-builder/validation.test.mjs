import { describe, expect, it, vi } from "vitest";
import { validateJobData } from "../../../comfyui/workflow-builder/validation.mjs";
import {
  validateString,
  validateNumber,
  validatePromptArray,
  validateClipSkip,
  validateLoras,
  validateSeed,
  validateTries,
} from "../../../comfyui/workflow-builder/field-validators.mjs";
import {
  validateInputImages,
  validateInputVariations,
  validateSaveOriginals,
  validateUpscaler,
} from "../../../comfyui/workflow-builder/block-validators.mjs";

describe("validation.mjs", () => {
  describe("validateJobData", () => {
    it("allows null and non-array data", () => {
      expect(validateJobData(null)).toBeUndefined();
      expect(validateJobData({})).toBeUndefined();
      expect(validateJobData("string")).toBeUndefined();
    });

    it("allows valid array of items with prompts", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "a",
            "output-folder": "b",
            "filename-prefix": "c",
            prompts: [{ prompt: ["hello"] }],
          },
        ]),
      ).toBeUndefined();
      expect(validateJobData([])).toBeUndefined();
    });

    it("throws when item is missing prompts list", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "a",
            "output-folder": "b",
            "filename-prefix": "c",
          },
        ]),
      ).toThrow('"prompts"');
    });

    it("throws when item prompts is not an array", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "a",
            "output-folder": "b",
            "filename-prefix": "c",
            prompts: "not-an-array",
          },
        ]),
      ).toThrow('"prompts" must be a non-empty list');
    });

    it("throws when base-workflow is missing", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": 123,
            "output-folder": "out",
            "filename-prefix": "pfx",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"base-workflow" must be a non-empty string');
    });

    it("throws when output-folder is missing", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": 123,
            "filename-prefix": "pfx",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"output-folder"');
    });

    it("throws when filename-prefix is missing", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": 123,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"filename-prefix"');
    });

    it("does not throw when output-folder is undefined (missing)", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "output-folder" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("does not throw when output-folder is null", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": null,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "output-folder" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("does not throw when filename-prefix is undefined (missing)", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "filename-prefix" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("does not throw when filename-prefix is null", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": null,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "filename-prefix" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("allows valid base-workflow, output-folder, filename-prefix", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("throws when steps is not a number", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            steps: "abc",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"steps" must be a finite number');
    });

    it("allows valid steps", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            steps: 30,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("throws when cfg is not a number", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            cfg: "abc",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"cfg" must be a finite number');
    });

    it("allows valid cfg", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            cfg: 8,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("throws when sampler is present but not a string", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            sampler: 123,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"sampler" must be a non-empty string');
    });

    it("throws when sampler is empty string", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            sampler: "",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"sampler" must be a non-empty string');
    });

    it("throws when scheduler is present but not a string", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            scheduler: 123,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"scheduler" must be a non-empty string');
    });

    it("allows valid sampler string", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            sampler: "euler",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("allows valid scheduler string", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            scheduler: "normal",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("throws when size width is not a number", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            size: { width: "abc", height: 512 },
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"size.width" must be a finite number');
    });

    it("throws when size height is not a number", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            size: { width: 512, height: "abc" },
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"size.height" must be a finite number');
    });

    it("throws when size is not an object", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            size: [512, 512],
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"size" must be an object');
    });

    it("allows valid size", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            size: { width: 512, height: 512 },
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("throws when seed is present but not number or random", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            seed: "abc",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"seed" must be a finite number or "random"');
    });

    it("allows valid seed as number", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            seed: 123,
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("allows valid seed as random", () => {
      expect(
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            seed: "random",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toBeUndefined();
    });

    it("throws when loras is present but invalid (not array)", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            loras: "text",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"loras" must be a list');
    });

    it("throws when clip-skip is present but not a number", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            "clip-skip": "abc",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"clip-skip" must be a finite number');
    });

    it("throws when prompts array is empty", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            prompts: [],
          },
        ]),
      ).toThrow('"prompts" must be a non-empty list');
    });

    it("throws when negative-prompt is not an array", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "test",
            "output-folder": "out",
            "filename-prefix": "pfx",
            "negative-prompt": "not-an-array",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"negative-prompt" must be a list');
    });

    it("throws when base-workflow is not a string", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": 123,
            "output-folder": "out",
            "filename-prefix": "pfx",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"base-workflow" must be a non-empty string');
    });

    it("throws when base-workflow is empty string", () => {
      expect(() =>
        validateJobData([
          {
            "base-workflow": "",
            "output-folder": "out",
            "filename-prefix": "pfx",
            prompts: [{ prompt: ["a"] }],
          },
        ]),
      ).toThrow('"base-workflow" must be a non-empty string');
    });
  });

  describe("validatePromptArray", () => {
    it("allows missing field", () => {
      expect(validatePromptArray({}, "prompt", true)).toBeUndefined();
    });

    it("allows valid array of strings", () => {
      expect(
        validatePromptArray({ prompt: ["hello", "world"] }, "prompt"),
      ).toBeUndefined();
    });

    it("throws when field is not an array", () => {
      expect(() =>
        validatePromptArray({ prompt: "not-an-array" }, "prompt"),
      ).toThrow('"prompt" must be a list');
    });

    it("returns when isOptional=true and field is null", () => {
      expect(
        validatePromptArray({ prompt: null }, "prompt", true),
      ).toBeUndefined();
    });

    it("throws when isOptional=false and field is null", () => {
      expect(() =>
        validatePromptArray({ prompt: null }, "prompt", false),
      ).toThrow('"prompt" must be a list');
    });
  });

  describe("validateClipSkip", () => {
    it("allows missing field", () => {
      expect(validateClipSkip({ "clip-skip": null }, true)).toBeUndefined();
    });

    it("allows valid finite numbers", () => {
      expect(validateClipSkip({ "clip-skip": -1 })).toBeUndefined();
      expect(validateClipSkip({ "clip-skip": 0 })).toBeUndefined();
      expect(validateClipSkip({ "clip-skip": 2 })).toBeUndefined();
    });

    it("throws when clip-skip is not a number", () => {
      expect(() => validateClipSkip({ "clip-skip": "abc" })).toThrow(
        '"clip-skip" must be a finite number',
      );
    });

    it("throws when clip-skip is NaN or Infinity", () => {
      expect(() => validateClipSkip({ "clip-skip": NaN })).toThrow(
        '"clip-skip" must be a finite number',
      );
      expect(() => validateClipSkip({ "clip-skip": Infinity })).toThrow(
        '"clip-skip" must be a finite number',
      );
      expect(() => validateClipSkip({ "clip-skip": -Infinity })).toThrow(
        '"clip-skip" must be a finite number',
      );
    });

    it("returns when isOptional=true and value is null", () => {
      expect(validateClipSkip({ "clip-skip": null }, true)).toBeUndefined();
    });

    it("throws when isOptional=false and value is null", () => {
      expect(() => validateClipSkip({ "clip-skip": null }, false)).toThrow(
        '"clip-skip" must be a finite number',
      );
    });
  });

  describe("validateLoras", () => {
    it("allows missing field", () => {
      expect(validateLoras({ loras: null }, true)).toBeUndefined();
    });

    it("throws when loras is not an array", () => {
      expect(() => validateLoras({ loras: "text" })).toThrow(
        '"loras" must be a list',
      );
    });

    it("throws when loras is empty", () => {
      expect(() => validateLoras({ loras: [] })).toThrow(
        '"loras" must contain at least one entry',
      );
    });

    it("throws when loras entries are not objects", () => {
      expect(() => validateLoras({ loras: [42] })).toThrow(
        'Each "loras" entry must be a {name, strength} object',
      );
    });

    it("throws when lora name is not a non-empty string", () => {
      expect(() => validateLoras({ loras: [{ strength: 1 }] })).toThrow(
        '"loras[].name" must be a non-empty string',
      );
      expect(() =>
        validateLoras({ loras: [{ name: 123, strength: 1 }] }),
      ).toThrow('"loras[].name" must be a non-empty string');
    });

    it("throws when lora strength is not a finite number", () => {
      expect(() =>
        validateLoras({ loras: [{ name: "a.safetensors", strength: "0.5" }] }),
      ).toThrow('"loras[].strength" must be a finite number');
      expect(() =>
        validateLoras({
          loras: [{ name: "a.safetensors", strength: Infinity }],
        }),
      ).toThrow('"loras[].strength" must be a finite number');
    });

    it("allows valid lora entries", () => {
      expect(
        validateLoras({ loras: [{ name: "a.safetensors", strength: 0.5 }] }),
      ).toBeUndefined();
      expect(
        validateLoras({
          loras: [
            { name: "a.safetensors", strength: 0.5 },
            { name: "b.safetensors", strength: 1 },
          ],
        }),
      ).toBeUndefined();
    });

    it("returns when isOptional=true and loras is null", () => {
      expect(validateLoras({ loras: null }, true)).toBeUndefined();
    });

    it("throws when isOptional=false and loras is null", () => {
      expect(() => validateLoras({ loras: null }, false)).toThrow(
        '"loras" must be a list',
      );
    });
  });

  describe("validateInputImages", () => {
    it("allows a block without an inputs key", () => {
      expect(validateInputImages({})).toBeUndefined();
      expect(validateInputImages({ inputs: null })).toBeUndefined();
    });

    it("allows a list of image file names", () => {
      expect(validateInputImages({ inputs: ["a.jpg"] })).toBeUndefined();
      expect(
        validateInputImages({
          inputs: ["a.jpg", "my photo.PNG", "one-more.webp", "a.b.jpeg"],
        }),
      ).toBeUndefined();
    });

    it("throws when inputs is not a list", () => {
      for (const inputs of ["a.jpg", 2, { "a.jpg": 1 }]) {
        expect(() => validateInputImages({ inputs })).toThrow(
          '"inputs" must be a list of image file names',
        );
      }
    });

    it("throws when inputs is an empty list", () => {
      expect(() => validateInputImages({ inputs: [] })).toThrow(
        '"inputs" must contain at least one image file name',
      );
    });

    it("throws when an entry is not a non-empty string", () => {
      for (const entry of [42, "", null, undefined, ["a.jpg"]]) {
        expect(() => validateInputImages({ inputs: [entry] })).toThrow(
          '"inputs[]" must be a non-empty string',
        );
      }
    });

    it("throws when an entry has no extension", () => {
      for (const name of ["photo", "photo.", "a.jp g"]) {
        expect(() => validateInputImages({ inputs: [name] })).toThrow(
          '"inputs[]" must be a single file name with an extension',
        );
      }
    });

    it("throws when an entry names a path instead of a file", () => {
      const paths = [
        "sub/a.jpg",
        "./a.jpg",
        "../a.jpg",
        "/imgs/a.jpg",
        "C:\\imgs\\a.jpg",
        "..\\a.jpg",
        "a.jpg/",
      ];
      for (const name of paths) {
        expect(() => validateInputImages({ inputs: [name] })).toThrow(
          '"inputs[]" must be a single file name with an extension',
        );
      }
    });

    it("throws when an entry is a URL", () => {
      for (const name of [
        "https://x.com/a.jpg",
        "http://x/a.jpg",
        "//x/a.jpg",
        "a.jpg?v=1",
        "a.jpg#f",
      ]) {
        expect(() => validateInputImages({ inputs: [name] })).toThrow(
          '"inputs[]" must be a single file name with an extension',
        );
      }
    });

    it("throws when an entry is a hidden file name", () => {
      for (const name of [".hidden", ".", ".."]) {
        expect(() => validateInputImages({ inputs: [name] })).toThrow(
          '"inputs[]" must be a single file name with an extension',
        );
      }
    });

    it("throws when whitespace pads the file name", () => {
      for (const name of [" a.jpg", "a.jpg ", "\ta.jpg"]) {
        expect(() => validateInputImages({ inputs: [name] })).toThrow(
          '"inputs[]" must be a single file name with an extension',
        );
      }
    });

    it("checks the block-level key through validateJobData", () => {
      const block = {
        "base-workflow": "a",
        "output-folder": "b",
        "filename-prefix": "c",
        prompts: [{ prompt: ["x"] }],
      };
      expect(
        validateJobData([{ ...block, inputs: ["a.jpg", "b.png"] }]),
      ).toBeUndefined();
      expect(() => validateJobData([{ ...block, inputs: [] }])).toThrow(
        '"inputs" must contain at least one image file name',
      );
      expect(() =>
        validateJobData([{ ...block, inputs: ["sub/a.jpg", "b.jpg"] }]),
      ).toThrow('"inputs[]" must be a single file name with an extension');
    });

    it("runs validateInputImages while validating a block", () => {
      const block = {
        "base-workflow": "a",
        "output-folder": "b",
        "filename-prefix": "c",
        prompts: [{ prompt: ["x"] }],
      };
      // validateJobData calls validateInputImages through a local import
      // binding (block-validators.mjs), so no spy can watch the call: a
      // vi.spyOn on the module namespace records zero calls here, and
      // vi.mockSelf is absent from this Vitest build. The message text is
      // the observable proof, and it comes from the function itself instead
      // of being hard-coded. The second block is also invalid for clip-skip,
      // so reporting the inputs error first shows the inputs check ran during
      // that block's validation, while the first block without an inputs key
      // is accepted.
      function messageOf(run) {
        try {
          run();
          return "";
        } catch (err) {
          return err.message;
        }
      }
      const inputsError = messageOf(() =>
        validateInputImages({ inputs: ["sub/a.jpg", "b.jpg"] }),
      );
      expect(inputsError).toContain(
        '"inputs[]" must be a single file name with an extension',
      );
      expect(
        messageOf(() =>
          validateJobData([
            { ...block },
            {
              ...block,
              inputs: ["sub/a.jpg", "b.jpg"],
              "clip-skip": "2",
            },
          ]),
        ),
      ).toBe(inputsError);
    });
  });

  // block-validators.mjs tests live in this file, next to the validateJobData
  // tests that wire them up (the convention this suite set before the
  // validators were extracted into their own modules).
  describe("validateInputVariations", () => {
    it("allows a block without an input-variations key", () => {
      expect(validateInputVariations({})).toBeUndefined();
      expect(
        validateInputVariations({ "input-variations": null }),
      ).toBeUndefined();
    });

    it("allows a null or undefined block", () => {
      // The key read uses optional chaining, so a missing block is tolerated
      // the same way inputVariationLists tolerates one.
      expect(validateInputVariations(null)).toBeUndefined();
      expect(validateInputVariations(undefined)).toBeUndefined();
    });

    it("rejects a block carrying both inputs and input-variations", () => {
      expect(() =>
        validateInputVariations({
          inputs: ["a.jpg"],
          "input-variations": [{ inputs: ["b.jpg"] }],
        }),
      ).toThrow('"input-variations" and "inputs" are mutually exclusive');
    });

    it("treats a null inputs key as absent next to input-variations", () => {
      // "inputs" with no value in the YAML is not an error, so it does not
      // make the two keys collide.
      expect(
        validateInputVariations({
          inputs: null,
          "input-variations": [{ inputs: ["a.jpg"] }],
        }),
      ).toBeUndefined();
    });

    it("rejects a key whose value is not a list", () => {
      for (const value of ["a.jpg", 2, { inputs: ["a.jpg"] }]) {
        expect(() =>
          validateInputVariations({ "input-variations": value }),
        ).toThrow(
          '"input-variations" must be a list of {inputs: [...]} objects',
        );
      }
    });

    it("rejects an empty variation list", () => {
      expect(() => validateInputVariations({ "input-variations": [] })).toThrow(
        '"input-variations" must contain at least one "inputs" list',
      );
    });

    it("rejects entries that are not objects", () => {
      for (const entry of ["a.jpg", 42, null, [["a.jpg"]]]) {
        expect(() =>
          validateInputVariations({ "input-variations": [entry] }),
        ).toThrow(
          'Each "input-variations" entry must be a {inputs: [...]} object',
        );
      }
    });

    it("rejects an entry that carries keys other than inputs", () => {
      // A typo like "input", or a settings key, would otherwise build a
      // workflow with no images in it.
      for (const entry of [
        { input: ["a.jpg"] },
        { inputs: ["a.jpg"], steps: 4 },
        { inputs: ["a.jpg"], "input-variations": [] },
      ]) {
        expect(() =>
          validateInputVariations({ "input-variations": [entry] }),
        ).toThrow('Each "input-variations" entry takes only "inputs"');
      }
    });

    it("rejects an entry whose inputs list is missing or not a list", () => {
      for (const entry of [
        {},
        { inputs: null },
        { inputs: "a.jpg" },
        { inputs: { inputs: ["a.jpg"] } },
      ]) {
        expect(() =>
          validateInputVariations({ "input-variations": [entry] }),
        ).toThrow('"inputs" must be a list of image file names');
      }
    });

    it("rejects an entry whose inputs list is empty", () => {
      expect(() =>
        validateInputVariations({ "input-variations": [{ inputs: [] }] }),
      ).toThrow('"inputs" must contain at least one image file name');
    });

    it("applies the block's file-name rules to every entry's list", () => {
      for (const inputs of [
        ["sub/a.jpg"],
        ["https://x.com/a.jpg"],
        ["photo"],
        [".hidden"],
      ]) {
        expect(() =>
          validateInputVariations({ "input-variations": [{ inputs }] }),
        ).toThrow('"inputs[]" must be a single file name with an extension');
      }
      for (const inputs of [[42], [""], [null]]) {
        expect(() =>
          validateInputVariations({ "input-variations": [{ inputs }] }),
        ).toThrow('"inputs[]" must be a non-empty string');
      }
    });

    it("reports which entry failed through the error context", () => {
      // The list-shape errors carry the entry's index and list, so a failure
      // in the second entry says which one failed.
      expect(() =>
        validateInputVariations({
          "input-variations": [{ inputs: ["ok.jpg"] }, { inputs: [] }],
        }),
      ).toThrow('"index":1');
    });

    it("allows valid variation lists", () => {
      expect(
        validateInputVariations({
          "input-variations": [
            { inputs: ["a.jpg"] },
            { inputs: ["my photo.PNG", "b.webp", "c.jpeg"] },
          ],
        }),
      ).toBeUndefined();
    });

    it("checks the block-level key through validateJobData", () => {
      const block = {
        "base-workflow": "a",
        "output-folder": "b",
        "filename-prefix": "c",
        prompts: [{ prompt: ["x"] }],
      };
      expect(
        validateJobData([
          {
            ...block,
            "input-variations": [{ inputs: ["a.jpg"] }, { inputs: ["b.jpg"] }],
          },
        ]),
      ).toBeUndefined();
      expect(() =>
        validateJobData([
          {
            ...block,
            inputs: ["a.jpg"],
            "input-variations": [{ inputs: ["b.jpg"] }],
          },
        ]),
      ).toThrow('"input-variations" and "inputs" are mutually exclusive');
      expect(() =>
        validateJobData([{ ...block, "input-variations": [] }]),
      ).toThrow('"input-variations" must contain at least one "inputs" list');
      expect(() =>
        validateJobData([
          { ...block, "input-variations": [{ inputs: ["sub/a.jpg"] }] },
        ]),
      ).toThrow('"inputs[]" must be a single file name with an extension');
    });
  });

  describe("validateSaveOriginals", () => {
    it("allows a block without a save-originals key", () => {
      expect(validateSaveOriginals({})).toBeUndefined();
      expect(validateSaveOriginals({ "save-originals": null })).toBeUndefined();
    });

    it("allows booleans", () => {
      expect(validateSaveOriginals({ "save-originals": true })).toBeUndefined();
      expect(
        validateSaveOriginals({ "save-originals": false }),
      ).toBeUndefined();
    });

    it("throws for a value that is not a boolean", () => {
      // "yes"/"on" are strings in YAML, 1 is a number, and "true" is a string.
      for (const value of ["yes", "on", "true", "1", 1, 0, [], {}]) {
        expect(() =>
          validateSaveOriginals({ "save-originals": value }),
        ).toThrow('"save-originals" must be a boolean');
      }
    });

    it("checks the block-level key through validateJobData", () => {
      const block = {
        "base-workflow": "a",
        "output-folder": "b",
        "filename-prefix": "c",
        prompts: [{ prompt: ["x"] }],
      };
      expect(
        validateJobData([{ ...block, "save-originals": true }]),
      ).toBeUndefined();
      expect(
        validateJobData([{ ...block, "save-originals": false }]),
      ).toBeUndefined();
      expect(() =>
        validateJobData([{ ...block, "save-originals": "yes" }]),
      ).toThrow('"save-originals" must be a boolean');
    });
  });

  describe("validateUpscaler", () => {
    it("allows a block without an upscaler key", () => {
      expect(validateUpscaler({})).toBeUndefined();
      expect(validateUpscaler({ upscaler: null })).toBeUndefined();
    });

    it("allows a non-empty string", () => {
      expect(
        validateUpscaler({ upscaler: "4x-upscaler.safetensors" }),
      ).toBeUndefined();
    });

    it("throws for a value that is not a non-empty string", () => {
      for (const value of ["", 42, 3.14, true, [], {}]) {
        expect(() => validateUpscaler({ upscaler: value })).toThrow(
          '"upscaler" must be a non-empty string',
        );
      }
    });

    it("checks the block-level key through validateJobData", () => {
      const block = {
        "base-workflow": "a",
        "output-folder": "b",
        "filename-prefix": "c",
        prompts: [{ prompt: ["x"] }],
      };
      expect(
        validateJobData([{ ...block, upscaler: "4x-upscaler.safetensors" }]),
      ).toBeUndefined();
      expect(() => validateJobData([{ ...block, upscaler: 42 }])).toThrow(
        '"upscaler" must be a non-empty string',
      );
    });
  });

  describe("validateString isOptional", () => {
    it("returns when value is undefined and isOptional=true", () => {
      expect(validateString(undefined, "output-folder", true)).toBeUndefined();
      expect(
        validateString(undefined, "filename-prefix", true),
      ).toBeUndefined();
      expect(validateString(undefined, "sampler", true)).toBeUndefined();
      expect(validateString(undefined, "scheduler", true)).toBeUndefined();
    });

    it("throws when value is undefined and isOptional=false", () => {
      expect(() => validateString(undefined, "base-workflow", false)).toThrow(
        '"base-workflow" must be a non-empty string',
      );
    });

    it("throws when value is non-null but invalid string", () => {
      expect(() => validateString(123, "output-folder", true)).toThrow(
        '"output-folder" must be a non-empty string',
      );
      expect(() => validateString("", "filename-prefix", true)).toThrow(
        '"filename-prefix" must be a non-empty string',
      );
    });

    it("returns when value is null and isOptional=true", () => {
      expect(validateString(null, "output-folder", true)).toBeUndefined();
      expect(validateString(null, "filename-prefix", true)).toBeUndefined();
    });

    it("throws when value is null and isOptional=false", () => {
      expect(() => validateString(null, "base-workflow", false)).toThrow(
        '"base-workflow" must be a non-empty string',
      );
    });

    it("does not throw when value is null, isOptional=true, and warn=true", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(validateString(null, "output-folder", true, true)).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "output-folder" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("does not warn when value is null, isOptional=true, and warn=false", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(
        validateString(undefined, "output-folder", true, false),
      ).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it("does not warn when value is empty string, isOptional=true, and warn=true", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(() => validateString("", "output-folder", true, true)).toThrow(
        '"output-folder" must be a non-empty string',
      );
      expect(console.warn).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it("does not warn when value is a valid string", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(
        validateString("my-folder", "output-folder", true, true),
      ).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe("validateNumber isOptional", () => {
    it("returns when value is undefined and isOptional=true", () => {
      expect(validateNumber(undefined, "steps", true)).toBeUndefined();
      expect(validateNumber(undefined, "cfg", true)).toBeUndefined();
    });

    it("throws when value is undefined and isOptional=false", () => {
      expect(() => validateNumber(undefined, "steps", false)).toThrow(
        '"steps" must be a finite number',
      );
    });

    it("throws when value is non-null but not a finite number", () => {
      expect(() => validateNumber("abc", "steps", true)).toThrow(
        '"steps" must be a finite number',
      );
      expect(() => validateNumber(NaN, "steps", true)).toThrow(
        '"steps" must be a finite number',
      );
      expect(() => validateNumber(Infinity, "steps", true)).toThrow(
        '"steps" must be a finite number',
      );
    });

    it("returns when value is null and isOptional=true", () => {
      expect(validateNumber(null, "steps", true)).toBeUndefined();
    });

    it("does not throw when value is undefined, isOptional=true, and warn=true", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(validateNumber(undefined, "steps", true, true)).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "steps" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("does not warn when value is undefined, isOptional=true, and warn=false", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(validateNumber(undefined, "steps", true, false)).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it("does not warn when value is a valid finite number", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(validateNumber(30, "steps", true, true)).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it("does not throw when value is null, isOptional=true, and warn=true", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(validateNumber(null, "steps", true, true)).toBeUndefined();
      expect(console.warn).toHaveBeenCalledWith(
        'WARNING: "steps" is not specified, going with defaults, but should be specified.',
      );
      warnSpy.mockRestore();
    });

    it("does not warn when value is zero, isOptional=true, and warn=true", () => {
      const warnSpy = vi.spyOn(console, "warn").mockReturnThis();
      expect(validateNumber(0, "steps", true, true)).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe("validateSeed", () => {
    it("allows finite numbers", () => {
      expect(validateSeed(0)).toBeUndefined();
      expect(validateSeed(-1)).toBeUndefined();
      expect(validateSeed(1e10)).toBeUndefined();
    });

    it("allows random string", () => {
      expect(validateSeed("random")).toBeUndefined();
    });

    it("throws when not a number and not random", () => {
      expect(() => validateSeed("abc")).toThrow(
        '"seed" must be a finite number or "random"',
      );
      expect(() => validateSeed(true)).toThrow(
        '"seed" must be a finite number or "random"',
      );
      expect(() => validateSeed(null, false)).toThrow(
        '"seed" must be a finite number or "random"',
      );
    });

    it("throws when seed is NaN", () => {
      expect(() => validateSeed(NaN)).toThrow(
        '"seed" must be a finite number or "random"',
      );
    });

    it("throws when seed is Infinity", () => {
      expect(() => validateSeed(Infinity)).toThrow(
        '"seed" must be a finite number or "random"',
      );
    });

    it("returns when isOptional=true and value is undefined", () => {
      expect(validateSeed(undefined, true)).toBeUndefined();
    });

    it("returns when isOptional=true and value is null", () => {
      expect(validateSeed(null, true)).toBeUndefined();
    });

    it("throws when isOptional=false and value is undefined", () => {
      expect(() => validateSeed(undefined, false)).toThrow(
        '"seed" must be a finite number or "random"',
      );
    });
  });

  describe("validateTries", () => {
    it("allows integer >= 1", () => {
      expect(validateTries(1)).toBeUndefined();
      expect(validateTries(2)).toBeUndefined();
      expect(validateTries(100)).toBeUndefined();
    });

    it("throws when tries is not an integer", () => {
      expect(() => validateTries(1.5)).toThrow(
        '"tries" must be an integer >= 1',
      );
    });

    it("throws when tries is less than 1", () => {
      expect(() => validateTries(0)).toThrow('"tries" must be an integer >= 1');
      expect(() => validateTries(-1)).toThrow(
        '"tries" must be an integer >= 1',
      );
    });

    it("returns when isOptional=true and value is undefined", () => {
      expect(validateTries(undefined, true)).toBeUndefined();
    });

    it("returns when isOptional=true and value is null", () => {
      expect(validateTries(null, true)).toBeUndefined();
    });

    it("throws when isOptional=false and value is undefined", () => {
      expect(() => validateTries(undefined, false)).toThrow(
        '"tries" must be an integer >= 1',
      );
    });

    it("returns by default (isOptional flipped to true) when value is undefined", () => {
      expect(validateTries(undefined)).toBeUndefined();
    });

    it("returns by default (isOptional flipped to true) when value is null", () => {
      expect(validateTries(null)).toBeUndefined();
    });
  });

  // ---- Tests for flipped default isOptional across all validators ----

  describe("validateSeed default isOptional", () => {
    it("returns when value is undefined (no args)", () => {
      expect(validateSeed()).toBeUndefined();
    });

    it("returns when value is null (no args)", () => {
      expect(validateSeed(null)).toBeUndefined();
    });

    it("throws when isOptional explicitly false", () => {
      expect(() => validateSeed(null, false)).toThrow(
        '"seed" must be a finite number or "random"',
      );
    });
  });

  describe("validatePromptArray default isOptional", () => {
    it("returns when field is null (no isOptional arg)", () => {
      expect(validatePromptArray({ prompt: null }, "prompt")).toBeUndefined();
    });

    it("returns when field is missing (no isOptional arg)", () => {
      expect(validatePromptArray({}, "prompt")).toBeUndefined();
    });

    it("throws when isOptional explicitly false and field is null", () => {
      expect(() =>
        validatePromptArray({ prompt: null }, "prompt", false),
      ).toThrow('"prompt" must be a list');
    });
  });

  describe("validateClipSkip default isOptional", () => {
    it("returns when value is null (no isOptional arg)", () => {
      expect(validateClipSkip({ "clip-skip": null })).toBeUndefined();
    });

    it("throws when isOptional explicitly false and value is null", () => {
      expect(() => validateClipSkip({ "clip-skip": null }, false)).toThrow(
        '"clip-skip" must be a finite number',
      );
    });
  });

  describe("validateLoras default isOptional", () => {
    it("returns when loras is null (no isOptional arg)", () => {
      expect(validateLoras({ loras: null })).toBeUndefined();
    });

    it("throws when isOptional explicitly false and loras is null", () => {
      expect(() => validateLoras({ loras: null }, false)).toThrow(
        '"loras" must be a list',
      );
    });
  });
});
