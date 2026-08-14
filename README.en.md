# A_memorix for DeepSeek Harness

[简体中文](README.md)

This out-of-tree DeepSeek Harness bundle reads configuration through the DSH settings and credentials services, starts a fixed-namespace A_memorix MCP child, publishes its tools as `mcp__a-memorix__*`, and adds durable-memory guidance.

User configuration lives in two DSH files only: ordinary settings in `$DSH_HOME/settings.yaml` and secrets in `$DSH_HOME/.credentials.yaml`. Users do not need to set any `A_MEMORIX_*` environment variables, and the adapter refuses provider credentials sourced from project or user `.env` files.

## Requirements

- DeepSeek Harness `0.1.0-rc.6` or a compatible release
- Node.js `^22.19.0` or `>=24.0.0`
- Python 3.12 or later
- pnpm available on `PATH` for `dsh plugin` profile management
- A_memorix `>=2.0.0a4,<3.0` with the `mcp` and `vector` extras

`$DSH_HOME` defaults to `~/.dsh` on macOS and Linux, and `%USERPROFILE%\.dsh` on Windows.

## Install

The examples target the `web` profile. Replace it with `headless` for a headless agent.

### 1. Install A_memorix

The standard feature set requires MCP, Faiss vector retrieval, and provider clients:

```sh
python -m pip install "a-memorix[mcp,vector]>=2.0.0a4,<3.0"
a-memorix --version
```

### 2. Install the bundle

The package is currently an alpha, so select the `alpha` channel explicitly:

```sh
dsh plugin --profile web add a-memorix-deepseek-harness@alpha
```

Install it separately for every profile that needs memory:

```sh
dsh plugin --profile headless add a-memorix-deepseek-harness@alpha
```

### 3. Store ordinary settings

Add an `a-memorix` section to `$DSH_HOME/settings.yaml`. Standard mode needs an Embeddings provider, a Chat Completions provider, and the actual embedding dimension:

```yaml
a-memorix:
  command: a-memorix
  namespace: deepseek-harness
  embedding:
    endpoint: https://provider.example/v1
    model: embedding-model
    credentialRef: A_MEMORIX_EMBEDDING_API_KEY
    dimension: 1024
  llm:
    endpoint: https://provider.example/v1
    model: chat-model
    credentialRef: A_MEMORIX_LLM_API_KEY
```

`dimension` must match the provider response. Set `command` to the absolute executable path when `a-memorix` is not on `PATH`. `dataDir` defaults to `$DSH_HOME/a-memorix`.

### 4. Store credentials

Use the references named by the settings document as keys in `$DSH_HOME/.credentials.yaml`:

```yaml
A_MEMORIX_EMBEDDING_API_KEY: "embedding-secret"
A_MEMORIX_LLM_API_KEY: "llm-secret"
```

The adapter resolves these through the DSH Credentials service. A same-named value inherited from the launch environment, project `.env`, or `$DSH_HOME/.env` is refused so hidden external state cannot override the saved files. For an unauthenticated local provider, set its `credentialRef` to an empty string and remove that credential entry.

### 5. Verify and start

Confirm that the composed profile contains `a-memorix-runtime` and `a-memorix-guidance`, then start DSH:

```sh
dsh --profile web --dump-config
dsh --profile web
```

Startup writes `$DSH_HOME/a-memorix/dsh.generated.toml`. It contains no secrets and is only a runtime projection of `settings.yaml`; do not edit it. Restart DSH after changing settings or credentials.

The profile fails clearly when the executable is missing, configuration is incomplete, credentials have the wrong source, provider probes fail, vector pools are unavailable, or initial MCP discovery fails.

## Settings reference

The `a-memorix` section supports these groups. Omitted values use schema defaults:

| Group | Main fields | Defaults |
| --- | --- | --- |
| Root | `command`, `namespace`, `dataDir` | `a-memorix`, `deepseek-harness`, `$DSH_HOME/a-memorix` |
| `mcp` | `mode`, `probeLlm` | `standard`, LLM startup probe enabled |
| `embedding` | `endpoint`, `model`, `credentialRef`, `dimension`, `dimensionRequestMode`, `batchSize`, `maxConcurrent`, `timeoutSeconds` | OpenAI-compatible, 1024 dimensions, concurrency 5, 60-second timeout |
| `embedding.retry` | `maxAttempts`, `delaySeconds`, `maxDelaySeconds`, `backoffMultiplier` | 3, 1 second, 20 seconds, 2x |
| `llm` | `endpoint`, `model`, `credentialRef`, `maxConcurrent`, `maxTokens`, `temperature`, `timeoutSeconds` | OpenAI-compatible, concurrency 3, 8192 tokens, temperature 0, 120-second timeout |
| `llm.retry` | Same fields as Embedding | 3, 1 second, 20 seconds, 2x |
| LLM thinking | `thinkingProtocol`, `thinkingEnabled` | `provider-default`; no extension field is sent |
| `observability` | `logLevel`, `logFormat`, `accessLog`, `serviceName`, `metricsHost`, `metricsPort`, `otlpEndpoint`, `otlpInsecure`, `traceSampleRatio` | JSON INFO logging; metrics and OTLP disabled |
| `connection` | `toolCallTimeoutMs`, `reconnect.enabled`, `initialDelayMs`, `maxDelayMs`, `maxAttempts` | 60-second tool timeout, reconnect enabled, 10 attempts |

`thinkingProtocol` accepts `provider-default`, `enable-thinking`, or `thinking-mode`. The latter two use `thinkingEnabled` as their state.

Use `mcp.mode: degraded` only when partial metadata and sparse behavior is acceptable. Standard mode requires metadata, sparse and graph storage, Embeddings, LLM, paragraph vectors, and relation vectors.

Each adapter instance remains bound to one namespace. Use another DSH profile with a different saved namespace for isolation; model tool arguments cannot switch it dynamically.

## Update and uninstall

Run the install command again to update a profile:

```sh
dsh plugin --profile web add a-memorix-deepseek-harness@alpha
```

Remove the bundle with:

```sh
dsh plugin --profile web remove a-memorix-deepseek-harness
```

Removal leaves the settings section, credentials, and memory data under `$DSH_HOME/a-memorix` intact.

## Available operations

The fixed-namespace server publishes single and batch ingestion, hybrid and semantic search, direct reads, memory deletion, source deletion jobs, job queries, and namespace health. Standard writes maintain metadata, sparse evidence, paragraph vectors, the relation graph, and relation vectors.

Memory use remains model-directed. The adapter does not silently archive every message. Deterministic automatic recall and turn capture belong in a separate policy layer over durable Harness session events.

## License

The adapter bundle is MIT licensed. A_memorix is distributed separately under AGPL-3.0-only, and DeepSeek Harness under its own license.
