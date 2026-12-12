import {
  findNode,
  findModelLoader,
  findPositiveClip,
  findNegativeClip,
  findQwenEncoder,
  QWEN_PROMPT_FIELDS,
  getRandomSeed,
} from "./utils.mjs";
import { applyLoras } from "./loras.mjs";
import { applyClipSkipOverride } from "./clip.mjs";
import { applyInputImageOverrides } from "./input-images.mjs";
import { applyUpscaleOverride } from "./upscale.mjs";
import { promptParts, appendPromptToTextField } from "./prompts.mjs";

/**
 * Apply sampler-level overrides: steps, cfg, seed.
 */
function applySamplerOverrides(workflow, item, forceRandomSeed) {
  const sampler = findNode(workflow, "KSampler") ?? workflow.Sampler;
  if (!sampler) return;

  if (item?.steps != null) sampler.inputs.steps = item.steps;
  if (item?.cfg != null) sampler.inputs.cfg = item.cfg;

  if (item?.sampler != null) sampler.inputs.sampler_name = item.sampler;
  if (item?.scheduler != null) sampler.inputs.scheduler = item.scheduler;

  if (!forceRandomSeed && item?.seed != null && item.seed !== "random") {
    sampler.inputs.seed = item.seed;
  } else {
    sampler.inputs.seed = getRandomSeed();
  }
}

/**
 * Apply latent-image size override.
 */
function applySizeOverrides(workflow, item) {
  const latent =
    findNode(workflow, "EmptyLatentImage") ?? workflow.EmptyLatentImage;
  if (!latent) return;

  if (item?.size?.width != null) latent.inputs.width = item.size.width;
  if (item?.size?.height != null) latent.inputs.height = item.size.height;
}

/**
 * Apply SaveImage filename-prefix override.
 */
function applyFilenamePrefixOverride(workflow, item) {
  const saveImage = findNode(workflow, "SaveImage") ?? workflow.SaveImage;
  if (!saveImage) return;

  if (item?.["filename-prefix"] != null) {
    saveImage.inputs.filename_prefix = item["filename-prefix"];
  }
}

/**
 * Append one side's prompt parts to the node carrying its text: a
 * CLIPTextEncode node's `text` input, or — on graphs without CLIP nodes —
 * the TextEncodeQwenImage21 encoder's `prompt` / `negative_prompt` input.
 * Text with nowhere to land is an error, not a silent drop: a workflow that
 * ignores the user's prompt would generate the wrong image. A missing or
 * blank-only list stays silent — there is no text to place.
 */
function applyPromptOverride(workflow, sampler, item, side) {
  const yamlKey = side === "positive" ? "prompt" : "negative-prompt";
  if (item?.[yamlKey] == null) return;
  const parts = promptParts(item[yamlKey]);
  if (parts.length === 0) return;

  const clip =
    side === "positive"
      ? findPositiveClip(workflow, sampler)
      : findNegativeClip(workflow, sampler);
  if (clip?.inputs?.text !== undefined) {
    appendPromptToTextField(clip, "text", parts);
    return;
  }

  const encoder = findQwenEncoder(workflow);
  if (encoder) {
    appendPromptToTextField(encoder, QWEN_PROMPT_FIELDS[side], parts);
    return;
  }

  throw new Error(
    `"${yamlKey}" requires a CLIPTextEncode node or a TextEncodeQwenImage21 encoder in the base workflow`,
  );
}

/**
 * Apply all item-level overrides to a workflow clone.
 * Order matters: LoRAs are applied before clip-skip so the clip source is correct.
 */
export function applyOverrides(workflow, item, forceRandomSeed) {
  const sampler = findNode(workflow, "KSampler") ?? workflow.Sampler;

  applySamplerOverrides(workflow, item, forceRandomSeed);
  applySizeOverrides(workflow, item);
  applyFilenamePrefixOverride(workflow, item);
  applyPromptOverride(workflow, sampler, item, "positive");
  applyPromptOverride(workflow, sampler, item, "negative");
  applyInputImageOverrides(workflow, item);
  applyUpscaleOverride(workflow, item);

  if (item?.loras != null) {
    applyLoras(workflow, item);
  }

  if (item?.["clip-skip"] != null) {
    applyClipSkipOverride(
      workflow,
      item["clip-skip"],
      item.loras,
      findModelLoader(workflow),
      sampler,
    );
  }
}
