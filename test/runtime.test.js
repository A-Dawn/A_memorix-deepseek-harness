import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { parse } from 'smol-toml'

import {
  apply,
  createCoreConfig,
  inject,
  name,
  validateSettings,
} from '../runtime.js'

function settings(overrides = {}) {
  return {
    command: 'a-memorix',
    namespace: 'deepseek-harness',
    dataDir: 'D:/data/a-memorix',
    mcp: { mode: 'standard', probeLlm: true },
    embedding: {
      endpoint: 'https://provider.example/v1',
      model: 'embedding-model',
      credentialRef: 'EMBEDDING_KEY',
      dimension: 1024,
      dimensionRequestMode: 'explicit',
      batchSize: 32,
      maxConcurrent: 5,
      timeoutSeconds: 60,
      retry: { maxAttempts: 3, delaySeconds: 1, maxDelaySeconds: 20, backoffMultiplier: 2 },
    },
    llm: {
      endpoint: 'https://provider.example/v1',
      model: 'chat-model',
      credentialRef: 'LLM_KEY',
      maxConcurrent: 3,
      maxTokens: 8192,
      temperature: 0,
      timeoutSeconds: 120,
      retry: { maxAttempts: 3, delaySeconds: 1, maxDelaySeconds: 20, backoffMultiplier: 2 },
      thinkingProtocol: 'thinking-mode',
      thinkingEnabled: false,
    },
    observability: {
      logLevel: 'INFO',
      logFormat: 'json',
      accessLog: true,
      serviceName: 'a-memorix',
      metricsHost: '127.0.0.1',
      metricsPort: undefined,
      otlpEndpoint: '',
      otlpInsecure: false,
      traceSampleRatio: 0.1,
    },
    connection: {
      toolCallTimeoutMs: 60000,
      reconnect: { enabled: true, initialDelayMs: 500, maxDelayMs: 30000, maxAttempts: 10 },
    },
    ...overrides,
  }
}

test('导出依赖 DSH 配置与凭据服务的运行时插件', () => {
  assert.equal(name, 'a-memorix-runtime')
  assert.deepEqual(inject, ['settings', 'credentials', 'tools'])
})

test('把完整设置转换为不含密钥的 A_memorix 配置', () => {
  const source = settings()
  validateSettings(source)
  const core = createCoreConfig(source)

  assert.equal(core.server.data_dir, source.dataDir)
  assert.equal(core.providers.embedding.dimension, 1024)
  assert.equal(core.providers.llm.thinking_mode, 'disabled')
  assert.equal(core.mcp.mode, 'standard')
  assert.doesNotMatch(JSON.stringify(core), /EMBEDDING_KEY|LLM_KEY|secret/)
})

test('拒绝不完整 Provider 和不合法凭据引用', () => {
  const missingModel = settings({
    embedding: { ...settings().embedding, model: '' },
  })
  assert.throws(() => validateSettings(missingModel), /endpoint 与 model 必须同时配置/)

  const invalidCredential = settings({
    llm: { ...settings().llm, credentialRef: 'not-a-ref' },
  })
  assert.throws(() => validateSettings(invalidCredential), /credential ref/)
})

test('从 DSH 文件配置启动 MCP，生成文件不落入凭据', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'a-memorix-dsh-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const resolvedSettings = settings({ dataDir: join(root, 'data') })
  const configPath = join(root, 'a-memorix', 'dsh.generated.toml')
  const requested = []
  let registered
  let childConfig
  let childDisposed = false
  const child = Promise.resolve()
  child.dispose = async () => { childDisposed = true }

  const ctx = {
    settings: {
      register(namespace, schema, options) {
        registered = { namespace, schema, options }
        return { get: () => resolvedSettings }
      },
    },
    credentials: {
      async describe() {
        return { configured: true, source: 'file', writable: true }
      },
      async resolve(ref) {
        requested.push(ref)
        return { value: ref === 'EMBEDDING_KEY' ? 'embedding-secret' : 'llm-secret', source: 'file' }
      },
    },
    plugin(plugin, config) {
      childConfig = { plugin, config }
      return child
    },
    effect(factory) {
      const dispose = factory()
      t.after(dispose)
    },
  }

  await apply(ctx, { configPath, dataDir: resolvedSettings.dataDir })

  assert.equal(registered.namespace, 'a-memorix')
  assert.equal(registered.options.applies, 'restart')
  assert.deepEqual(requested, ['EMBEDDING_KEY', 'LLM_KEY'])
  assert.equal(childConfig.config.command, 'a-memorix')
  assert.deepEqual(childConfig.config.args.slice(0, 2), ['--config', configPath])
  assert.ok(childConfig.config.args.includes('--no-environment-overrides'))
  assert.equal(childConfig.config.env.A_MEMORIX_EMBEDDING_API_KEY, 'embedding-secret')
  assert.equal(childConfig.config.env.A_MEMORIX_LLM_API_KEY, 'llm-secret')

  const generated = await readFile(configPath, 'utf8')
  const parsed = parse(generated)
  assert.equal(parsed.providers.embedding.model, 'embedding-model')
  assert.equal(parsed.providers.llm.model, 'chat-model')
  assert.doesNotMatch(generated, /embedding-secret|llm-secret|credentialRef/)

  assert.equal(childDisposed, false)
})

test('拒绝把环境层当作 DSH 持久凭据来源', async () => {
  const root = await mkdtemp(join(tmpdir(), 'a-memorix-reject-'))
  const resolvedSettings = settings()
  const ctx = {
    settings: {
      register() {
        return { get: () => resolvedSettings }
      },
    },
    credentials: {
      async describe() {
        return { configured: true, source: 'env', writable: false }
      },
      async resolve() {
        return { value: 'ambient-secret', source: 'env' }
      },
    },
    plugin() {
      assert.fail('环境凭据被拒绝后不应启动 MCP')
    },
    effect() {},
  }

  try {
    await assert.rejects(
      apply(ctx, { configPath: join(root, 'dsh.generated.toml'), dataDir: resolvedSettings.dataDir }),
      /必须保存在 DSH \.credentials\.yaml/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
