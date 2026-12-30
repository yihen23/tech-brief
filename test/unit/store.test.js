import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createStore } from '../../site/store.js'

const memory = (start = {}) => {
  const data = new Map(Object.entries(start))
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
}
const story = { id: 'a', title: 'T', url: 'https://a.example', topic: 'ai' }

describe('createStore', () => {
  it('starts with every topic, 20 stories and the companies the reader named', () => {
    const { settings } = createStore(memory())
    assert.equal(settings.topics.length, 8)
    assert.equal(settings.length, 20)
    assert.deepEqual(settings.companies, ['SpaceX', 'Starlink', 'Tesla', 'Neuralink'])
  })
  it('remembers read marks, saved stories and settings after a restart', () => {
    const disk = memory()
    const store = createStore(disk)
    store.setRead(['a', 'b'], true)
    store.toggleSaved(story)
    store.updateSettings({ length: 10 })
    const again = createStore(disk)
    assert.ok(again.isRead('a') && again.isRead('b') && again.isSaved('a'))
    assert.equal(again.settings.length, 10)
  })
  it('can take back a read mark and a saved story', () => {
    const store = createStore(memory())
    store.setRead(['a'], true)
    store.setRead(['a'], false)
    store.toggleSaved(story)
    store.toggleSaved(story)
    assert.equal(store.isRead('a'), false)
    assert.deepEqual(store.saved(), [])
  })
  it('keeps the whole saved story, because the site forgets stories after a week', () => {
    const store = createStore(memory())
    store.toggleSaved(story)
    assert.deepEqual(store.saved(), [story])
  })
  it('lists the latest saved story first', () => {
    const store = createStore(memory())
    store.toggleSaved(story)
    store.toggleSaved({ ...story, id: 'b' })
    assert.deepEqual(store.saved().map(s => s.id), ['b', 'a'])
  })
  it('forgets the oldest read marks past 1,000 so storage stays small', () => {
    const store = createStore(memory())
    store.setRead(Array.from({ length: 1200 }, (_, i) => `s${i}`), true)
    assert.equal(store.isRead('s0'), false)
    assert.equal(store.isRead('s1199'), true)
  })
  it('starts fresh when stored data is damaged', () => {
    const store = createStore(memory({ 'tech-brief': '{oops' }))
    assert.equal(store.settings.length, 20)
  })
  it('ignores stored values of the wrong kind', () => {
    const store = createStore(memory({ 'tech-brief': '{"read":5,"saved":null,"settings":{"topics":"x","length":"many"}}' }))
    assert.equal(store.isRead('a'), false)
    assert.equal(store.settings.length, 20)
    assert.equal(store.settings.topics.length, 8)
  })
  it('still works for this visit when the browser refuses storage', () => {
    const blocked = { getItem() { throw new Error('no') }, setItem() { throw new Error('no') } }
    const store = createStore(blocked)
    store.setRead(['a'], true)
    assert.equal(store.isRead('a'), true)
  })
})
