import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const packageRoot = new URL('../', import.meta.url)

test('导出可安装且具有稳定本地默认值的 DSH bundle', async () => {
  const manifest = JSON.parse(await readFile(new URL('package.json', packageRoot), 'utf8'))
  const patch = await readFile(new URL('cordis.patch.yml', packageRoot), 'utf8')

  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dependencies['@deepseek-ai/dsh-mcp-client'], '0.1.0-rc.6')
  assert.match(patch, /serverName: a-memorix/)
  assert.match(patch, /process\.env\.A_MEMORIX_NAMESPACE \|\| 'deepseek-harness'/)
  assert.match(patch, /process\.env\.A_MEMORIX_DATA_DIR \|\| dshHomePath\('a-memorix'\)/)
  assert.match(patch, /'--create-namespace'/)
  assert.match(patch, /failOnStartupError: true/)
  assert.match(patch, /enabled: true/)
})
