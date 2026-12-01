import { useState } from "react";

/**
 * Custom hook that manages per-button checkmark display on the image viewer
 * toolbar.  After a copy action completes, the corresponding button shows a
 * checkmark for 2 seconds before switching back.
 *
 * @param {object} [options]
 * @param {number} [options.checkDuration] - Checkmark display duration in ms.
 *   Defaults to 2000. Override for testing.
 * @returns {{
 *   showCheckCopyImage: boolean,
 *   showCheckCopyFilename: boolean,
 *   onCopyImage: () => Promise<void>,
 *   onCopyFilename: () => void,
 * }}
 */
export function useToolbarButtons(imageCopier, filename, options = {}) {
  const { checkDuration = 2000 } = options;

  const [showCheckCopyImage, setShowCheckCopyImage] = useState(false);
  const [showCheckCopyFilename, setShowCheckCopyFilename] = useState(false);

  /** Show a checkmark, auto-hiding it after checkDuration. */
  const showCheck = (setter) => {
    setter(true);
    setTimeout(() => setter(false), checkDuration);
  };

  /** Click handler for the copy-image button. */
  const onCopyImage = async () => {
    await imageCopier();
    showCheck(setShowCheckCopyImage);
  };

  /** Click handler for the copy-filename button. */
  const onCopyFilename = () => {
    if (!filename) return;
    const basename = filename.split("/").pop() || filename;
    void navigator.clipboard.writeText(basename);
    showCheck(setShowCheckCopyFilename);
  };

  return {
    showCheckCopyImage,
    showCheckCopyFilename,
    onCopyImage,
    onCopyFilename,
  };
}
