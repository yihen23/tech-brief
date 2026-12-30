import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { TOPICS, selectBrief, selectWeek, search, groupByTopic, timeAgo, readingMinutes, isStale } from '../../site/brief.js'

const generatedAt = '2026-12-30T12:00:00.000Z'
const hoursAgo = h => new Date(Date.parse(generatedAt) - h * 3_600_000).toISOString()
let n = 0
const story = (over = {}) => ({ id: `s${++n}`, title: `Story ${n}`, summary: '', topic: 'ai', companies: [], publisher: `P${n}`, publishedAt: hoursAgo(2), score: 2, also: [], ...over })
const many = (count, over) => Array.from({ length: count }, () => story(over))
const settings = { topics: TOPICS.map(t => t.id), companies: [], length: 20 }
const brief = (stories, over = {}) => selectBrief({ generatedAt, stories }, { ...settings, ...over })

describe('selectBrief', () => {
  it('ends: never shows more than the chosen length', () => {
    assert.equal(brief(many(100)).length, 20)
    assert.equal(brief(many(100), { length: 10 }).length, 10)
  })
  it('covers the last 24 hours only', () => {
    assert.equal(brief([story({ publishedAt: hoursAgo(25) }), story({ publishedAt: hoursAgo(23) })]).length, 1)
  })
  it('leaves out topics that are switched off', () => {
    assert.deepEqual(brief([story(), story({ topic: 'grid' })], { topics: ['grid'] }).map(s => s.topic), ['grid'])
  })
  it('gives a quiet topic a place even on a busy AI day', () => {
    assert.ok(brief([...many(60, { score: 9 }), story({ topic: 'grid', score: 1 })]).some(s => s.topic === 'grid'))
  })
  it('puts followed companies ahead of equal stories', () => {
    const picked = brief([...many(30), story({ id: 'n', companies: ['Neuralink'] })], { companies: ['Neuralink'], length: 1 })
    assert.equal(picked[0].id, 'n')
  })
  it('does not let one outlet fill the brief', () => {
    const picked = brief([...many(30, { publisher: 'Loud', score: 9 }), ...many(30)])
    assert.equal(picked.filter(s => s.publisher === 'Loud').length, 4)
  })
  it('is short on a quiet day instead of padding with one outlet', () => assert.equal(brief(many(3)).length, 3))
  it('gives the same brief for the same data, so it never refills as you read', () => {
    const stories = many(50)
    assert.deepEqual(brief(stories), brief([...stories].reverse()))
  })
  it('is empty when no topic is chosen', () => assert.deepEqual(brief(many(5), { topics: [] }), []))
})

describe('selectWeek', () => {
  it('shows the biggest 30 stories of the week, biggest first', () => {
    const picked = selectWeek({ generatedAt, stories: [...many(50, { publishedAt: hoursAgo(100) }), story({ id: 'big', score: 9, publishedAt: hoursAgo(150) })] }, settings)
    assert.equal(picked.length, 30)
    assert.equal(picked[0].id, 'big')
  })
})

describe('search', () => {
  const stories = [story({ title: 'Neuralink trial grows' }), story({ title: 'Chips', summary: 'TSMC trial run' }), story({ title: 'Other', companies: ['Tesla'], also: [{ name: 'Electrek' }] })]
  const found = text => search({ stories }, text).length
  it('needs every word, in any order and letter case', () => {
    assert.equal(found('TRIAL neuralink'), 1)
    assert.equal(found('trial'), 2)
  })
  it('looks at companies and outlets too', () => {
    assert.equal(found('tesla'), 1)
    assert.equal(found('electrek'), 1)
  })
  it('finds nothing for an empty search', () => assert.equal(found('   '), 0))
  it('treats symbols as plain text', () => assert.equal(found('(.*'), 0))
})

describe('groupByTopic', () => {
  it('keeps the fixed topic order and skips empty topics', () => {
    assert.deepEqual(groupByTopic([story({ topic: 'chips' }), story({ topic: 'models' })]).map(g => g.topic.id), ['models', 'chips'])
  })
})

describe('labels', () => {
  const now = Date.parse(generatedAt)
  it('says how old a story is', () => {
    assert.deepEqual([0.01, 0.5, 1, 5, 30, 50].map(h => timeAgo(hoursAgo(h), now)), ['just now', '30 min ago', '1 hour ago', '5 hours ago', 'yesterday', '2 days ago'])
  })
  it('estimates reading time, at least a minute', () => {
    assert.equal(readingMinutes(0), 0)
    assert.equal(readingMinutes(1), 1)
    assert.equal(readingMinutes(20), 7)
  })
  it('notices when updates have stopped', () => {
    assert.equal(isStale(hoursAgo(5), now), false)
    assert.equal(isStale(hoursAgo(26), now), true)
  })
})
