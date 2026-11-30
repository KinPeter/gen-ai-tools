import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requireWorkflows } from "./workflow-builder/workflow.mjs";
import { requireConfig } from "./jobs/config.mjs";
import { requireInputName } from "./utils/args.mjs";
import {
  queuePrompt,
  waitForCompletion,
  requestMemoryCleanup,
} from "./jobs/comfy.mjs";
import { cleanupOriginals, saveOutputs } from "./jobs/save.mjs";
import { convertOutputs } from "./jobs/convert.mjs";
import { addToLog } from "./jobs/log.mjs";
import { timestamp } from "./utils/naming.mjs";
import { resolveDistPath, resolveOutputPath } from "./utils/paths.mjs";
import { getImageLogConnection } from "../logging/mongodb/client.mjs";

const KEEP_ORIGINALS = process.env.COMFY_KEEP_ORIGINALS === "true";

export async function runJob(
  job,
  { config, dbConnection, outputBaseDir, logPath, logEntries, distBaseDir },
) {
  try {
    const promptId = await queuePrompt(config.server, job.workflow);
    console.log(`Queued: ${promptId}`);
    const historyEntry = await waitForCompletion(config.server, promptId, {
      pollIntervalMs: config.pollIntervalMs,
    });
    // The input option can only keep the PNGs when the env var is false —
    // the env var always wins.
    const shouldKeepOriginals =
      KEEP_ORIGINALS || job.input?.["save-originals"] === true;
    const saved = await saveOutputs({
      server: config.server,
      destBaseDir: outputBaseDir,
      shouldKeepOriginals,
      input: job.input,
      historyEntry,
    });
    await addToLog({
      logPath,
      logEntries,
      job,
      saved,
      promptId,
      historyEntry,
      dbConnection,
    });
    await convertOutputs(saved, {
      outputBaseDir,
      distBaseDir,
    });
    if (!shouldKeepOriginals) {
      await cleanupOriginals(saved);
    }
    return true;
  } catch (err) {
    console.error(err.message);
    if (err.details) console.error(err.details);
    return false;
  }
}

export async function main() {
  const config = await requireConfig();
  console.log(`ComfyUI server: ${config.server} (from ${config.serverSource})`);
  console.log(`Assets: ${config.assetsPath}`);
  const distBaseDir = resolveDistPath(process.env);
  console.log(`Dist: ${distBaseDir}`);
  const outputBaseDir = resolveOutputPath(process.env);
  console.log(`Output: ${outputBaseDir}`);
  const name = requireInputName();
  const dbConnection = await getImageLogConnection();
  const runTs = timestamp();
  const logPath = path.join(outputBaseDir, "logs", `${name}_${runTs}.json`);
  const logEntries = [];
  // Local json logging is disabled
  // await writeLog(logPath, logEntries);

  // Inputs and base workflows come from COMFY_ASSETS_PATH, not from comfyui/.
  const jobs = await requireWorkflows(
    name,
    config.inputsDir,
    config.workflowsDir,
  );
  let allOk = true;
  for (let i = 0; i < jobs.length; i++) {
    console.log(`[${i + 1}/${jobs.length}] Running workflow...`);
    // Debugging: uncomment this line to see the full workflow
    // console.log(JSON.stringify(jobs[i].workflow, null, 2));
    const ok = await runJob(jobs[i], {
      config,
      dbConnection,
      outputBaseDir,
      logPath,
      logEntries,
      distBaseDir,
    });
    if (!ok) allOk = false;
  }

  await requestMemoryCleanup(config.server);
  await dbConnection.client.close();

  return allOk;
}

if (
  process.argv[1] != null &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const ok = await main();
  if (!ok) process.exitCode = 1;
}
