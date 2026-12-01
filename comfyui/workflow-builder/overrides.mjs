import {
  findNode,
  findModelLoader,
  findPositiveClip,
  findNegativeClip,
  getRandomSeed,
} from "./utils.mjs";
import { applyLoras } from "./loras.mjs";
import { applyClipSkipOverride } from "./clip.mjs";
import { applyInputImageOverrides } from "./input-images.mjs";
import { applyUpscaleOverride } from "./upscale.mjs";
import { normalizeJoinedPrompt } from "./prompts.mjs";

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
 * Append prompt strings to a CLIP node's text, normalizing the final joined
 * string so sentence-style items join with a space instead of a comma.
 */
function appendPromptToClip(clip, items) {
  const parts = items.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (parts.length === 0) return;

  const baseText = String(clip.inputs.text ?? "").trim();
  const text = baseText ? `${baseText}, ${parts.join(", ")}` : parts.join(", ");
  clip.inputs.text = normalizeJoinedPrompt(text);
}

/**
 * Append prompt strings to the positive CLIP node's text.
 */
function applyPositivePromptOverride(workflow, sampler, item) {
  const positiveClip = findPositiveClip(workflow, sampler);
  if (!positiveClip || item?.prompt == null) return;

  appendPromptToClip(positiveClip, item.prompt);
}

/**
 * Append negative-prompt strings to the negative CLIP node's text.
 */
function applyNegativePromptOverride(workflow, sampler, item) {
  const negativeClip = findNegativeClip(workflow, sampler);
  if (!negativeClip || item?.["negative-prompt"] == null) return;

  appendPromptToClip(negativeClip, item["negative-prompt"]);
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
  applyPositivePromptOverride(workflow, sampler, item);
  applyNegativePromptOverride(workflow, sampler, item);
  applyInputImageOverrides(workflow, sampler, item);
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
