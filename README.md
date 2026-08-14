# A_memorix for DeepSeek Harness

[简体中文](README.zh-CN.md)

An out-of-tree DeepSeek Harness bundle that connects the Harness tool runtime to a fixed-namespace A_memorix MCP server.

The bundle starts `a-memorix mcp` as a lifecycle-owned stdio child, exposes the server tools as `mcp__a-memorix__*`, and adds concise guidance for durable memory use. It does not modify DeepSeek Harness or load adapter code into the A_memorix process.

## Requirements

- DeepSeek Harness `0.1.0-rc.6` or a compatible release
- Node.js `^22.19.0` or `>=24.0.0`
- Python 3.12 or later
- A_memorix `>=2.0.0a2,<3.0` with the `mcp` extra

Install A_memorix in the environment that launches DSH:

```sh
python -m pip install "a-memorix[mcp,vector]>=2.0.0a2,<3.0"
```

Install this bundle into each DSH profile that should use memory:

```sh
dsh plugin --profile web add a-memorix-deepseek-harness
dsh plugin --profile headless add a-memorix-deepseek-harness
```

Until the npm package is published, install a checkout or the Git repository instead:

```sh
dsh plugin --profile web add https://github.com/A-Dawn/A_memorix-deepseek-harness.git
```

Restart the selected profile after installation. Startup fails clearly if `a-memorix` is missing or its initial MCP tool discovery fails.

## Defaults

The bundle works without adapter-specific configuration:

| Setting | Default |
| --- | --- |
| Namespace | `deepseek-harness` |
| Data directory | `$DSH_HOME/a-memorix` |
| Namespace creation | enabled |
| MCP reconnect | enabled, 10 attempts |
| Initial connection failure | fails startup |

Every A_memorix namespace feature keeps the default selected by the installed core version. In `2.0.0a2`, relation vectors, relation extraction policy, dual vector pools, and metadata-only fallback are enabled by default. Embedding- and LLM-backed work still requires providers configured by the A_memorix deployment; without them, the core keeps supported sparse and metadata behavior instead of inventing provider credentials.

## Environment

| Variable | Purpose |
| --- | --- |
| `A_MEMORIX_COMMAND` | Override the `a-memorix` executable |
| `A_MEMORIX_NAMESPACE` | Override the fixed namespace |
| `A_MEMORIX_DATA_DIR` | Override the persistent data directory |
| `A_MEMORIX_CONFIG` | Load an A_memorix TOML configuration file |
| `A_MEMORIX_LOG_LEVEL` | Set A_memorix logging level |
| `A_MEMORIX_LOG_FORMAT` | Select `json` or `text` logs |

Each running adapter instance stays bound to one namespace. Use another DSH profile or a custom patch row with another namespace when isolation is required; do not switch namespaces from model tool arguments.

## Available operations

The fixed-namespace server currently publishes memory ingestion, batch ingestion, search, direct reads, deletion, source deletion jobs, job queries, and namespace health. DeepSeek Harness qualifies them under the `mcp__a-memorix__` prefix.

Memory use is model-directed in this release. The guidance encourages recall and durable writes, but the adapter does not silently archive every message. Deterministic automatic recall and automatic turn capture require durable Harness session-event integration and will be added as an explicit policy layer rather than hidden inside the transport bridge.

## License

The adapter bundle is MIT licensed. A_memorix is distributed separately under AGPL-3.0-only, and DeepSeek Harness is distributed separately under its own license.
