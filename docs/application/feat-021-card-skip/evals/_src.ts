// Shared helper for feat-021's source checks: read a shipped file by its repo path.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const src = (p: string) => readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8");
