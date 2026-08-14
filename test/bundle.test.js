import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const packageRoot = new URL('../', import.meta.url)

test('导出可安装且具有稳定本地默认值的 DSH bundle', async () => {
  const manifest = JSON.parse(await readFile(new URL('package.json', packageRoot), 'utf8'))
  const patch = await readFile(new URL('cordis.patch.yml', packageRoot), 'utf8')
  const adapter = await readFile(new URL('a-memorix-adapter.toml', packageRoot), 'utf8')

  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dependencies['@deepseek-ai/dsh-mcp-client'], '0.1.0-rc.6')
  assert.equal(manifest.dependencies['@deepseek-ai/dsh-settings'], '0.1.0-rc.6')
  assert.equal(manifest.dependencies['@deepseek-ai/dsh-credentials'], '0.1.0-rc.6')
  assert.match(adapter, new RegExp(`version = "${manifest.version.replaceAll('.', '\\.')}"`))
  assert.match(adapter, /core_version = ">=2\.0\.0a4,<3\.0"/)
  assert.match(adapter, /network = \["embedding-provider", "llm-provider"\]/)
  assert.match(adapter, /"A_MEMORIX_EMBEDDING_API_KEY"/)
  assert.match(adapter, /"A_MEMORIX_LLM_API_KEY"/)
  assert.doesNotMatch(adapter, /A_MEMORIX_(?:COMMAND|CONFIG|DATA_DIR|NAMESPACE|MCP_MODE)/)
  assert.match(patch, /name: a-memorix-deepseek-harness\/runtime/)
  assert.match(patch, /configPath: !!js dshHomePath\('a-memorix', 'dsh\.generated\.toml'\)/)
  assert.match(patch, /dataDir: !!js dshHomePath\('a-memorix'\)/)
  assert.doesNotMatch(patch, /process\.env/)
})
