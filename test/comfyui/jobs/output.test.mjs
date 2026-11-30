import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../support/server.mjs";
import { saveOutputs, cleanupOriginals } from "../../../comfyui/jobs/save.mjs";
import {
  convertAll,
  collectPngFiles,
  convertOutputs,
  distPathFor,
} from "../../../comfyui/jobs/convert.mjs";

const png = await readFile(
  new URL("../../fixtures/images/tiny.png", import.meta.url),
);
const dirs = [];
afterEach(async () =>
  Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  ),
);

describe("output jobs", () => {
  it("saves fetched images safely and converts PNG files", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "img-output-"));
    dirs.push(root);
    server.use(http.get("http://comfy.test/view", () => new HttpResponse(png)));
    const saved = await saveOutputs({
      server: "http://comfy.test",
      destBaseDir: root,
      input: { "output-folder": "../../escape", "filename-prefix": "portrait" },
      historyEntry: {
        outputs: {
          node: { images: [{ filename: "source.png", type: "output" }] },
        },
      },
    });
    expect(saved).toHaveLength(1);
    expect(saved[0].destDir).toBe(root);
    expect((await readFile(path.join(root, saved[0].filename))).length).toBe(
      png.length,
    );
    expect(
      await convertAll({ outputDir: root, distDir: path.join(root, "dist") }),
    ).toEqual({ done: 1, total: 1 });
  });

  it("continues after image fetch and conversion failures", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "img-output-errors-"));
    dirs.push(root);
    server.use(
      http.get(
        "http://comfy.test/view",
        () => new HttpResponse(null, { status: 500, statusText: "Broken" }),
      ),
    );
    await expect(
      saveOutputs({
        server: "http://comfy.test",
        destBaseDir: root,
        input: {},
        historyEntry: {
          outputs: { node: { images: [{ filename: "bad.png" }] } },
        },
      }),
    ).resolves.toEqual([]);

    await expect(
      convertAll({ outputDir: path.join(root, "missing"), distDir: root }),
    ).rejects.toThrow();
  });

  it("resolves the dist base from COMFY_DIST_PATH when none is given", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "img-output-env-"));
    dirs.push(root);
    const tmpDist = path.join(root, "dist-from-env");
    await writeFile(path.join(root, "ok.png"), png);
    vi.stubEnv("COMFY_DIST_PATH", tmpDist);
    try {
      await convertOutputs([{ destDir: root, filename: "ok.png" }], {
        outputBaseDir: root,
      });
      expect(
        (await readFile(path.join(tmpDist, "ok.jpg"))).length,
      ).toBeGreaterThan(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("resolves the output base from COMFY_OUTPUT_PATH when none is given", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "img-output-env-out-"));
    dirs.push(root);
    // The png sits in a subfolder of the output base, so the relative dir
    // from the base is what distinguishes the override from the repo default.
    const nested = path.join(root, "nested");
    await mkdir(nested, { recursive: true });
    await writeFile(path.join(nested, "ok.png"), png);
    vi.stubEnv("COMFY_OUTPUT_PATH", root);
    try {
      await convertOutputs([{ destDir: nested, filename: "ok.png" }], {
        distBaseDir: path.join(root, "dist"),
      });
      expect(
        (await readFile(path.join(root, "dist", "nested", "ok.jpg"))).length,
      ).toBeGreaterThan(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("collects nested PNGs and keeps conversion failures isolated", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "img-nested-"));
    dirs.push(root);
    await mkdir(path.join(root, "nested"), { recursive: true });
    await writeFile(path.join(root, "nested", "ok.png"), png);
    await writeFile(path.join(root, "nested", "skip.txt"), "x");
    expect(await collectPngFiles(root)).toHaveLength(1);
    expect(
      distPathFor({
        distBaseDir: root,
        filename: "a.png",
        relativeDir: "nested",
      }),
    ).toBe(path.join(root, "nested", "a.jpg"));
    await expect(
      convertOutputs([{ destDir: root, filename: "missing.png" }], {
        outputBaseDir: root,
        distBaseDir: path.join(root, "dist"),
      }),
    ).resolves.toBeUndefined();
    await expect(
      convertAll({ outputDir: root, distDir: path.join(root, "jpg") }),
    ).resolves.toEqual({ done: 1, total: 1 });
    expect(
      await readFile(path.join(root, "jpg", "nested", "ok.jpg")),
    ).toBeTruthy();
    await writeFile(path.join(root, "bad.png"), "not a png");
    await expect(
      convertAll({ outputDir: root, distDir: path.join(root, "jpg") }),
    ).resolves.toEqual({ done: 1, total: 2 });
    await expect(
      convertOutputs(
        [{ destDir: path.join(root, "nested"), filename: "ok.png" }],
        {
          outputBaseDir: root,
          distBaseDir: path.join(root, "other-jpg"),
        },
      ),
    ).resolves.toBeUndefined();
    expect(
      await readFile(path.join(root, "other-jpg", "nested", "ok.jpg")),
    ).toBeTruthy();
  });

  describe("cleanupOriginals", () => {
    it("deletes original files", async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "cleanup-"));
      dirs.push(root);
      await writeFile(path.join(root, "a.png"), png);
      await writeFile(path.join(root, "b.png"), png);
      const saved = [
        { filename: "a.png", destDir: root },
        { filename: "b.png", destDir: root },
      ];
      await expect(cleanupOriginals(saved)).resolves.toBeUndefined();
      const entries = await readdir(root).catch(() => []);
      expect(entries).toHaveLength(0);
    });

    it("removes empty directory after deleting all files", async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "cleanup-empty-"));
      dirs.push(root);
      await writeFile(path.join(root, "x.png"), png);
      const saved = [{ filename: "x.png", destDir: root }];
      expect(await readdir(root)).toHaveLength(1);
      await expect(cleanupOriginals(saved)).resolves.toBeUndefined();
      await expect(
        rm(root, { recursive: true, force: true }),
      ).resolves.toBeUndefined();
    });

    it("keeps directory when other files remain", async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "cleanup-keep-"));
      dirs.push(root);
      await writeFile(path.join(root, "keep.txt"), "x");
      await writeFile(path.join(root, "x.png"), png);
      const saved = [{ filename: "x.png", destDir: root }];
      expect(await readdir(root)).toHaveLength(2);
      await expect(cleanupOriginals(saved)).resolves.toBeUndefined();
      expect(await readdir(root)).toHaveLength(1);
      expect((await readFile(path.join(root, "keep.txt"))).toString()).toBe(
        "x",
      );
    });

    it("deduplicates files with the same path", async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "cleanup-dedup-"));
      dirs.push(root);
      await writeFile(path.join(root, "x.png"), png);
      const saved = [
        { filename: "x.png", destDir: root },
        { filename: "x.png", destDir: root },
      ];
      await expect(cleanupOriginals(saved)).resolves.toBeUndefined();
      const entries = await readdir(root).catch(() => []);
      expect(entries).toHaveLength(0);
    });

    it("handles non-existent files gracefully", async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "cleanup-missing-"));
      dirs.push(root);
      const saved = [{ filename: "missing.png", destDir: root }];
      await expect(cleanupOriginals(saved)).resolves.toBeUndefined();
    });
  });
});
