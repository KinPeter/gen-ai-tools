import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyUpscaleOverride,
  buildUpscaleNodes,
} from "../../../comfyui/workflow-builder/upscale.mjs";
import { applyOverrides } from "../../../comfyui/workflow-builder/overrides.mjs";
import { loadWorkflows } from "../../../comfyui/workflow-builder/workflow.mjs";

// Inline base with the output-side chain the override needs: exactly one
// VAEDecode and one SaveImage, like every shipped base. Shaped after the
// real example-base-workflow JSON, so the assertions below read the same as
// the goldens.
function inlineBase() {
  return {
    CheckpointLoader_Base: {
      class_type: "CheckpointLoaderSimple",
      inputs: { ckpt_name: "base.safetensors" },
    },
    Sampler: {
      class_type: "KSampler",
      inputs: { seed: 0, steps: 12, model: ["CheckpointLoader_Base", 0] },
    },
    VAEDecode_1: {
      class_type: "VAEDecode",
      inputs: { samples: ["Sampler", 0], vae: ["CheckpointLoader_Base", 2] },
    },
    SaveImage: {
      class_type: "SaveImage",
      inputs: {
        images: ["VAEDecode_1", 0],
        filename_prefix: "output",
      },
    },
  };
}

async function withInput(text, callback) {
  const root = await mkdtemp(path.join(tmpdir(), "comfy-inputs-upscaler-"));
  const inputsDir = path.join(root, "inputs");
  await mkdir(inputsDir, { recursive: true });
  const name = `coverage-${randomUUID()}`;
  await writeFile(path.join(inputsDir, `${name}.yaml`), text);
  try {
    return await callback(name, inputsDir);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe("upscale.mjs", () => {
  it("builds the two nodes with the spec's shapes and input key order", () => {
    const nodes = buildUpscaleNodes("4x-upscaler.safetensors", "VAEDecode_1");
    expect(nodes.UpscaleModelLoader).toEqual({
      class_type: "UpscaleModelLoader",
      inputs: { model_name: "4x-upscaler.safetensors" },
    });
    expect(nodes.ImageUpscaleWithModel).toEqual({
      class_type: "ImageUpscaleWithModel",
      inputs: {
        upscale_model: ["UpscaleModelLoader", 0],
        image: ["VAEDecode_1", 0],
      },
    });
    // Key order is load-bearing in the committed goldens.
    expect(Object.keys(nodes.ImageUpscaleWithModel.inputs)).toEqual([
      "upscale_model",
      "image",
    ]);
  });

  it("inserts the pair between VAEDecode and SaveImage, rewires SaveImage", () => {
    const wf = inlineBase();
    applyUpscaleOverride(wf, { upscaler: "4x-upscaler.safetensors" });

    expect(Object.keys(wf)).toEqual([
      "CheckpointLoader_Base",
      "Sampler",
      "VAEDecode_1",
      "UpscaleModelLoader",
      "ImageUpscaleWithModel",
      "SaveImage",
    ]);
    expect(wf.ImageUpscaleWithModel.inputs.image).toEqual(["VAEDecode_1", 0]);
    expect(wf.SaveImage.inputs.images).toEqual(["ImageUpscaleWithModel", 0]);
    // The SaveImage filename-prefix override is untouched.
    expect(wf.SaveImage.inputs.filename_prefix).toBe("output");
  });

  it("tracks the base's actual VAEDecode label instead of a conventional one", () => {
    const wf = inlineBase();
    wf.Decode_7 = wf.VAEDecode_1;
    delete wf.VAEDecode_1;
    wf.SaveImage.inputs.images = ["Decode_7", 0];

    applyUpscaleOverride(wf, { upscaler: "4x-upscaler.safetensors" });

    expect(wf.ImageUpscaleWithModel.inputs.image).toEqual(["Decode_7", 0]);
    expect(wf.SaveImage.inputs.images).toEqual(["ImageUpscaleWithModel", 0]);
  });

  it("changes nothing when the block carries no upscaler", () => {
    const wf = inlineBase();
    const before = structuredClone(wf);
    applyUpscaleOverride(wf, {});
    applyUpscaleOverride(wf, { prompt: ["one"] });
    expect(wf).toEqual(before);
  });

  it("throws and leaves the workflow untouched when VAEDecode is missing", () => {
    const wf = inlineBase();
    delete wf.VAEDecode_1;
    const before = structuredClone(wf);
    expect(() =>
      applyUpscaleOverride(wf, { upscaler: "4x-upscaler.safetensors" }),
    ).toThrow(
      '"upscaler" requires a VAEDecode and a SaveImage node in the base workflow',
    );
    expect(wf).toEqual(before);
  });

  it("throws and leaves the workflow untouched when SaveImage is missing", () => {
    const wf = inlineBase();
    delete wf.SaveImage;
    const before = structuredClone(wf);
    expect(() =>
      applyUpscaleOverride(wf, { upscaler: "4x-upscaler.safetensors" }),
    ).toThrow(
      '"upscaler" requires a VAEDecode and a SaveImage node in the base workflow',
    );
    expect(wf).toEqual(before);
  });

  it("throws when a node of the pair already exists", () => {
    for (const label of ["UpscaleModelLoader", "ImageUpscaleWithModel"]) {
      const wf = inlineBase();
      wf[label] = { class_type: "Unknown", inputs: {} };
      expect(() =>
        applyUpscaleOverride(wf, { upscaler: "4x-upscaler.safetensors" }),
      ).toThrow(`already defines a node labeled "${label}"`);
      expect(Object.keys(wf)).toContain(label);
    }
  });

  it("works through applyOverrides alongside the other overrides", () => {
    const wf = inlineBase();
    applyOverrides(
      wf,
      { steps: 50, upscaler: "4x-upscaler.safetensors" },
      false,
    );
    expect(wf.Sampler.inputs.steps).toBe(50);
    expect(wf.UpscaleModelLoader.inputs.model_name).toBe(
      "4x-upscaler.safetensors",
    );
    expect(wf.SaveImage.inputs.images).toEqual(["ImageUpscaleWithModel", 0]);
  });

  it("builds the chain on the shipped checkpoint base through the pipeline", async () => {
    await withInput(
      [
        "base-workflow: example-base-workflow",
        "upscaler: 4x-upscaler.safetensors",
        "prompts:",
        "  - prompt: [dark, moody]",
      ].join("\n"),
      async (name, inputsDir) => {
        const wf = (await loadWorkflows(name, inputsDir))[0].workflow;
        expect(wf.UpscaleModelLoader).toEqual({
          class_type: "UpscaleModelLoader",
          inputs: { model_name: "4x-upscaler.safetensors" },
        });
        expect(wf.ImageUpscaleWithModel.inputs).toEqual({
          upscale_model: ["UpscaleModelLoader", 0],
          image: ["VAEDecode_1", 0],
        });
        expect(wf.SaveImage.inputs.images).toEqual([
          "ImageUpscaleWithModel",
          0,
        ]);
        const keys = Object.keys(wf);
        expect(keys[keys.indexOf("VAEDecode_1") + 1]).toBe(
          "UpscaleModelLoader",
        );
        expect(keys[keys.indexOf("SaveImage") - 1]).toBe(
          "ImageUpscaleWithModel",
        );
      },
    );
  });

  it("applies the block-level upscaler to every prompt entry", async () => {
    await withInput(
      [
        "base-workflow: example-unet-base-workflow",
        "upscaler: 4x-upscaler.safetensors",
        "prompts:",
        "  - prompt: [one]",
        "  - prompt: [two]",
      ].join("\n"),
      async (name, inputsDir) => {
        const workflows = await loadWorkflows(name, inputsDir);
        expect(workflows).toHaveLength(2);
        for (const { workflow } of workflows) {
          // Checkpoint-free UNET base: the pair still lands between
          // VAEDecode and SaveImage.
          expect(workflow.UpscaleModelLoader.inputs.model_name).toBe(
            "4x-upscaler.safetensors",
          );
          expect(workflow.SaveImage.inputs.images).toEqual([
            "ImageUpscaleWithModel",
            0,
          ]);
        }
      },
    );
  });

  it("lets a per-prompt upscaler replace the block's value", async () => {
    await withInput(
      [
        "base-workflow: example-base-workflow",
        "upscaler: parent.safetensors",
        "prompts:",
        "  - upscaler: child.safetensors",
        "    prompt: [one]",
        "  - prompt: [two]",
      ].join("\n"),
      async (name, inputsDir) => {
        const workflows = await loadWorkflows(name, inputsDir);
        expect(workflows[0].workflow.UpscaleModelLoader.inputs.model_name).toBe(
          "child.safetensors",
        );
        expect(workflows[1].workflow.UpscaleModelLoader.inputs.model_name).toBe(
          "parent.safetensors",
        );
      },
    );
  });

  it("leaves an absent upscaler untouched through the pipeline", async () => {
    await withInput(
      [
        "base-workflow: example-base-workflow",
        "seed: 123",
        "prompts:",
        "  - prompt: [same]",
      ].join("\n"),
      async (name, inputsDir) => {
        const workflow = (await loadWorkflows(name, inputsDir))[0].workflow;
        // Exactly the base's key order, with SaveImage pointing at
        // VAEDecode_1 and no upscale nodes.
        expect(Object.keys(workflow)).toEqual([
          "CheckpointLoader_Base",
          "EmptyLatentImage",
          "ClipSkip_Base",
          "PositiveCLIP_Base",
          "NegativeCLIP_Base",
          "Sampler",
          "VAEDecode_1",
          "SaveImage",
        ]);
        expect(workflow.SaveImage.inputs.images).toEqual(["VAEDecode_1", 0]);
        expect(workflow.UpscaleModelLoader).toBeUndefined();
        expect(workflow.ImageUpscaleWithModel).toBeUndefined();
      },
    );
  });

  it("keeps loras and upscaler working together", async () => {
    await withInput(
      [
        "base-workflow: example-base-workflow",
        "loras:",
        "  - name: nice-lora.safetensors",
        "    strength: 1",
        "upscaler: 4x-upscaler.safetensors",
        "prompts: [{}]",
      ].join("\n"),
      async (name, inputsDir) => {
        const wf = (await loadWorkflows(name, inputsDir))[0].workflow;
        // Model side: the LoRA chain. Output side: the upscale pair.
        expect(wf.Lora_1.inputs.model).toEqual(["CheckpointLoader_Base", 0]);
        expect(wf.Sampler.inputs.model).toEqual(["Lora_1", 0]);
        expect(wf.UpscaleModelLoader.inputs.model_name).toBe(
          "4x-upscaler.safetensors",
        );
        expect(wf.SaveImage.inputs.images).toEqual([
          "ImageUpscaleWithModel",
          0,
        ]);
        const keys = Object.keys(wf);
        const decode = keys.indexOf("VAEDecode_1");
        expect(keys.slice(decode + 1, decode + 3)).toEqual([
          "UpscaleModelLoader",
          "ImageUpscaleWithModel",
        ]);
      },
    );
  });
});
