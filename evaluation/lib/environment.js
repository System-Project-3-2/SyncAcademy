// SPDX-License-Identifier: MIT
import os from "node:os";
import { OLLAMA_MODEL } from "../../backend/services/ollamaService.js";
import { writeFile } from "./files.js";

const OLLAMA = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const GB = 1024 ** 3;

/** What the measurements are made with. */
export const readEnvironment = async () => {
  const ask = async (path, body) =>
    (
      await fetch(`${OLLAMA}${path}`, body && { method: "POST", body: JSON.stringify(body) })
    ).json();
  const { version } = await ask("/api/version");
  const { details } = await ask("/api/show", { model: OLLAMA_MODEL });
  return {
    date: new Date().toISOString().slice(0, 10),
    processor: os.cpus()[0].model.trim(),
    threads: os.cpus().length,
    memoryGB: Number((os.totalmem() / GB).toFixed(1)),
    freeMemoryAtStartGB: Number((os.freemem() / GB).toFixed(1)),
    system: `${os.type()} ${os.release()}`,
    node: process.version,
    ollama: version,
    chatModel: OLLAMA_MODEL,
    parameters: details.parameter_size,
    quantisation: details.quantization_level,
  };
};

export const saveEnvironment = async (file) =>
  writeFile(file, `${JSON.stringify(await readEnvironment(), null, 2)}\n`);
