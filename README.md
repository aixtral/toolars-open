# Toolars Open

An open-source test harness for checking whether [Toolars](https://toolars.com/) uploads files during browser-based processing. Run it against the live site with synthetic inputs and get a JSON receipt tied to the deployment you tested.

**What we observed.** All six scenarios completed with zero observed uploads, zero test markers in requests, and zero unexpected cross-origin requests. Each result applies to the measured steps in headless Chromium with service workers disabled. The harness records request metadata, including requests from dedicated Web Workers. [Example JSON receipt](https://github.com/aixtral/toolars-open/blob/main/evidence-harness/receipts/2026-09-27-release-167525f512a4fa8a.json) · [CI runs and recent receipts](https://github.com/aixtral/toolars-open/actions/workflows/privacy-proof.yml)

**Use Toolars in an MCP client.** Launch the local stdio server with `npx -y @toolars/mcp@0.2.1`. It exposes 14 offline developer tools. Your MCP client may send tool inputs and results to its model provider. [Client setup](https://github.com/aixtral/toolars-open/blob/main/packages/mcp/README.md#run) · [Official MCP Registry record](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.aixtral%2Ftoolars/versions)

## Six scenarios tested on the live site

| Scenario | What the harness exercises |
|---|---|
| PNG → JPEG | Convert and download a JPEG after warm-up. |
| HEIC → JPEG | Convert and download a JPEG after the decoder loads on the first run. |
| Image OCR | Run English and Simplified Chinese recognition, check the resulting text, and check where the language packs load from. |
| PDF rotation | Rotate the bundled sample and download the result. |
| CSV → XLSX | Deduplicate a synthetic CSV, hand it off to the Excel converter in the same tab, and download the XLSX. |
| Custom text chain | Run two transformations and verify the copied result. |

## Run the check yourself

From the repository root, use Node.js `>=24.15.0 <25`.

```bash
cd evidence-harness
npm install
npx playwright install chromium
npm run verify -- --base-url https://toolars.com
node verify-live-privacy-proof.mjs --receipt privacy-proof-receipt.json
```

The capture writes `privacy-proof-receipt.json`. The final command checks that the receipt still matches the live deployment. A `violation` records an observed boundary crossing. An `inconclusive` result means the run could not establish a result for one or more scenarios. [Measurement details](https://github.com/aixtral/toolars-open/tree/main/evidence-harness)

## Continuous verification

[![Privacy proof](https://github.com/aixtral/toolars-open/actions/workflows/privacy-proof.yml/badge.svg)](https://github.com/aixtral/toolars-open/actions/workflows/privacy-proof.yml)

The workflow runs on pushes to `main`, on pull requests, and on a daily schedule
at 03:17 UTC. It rebuilds the packages, runs their tests, and captures a new
receipt against the live site. It retries inconclusive captures and fails
immediately on observed violations. The run log and receipt show the reason
for a failure.

## What is published

| Path | What it is |
|---|---|
| [`evidence-harness/`](evidence-harness/) | The browser test harness and sample receipts. |
| [`packages/cli/`](packages/cli/README.md#installing-from-npm) | `@toolars/cli`, the CLI and stdio MCP server for hashing, Base64, JWT decoding, UUID/ULID, timestamps, cron, URL encoding, prompt and log sanitizing, token counts, and JSON-to-TypeScript/Zod conversion. |
| [`packages/mcp/`](packages/mcp/) | `@toolars/mcp`, the single-entry stdio package. It ships a byte-identical copy of `packages/cli/dist/mcp.mjs`. |
| [`packages/local-tools/`](packages/local-tools/) | `@toolars/local-tools`, a smaller CLI and stdio MCP server for JSON formatting and SHA-256, shipped as runnable source. |

All of it is MIT-licensed (see `LICENSE`). `THIRD-PARTY.md` states the exact
scope and lists third-party components.

## What is deliberately _not_ published

This is an **open-core** distribution, not the whole product. Not included:

- the website application (routing, SEO layer, catalog, editorial content, the
  13 localized content sets);
- the tool implementations and Web Workers that the website ships, **in source
  form** — with one deliberate exception: `packages/*/vendor/` carries the site
  runner cores these two packages import (20 files for the CLI, 2 for
  local-tools), because without them the packages could not be rebuilt or
  re-tested here. The `packages/cli` bundle also inlines compiled copies of the
  same cores, matching the `@toolars/cli` npm release. Both are
  covered by this repository's MIT license;
- runtime assets (WASM engines, OCR language packs, fonts, PDF.js);
- internal engineering, product, and audit documentation;
- any deployment configuration, credentials, or analytics configuration.

That boundary is the point: the harness verifies **the deployed site**, so
independent verification does not require the site's source. See
`evidence-harness/README.md` for exactly what the harness does and does not
prove.

## Running the CLI and MCP server

```bash
cd packages/cli
node dist/cli.mjs hash --sha256 "hello"
node dist/mcp.mjs   # stdio MCP server
```

`dist/` is committed and copied from the private build output, so
running it needs no install and no build. Review that bundle if you want to see
the code you would actually execute: it is unminified, and its section comments
name the source file each part came from.

You can also rebuild it here and re-run the same test vectors the private
workspace runs. Each package carries the exact site core closure it depends on
under `vendor/`, so neither needs the private repository:

```bash
cd packages/cli
npm install          # esbuild + vitest, declared as devDependencies
npm run build        # writes dist/ from src/ plus vendor/
npm test             # shared digest vectors and CLI/MCP boundary tests
```

```bash
cd packages/local-tools
npm install          # esbuild + prettier
node build.mjs       # regenerates src/json-core.mjs from vendor/
node --test test/*.test.mjs
```

`vendor/` holds copies of the site runner cores these packages import, produced
by the exporter and byte-identical to the private ones. They are published as
source on purpose: a reader who can rebuild the package and re-run its vectors
can check the results instead of trusting them. Rebuilding in the exported layout changes source-path comments in the CLI
bundles and local-tools generated core. Compare executable content separately
from these comments; a rebuild is not claimed to reproduce the original
manifest byte for byte.

All packages are local-stdio only. Their inputs and results enter the calling
client's context and may reach that client's model provider; the website's
privacy promise does not extend to the client. Each package's README states
this scope.

## Reporting a problem with this code

Open an issue on the public repository. Security reports follow the process in
that repository's `SECURITY.md`.

## License

MIT — see `LICENSE`. Scope and third-party components: `THIRD-PARTY.md` and
`evidence-harness/fixtures/PROVENANCE.md`.
