import { spawnSync } from "node:child_process";
import { chmod, copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// One runtime, not a fork: rebuild the CLI's audited MCP entry and ship the
// exact same bytes. Install packages/cli's development dependencies first.
const source = new URL("../cli/", import.meta.url);
const built = spawnSync(
  process.execPath,
  [fileURLToPath(new URL("build.mjs", source))],
  {
    cwd: fileURLToPath(new URL("../../", source)),
    stdio: "inherit",
  },
);
if (built.error) throw built.error;
if (built.status !== 0) process.exit(built.status ?? 1);
await mkdir(new URL("dist/", import.meta.url), { recursive: true });
await copyFile(
  new URL("dist/mcp.mjs", source),
  new URL("dist/mcp.mjs", import.meta.url),
);
await chmod(new URL("dist/mcp.mjs", import.meta.url), 0o755);
