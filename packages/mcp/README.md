# @toolars/mcp

A single-entry stdio MCP package for Toolars. Requires Node.js **>=20.0.0**.
MIT licensed. Zero runtime dependencies, no telemetry or network access.

## Run

```sh
npx -y @toolars/mcp@0.2.1
```

The process waits for JSON-RPC messages on stdin. Stdout is reserved for MCP.
For an MCP client supporting command/args configuration:

```json
{
  "mcpServers": {
    "toolars": {
      "command": "npx",
      "args": ["-y", "@toolars/mcp@0.2.1"]
    }
  }
}
```

This package has exactly one executable, `toolars-mcp-server`. npm can therefore
select it automatically without an explicit `-p` executable argument (including
under npm 11 and Official MCP Registry one-click installs). Global installation
is also supported: `npm install -g @toolars/mcp@0.2.1`, then `toolars-mcp-server`.
The executable deliberately differs from `toolars-mcp`, which remains owned by
`@toolars/cli`. Installing both packages does not overwrite either command.
Existing `@toolars/cli` and `@toolars/local-tools` commands remain unchanged.

## Runtime and privacy

This package ships a byte-identical copy of the MCP bundle rebuilt from
`packages/cli`, with the same 14 offline tools and protocol version 2025-11-25:
hash (`md5`/`sha1`/`sha224`/`sha256`/`sha384`/`sha512`), Base64, JWT decoding,
UUID/ULID, timestamps, cron explanation, URL encoding/decoding, prompt/log
secret sanitization, LLM token counting, and JSON-to-TypeScript/Zod conversion.
Its MCP server identity and runtime version remain those of the shared CLI
runtime (`toolars-cli`, 0.2.0); the single-bin MCP distribution version is 0.2.1.
There is no second implementation to audit. JWT decoding does not verify a
signature. Tool inputs/results enter your MCP client's context and may be sent
to its model provider. The website's privacy promise does not cover that client.

## Build and verify from the repository

```sh
npm install --prefix packages/cli --no-audit --no-fund
npm --prefix packages/cli test
npm --prefix packages/mcp run build
npm --prefix packages/mcp test
cd packages/mcp && npm pack
```

`prepack` rebuilds the shared runtime before packing. The tarball contains the
prebuilt executable and needs no installation scripts or development dependencies.
Tests pack and install the real artifact, invoke its installed executable, run
plain `npx -y` against the tarball in an isolated npm cache, and compare all 14
tool schemas with the existing CLI server.
