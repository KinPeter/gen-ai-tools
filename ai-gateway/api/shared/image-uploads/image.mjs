import { readFile, stat } from "node:fs/promises";
import { extname, resolve } from "node:path";

import { getContentType, isPlainBasename } from "../../../utils/file.mjs";
import { sendError } from "../../../utils/http.mjs";
import { createTestUrl } from "./test-url.mjs";

const GET_METHOD = "GET";
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const UNAVAILABLE_ERROR = "Image uploads folder is unavailable";

/**
 * Read the filename query param from the raw request URL. Returns null when the
 * param is missing or the URL cannot be parsed.
 */
function filenameFromUrl(url) {
  try {
    return new URL(url || "/", "http://internal").searchParams.get("filename");
  } catch {
    return null;
  }
}

/**
 * Read the configured folder, resolving and checking it is a directory.
 * Returns { folderRoot } or { error: 503, message }.
 */
async function readFolderRoot(ctx) {
  const folder = (process.env[ctx.envVar] || "").trim();
  if (!folder) {
    return { error: 503, message: `${ctx.envVar} is not configured` };
  }
  const folderRoot = resolve(folder);
  try {
    const folderStat = await stat(folderRoot);
    if (!folderStat.isDirectory()) throw new Error("not a directory");
    return { folderRoot };
  } catch (err) {
    console.error(`${ctx.label}: folder unavailable:`, err.message);
    return { error: 503, message: UNAVAILABLE_ERROR };
  }
}

/**
 * GET <prefix>/image?filename=<name>
 * Serves one image from the configured folder as a preview. The filename must
 * be a plain basename with a .jpg/.jpeg/.png/.webp extension; anything else is
 * rejected with 400. 200 answers the image bytes (image/jpeg, image/png or
 * image/webp); 404 when the file is missing or unreadable-as-a-file; 405 for
 * any other method (Allow: GET); 503 when the folder is missing, unavailable
 * or not configured.
 *
 * @param {{ prefix: string, envVar: string, label: string }} ctx
 */
export function createImageRoute(ctx) {
  const ROUTE_PATH = `${ctx.prefix}/image`;

  async function serve(req, res) {
    if ((req.method || "GET") !== GET_METHOD) {
      return sendError(res, 405, "Method Not Allowed", { Allow: GET_METHOD });
    }

    const filename = filenameFromUrl(req.url);
    if (!filename) {
      return sendError(res, 400, "Missing filename");
    }
    if (!isPlainBasename(filename)) {
      return sendError(res, 400, "Invalid filename");
    }
    if (!IMAGE_EXTENSIONS.has(extname(filename).toLowerCase())) {
      return sendError(res, 400, "Not an image");
    }

    const { folderRoot, error, message } = await readFolderRoot(ctx);
    if (error) return sendError(res, error, message);

    let content;
    try {
      content = await readFile(resolve(folderRoot, filename));
    } catch (err) {
      if (err.code === "ENOENT" || err.code === "EISDIR") {
        return sendError(res, 404, "Image not found");
      }
      console.error(`${ctx.label}: cannot read image:`, err.message);
      return sendError(res, 503, UNAVAILABLE_ERROR);
    }

    res.writeHead(200, {
      "Content-Type": getContentType(filename),
      "Content-Length": content.length,
    });
    res.end(content);
  }

  return { testUrl: createTestUrl(ROUTE_PATH), serve };
}
