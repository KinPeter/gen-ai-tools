import { describe, expect, it } from "vitest";
import { applyOverrides } from "../../../comfyui/workflow-builder/overrides.mjs";

describe("overrides.mjs", () => {
  function makeBaseWorkflow() {
    return {
      CheckpointLoader_Base: {
        class_type: "CheckpointLoaderSimple",
        inputs: {},
      },
      Sampler: {
        class_type: "KSampler",
        inputs: {
          seed: 0,
          steps: 20,
          cfg: 8,
          model: ["CheckpointLoader_Base", 0],
        },
      },
      EmptyLatentImage: {
        class_type: "EmptyLatentImage",
        inputs: { width: 512, height: 512 },
      },
      PositiveCLIP_Base: {
        class_type: "CLIPTextEncode",
        inputs: { clip: ["CheckpointLoader_Base", 1], text: "base prompt" },
      },
      NegativeCLIP_Base: {
        class_type: "CLIPTextEncode",
        inputs: { clip: ["CheckpointLoader_Base", 1], text: "bad" },
      },
      VAEDecode_1: {
        class_type: "VAEDecode",
        inputs: { vae: ["CheckpointLoader_Base", 2] },
      },
      SaveImage: {
        class_type: "SaveImage",
        inputs: { filename_prefix: "output" },
      },
    };
  }

  // The Qwen img2img graphs carry no CLIPTextEncode nodes: both prompts land
  // on the TextEncodeQwenImage21 encoder's own inputs, which the sampler
  // reads on both sides.
  function makeQwenWorkflow() {
    return {
      UNETLoader_Base: { class_type: "UNETLoader", inputs: {} },
      CLIPLoader_Base: { class_type: "CLIPLoader", inputs: {} },
      LoadImage_1: { class_type: "LoadImage", inputs: { image: "base.jpg" } },
      TextEncodeQwenImage21: {
        class_type: "TextEncodeQwenImage21",
        inputs: {
          prompt: "",
          negative_prompt: "",
          clip: ["CLIPLoader_Base", 0],
          "images.image_1": ["LoadImage_1", 0],
        },
      },
      Sampler: {
        class_type: "KSampler",
        inputs: {
          seed: 0,
          positive: ["TextEncodeQwenImage21", 0],
          negative: ["TextEncodeQwenImage21", 1],
        },
      },
    };
  }

  // A graph with no text encoder of either kind: prompts have nowhere to land.
  function makeEncoderlessWorkflow() {
    return {
      OtherEncoder: { class_type: "OtherEncoder", inputs: {} },
      Sampler: {
        class_type: "KSampler",
        inputs: {
          seed: 0,
          positive: ["OtherEncoder", 0],
          negative: ["OtherEncoder", 1],
        },
      },
    };
  }

  it("overrides sampler steps", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { steps: 50 }, false);
    expect(wf.Sampler.inputs.steps).toBe(50);
  });

  it("overrides sampler cfg", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { cfg: 15 }, false);
    expect(wf.Sampler.inputs.cfg).toBe(15);
  });

  it("sets fixed seed when forceRandomSeed is false", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { seed: 42 }, false);
    expect(wf.Sampler.inputs.seed).toBe(42);
  });

  it("sets random seed when forceRandomSeed is true", () => {
    const wf = makeBaseWorkflow();
    const before = wf.Sampler.inputs.seed;
    applyOverrides(wf, { seed: 42 }, true);
    expect(wf.Sampler.inputs.seed).not.toBe(42);
    expect(wf.Sampler.inputs.seed).not.toBe(before);
    expect(Number.isInteger(wf.Sampler.inputs.seed)).toBe(true);
  });

  it("overrides latent image dimensions", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { size: { width: 768, height: 1024 } }, false);
    expect(wf.EmptyLatentImage.inputs.width).toBe(768);
    expect(wf.EmptyLatentImage.inputs.height).toBe(1024);
  });

  it("overrides only width when height is absent", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { size: { width: 768 } }, false);
    expect(wf.EmptyLatentImage.inputs.width).toBe(768);
    expect(wf.EmptyLatentImage.inputs.height).toBe(512);
  });

  it("overrides SaveImage filename prefix", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { "filename-prefix": "custom" }, false);
    expect(wf.SaveImage.inputs.filename_prefix).toBe("custom");
  });

  it("appends positive prompt text", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { prompt: ["added text"] }, false);
    expect(wf.PositiveCLIP_Base.inputs.text).toBe("base prompt, added text");
  });

  it("appends negative prompt text", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { "negative-prompt": ["ugly"] }, false);
    expect(wf.NegativeCLIP_Base.inputs.text).toBe("bad, ugly");
  });

  it("joins sentence-style items with a space (positive and negative)", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(
      wf,
      {
        prompt: ["dusk.", "A cracked bridge"],
        "negative-prompt": ["overcast.", "muted colors"],
      },
      false,
    );
    expect(wf.PositiveCLIP_Base.inputs.text).toBe(
      "base prompt, dusk. A cracked bridge",
    );
    expect(wf.NegativeCLIP_Base.inputs.text).toBe(
      "bad, overcast. muted colors",
    );
  });

  it("appends multiple prompt parts with commas", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { prompt: ["part one", "part two"] }, false);
    expect(wf.PositiveCLIP_Base.inputs.text).toBe(
      "base prompt, part one, part two",
    );
  });

  it("skips empty prompt parts", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { prompt: ["  ", "real", ""] }, false);
    expect(wf.PositiveCLIP_Base.inputs.text).toBe("base prompt, real");
  });

  it("appends positive prompt to the Qwen encoder's prompt input", () => {
    const wf = makeQwenWorkflow();
    applyOverrides(wf, { prompt: ["a red fox", "in autumn light"] }, false);
    expect(wf.TextEncodeQwenImage21.inputs.prompt).toBe(
      "a red fox, in autumn light",
    );
    // The encoder must not grow a stray `text` input.
    expect(wf.TextEncodeQwenImage21.inputs.text).toBeUndefined();
  });

  it("appends negative prompt to the Qwen encoder's negative_prompt input", () => {
    const wf = makeQwenWorkflow();
    applyOverrides(wf, { "negative-prompt": ["blurry, low quality"] }, false);
    expect(wf.TextEncodeQwenImage21.inputs.negative_prompt).toBe(
      "blurry, low quality",
    );
    expect(wf.TextEncodeQwenImage21.inputs.text).toBeUndefined();
  });

  it("appends Qwen prompts onto a non-empty base prompt", () => {
    const wf = makeQwenWorkflow();
    wf.TextEncodeQwenImage21.inputs.prompt = "base scene";
    wf.TextEncodeQwenImage21.inputs.negative_prompt = "bad base";
    applyOverrides(
      wf,
      { prompt: ["more detail"], "negative-prompt": ["sharper"] },
      false,
    );
    expect(wf.TextEncodeQwenImage21.inputs.prompt).toBe(
      "base scene, more detail",
    );
    expect(wf.TextEncodeQwenImage21.inputs.negative_prompt).toBe(
      "bad base, sharper",
    );
  });

  it("throws when the workflow has neither CLIP nor Qwen encoder nodes", () => {
    const wf = makeEncoderlessWorkflow();
    expect(() => applyOverrides(wf, { prompt: ["x"] }, false)).toThrow(
      '"prompt" requires a CLIPTextEncode node or a TextEncodeQwenImage21 encoder in the base workflow',
    );
    expect(() =>
      applyOverrides(wf, { "negative-prompt": ["y"] }, false),
    ).toThrow(
      '"negative-prompt" requires a CLIPTextEncode node or a TextEncodeQwenImage21 encoder in the base workflow',
    );
    // The failed override must not have invented a text field anywhere.
    expect(wf.OtherEncoder.inputs).toEqual({});
  });

  it("stays silent for a missing or blank-only prompt on an encoderless graph", () => {
    const wf = makeEncoderlessWorkflow();
    expect(() =>
      applyOverrides(wf, { prompt: ["  ", ""], "negative-prompt": [] }, false),
    ).not.toThrow();
    expect(wf.OtherEncoder.inputs).toEqual({});
  });

  it("applies loras when provided", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(
      wf,
      {
        loras: [{ name: "test.safetensors", strength: 0.8 }],
      },
      false,
    );
    expect(wf.Lora_1).toBeDefined();
    expect(wf.Lora_1.class_type).toBe("LoraLoader");
    expect(wf.Lora_1.inputs.lora_name).toBe("test.safetensors");
    expect(wf.Lora_1.inputs.strength_model).toBe(0.8);
    expect(wf.Lora_1.inputs.strength_clip).toBe(0.8);
    expect(wf.Sampler.inputs.model).toEqual(["Lora_1", 0]);
  });

  it("sets clip-skip override", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, { "clip-skip": -1 }, false);
    expect(wf.ClipSkip_Base).toBeDefined();
    expect(wf.ClipSkip_Base.class_type).toBe("CLIPSetLastLayer");
    expect(wf.ClipSkip_Base.inputs.stop_at_clip_layer).toBe(-1);
    // Clips rewired to ClipSkip_Base
    expect(wf.PositiveCLIP_Base.inputs.clip).toEqual(["ClipSkip_Base", 0]);
    expect(wf.NegativeCLIP_Base.inputs.clip).toEqual(["ClipSkip_Base", 0]);
  });

  it("handles workflow without EmptyLatentImage gracefully", () => {
    const wf = {
      CheckpointLoader_Base: {
        class_type: "CheckpointLoaderSimple",
        inputs: {},
      },
      Sampler: { class_type: "KSampler", inputs: {} },
    };
    // Should not throw even though there's no EmptyLatentImage
    expect(() =>
      applyOverrides(
        wf,
        { steps: 50, size: { width: 640, height: 480 } },
        false,
      ),
    ).not.toThrow();
    expect(wf.Sampler.inputs.steps).toBe(50);
    expect(wf.EmptyLatentImage).toBeUndefined();
  });

  it("handles workflow without SaveImage gracefully", () => {
    const wf = {
      CheckpointLoader_Base: {
        class_type: "CheckpointLoaderSimple",
        inputs: {},
      },
      Sampler: { class_type: "KSampler", inputs: {} },
    };
    // Should not throw even though there's no SaveImage
    expect(() =>
      applyOverrides(wf, { "filename-prefix": "custom" }, false),
    ).not.toThrow();
  });

  it("does not modify workflow when no overrides are provided", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, {}, false);
    // Seed should be random (no seed override), but no error
    expect(wf.Sampler.inputs.steps).toBe(20);
    expect(wf.Sampler.inputs.cfg).toBe(8);
  });

  it("overrides sampler_name when sampler is set", () => {
    const wf = makeBaseWorkflow();
    wf.Sampler.inputs.sampler_name = "euler";
    applyOverrides(wf, { sampler: "ddpm" }, false);
    expect(wf.Sampler.inputs.sampler_name).toBe("ddpm");
  });

  it("overrides scheduler when scheduler is set", () => {
    const wf = makeBaseWorkflow();
    wf.Sampler.inputs.scheduler = "normal";
    applyOverrides(wf, { scheduler: "karras" }, false);
    expect(wf.Sampler.inputs.scheduler).toBe("karras");
  });

  it("overrides both sampler and scheduler together", () => {
    const wf = makeBaseWorkflow();
    wf.Sampler.inputs.sampler_name = "euler";
    wf.Sampler.inputs.scheduler = "normal";
    applyOverrides(wf, { sampler: "lcm", scheduler: "kl_optimal" }, false);
    expect(wf.Sampler.inputs.sampler_name).toBe("lcm");
    expect(wf.Sampler.inputs.scheduler).toBe("kl_optimal");
  });

  it("preserves base sampler_name when sampler is not provided", () => {
    const wf = makeBaseWorkflow();
    wf.Sampler.inputs.sampler_name = "euler";
    applyOverrides(wf, {}, false);
    expect(wf.Sampler.inputs.sampler_name).toBe("euler");
  });

  it("preserves base scheduler when scheduler is not provided", () => {
    const wf = makeBaseWorkflow();
    wf.Sampler.inputs.scheduler = "normal";
    applyOverrides(wf, {}, false);
    expect(wf.Sampler.inputs.scheduler).toBe("normal");
  });

  // --- Minor coverage additions from review ---

  it('applies empty-string sampler override (sampler: "")', () => {
    const wf = makeBaseWorkflow();
    wf.Sampler.inputs.sampler_name = "euler";
    applyOverrides(wf, { sampler: "" }, false);
    // `"" != null` is true, so empty string is applied (not skipped).
    expect(wf.Sampler.inputs.sampler_name).toBe("");
  });

  it("applies sampler when base lacks sampler_name", () => {
    const wf = makeBaseWorkflow();
    // Remove sampler_name so the base has none.
    delete wf.Sampler.inputs.sampler_name;
    expect(wf.Sampler.inputs.sampler_name).toBeUndefined();
    applyOverrides(wf, { sampler: "lcm" }, false);
    expect(wf.Sampler.inputs.sampler_name).toBe("lcm");
  });

  it("applies scheduler when base lacks scheduler", () => {
    const wf = makeBaseWorkflow();
    // Remove scheduler so the base has none.
    delete wf.Sampler.inputs.scheduler;
    expect(wf.Sampler.inputs.scheduler).toBeUndefined();
    applyOverrides(wf, { scheduler: "karras" }, false);
    expect(wf.Sampler.inputs.scheduler).toBe("karras");
  });

  it("sets random seed when no seed is provided but forceRandomSeed is true", () => {
    const wf = makeBaseWorkflow();
    applyOverrides(wf, {}, true);
    expect(wf.Sampler.inputs.seed).not.toBe(0);
  });
});
