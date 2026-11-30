import { findNodeByClass, insertNodesAfter } from "./utils.mjs";

// Labels the upscale nodes use: they are appended after the base workflow's
// VAEDecode, so they never clash with loader-side overrides (LoRAs, clip-skip)
// or with reference-image chains.
const LOADER_LABEL = "UpscaleModelLoader";
const UPSCALE_LABEL = "ImageUpscaleWithModel";

/**
 * Build the UpscaleModelLoader and ImageUpscaleWithModel node pair. Pure —
 * the workflow is not touched. The model name lands on the loader's
 * model_name input; the upscale node reads the loader's output and the
 * VAEDecode's image output, and its key order (upscale_model, image) is
 * load-bearing for the committed golden files.
 */
export function buildUpscaleNodes(modelName, vaeDecodeLabel) {
  return {
    [LOADER_LABEL]: {
      class_type: "UpscaleModelLoader",
      inputs: { model_name: modelName },
    },
    [UPSCALE_LABEL]: {
      class_type: "ImageUpscaleWithModel",
      inputs: {
        upscale_model: [LOADER_LABEL, 0],
        image: [vaeDecodeLabel, 0],
      },
    },
  };
}

/**
 * Apply the block's "upscaler" override: insert an UpscaleModelLoader and an
 * ImageUpscaleWithModel node between the base workflow's VAEDecode and
 * SaveImage, and point SaveImage at the upscale node's output. Requires a
 * VAEDecode and a SaveImage node — the base workflow contract every base
 * carries — and fails with the node names otherwise.
 */
export function applyUpscaleOverride(workflow, item) {
  const modelName = item?.upscaler;
  if (modelName == null) return;

  const vaeDecode = findNodeByClass(workflow, "VAEDecode");
  const saveImage = findNodeByClass(workflow, "SaveImage");
  if (!vaeDecode || !saveImage) {
    throw new Error(
      '"upscaler" requires a VAEDecode and a SaveImage node in the base workflow',
    );
  }

  for (const label of [LOADER_LABEL, UPSCALE_LABEL]) {
    if (label in workflow) {
      throw new Error(
        `"upscaler" cannot be applied: the base workflow already defines a node labeled "${label}"`,
      );
    }
  }

  const nodes = buildUpscaleNodes(modelName, vaeDecode.label);
  insertNodesAfter(workflow, vaeDecode.label, nodes);

  saveImage.node.inputs.images = [UPSCALE_LABEL, 0];
}
