import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildStories, canonicalUrl } from '../../src/stories.js'

const now = new Date('2026-12-30T12:00:00Z')
const item = (over = {}) => ({
  title: 'SpaceX lands Starship booster on first try', url: 'https://a.example/1', summary: 'S', points: 0,
  publishedAt: '2026-12-30T10:00:00.000Z', topic: 'space', companies: ['SpaceX'], publisher: 'A', weight: 1, ...over
})
/** All 157 stories on the site on 30 December 2026, before repeated reports were joined. */
const week = JSON.parse(readFileSync(new URL('../fixtures/week.json', import.meta.url))).map(story => ({ companies: [], ...story }))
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

describe('buildStories: a real week', () => {
  const evening = new Date('2026-12-30T23:31:00Z')
  const stories = buildStories(week, { now: evening })
  const urlsOf = story => [story.url, ...story.also.map(outlet => outlet.url)].sort()
  const EVENTS = {
    'SpaceX training Grok with Claude': ['electrek.co/2026/12/30/tesla-claude-access', 'nytimes.com/2026/12/30/technology/ai-elon-musk'],
    'the recording of Meta\'s AI chief': ['techcrunch.com/2026/12/29/meta-has-been-selling', 'theverge.com/ai-artificial-intelligence/1063402'],
    'the device check in Claude': ['github.com/LayoutXML/Umber-Finch-check', 'theverge.com/ai-artificial-intelligence/1063167'],
    'the Anthropic engineer on lethal force': ['kotaku.com/anthropic-employee', 'zerohedge.com/ai/elite']
  }
  for (const [event, parts] of Object.entries(EVENTS)) {
    it(`shows the reports of one event as one story: ${event}`, () => {
      const urls = urlsOf(stories.find(story => urlsOf(story).some(url => url.includes(parts[0]))))
      assert.equal(urls.length, parts.length)
      for (const part of parts) assert.ok(urls.some(url => url.includes(part)), part)
    })
  }
  it('leaves the other 149 stories on their own', () => {
    assert.equal(stories.filter(story => !story.also.length).length, 149)
  })
  it('gives the same stories whatever order the reports come in', () => {
    const key = list => list.map(story => urlsOf(story).join()).sort()
    assert.deepEqual(key(buildStories([...week].reverse(), { now: evening })), key(stories))
  })
  it('changes nothing when the same feeds are read again', () => {
    assert.deepEqual(buildStories(week, { now: evening, previous: stories }), stories)
  })
})

describe('buildStories: same subject, separate events', () => {
  const pairs = [
    ['SpaceX launches Starlink satellites from Florida on Falcon 9 rocket', 'SpaceX launches Starlink satellites from California on Falcon 9 rocket'],
    ['SpaceX Falcon 9 launches 29 Starlink satellites from Cape Canaveral', 'SpaceX to launch Starlink satellites from Vandenberg tonight'],
    ['Astronauts complete second spacewalk outside the space station', 'Astronauts begin third spacewalk to replace space station pump'],
    ['OpenAI launches GPT-6 for developers', 'OpenAI sued over GPT-6 training data'],
    ['Nvidia unveils Rubin Ultra GPU for data centers', 'Nvidia faces antitrust probe over data center GPU sales'],
    ['Rivian reports fourth quarter deliveries', 'Tesla reports fourth quarter deliveries'],
    ['Neuralink implants brain chip in tenth patient', 'Neuralink wins FDA approval for speech brain chip trial']
  ]
  const report = (title, host) => item({ title, publisher: host, summary: '', url: `https://${host}.example/x/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` })
  for (const [one, other] of pairs) {
    it(`keeps apart: ${one} / ${other}`, () => {
      const stories = build([...week, report(one, 'one'), report(other, 'other')])
      assert.equal(stories.filter(story => JSON.stringify(story).includes('.example/x/')).length, 2)
    })
  }
  it('keeps a new launch apart from a real one at the same site', () => {
    const [story] = build([...week, report('SpaceX to launch Starlink satellites from Vandenberg tonight', 'one')]).filter(story => JSON.stringify(story).includes('one.example'))
    assert.deepEqual(story.also, [])
  })
  it('does not let a third story bring two such reports together', () => {
    const [a, b] = ['Texas', 'Arizona'].map((state, i) => report(`${state} utility approves grid-scale battery storage project`, `h${i}`))
    const between = item({ title: 'Utility approves battery storage project', url: 'https://c.example/3', publisher: 'C', summary: 'S' })
    assert.ok(build([between, a, b]).every(story => ![a, b].every(({ url }) => [story.url, ...story.also.map(o => o.url)].includes(url))))
  })
  it('reads 3.7M and 3.7 million as the same number', () => {
    assert.equal(build([report('NHTSA expands Tesla door handle probe to 3.7M cars', 'one'), report('NHTSA widens Tesla door handle probe to 3.7 million vehicles', 'other')]).length, 1)
  })
})

describe('buildStories: outlets', () => {
  it('counts an outlet once when it also arrives through a link collection', () => {
    const own = item({ url: 'https://www.verge.example/1', publisher: 'The Verge', weight: 2 })
    const [story] = build([own, item({ url: 'https://verge.example/1', publisher: 'verge.example', weight: 0 })])
    assert.equal(story.publisher, 'The Verge')
    assert.deepEqual(story.also, [])
    assert.equal(story.score, build([own])[0].score)
  })
  it('drops an outlet counted twice by an earlier update', () => {
    assert.deepEqual(build([], [item({ id: 'x', also: [{ name: 'a.example', url: 'https://a.example/1' }] })])[0].also, [])
  })
  it('joins two known stories, keeping every address', () => {
    const known = [item({ id: 'x', also: [{ name: 'C', url: 'https://c.example/1' }] }), item({ id: 'y', url: 'https://b.example/1', publisher: 'B', also: [{ name: 'D', url: 'https://d.example/1' }] })]
    const [story, ...rest] = build([item({ title: 'Another headline', url: 'https://d.example/1', publisher: 'D' })], known)
    assert.equal(rest.length, 0)
    assert.deepEqual(story.also.map(outlet => outlet.name), ['C', 'B', 'D'])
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
