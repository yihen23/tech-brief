import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildStories, canonicalUrl } from '../../src/stories.js'

const now = new Date('2026-12-30T12:00:00Z')
const item = (over = {}) => ({
  title: 'SpaceX lands Starship booster on first try', url: 'https://a.example/1', summary: 'S', points: 0,
  publishedAt: '2026-12-30T10:00:00.000Z', topic: 'space', companies: ['SpaceX'], publisher: 'A', weight: 1, ...over
})
const build = (items, previous = []) => buildStories(items, { now, previous })

describe('canonicalUrl', () => {
  it('ignores tracking, fragments, www and a trailing slash', () => {
    assert.equal(canonicalUrl('https://www.a.example/x/?utm_source=rss&id=2&fbclid=9#top'), canonicalUrl('https://a.example/x?id=2'))
  })
  it('keeps query values that identify the page', () => {
    assert.notEqual(canonicalUrl('https://a.example/x?id=1'), canonicalUrl('https://a.example/x?id=2'))
  })
})

describe('buildStories: one story, many outlets', () => {
  it('joins similar headlines and lists the other outlets', () => {
    const stories = build([item(), item({ title: 'SpaceX lands Starship booster on its first attempt', url: 'https://b.example/9', publisher: 'B' })])
    assert.equal(stories.length, 1)
    assert.deepEqual(stories[0].also, [{ name: 'B', url: 'https://b.example/9' }])
  })
  it('joins the same address even when headlines differ', () => {
    assert.equal(build([item(), item({ title: 'Something else entirely', url: 'https://a.example/1?utm_medium=x', publisher: 'B' })]).length, 1)
  })
  it('keeps the most trusted outlet as the main link', () => {
    const [story] = build([item(), item({ url: 'https://spacex.example/1', publisher: 'SpaceX', weight: 3 })])
    assert.equal(story.publisher, 'SpaceX')
    assert.equal(story.also[0].name, 'A')
  })
  it('does not join routine headlines that differ by number', () => {
    assert.equal(build([item({ title: 'Falcon 9 launches Starlink Group 10-12 from Florida' }),
      item({ title: 'Falcon 9 launches Starlink Group 10-14 from Florida', url: 'https://b.example/2', publisher: 'B' })]).length, 2)
  })
  it('does not join two separate posts by one outlet', () => {
    assert.equal(build([item(), item({ url: 'https://a.example/2' })]).length, 2)
  })
  it('does not join similar headlines published more than three days apart', () => {
    assert.equal(build([item(), item({ url: 'https://b.example/2', publisher: 'B', publishedAt: '2026-12-26T10:00:00.000Z' })]).length, 2)
  })
  it('keeps unrelated stories apart', () => {
    assert.equal(build([item(), item({ title: 'Tesla opens plant in Texas', url: 'https://b.example/2', publisher: 'B' })]).length, 2)
  })
})

describe('buildStories: score', () => {
  const score = over => build([item(over)])[0].score
  it('ranks a story carried by several outlets above a single report', () => {
    const [both] = build([item(), item({ url: 'https://b.example/2', publisher: 'B' })])
    assert.ok(both.score > score())
  })
  it('ranks official sources and popular stories higher', () => {
    assert.ok(score({ weight: 3 }) > score())
    assert.ok(score({ points: 900 }) > score({ points: 60 }))
  })
})

describe('buildStories: popularity', () => {
  it('never lets a popular post outrank reporting on votes alone', () => {
    assert.ok(build([item({ weight: 0, points: 5000 })])[0].score < build([item({ weight: 2 })])[0].score)
  })
})

describe('buildStories: over time', () => {
  it('keeps the id of a story seen before, so read marks survive', () => {
    const before = build([item()])
    const after = build([item({ url: 'https://b.example/2', publisher: 'B', weight: 3 })], before)
    assert.equal(after.length, 1)
    assert.equal(after[0].id, before[0].id)
  })
  it('keeps earlier stories that have left their feed', () => {
    assert.equal(build([], build([item()])).length, 1)
  })
  it('does not count an outlet twice when a story is seen again', () => {
    const once = build([item()])
    assert.deepEqual(build([item()], once), once)
  })
  it('forgets stories older than seven days', () => {
    assert.deepEqual(build([item({ publishedAt: '2026-12-22T10:00:00.000Z' })]), [])
  })
  it('dates an undated story from when it was first seen', () => {
    const first = buildStories([item({ publishedAt: null })], { now: new Date('2026-12-29T12:00:00Z'), previous: [] })
    const later = build([item({ publishedAt: null })], first)
    assert.equal(later[0].publishedAt, '2026-12-29T12:00:00.000Z')
  })
  it('treats a date in the future as now', () => {
    assert.equal(build([item({ publishedAt: '2027-02-01T00:00:00.000Z' })])[0].publishedAt, now.toISOString())
  })
  it('lists newest first', () => {
    const stories = build([item({ publishedAt: '2026-12-29T10:00:00.000Z' }), item({ title: 'Tesla opens plant', url: 'https://b.example/2', publisher: 'B' })])
    assert.equal(stories[0].publisher, 'B')
  })
})
