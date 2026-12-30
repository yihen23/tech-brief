import { it } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { TOPICS } from '../../site/brief.js'

// Guards config/sources.json, the one file a reader is invited to edit by hand.
const sources = JSON.parse(await readFile(new URL('../../config/sources.json', import.meta.url), 'utf8'))

it('has a different id for every source', () => assert.equal(new Set(sources.map(s => s.id)).size, sources.length))
it('covers every topic with at least one specialist source', () => {
  const missing = TOPICS.map(t => t.id).filter(id => id !== 'models' && !sources.some(s => s.topic === id && s.enabled !== false))
  assert.deepEqual(missing, [])
})
for (const source of sources) {
  it(`${source.name} is filled in correctly`, () => {
    assert.ok(source.id && source.name)
    for (const address of [source.url, source.homepage]) assert.equal(new URL(address).protocol, 'https:')
    assert.ok(source.topic === undefined || TOPICS.some(topic => topic.id === source.topic), 'unknown topic')
    assert.ok(!source.fixed || source.topic, 'a fixed source needs a topic')
    for (const weight of [source.weight, source.launchWeight ?? 0]) assert.ok(weight >= 0 && weight <= 3, 'weight must be 0 to 3')
    assert.doesNotThrow(() => new RegExp(source.skip ?? ''))
  })
}
