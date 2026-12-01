/**
 * Custom hook that copies the current image to the clipboard via the
 * Clipboard API (equivalent to right-click → Copy image).
 *
 * Converts to PNG first, since image/png is the MIME type the Clipboard API
 * reliably supports across all evergreen browsers.
 *
 * @param {string|null} imagePath - Path of the selected image relative to
 *   the dist root.
 */
export function useCopyImage(imagePath) {
  /**
   * @returns {Promise<void>}
   */
  const copyImage = async () => {
    if (!imagePath) return;

    const src = `/api/dist-browser/images/${encodeURIComponent(imagePath)}`;
    const res = await fetch(src);
    if (!res.ok) return;

    const blob = await res.blob();
    /** @type {string|undefined} */
    let objectUrl;

    /** @type {Blob|null} */
    let pngBlob;

    try {
      objectUrl = URL.createObjectURL(blob);

      pngBlob = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = /** @type {HTMLCanvasElement} */ (
            document.createElement("canvas")
          );
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = /** @type {CanvasRenderingContext2D} */ (
            canvas.getContext("2d")
          );
          ctx.drawImage(img, 0, 0);
          canvas.toBlob(
            (conv) => resolve(conv ?? new Blob([], { type: "image/png" })),
            "image/png",
          );
        };
        img.onerror = () => resolve(null);
        img.src = objectUrl;
      });
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    }

    if (!pngBlob || pngBlob.size === 0) return;

    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": pngBlob }),
    ]);
  };

  return copyImage;
}
