import {
  validateNumber,
  validateString,
  validateSeed,
  validateTries,
  validatePromptArray,
  validateClipSkip,
  validateLoras,
} from "./field-validators.mjs";
import {
  validateInputImages,
  validateInputVariations,
  validateSaveOriginals,
  validateUpscaler,
} from "./block-validators.mjs";

// The single entry point for input YAML validation: every block rule runs
// here, so callers beyond loadWorkflows (the tools-hub validate-yaml endpoint)
// get the full rule set. New block-level keys belong in this loop.

export function validateJobData(data) {
  if (data == null) return;
  if (!Array.isArray(data)) return;

  for (const item of data) {
    // Mandatory fields.
    validateString(item["base-workflow"], "base-workflow", false);
    if (!Array.isArray(item?.prompts) || item.prompts.length === 0) {
      throw new Error(
        `"prompts" must be a non-empty list: ${JSON.stringify(item)}`,
      );
    }

    // Optional fields — use validateString for string fields.
    validateString(item["output-folder"], "output-folder", undefined, true);
    validateString(item["filename-prefix"], "filename-prefix", undefined, true);

    validateNumber(item.steps, "steps");
    validateNumber(item.cfg, "cfg");

    validateString(item.sampler, "sampler");
    validateString(item.scheduler, "scheduler");
    validateSeed(item.seed);
    validateTries(item.tries);

    // Optional complex fields.
    validateLoras(item);
    validateInputImages(item);
    validateInputVariations(item);
    validateSaveOriginals(item);
    validateClipSkip(item);
    validateUpscaler(item);
    validatePromptArray(item, "prompt");
    validatePromptArray(item, "negative-prompt");

    // size validation (object type, validate if present).
    if (item?.size != null) {
      if (
        typeof item.size !== "object" ||
        item.size == null ||
        Array.isArray(item.size)
      ) {
        throw new Error(
          `"size" must be an object with "width" and "height": ${JSON.stringify(
            item,
          )}`,
        );
      }
      if (item.size.width != null)
        validateNumber(item.size.width, "size.width");
      if (item.size.height != null)
        validateNumber(item.size.height, "size.height");
    }
  }
}
