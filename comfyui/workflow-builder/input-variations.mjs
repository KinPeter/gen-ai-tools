// Expansion of the block-level "input-variations" key into one block per
// entry; the key's validation lives in block-validators.mjs.

export const INPUT_VARIATIONS_KEY = "input-variations";

/**
 * The image lists a block runs against: its own "inputs" list, or the list of
 * every "input-variations" entry in YAML order. Validation already rejected a
 * block carrying both keys, an empty variation list and unusable names, so a
 * variation entry always has its list by the time this runs.
 */
export function inputVariationLists(block) {
  const variations = block?.[INPUT_VARIATIONS_KEY];
  if (variations == null) return [];
  return variations.map((variation) => variation.inputs);
}

/**
 * Split a block with "input-variations" into one block per variation, each
 * carrying that variation's list as its own "inputs" and no trace of the
 * variations key, so the existing "inputs" override applies to every one of
 * them. A block without the key is returned as it is.
 */
export function expandInputVariations(blocks) {
  const expanded = [];
  for (const block of blocks) {
    const lists = inputVariationLists(block);
    if (lists.length === 0) {
      expanded.push(block);
      continue;
    }
    // The key is dropped rather than left behind: it names the whole list, not
    // the images this block runs with.
    const settings = { ...block };
    delete settings[INPUT_VARIATIONS_KEY];
    for (const inputs of lists) expanded.push({ ...settings, inputs });
  }
  return expanded;
}
