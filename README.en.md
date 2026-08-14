# A_memorix for DeepSeek Harness

[简体中文](README.md)

An out-of-tree DeepSeek Harness bundle that connects the Harness tool runtime to a fixed-namespace A_memorix MCP server.

The bundle starts `a-memorix mcp` as a lifecycle-owned stdio child, exposes the server tools as `mcp__a-memorix__*`, and adds concise guidance for durable memory use. It does not modify DeepSeek Harness or load adapter code into the A_memorix process.

## Requirements

- DeepSeek Harness `0.1.0-rc.6` or a compatible release
- Node.js `^22.19.0` or `>=24.0.0`
- Python 3.12 or later
- A_memorix `>=2.0.0a3,<3.0` with the `mcp` and `vector` extras

Install A_memorix in the environment that launches DSH:

```sh
python -m pip install "a-memorix[mcp,vector]>=2.0.0a3,<3.0"
```

Standard mode requires OpenAI-compatible Embeddings and Chat Completions providers:

```sh
export A_MEMORIX_EMBEDDING_ENDPOINT="https://provider.example/v1"
export A_MEMORIX_EMBEDDING_MODEL="embedding-model"
export A_MEMORIX_EMBEDDING_API_KEY="..."
export A_MEMORIX_EMBEDDING_DIMENSION="1024"
export A_MEMORIX_LLM_ENDPOINT="https://provider.example/v1"
export A_MEMORIX_LLM_MODEL="chat-model"
export A_MEMORIX_LLM_API_KEY="..."
```

The configured dimension must match the provider response. Startup probes both providers before registering tools with DSH.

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

Beyond the providers above, the bundle needs no adapter-specific configuration:

| Setting | Default |
| --- | --- |
| Namespace | `deepseek-harness` |
| Data directory | `$DSH_HOME/a-memorix` |
| Namespace creation | enabled |
| MCP reconnect | enabled, 10 attempts |
| Runtime mode | `standard` |
| Provider, vector pool, or initial connection failure | fails startup |

Relation extraction, relation vectors, paragraph vectors, sparse retrieval, episodes, and person profiles are enabled by default. Standard mode requires metadata, sparse, graph, Embedding, LLM, paragraph-vector, and relation-vector capabilities to be ready. Runtime provider failures are reported as degraded health.

Set `A_MEMORIX_MCP_MODE=degraded` only when partial metadata or sparse behavior is acceptable. That mode is outside the plugin's standard capability guarantee.

## Environment

| Variable | Purpose |
| --- | --- |
| `A_MEMORIX_COMMAND` | Override the `a-memorix` executable |
| `A_MEMORIX_NAMESPACE` | Override the fixed namespace |
| `A_MEMORIX_DATA_DIR` | Override the persistent data directory |
| `A_MEMORIX_CONFIG` | Load an A_memorix TOML configuration file |
| `A_MEMORIX_MCP_MODE` | Select `standard` or explicit `degraded` mode |
| `A_MEMORIX_MCP_PROBE_LLM` | Enable the startup LLM probe; defaults to true |
| `A_MEMORIX_EMBEDDING_ENDPOINT` | OpenAI-compatible Embeddings endpoint |
| `A_MEMORIX_EMBEDDING_MODEL` | Embedding model |
| `A_MEMORIX_EMBEDDING_API_KEY` | Embedding credential |
| `A_MEMORIX_EMBEDDING_API_KEY_FILE` | File-based Embedding credential |
| `A_MEMORIX_EMBEDDING_DIMENSION` | Actual vector dimension; defaults to 1024 |
| `A_MEMORIX_LLM_ENDPOINT` | OpenAI-compatible Chat Completions endpoint |
| `A_MEMORIX_LLM_MODEL` | Text-generation model |
| `A_MEMORIX_LLM_API_KEY` | LLM credential |
| `A_MEMORIX_LLM_API_KEY_FILE` | File-based LLM credential |
| `A_MEMORIX_LOG_LEVEL` | Set A_memorix logging level |
| `A_MEMORIX_LOG_FORMAT` | Select `json` or `text` logs |

Each running adapter instance stays bound to one namespace. Use another DSH profile or a custom patch row with another namespace when isolation is required; do not switch namespaces from model tool arguments.

## Available operations

The fixed-namespace server publishes memory ingestion, batch ingestion, hybrid and semantic search, direct reads, deletion, source deletion jobs, job queries, and namespace health. Standard writes maintain metadata, sparse evidence, paragraph vectors, the relation graph, and relation vectors; deletion cleans the corresponding data. DeepSeek Harness qualifies the tools under the `mcp__a-memorix__` prefix.

Memory use is model-directed in this release. The guidance encourages recall and durable writes, but the adapter does not silently archive every message. Deterministic automatic recall and automatic turn capture require durable Harness session-event integration and will be added as an explicit policy layer rather than hidden inside the transport bridge.

## License

The adapter bundle is MIT licensed. A_memorix is distributed separately under AGPL-3.0-only, and DeepSeek Harness is distributed separately under its own license.
