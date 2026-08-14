/**
 * DSH settings and credentials bridge for the A_memorix MCP runtime.
 */

import { mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { credentialRef } from '@deepseek-ai/dsh-credentials'
import * as McpClient from '@deepseek-ai/dsh-mcp-client'
import { settingsNamespace } from '@deepseek-ai/dsh-settings'
import z from '@deepseek-ai/schemastery'
import { stringify } from 'smol-toml'

const SETTINGS_NAMESPACE = settingsNamespace('a-memorix')
const EMBEDDING_CREDENTIAL = 'A_MEMORIX_EMBEDDING_API_KEY'
const LLM_CREDENTIAL = 'A_MEMORIX_LLM_API_KEY'
const NAMESPACE_PATTERN = /^[a-z0-9][a-z0-9._-]{0,127}$/

const RetrySettings = z.object({
  maxAttempts: z.number().step(1).min(1).default(3),
  delaySeconds: z.number().min(0).default(1),
  maxDelaySeconds: z.number().min(0).default(20),
  backoffMultiplier: z.number().min(1).default(2),
})

const EmbeddingSettings = z.object({
  endpoint: z.string().default(''),
  model: z.string().default(''),
  credentialRef: z.string().role('credential-ref').default(EMBEDDING_CREDENTIAL),
  dimension: z.number().step(1).min(1).default(1024),
  dimensionRequestMode: z.union(['explicit', 'always', 'never']).default('explicit'),
  batchSize: z.number().step(1).min(1).default(32),
  maxConcurrent: z.number().step(1).min(1).default(5),
  timeoutSeconds: z.number().min(Number.MIN_VALUE).default(60),
  retry: RetrySettings,
})

const LlmSettings = z.object({
  endpoint: z.string().default(''),
  model: z.string().default(''),
  credentialRef: z.string().role('credential-ref').default(LLM_CREDENTIAL),
  maxConcurrent: z.number().step(1).min(1).default(3),
  maxTokens: z.number().step(1).min(1).default(8192),
  temperature: z.number().min(0).max(2).default(0),
  timeoutSeconds: z.number().min(Number.MIN_VALUE).default(120),
  retry: RetrySettings,
  thinkingProtocol: z.union(['provider-default', 'enable-thinking', 'thinking-mode']).default('provider-default'),
  thinkingEnabled: z.boolean().default(false),
})

/** DSH `settings.yaml` schema owned by this adapter. */
export const Settings = z.object({
  command: z.string().default('a-memorix'),
  namespace: z.string().default('deepseek-harness'),
  dataDir: z.string(),
  mcp: z.object({
    mode: z.union(['standard', 'degraded']).default('standard'),
    probeLlm: z.boolean().default(true),
  }),
  embedding: EmbeddingSettings,
  llm: LlmSettings,
  observability: z.object({
    logLevel: z.string().default('INFO'),
    logFormat: z.union(['json', 'text']).default('json'),
    accessLog: z.boolean().default(true),
    serviceName: z.string().default('a-memorix'),
    metricsHost: z.string().default('127.0.0.1'),
    metricsPort: z.number().step(1).min(1).max(65535),
    otlpEndpoint: z.string().default(''),
    otlpInsecure: z.boolean().default(false),
    traceSampleRatio: z.number().min(0).max(1).default(0.1),
  }),
  connection: z.object({
    toolCallTimeoutMs: z.number().step(1).min(1).default(60000),
    reconnect: z.object({
      enabled: z.boolean().default(true),
      initialDelayMs: z.number().step(1).min(1).default(500),
      maxDelayMs: z.number().step(1).min(1).default(30000),
      maxAttempts: z.number().step(1).min(1).default(10),
    }),
  }),
})

/** Cordis composition config for generated-file locations. */
export const Config = z.object({
  configPath: z.string().required(),
  dataDir: z.string().required(),
})

/** Cordis plugin name. */
export const name = 'a-memorix-runtime'

/** Services consumed by the runtime bridge. */
export const inject = ['settings', 'credentials', 'tools']

function validateProvider(provider, label) {
  const endpoint = provider.endpoint.trim()
  const model = provider.model.trim()
  if (Boolean(endpoint) !== Boolean(model)) {
    throw new Error(`a-memorix: ${label} endpoint 与 model 必须同时配置`)
  }
  if (endpoint) {
    let url
    try {
      url = new URL(endpoint)
    } catch {
      throw new Error(`a-memorix: ${label} endpoint 必须是有效的 HTTP(S) URL`)
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`a-memorix: ${label} endpoint 必须是 HTTP(S) URL`)
    }
  }
  if (provider.credentialRef) credentialRef(provider.credentialRef)
}

/**
 * Validate constraints that the declarative schema cannot express.
 * @param {object} settings resolved adapter settings
 */
export function validateSettings(settings) {
  if (!settings.command.trim()) throw new Error('a-memorix: command 不能为空')
  if (!NAMESPACE_PATTERN.test(settings.namespace)) {
    throw new Error('a-memorix: namespace 必须匹配 ^[a-z0-9][a-z0-9._-]{0,127}$')
  }
  if (!settings.dataDir.trim()) throw new Error('a-memorix: dataDir 不能为空')
  validateProvider(settings.embedding, 'Embedding')
  validateProvider(settings.llm, 'LLM')
  if (settings.embedding.retry.maxDelaySeconds < settings.embedding.retry.delaySeconds) {
    throw new Error('a-memorix: Embedding retry.maxDelaySeconds 不能小于 delaySeconds')
  }
  if (settings.llm.retry.maxDelaySeconds < settings.llm.retry.delaySeconds) {
    throw new Error('a-memorix: LLM retry.maxDelaySeconds 不能小于 delaySeconds')
  }
  if (settings.connection.reconnect.maxDelayMs < settings.connection.reconnect.initialDelayMs) {
    throw new Error('a-memorix: connection.reconnect.maxDelayMs 不能小于 initialDelayMs')
  }
}

function retryConfig(retry) {
  return {
    max_attempts: retry.maxAttempts,
    retry_delay_seconds: retry.delaySeconds,
    retry_max_delay_seconds: retry.maxDelaySeconds,
    retry_backoff_multiplier: retry.backoffMultiplier,
  }
}

/**
 * Translate DSH settings into the secret-free A_memorix TOML document.
 * @param {object} settings resolved adapter settings
 * @returns {object} TOML-compatible configuration
 */
export function createCoreConfig(settings) {
  const llm = {
    provider: 'openai-compatible',
    endpoint: settings.llm.endpoint,
    model: settings.llm.model,
    max_concurrent: settings.llm.maxConcurrent,
    max_tokens: settings.llm.maxTokens,
    temperature: settings.llm.temperature,
    timeout_seconds: settings.llm.timeoutSeconds,
    ...retryConfig(settings.llm.retry),
  }
  if (settings.llm.thinkingProtocol === 'enable-thinking') {
    llm.enable_thinking = settings.llm.thinkingEnabled
  } else if (settings.llm.thinkingProtocol === 'thinking-mode') {
    llm.thinking_mode = settings.llm.thinkingEnabled ? 'enabled' : 'disabled'
  }

  const observability = {
    log_level: settings.observability.logLevel,
    log_format: settings.observability.logFormat,
    access_log: settings.observability.accessLog,
    service_name: settings.observability.serviceName,
    metrics_host: settings.observability.metricsHost,
    otlp_endpoint: settings.observability.otlpEndpoint,
    otlp_insecure: settings.observability.otlpInsecure,
    trace_sample_ratio: settings.observability.traceSampleRatio,
  }
  if (settings.observability.metricsPort !== undefined) {
    observability.metrics_port = settings.observability.metricsPort
  }

  return {
    server: { data_dir: settings.dataDir },
    observability,
    providers: {
      embedding: {
        provider: 'openai-compatible',
        endpoint: settings.embedding.endpoint,
        model: settings.embedding.model,
        dimension: settings.embedding.dimension,
        dimension_request_mode: settings.embedding.dimensionRequestMode,
        batch_size: settings.embedding.batchSize,
        max_concurrent: settings.embedding.maxConcurrent,
        timeout_seconds: settings.embedding.timeoutSeconds,
        ...retryConfig(settings.embedding.retry),
      },
      llm,
    },
    mcp: {
      mode: settings.mcp.mode,
      probe_llm: settings.mcp.probeLlm,
    },
  }
}

async function writeGeneratedConfig(path, settings) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  const temporary = `${path}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(temporary, stringify(createCoreConfig(settings)), { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, path)
  } catch (error) {
    await unlink(temporary).catch((cleanupError) => {
      if (cleanupError?.code !== 'ENOENT') throw cleanupError
    })
    throw error
  }
}

function assertManagedCredentialSource(source, ref, label) {
  if (!['env', 'project-env', 'user-env'].includes(source)) return
  throw new Error(
    `a-memorix: ${label} 凭据 ${ref} 必须保存在 DSH .credentials.yaml，不能来自环境变量或 .env`,
  )
}

async function resolveCredential(ctx, ref, label) {
  if (!ref) return undefined
  const validatedRef = credentialRef(ref)
  const info = await ctx.credentials.describe(validatedRef)
  assertManagedCredentialSource(info.source, ref, label)
  const resolved = await ctx.credentials.resolve(validatedRef)
  if (!resolved) {
    throw new Error(`a-memorix: ${label} 凭据 ${ref} 尚未写入 DSH .credentials.yaml`)
  }
  assertManagedCredentialSource(resolved.source, ref, label)
  return resolved.value
}

/**
 * Register the settings namespace and start the configured A_memorix MCP child.
 * @param {import('@deepseek-ai/cordis').Context} ctx Cordis plugin context
 * @param {{ configPath: string, dataDir: string }} config composition paths
 */
export async function apply(ctx, config) {
  const scope = ctx.settings.register(SETTINGS_NAMESPACE, Settings, {
    base: { dataDir: config.dataDir },
    applies: 'restart',
    validate: validateSettings,
  })
  const settings = scope.get()
  await writeGeneratedConfig(config.configPath, settings)

  const [embeddingKey, llmKey] = await Promise.all([
    resolveCredential(ctx, settings.embedding.credentialRef, 'Embedding'),
    resolveCredential(ctx, settings.llm.credentialRef, 'LLM'),
  ])
  const env = {}
  if (embeddingKey !== undefined) env.A_MEMORIX_EMBEDDING_API_KEY = embeddingKey
  if (llmKey !== undefined) env.A_MEMORIX_LLM_API_KEY = llmKey

  const child = ctx.plugin(McpClient, {
    serverName: 'a-memorix',
    transport: 'stdio',
    command: settings.command,
    args: [
      '--config', config.configPath,
      '--no-environment-overrides',
      'mcp',
      '--namespace', settings.namespace,
      '--create-namespace',
    ],
    env,
    cwd: dirname(config.configPath),
    toolCallTimeoutMs: settings.connection.toolCallTimeoutMs,
    failOnStartupError: true,
    reconnect: settings.connection.reconnect,
  })
  ctx.effect(() => () => child.dispose(), 'a-memorix-runtime.mcp-client')
  await child
}
