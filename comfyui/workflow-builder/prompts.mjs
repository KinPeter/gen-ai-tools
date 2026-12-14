import {
  validatePromptArray,
  validateClipSkip,
  validateLoras,
  validateSeed,
  validateTries,
} from "./field-validators.mjs";
import { expandInputVariations } from "./input-variations.mjs";

export function expandPrompts(items) {
  const expanded = [];
  // Every "input-variations" block runs once per variation, and the variations
  // stay the outer loop: variation 1's prompt entries and tries all queue
  // before variation 2's.
  for (const item of expandInputVariations(items)) {
    if (!Array.isArray(item?.prompts)) {
      throw new Error(
        `Each input item must have a "prompts" list: ${JSON.stringify(item)}`,
      );
    }
    const { prompts, ...parent } = item;
    for (const entry of prompts) {
      const effective = { ...parent, ...(entry ?? {}) };
      validatePromptArray(effective, "prompt");
      validatePromptArray(effective, "negative-prompt");
      validateClipSkip(effective);
      validateLoras(effective);
      validateTries(effective.tries);
      validateSeed(effective.seed);
      for (const variant of expandBraceVariants(effective)) {
        expanded.push(variant);
      }
    }
  }
  return expanded;
}

export function expandBraceVariants(effective) {
  const list = effective?.prompt;
  if (!Array.isArray(list) || list.length === 0) return [effective];

  const matchesPerPart = [];
  const allGroups = [];
  for (let idx = 0; idx < list.length; idx++) {
    const part = list[idx];
    if (typeof part !== "string") continue;
    const matches = [];
    const re = /\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(part)) !== null) {
      const options = m[1].split(",").map((s) => s.trim());
      matches.push({ start: m.index, end: m.index + m[0].length, options });
      allGroups.push(options);
    }
    if (matches.length > 0) matchesPerPart.push({ idx, matches });
  }
  if (allGroups.length === 0) return [effective];

  let combos = [[]];
  for (const options of allGroups) {
    const next = [];
    for (const prefix of combos) {
      for (const option of options) next.push([...prefix, option]);
    }
    combos = next;
  }

  return combos.map((combo) => {
    const newPrompt = [...list];
    let gi = 0;
    for (const { idx, matches } of matchesPerPart) {
      const orig = list[idx];
      let out = "";
      let last = 0;
      for (const mm of matches) {
        out += orig.slice(last, mm.start) + combo[gi++];
        last = mm.end;
      }
      out += orig.slice(last);
      newPrompt[idx] = out;
    }
    const variant = { ...effective, prompt: newPrompt };
    if (
      combos.length > 1 &&
      variant.seed != null &&
      variant.seed !== "random"
    ) {
      delete variant.seed;
    }
    return variant;
  });
}

/**
 * Collapse "punctuation," joins (e.g. "dusk., A cracked bridge") into a plain
 * space, so sentence-style list items join cleanly. Normal comma lists are
 * left untouched.
 *
 * Known limitations (intended, not bugs):
 * - The regex requires whitespace after the comma, so a hand-joined string
 *   like "dusk.,next" (no space) passes through unchanged.
 * - Decimals / initials with a lowercase preceding letter are untouched
 *   ("a.b, c" stays as-is) while sentence-style abbreviations collapse
 *   ("mr., x" -> "mr. x").
 */
export function normalizeJoinedPrompt(text) {
  return text.replace(/([.!?])\s*,\s+/g, "$1 ");
}

/**
 * The non-blank parts of a prompt list, in YAML order.
 */
export function promptParts(items) {
  return items.map((v) => String(v ?? "").trim()).filter(Boolean);
}

/**
 * Append prompt parts to a node's text field, normalizing the final joined
 * string so sentence-style items join with a space instead of a comma.
 */
export function appendPromptToTextField(node, field, parts) {
  const baseText = String(node.inputs[field] ?? "").trim();
  const text = baseText ? `${baseText}, ${parts.join(", ")}` : parts.join(", ");
  node.inputs[field] = normalizeJoinedPrompt(text);
}
