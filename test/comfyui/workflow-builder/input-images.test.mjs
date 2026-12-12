import { describe, expect, it } from "vitest";
import { applyOverrides } from "../../../comfyui/workflow-builder/overrides.mjs";
import { applyInputImageOverrides } from "../../../comfyui/workflow-builder/input-images.mjs";

const LOAD_IMAGE_ERROR =
  '"inputs" requires exactly one LoadImage node in the base workflow';
const IMAGE_SLOT_ERROR =
  '"inputs" requires the base LoadImage to feed an images.image_N input of an image encoder node (e.g. TextEncodeQwenImage21)';

describe("input-images.mjs", () => {
  // Bases built inline rather than read from comfyui/workflows/: these tests
  // need base values a test can tell a default apart from. The shape mirrors
  // the shipped img2img bases: a checkpoint-free UNETLoader trio, exactly one
  // LoadImage feeding the images.image_1 slot of the image encoder
  // (TextEncodeQwenImage21), and a KSampler reading both conditioning outputs
  // of that encoder. Labels are parameters so tests can rename them; the
  // appended LoadImage_N labels and images.image_N slots stay conventional,
  // which the single-LoadImage contract keeps collision-free.
  function makeBaseWorkflow({
    loadLabel = "LoadImage_1",
    encoderLabel = "TextEncodeQwenImage21",
  } = {}) {
    return {
      UNETLoader_Base: {
        class_type: "UNETLoader",
        inputs: {
          unet_name: "flux2-klein.safetensors",
          weight_dtype: "default",
        },
      },
      CLIPLoader_Base: {
        class_type: "CLIPLoader",
        inputs: {
          clip_name: "qwen3.safetensors",
          type: "flux2",
          device: "default",
        },
      },
      VAELoader_Base: {
        class_type: "VAELoader",
        inputs: { vae_name: "flux2-vae.safetensors" },
      },
      EmptyLatentImage: {
        class_type: "EmptyLatentImage",
        inputs: { batch_size: 1, height: 1280, width: 800 },
      },
      [loadLabel]: {
        class_type: "LoadImage",
        inputs: { image: "base-input.jpg" },
      },
      [encoderLabel]: {
        class_type: "TextEncodeQwenImage21",
        inputs: {
          prompt: "",
          negative_prompt: "",
          resolution: 0,
          clip: ["CLIPLoader_Base", 0],
          "images.image_1": [loadLabel, 0],
          vae: ["VAELoader_Base", 0],
        },
      },
      Sampler: {
        class_type: "KSampler",
        inputs: {
          model: ["UNETLoader_Base", 0],
          seed: 153983780105415,
          steps: 4,
          cfg: 1,
          sampler_name: "euler",
          scheduler: "simple",
          positive: [encoderLabel, 0],
          negative: [encoderLabel, 1],
          latent_image: ["EmptyLatentImage", 0],
          denoise: 1,
        },
      },
      VAEDecode_1: {
        class_type: "VAEDecode",
        inputs: { samples: ["Sampler", 0], vae: ["VAELoader_Base", 0] },
      },
      SaveImage: {
        class_type: "SaveImage",
        inputs: { images: ["VAEDecode_1", 0], filename_prefix: "img2img" },
      },
    };
  }

  function makeTextToImageBase() {
    return {
      CheckpointLoader_Base: {
        class_type: "CheckpointLoaderSimple",
        inputs: { ckpt_name: "model.safetensors" },
      },
      PositiveCLIP_Base: {
        class_type: "CLIPTextEncode",
        inputs: { clip: ["CheckpointLoader_Base", 1], text: "base prompt" },
      },
      EmptyLatentImage: {
        class_type: "EmptyLatentImage",
        inputs: { width: 1024, height: 1024, batch_size: 1 },
      },
      Sampler: {
        class_type: "KSampler",
        inputs: {
          model: ["CheckpointLoader_Base", 0],
          seed: 7,
          steps: 28,
          cfg: 3.5,
          sampler_name: "euler",
          scheduler: "simple",
          positive: ["PositiveCLIP_Base", 0],
          negative: ["PositiveCLIP_Base", 0],
          latent_image: ["EmptyLatentImage", 0],
          denoise: 1,
        },
      },
      SaveImage: {
        class_type: "SaveImage",
        inputs: { filename_prefix: "txt2img" },
      },
    };
  }

  // Only the labels the workflow has and `before` did not, so one assertion can
  // pin the whole appended block. A node written onto a label the base already
  // carried is invisible here — `before` had that label — which is exactly what
  // `baseNodes()` is for, so the append tests compare both maps.
  function addedNodes(workflow, before) {
    return Object.fromEntries(
      Object.keys(workflow)
        .filter((label) => !(label in before))
        .map((label) => [label, workflow[label]]),
    );
  }

  // Only the labels the base carried, so an assertion on this map fails when a
  // base node's inputs move, when an appended node lands on a base label and
  // replaces it, or when a base node disappears — the three things addedNodes()
  // cannot see, because it reports labels `before` never had.
  function baseNodes(workflow, before) {
    return Object.fromEntries(
      Object.keys(before).map((label) => [label, workflow[label]]),
    );
  }

  function inputsOverrides(...filenames) {
    return { inputs: filenames };
  }

  it("changes nothing when the block has no inputs key", () => {
    const workflow = makeBaseWorkflow();
    const before = structuredClone(workflow);
    applyInputImageOverrides(workflow, { steps: 4 });
    expect(workflow).toEqual(before);
    expect(Object.keys(workflow)).toEqual(Object.keys(before));
  });

  it("changes nothing when item carries no settings at all", () => {
    const workflow = makeBaseWorkflow();
    const before = structuredClone(workflow);
    applyInputImageOverrides(workflow, undefined);
    expect(workflow).toEqual(before);
  });

  it("changes nothing when inputs is an empty list", () => {
    const workflow = makeBaseWorkflow();
    const before = structuredClone(workflow);
    applyInputImageOverrides(workflow, { inputs: [] });
    expect(workflow).toEqual(before);
    expect(Object.keys(workflow)).toEqual(Object.keys(before));
  });

  it("swaps only the base LoadImage filename for one input image", () => {
    const workflow = makeBaseWorkflow();
    const before = structuredClone(workflow);
    applyInputImageOverrides(workflow, inputsOverrides("only.jpg"));

    expect(workflow.LoadImage_1.inputs).toEqual({ image: "only.jpg" });
    expect(Object.keys(workflow.LoadImage_1.inputs)).toEqual(["image"]);
    expect(Object.keys(workflow)).toEqual(Object.keys(before));
    expect(workflow).toEqual({
      ...before,
      LoadImage_1: { class_type: "LoadImage", inputs: { image: "only.jpg" } },
    });
    // The encoder keeps its single image slot and the sampler keeps reading it:
    // a single filename changes exactly one filename and nothing else.
    expect(workflow.TextEncodeQwenImage21).toEqual(
      before.TextEncodeQwenImage21,
    );
    expect(Object.keys(workflow)).not.toContain("LoadImage_2");
  });

  it("adds LoadImage_2 for a second image and wires it into images.image_2", () => {
    const workflow = makeBaseWorkflow();
    const before = structuredClone(workflow);
    applyInputImageOverrides(workflow, inputsOverrides("a.jpg", "b.jpg"));

    expect(workflow.LoadImage_2).toEqual({
      class_type: "LoadImage",
      inputs: { image: "b.jpg" },
    });
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_1"]).toEqual([
      "LoadImage_1",
      0,
    ]);
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_2"]).toEqual([
      "LoadImage_2",
      0,
    ]);
    // The encoder keeps conditioning the sampler on both sides, so no sampler
    // link moves.
    expect(workflow.Sampler.inputs.positive).toEqual([
      "TextEncodeQwenImage21",
      0,
    ]);
    expect(workflow.Sampler.inputs.negative).toEqual([
      "TextEncodeQwenImage21",
      1,
    ]);

    // The new node lands immediately after the base LoadImage, which the
    // goldens' key order depends on.
    const keys = Object.keys(workflow);
    expect(keys.indexOf("LoadImage_2")).toBe(keys.indexOf("LoadImage_1") + 1);

    // The only node added is LoadImage_2; of the base nodes, only the base
    // LoadImage's filename and the encoder's new slot moved.
    expect(addedNodes(workflow, before)).toEqual({
      LoadImage_2: { class_type: "LoadImage", inputs: { image: "b.jpg" } },
    });
    expect(baseNodes(workflow, before)).toEqual({
      ...before,
      LoadImage_1: { class_type: "LoadImage", inputs: { image: "a.jpg" } },
      TextEncodeQwenImage21: {
        ...before.TextEncodeQwenImage21,
        inputs: {
          ...before.TextEncodeQwenImage21.inputs,
          "images.image_2": ["LoadImage_2", 0],
        },
      },
    });
  });

  it("wires a third image into images.image_3, keeping the slot order", () => {
    const workflow = makeBaseWorkflow();
    const before = structuredClone(workflow);
    applyInputImageOverrides(
      workflow,
      inputsOverrides("a.jpg", "b.jpg", "c.jpg"),
    );

    expect(
      [1, 2, 3].map((i) => workflow[`LoadImage_${i}`].inputs.image),
    ).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(addedNodes(workflow, before)).toEqual({
      LoadImage_2: { class_type: "LoadImage", inputs: { image: "b.jpg" } },
      LoadImage_3: { class_type: "LoadImage", inputs: { image: "c.jpg" } },
    });
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_2"]).toEqual([
      "LoadImage_2",
      0,
    ]);
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_3"]).toEqual([
      "LoadImage_3",
      0,
    ]);
    // Slots are wired in filename order, so the golden's input key order is
    // deterministic: the two appended slots are the encoder's last two keys.
    const encoderKeys = Object.keys(workflow.TextEncodeQwenImage21.inputs);
    expect(encoderKeys.slice(-2)).toEqual(["images.image_2", "images.image_3"]);

    const keys = Object.keys(workflow);
    const anchor = keys.indexOf("LoadImage_1");
    expect(keys.slice(anchor + 1, anchor + 3)).toEqual([
      "LoadImage_2",
      "LoadImage_3",
    ]);
  });

  it("finds a LoadImage and encoder whose labels are renamed", () => {
    const workflow = makeBaseWorkflow({
      loadLabel: "InputPicture",
      encoderLabel: "ImageEncoder_Custom",
    });
    applyInputImageOverrides(workflow, inputsOverrides("a.jpg", "b.jpg"));

    // Discovery goes by class_type and by the images.image_N link, so renamed
    // labels still work; appended nodes keep the conventional labels.
    expect(workflow.InputPicture.inputs.image).toBe("a.jpg");
    expect(workflow.LoadImage_2).toEqual({
      class_type: "LoadImage",
      inputs: { image: "b.jpg" },
    });
    expect(workflow.ImageEncoder_Custom.inputs["images.image_2"]).toEqual([
      "LoadImage_2",
      0,
    ]);
    const keys = Object.keys(workflow);
    expect(keys.indexOf("LoadImage_2")).toBe(keys.indexOf("InputPicture") + 1);
  });

  it("finds the encoder through the LoadImage's link, not the first slot key", () => {
    const workflow = makeBaseWorkflow();
    // A decoy node ahead of the encoder carries a slot key that links elsewhere,
    // so a builder that took the first images.image_N key it saw would wire the
    // wrong node.
    workflow.DecoyEncoder = {
      class_type: "TextEncodeQwenImage21",
      inputs: { "images.image_1": ["SomeOtherNode", 0] },
    };
    applyInputImageOverrides(workflow, inputsOverrides("a.jpg", "b.jpg"));

    expect(workflow.DecoyEncoder.inputs).toEqual({
      "images.image_1": ["SomeOtherNode", 0],
    });
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_2"]).toEqual([
      "LoadImage_2",
      0,
    ]);
    // The insertion still anchors on the base LoadImage, not the decoy.
    const keys = Object.keys(workflow);
    expect(keys.indexOf("LoadImage_2")).toBe(keys.indexOf("LoadImage_1") + 1);
  });

  it("works when the base LoadImage is unlabeled", () => {
    const workflow = makeBaseWorkflow({ loadLabel: "LoadImage" });
    applyInputImageOverrides(workflow, inputsOverrides("a.jpg", "b.jpg"));

    expect(workflow.LoadImage.inputs.image).toBe("a.jpg");
    expect(workflow.LoadImage_2).toEqual({
      class_type: "LoadImage",
      inputs: { image: "b.jpg" },
    });
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_2"]).toEqual([
      "LoadImage_2",
      0,
    ]);
    const keys = Object.keys(workflow);
    expect(keys.indexOf("LoadImage_2")).toBe(keys.indexOf("LoadImage") + 1);
  });

  it("rejects a base with no LoadImage, leaving the workflow untouched", () => {
    const bases = [makeBaseWorkflow(), makeTextToImageBase()];
    // Drop the LoadImage from the img2img base so both shapes fail the same way.
    delete bases[0].LoadImage_1;
    for (const workflow of bases) {
      const before = structuredClone(workflow);
      for (const item of [
        inputsOverrides("only.jpg"),
        inputsOverrides("a.jpg", "b.jpg"),
      ]) {
        expect(() => applyInputImageOverrides(workflow, item)).toThrow(
          LOAD_IMAGE_ERROR,
        );
        expect(workflow).toEqual(before);
        expect(Object.keys(workflow)).toEqual(Object.keys(before));
      }
    }
  });

  it("rejects a base whose LoadImage feeds no image slot", () => {
    const workflow = makeBaseWorkflow();
    delete workflow.TextEncodeQwenImage21.inputs["images.image_1"];
    const before = structuredClone(workflow);
    for (const item of [
      inputsOverrides("only.jpg"),
      inputsOverrides("a.jpg", "b.jpg"),
    ]) {
      expect(() => applyInputImageOverrides(workflow, item)).toThrow(
        IMAGE_SLOT_ERROR,
      );
      expect(workflow).toEqual(before);
      expect(Object.keys(workflow)).toEqual(Object.keys(before));
    }
  });

  // A finished two-image result graph — the shape the old ReferenceLatent
  // builder used to emit — carries two LoadImage nodes. It cannot say which
  // image the override list fills first, so it fails instead of picking one.
  it("rejects a base with more than one LoadImage", () => {
    const workflow = makeBaseWorkflow();
    workflow.LoadImage_2 = {
      class_type: "LoadImage",
      inputs: { image: "stray.jpg" },
    };
    const before = structuredClone(workflow);
    for (const item of [
      inputsOverrides("only.jpg"),
      inputsOverrides("a.jpg", "b.jpg"),
    ]) {
      expect(() => applyInputImageOverrides(workflow, item)).toThrow(
        LOAD_IMAGE_ERROR,
      );
      expect(workflow).toEqual(before);
      expect(Object.keys(workflow)).toEqual(Object.keys(before));
    }
  });

  it("keeps inputs working alongside loras", () => {
    const workflow = makeBaseWorkflow();
    applyOverrides(
      workflow,
      {
        inputs: ["a.jpg", "b.jpg"],
        prompt: ["photorealistic"],
        loras: [{ name: "detail.safetensors", strength: 0.6 }],
      },
      false,
    );

    // The LoRA hangs off the loader the base used for the sampler, and only the
    // sampler's model link moves to it.
    expect(workflow.Lora_1).toEqual({
      class_type: "LoraLoaderModelOnly",
      inputs: {
        model: ["UNETLoader_Base", 0],
        lora_name: "detail.safetensors",
        strength_model: 0.6,
      },
    });
    expect(workflow.Sampler.inputs.model).toEqual(["Lora_1", 0]);
    expect(Object.keys(workflow)[1]).toBe("Lora_1");

    // The image wiring is untouched by the LoRA splice.
    expect(workflow.LoadImage_1.inputs.image).toBe("a.jpg");
    expect(workflow.LoadImage_2.inputs.image).toBe("b.jpg");
    expect(workflow.TextEncodeQwenImage21.inputs["images.image_2"]).toEqual([
      "LoadImage_2",
      0,
    ]);
    const keys = Object.keys(workflow);
    expect(keys.indexOf("LoadImage_2")).toBe(keys.indexOf("LoadImage_1") + 1);

    // This graph has no CLIPTextEncode node, so the prompt override is a no-op
    // for now — handling it on the encoder's prompt input is follow-up work.
    expect(workflow.TextEncodeQwenImage21.inputs.prompt).toBe("");
  });
});
