import assert from 'node:assert/strict'
import test from 'node:test'

import { apply, inject, name } from '../index.js'

test('registers additive A_memorix guidance', () => {
  let registered
  let disposed = false
  let effectLabel

  const disposer = () => { disposed = true }
  const ctx = {
    effect(factory, label) {
      effectLabel = label
      return factory()
    },
    systemPrompt: {
      section(section) {
        registered = section
        return disposer
      },
    },
  }

  const result = apply(ctx)

  assert.equal(result, undefined)
  assert.equal(name, 'a-memorix-guidance')
  assert.deepEqual(inject, ['systemPrompt'])
  assert.equal(effectLabel, 'a-memorix-guidance.section()')
  assert.equal(registered.name, 'tool:a-memorix')
  assert.equal(registered.order, 160)
  assert.match(registered.text, /Search memory/)
  assert.match(registered.text, /source_type "deepseek-harness"/)

  disposer()
  assert.equal(disposed, true)
})
