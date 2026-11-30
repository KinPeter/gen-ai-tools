// ---- helpers ----

export function validateNumber(
  value,
  fieldName,
  isOptional = true,
  warn = false,
) {
  if (isOptional && value == null) {
    if (warn) {
      console.warn(
        `WARNING: "${fieldName}" is not specified, going with defaults, but should be specified.`,
      );
    }
    return;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(
      `"${fieldName}" must be a finite number: ${JSON.stringify(value)}`,
    );
  }
}

export function validateString(
  value,
  fieldName,
  isOptional = true,
  warn = false,
) {
  if (isOptional && value == null) {
    if (warn) {
      console.warn(
        `WARNING: "${fieldName}" is not specified, going with defaults, but should be specified.`,
      );
    }
    return;
  }
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(
      `"${fieldName}" must be a non-empty string: ${JSON.stringify(value)}`,
    );
  }
}

export function validateSeed(value, isOptional = true) {
  if (isOptional && value == null) return;
  if (
    (typeof value === "number" && !Number.isFinite(value)) ||
    (typeof value !== "number" && value !== "random")
  ) {
    throw new Error(
      `"seed" must be a finite number or "random": ${JSON.stringify(value)}`,
    );
  }
}

export function validateTries(value, isOptional = true) {
  if (isOptional && value == null) return;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(
      `"tries" must be an integer >= 1: ${JSON.stringify(value)}`,
    );
  }
}

// ---- public API ----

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

export function validatePromptArray(effective, fieldName, isOptional = true) {
  if (isOptional && effective[fieldName] == null) return;
  if (!Array.isArray(effective[fieldName])) {
    throw new Error(
      `"${fieldName}" must be a list of strings: ${JSON.stringify(effective)}`,
    );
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

export function validateClipSkip(effective, isOptional = true) {
  if (isOptional && effective["clip-skip"] == null) return;
  if (
    typeof effective["clip-skip"] !== "number" ||
    !Number.isFinite(effective["clip-skip"])
  ) {
    throw new Error(
      `"clip-skip" must be a finite number: ${JSON.stringify(effective)}`,
    );
  }
}

export function validateLoras(effective, isOptional = true) {
  if (isOptional && effective.loras == null) return;
  if (!Array.isArray(effective.loras)) {
    throw new Error(
      `"loras" must be a list of {name, strength} objects: ${JSON.stringify(effective)}`,
    );
  }
  if (effective.loras.length === 0) {
    throw new Error(
      `"loras" must contain at least one entry: ${JSON.stringify(effective)}`,
    );
  }
  for (const lora of effective.loras) {
    if (typeof lora !== "object" || lora == null || Array.isArray(lora)) {
      throw new Error(
        `Each "loras" entry must be a {name, strength} object: ${JSON.stringify(lora)}`,
      );
    }
    if (typeof lora.name !== "string" || lora.name.length === 0) {
      throw new Error(
        `"loras[].name" must be a non-empty string: ${JSON.stringify(lora)}`,
      );
    }
    if (typeof lora.strength !== "number" || !Number.isFinite(lora.strength)) {
      throw new Error(
        `"loras[].strength" must be a finite number: ${JSON.stringify(lora)}`,
      );
    }
  }
}

// A ComfyUI LoadImage node takes a bare file name, because the image already
// sits in the server's input folder: a folder prefix or a URL never resolves
// and an extension is part of the name. Spaces inside a name ("my photo.jpg")
// are fine, a leading "." is not because it names a hidden file, not a name.
const INPUT_IMAGE_FILE_NAME = /^[^.\s/\\][^/\\]*\.[A-Za-z0-9]+$/;

// Checks the block-level "inputs" list of image file names. An absent key, and
// a key with no value in the YAML, are both not an error.
export function validateInputImages(block) {
  if (block.inputs == null) return;
  if (!Array.isArray(block.inputs)) {
    throw new Error(
      `"inputs" must be a list of image file names: ${JSON.stringify(block)}`,
    );
  }
  if (block.inputs.length === 0) {
    throw new Error(
      `"inputs" must contain at least one image file name: ${JSON.stringify(block)}`,
    );
  }
  for (const image of block.inputs) {
    validateString(image, "inputs[]", false);
    if (!INPUT_IMAGE_FILE_NAME.test(image)) {
      throw new Error(
        `"inputs[]" must be a single file name with an extension, not a path or URL: ${JSON.stringify(image)}`,
      );
    }
  }
}
