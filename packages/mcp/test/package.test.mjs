import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = fileURLToPath(new URL("../../cli/", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const request =
  [
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "package-test", version: "1" },
      },
    },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  ]
    .map((message) => JSON.stringify(message))
    .join("\n") + "\n";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: 60000,
    ...options,
  });
  assert.ifError(result.error);
  assert.equal(
    result.status,
    0,
    `${command}: ${result.stderr}\n${result.stdout}`,
  );
  return result;
}

function probe(command, args, options) {
  const result = run(command, args, { ...options, input: request });
  const warnings = result.stderr.split("\n").filter(Boolean);
  if (command === npx) {
    assert.ok(
      warnings.every((line) =>
        /^npm warn Unknown env config "https?-proxy"\./u.test(line),
      ),
      result.stderr,
    );
  } else {
    assert.equal(result.stderr, "", "MCP runtime stderr must remain clean");
  }
  const messages = result.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(
    messages.length,
    2,
    "stdout contains only two JSON-RPC responses",
  );
  assert.equal(messages[0].id, 1);
  assert.equal(messages[0].result.protocolVersion, "2025-11-25");
  assert.equal(messages[1].id, 2);
  assert.equal(messages[1].result.tools.length, 14);
  return messages;
}

test(
  "packed single-bin artifact runs through installed bin and plain npx",
  { timeout: 180000 },
  () => {
    const temp = mkdtempSync(join(tmpdir(), "toolars-mcp-test-"));
    // Preserve platform CA settings. A fresh cache prevents existing npm packages
    // from accidentally satisfying the test. No credential is needed or created.
    const env = Object.fromEntries(
      [
        "PATH",
        "SystemRoot",
        "WINDIR",
        "NODE_EXTRA_CA_CERTS",
        "SSL_CERT_FILE",
        "SSL_CERT_DIR",
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "ALL_PROXY",
        "NO_PROXY",
        "http_proxy",
        "https_proxy",
        "all_proxy",
        "no_proxy",
      ]
        .filter((key) => process.env[key] !== undefined)
        .map((key) => [key, process.env[key]]),
    );
    Object.assign(env, {
      HOME: temp,
      USERPROFILE: temp,
      npm_config_cache: join(temp, "cache"),
      npm_config_update_notifier: "false",
      npm_config_userconfig: join(temp, "user.npmrc"),
      npm_config_globalconfig: join(temp, "global.npmrc"),
    });
    writeFileSync(env.npm_config_userconfig, "");
    writeFileSync(env.npm_config_globalconfig, "");
    try {
      const packed = JSON.parse(
        run(npm, ["pack", "--json", "--pack-destination", temp], {
          cwd: root,
          env,
        }).stdout,
      );
      assert.equal(packed.length, 1);
      assert.deepEqual(packed[0].files.map((file) => file.path).sort(), [
        "LICENSE",
        "README.md",
        "dist/mcp.mjs",
        "package.json",
      ]);
      const tarball = join(temp, packed[0].filename);
      run(
        npm,
        [
          "install",
          "--prefix",
          temp,
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
          tarball,
        ],
        { cwd: temp, env },
      );
      const installed = join(temp, "node_modules/@toolars/mcp");
      const manifest = JSON.parse(
        readFileSync(join(installed, "package.json"), "utf8"),
      );
      assert.deepEqual(manifest.bin, {
        "toolars-mcp-server": "dist/mcp.mjs",
      });
      assert.equal(manifest.mcpName, "io.github.aixtral/toolars");
      assert.equal(manifest.engines.node, ">=20.0.0");
      assert.equal(manifest.license, "MIT");
      assert.equal(manifest.dependencies, undefined);
      assert.deepEqual(
        readFileSync(join(installed, "dist/mcp.mjs")),
        readFileSync(join(cli, "dist/mcp.mjs")),
      );
      const reference = probe(process.execPath, [join(cli, "dist/mcp.mjs")], {
        cwd: temp,
        env,
      });
      const bin = join(temp, "node_modules/.bin/toolars-mcp-server");
      if (process.platform !== "win32") {
        assert.equal(
          realpathSync(bin),
          realpathSync(join(installed, "dist/mcp.mjs")),
        );
        assert.deepEqual(probe(bin, [], { cwd: temp, env }), reference);
      }
      // No executable-selection args: this exercises npm's single-bin heuristic.
      assert.deepEqual(
        probe(npx, ["-y", `file:${tarball}`], { cwd: temp, env }),
        reference,
      );

      // Guard against server.json drifting back to a multi-bin package.
      const serverJsonCandidates = [
        join(repoRoot, "open-source/server.json"),
        join(repoRoot, "server.json"),
      ];
      const serverJsonPath = serverJsonCandidates.find((candidate) =>
        existsSync(candidate),
      );
      if (serverJsonPath) {
        const serverJson = JSON.parse(readFileSync(serverJsonPath, "utf8"));
        assert.equal(serverJson.version, manifest.version);
        assert.equal(serverJson.packages.length, 1);
        assert.equal(serverJson.packages[0].identifier, "@toolars/mcp");
        assert.equal(serverJson.packages[0].version, manifest.version);
        assert.equal(serverJson.packages[0].runtimeHint, "npx");
        assert.equal(serverJson.packages[0].packageArguments, undefined);
      }
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
);
