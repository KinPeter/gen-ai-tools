/**
 * Clamp an index to [0, total - 1] with wrapping.
 *
 * @param {number} index
 * @param {number} total
 * @returns {number}
 */
export function clampLoop(index, total) {
  if (total <= 1) return 0; // Returns 0 for total ≤ 1; callers should guard against empty lists.
  return ((index % total) + total) % total;
}
