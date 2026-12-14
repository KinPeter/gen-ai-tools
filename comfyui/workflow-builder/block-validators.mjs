// Block-level input YAML key rules, called only by validateJobData (the
// validation entry point in validation.mjs): keys validated on the block only,
// never re-validated per prompt by expandPrompts. Generic value-shape checks
// live in field-validators.mjs.

import { validateString } from "./field-validators.mjs";
import { INPUT_VARIATIONS_KEY } from "./input-variations.mjs";

// A ComfyUI LoadImage node takes a bare file name, because the image already
// sits in the server's input folder: a folder prefix or a URL never resolves
// and an extension is part of the name. Spaces inside a name ("my photo.jpg")
// are fine, a leading "." is not because it names a hidden file, not a name.
const INPUT_IMAGE_FILE_NAME = /^[^.\s/\\][^/\\]*\.[A-Za-z0-9]+$/;

/**
 * One "inputs" list: a non-empty list of bare file names. `context` is what the
 * error message shows — the whole block for the block's own list, the variation
 * entry for a variation list (validateInputVariations validates each entry's list
 * with this helper).
 */
export function validateImageFileNames(filenames, context) {
  if (!Array.isArray(filenames)) {
    throw new Error(
      `"inputs" must be a list of image file names: ${JSON.stringify(context)}`,
    );
  }
  if (filenames.length === 0) {
    throw new Error(
      `"inputs" must contain at least one image file name: ${JSON.stringify(context)}`,
    );
  }
  for (const image of filenames) {
    validateString(image, "inputs[]", false);
    if (!INPUT_IMAGE_FILE_NAME.test(image)) {
      throw new Error(
        `"inputs[]" must be a single file name with an extension, not a path or URL: ${JSON.stringify(image)}`,
      );
    }
  }
}

/**
 * Checks the block's own "inputs" list. An absent key, and a key with no value
 * in the YAML, are both not an error.
 */
export function validateInputImages(block) {
  if (block?.inputs == null) return;
  validateImageFileNames(block.inputs, block);
}

// An "input-variations" entry is a wrapper around one "inputs" list, so it has
// no settings of its own: a typo like "input", or an "inputs" list nested one
// level too deep, would otherwise build a workflow with no images in it.
const INPUT_VARIATION_ENTRY_KEYS = new Set(["inputs"]);

/**
 * Checks the block-level "input-variations" list — at least one entry, each a
 * `{ inputs: [...] }` object carrying the same file-name rules as the block's
 * own list. It stands in for "inputs", so a block carries one of the two keys,
 * never both.
 */
export function validateInputVariations(block) {
  const variations = block?.[INPUT_VARIATIONS_KEY];
  if (variations == null) return;

  if (block.inputs != null) {
    throw new Error(
      `"${INPUT_VARIATIONS_KEY}" and "inputs" are mutually exclusive: ${JSON.stringify(block)}`,
    );
  }
  if (!Array.isArray(variations)) {
    throw new Error(
      `"${INPUT_VARIATIONS_KEY}" must be a list of {inputs: [...]} objects: ${JSON.stringify(block)}`,
    );
  }
  if (variations.length === 0) {
    throw new Error(
      `"${INPUT_VARIATIONS_KEY}" must contain at least one "inputs" list: ${JSON.stringify(block)}`,
    );
  }

  for (const [index, variation] of variations.entries()) {
    if (
      typeof variation !== "object" ||
      variation == null ||
      Array.isArray(variation)
    ) {
      throw new Error(
        `Each "${INPUT_VARIATIONS_KEY}" entry must be a {inputs: [...]} object: ${JSON.stringify(variation)}`,
      );
    }
    for (const key of Object.keys(variation)) {
      if (!INPUT_VARIATION_ENTRY_KEYS.has(key)) {
        throw new Error(
          `Each "${INPUT_VARIATIONS_KEY}" entry takes only "inputs", got "${key}": ${JSON.stringify(variation)}`,
        );
      }
    }
    validateImageFileNames(variation.inputs, {
      index,
      inputs: variation.inputs,
    });
  }
}

// save-originals is a local job-flow flag: it never reaches the ComfyUI
// endpoint, it only keeps the PNG originals in the output folder when the
// COMFY_KEEP_ORIGINALS env var is false. Only "true" changes the flow, so
// any other value is a mistake and is rejected rather than silently ignored.
export function validateSaveOriginals(item) {
  if (item?.["save-originals"] == null) return;
  if (typeof item["save-originals"] !== "boolean") {
    throw new Error(
      `"save-originals" must be a boolean: ${JSON.stringify(item)}`,
    );
  }
}

// Block-level upscaler model filename: a bare non-empty string naming the
// safetensors file, validated on the block only, never re-validated per prompt.
export function validateUpscaler(item) {
  if (item?.upscaler == null) return;
  validateString(item.upscaler, "upscaler", false);
}
