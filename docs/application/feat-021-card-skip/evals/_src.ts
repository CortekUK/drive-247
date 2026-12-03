// Shared helper for feat-021's source checks: read a shipped file by its repo path.
// Line endings are normalised, because a Windows checkout turns them into CRLF.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CRLF = /\r\n/g;

export const src = (p: string) =>
  readFileSync(fileURLToPath(new URL(`../../../../${p}`, import.meta.url)), "utf8").replace(CRLF, "\n");
