import { insertNodesAfter } from "./utils.mjs";

// "inputs" filenames in YAML order drive the base workflow's image slots: the
// base carries exactly one LoadImage feeding an images.image_N slot of its
// image encoder (TextEncodeQwenImage21 in the shipped img2img bases), and each
// extra filename adds one LoadImage_N node plus the slot that reads it. The
// encoder is found through the link from the base LoadImage, so a base that
// names it differently is still found; added nodes keep the conventional
// LoadImage_N labels, which the single-LoadImage contract keeps collision-free.
const IMAGE_SLOT_KEY = /^images\.image_\d+$/;
const SLOT_KEY_PREFIX = "images.image_";

const LOAD_IMAGE_ERROR =
  '"inputs" requires exactly one LoadImage node in the base workflow';
const IMAGE_SLOT_ERROR =
  '"inputs" requires the base LoadImage to feed an images.image_N input of an image encoder node (e.g. TextEncodeQwenImage21)';

/**
 * Label of the base workflow's single LoadImage node. A base with none, or with
 * more than one, cannot say which image the override list fills first, so it
 * fails instead of picking one of several.
 */
function findLoadImageLabel(workflow) {
  const labels = Object.entries(workflow)
    .filter(([, node]) => node?.class_type === "LoadImage")
    .map(([label]) => label);
  if (labels.length !== 1) throw new Error(LOAD_IMAGE_ERROR);
  return labels[0];
}

/**
 * Label of the node whose images.image_N slot the base LoadImage feeds: the
 * first input key matching the slot pattern that links to the LoadImage. The
 * shipped img2img bases feed TextEncodeQwenImage21; finding the node through
 * the link keeps a base that names it differently working.
 */
function findImageSlotLabel(workflow, loadImageLabel) {
  for (const [label, node] of Object.entries(workflow)) {
    for (const [key, value] of Object.entries(node?.inputs ?? {})) {
      if (
        IMAGE_SLOT_KEY.test(key) &&
        Array.isArray(value) &&
        value[0] === loadImageLabel
      ) {
        return label;
      }
    }
  }
  return undefined;
}

/**
 * LoadImage nodes for input images 2..N, one per extra filename, each carrying
 * the filename YAML order put at that position.
 */
function buildLoadImageNodes(filenames) {
  const nodes = {};
  for (let i = 2; i <= filenames.length; i++) {
    nodes[`LoadImage_${i}`] = {
      class_type: "LoadImage",
      inputs: { image: filenames[i - 1] },
    };
  }
  return nodes;
}

/**
 * Apply the block's "inputs" image list in YAML order: the first filename
 * replaces the base LoadImage's filename, and every extra filename adds a
 * LoadImage_N node right after the base LoadImage and wires it into the
 * encoder's next images.image_N slot. The encoder keeps conditioning the
 * KSampler on both sides, so no sampler link moves.
 */
export function applyInputImageOverrides(workflow, item) {
  const filenames = item?.inputs;
  if (filenames == null || filenames.length === 0) return;

  const loadImageLabel = findLoadImageLabel(workflow);
  const slotLabel = findImageSlotLabel(workflow, loadImageLabel);
  if (slotLabel == null) throw new Error(IMAGE_SLOT_ERROR);

  workflow[loadImageLabel].inputs.image = filenames[0];
  if (filenames.length === 1) return;

  insertNodesAfter(workflow, loadImageLabel, buildLoadImageNodes(filenames));
  const encoder = workflow[slotLabel];
  for (let i = 2; i <= filenames.length; i++) {
    encoder.inputs[`${SLOT_KEY_PREFIX}${i}`] = [`LoadImage_${i}`, 0];
  }
}
